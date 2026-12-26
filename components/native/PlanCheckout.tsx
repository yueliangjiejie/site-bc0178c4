"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

type Account = {
  signedIn: boolean; subscription: boolean; paid: boolean; plan: string | null; mode: "test" | "live"; introEligible: boolean;
  limits: { cloud_proposals_per_month: number }; used: { cloud_proposals_per_month: number };
  plans: Record<string, { name: string; checkout: string; price_usd: number; intro_price_usd?: number }>;
};
const Billing = createContext<Account | null>(null);

export function BillingStatus({ zh, children }: { zh: boolean; children: ReactNode }) {
  const [account, setAccount] = useState<Account | null>(null);
  const [pending, setPending] = useState(false);
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const returning = new URLSearchParams(location.search).get("payment") === "return";
    async function refresh(retries: number) {
      if (returning && (retries === 8 || retries === 4 || retries === 0)) {
        await fetch("/api/pay/refresh", {method: "POST"}).catch(() => null);
      }
      const state = await fetch("/api/pay/plan", { cache: "no-store" })
        .then(r => r.ok ? r.json() : null).catch(() => null);
      if (!active) return;
      setAccount(state);
      setPending(returning && !state?.paid);
      if (returning && !state?.paid && retries > 0) timer = setTimeout(() => refresh(retries - 1), 2500);
    }
    refresh(8);
    return () => { active = false; clearTimeout(timer); };
  }, []);
  const label = account?.plan && (zh ? account.plans[account.plan]?.name : {
    pro: "Pro monthly", "pro-annual": "Pro yearly", studio: "Studio monthly", "studio-annual": "Studio yearly",
  }[account.plan]);
  return <Billing.Provider value={pending ? null : account}>
    <div aria-live="polite">
      {account?.mode === "test" && <p className="plan-note">{zh ? "Waffo 测试环境，仅用于模拟支付。" : "Waffo test mode. Simulated payments only."}</p>}
      {account?.signedIn && !account.paid && <p>{zh ? "免费版 · 本月已用" : "Free · Documents used this month"} {account.used.cloud_proposals_per_month}/{account.limits.cloud_proposals_per_month}</p>}
      {account?.signedIn && <History zh={zh} />}
      {account?.signedIn && account.plans.pro.checkout === "enabled" && !account.subscription && !pending && <a href="?payment=return">
        {zh ? "已支付？核对订单" : "Already paid? Check order"}
      </a>}
      {pending && <p>{zh ? "正在核实付款。请勿重复支付，稍后刷新查看权益。" : "Checking payment. Please refresh later instead of paying again."}</p>}
      {account?.subscription && !account.paid && <p>
        {zh ? "当前无付费权益，请检查已有订阅的续费状态。" : "Paid access is inactive. Check your existing subscription before renewing."} <a href="/api/pay/portal">{zh ? "管理订阅" : "Manage subscription"}</a>
      </p>}
      {account?.paid && <p>{zh ? "已开通" : "Active plan"} {label} · {zh ? "本月已用" : "Documents used this month"} {account.used.cloud_proposals_per_month}/{account.limits.cloud_proposals_per_month} · <a href="/api/pay/portal">{zh ? "管理订阅" : "Manage subscription"}</a></p>}
      {account?.paid && <a className="btn btn-primary" href={zh ? "/zh/#tool" : "/#full-cost"}>{zh ? "测算并生成需求书" : "Calculate and generate a document"}</a>}
    </div>
    {children}
  </Billing.Provider>;
}

export function PlanCheckout({ id, zh, closed }: { id: string; zh: boolean; closed: string }) {
  const account = useContext(Billing);
  const plan = account?.plans?.[id];
  if (!account || account.subscription) return null;
  if (plan?.checkout !== "enabled") return closed ? <p className="plan-note">{closed}</p> : null;
  if (!account.signedIn) {
    const next = (zh ? "/zh/pricing/" : "/pricing/") + "#" + id;
    return <a className="btn btn-secondary plan-cta" href={"/api/auth/google/start?next=" + encodeURIComponent(next)}>
      {zh ? "登录后订阅" : "Sign in to subscribe"}
    </a>;
  }
  const amount = account.introEligible && plan.intro_price_usd || plan.price_usd;
  return <form method="post" action={"/api/pay/checkout?plan=" + id + "&lang=" + (zh ? "zh" : "en")}>
    <button type="submit" className="btn btn-primary plan-cta">
      {account.mode === "test" ? (zh ? "模拟付款" : "Test checkout") : (zh ? "订阅" : "Subscribe")} US${amount}
    </button>
  </form>;
}

type Archive = { studio: boolean; documents: { id: string; created_at: string; client: string | null }[] };

function History({ zh }: { zh: boolean }) {
  const [archive, setArchive] = useState<Archive>();
  const [text, setText] = useState("");
  async function load() {
    const response = await fetch("/api/expand/history");
    if (response.ok) setArchive(await response.json());
    else setText(zh ? "暂时无法读取文档" : "Documents are temporarily unavailable.");
  }
  return <details onToggle={e => { if (e.currentTarget.open) load(); }}>
    <summary>{zh ? "我的需求书" : "My requirements documents"}</summary>
    {archive?.documents.length === 0 && (zh ? "暂无文档" : "No saved documents yet.")}
    {archive?.documents.map(doc => <p key={doc.id}>
      <button type="button" onClick={async () => {
        const r = await fetch("/api/expand/" + doc.id);
        setText(r.ok ? (await r.json()).text : (zh ? "无法打开文档" : "Could not open document."));
      }}>{doc.client || (zh ? "未分组" : "Unassigned")} · {new Date(doc.created_at).toLocaleString()}</button>
      {archive.studio && <button type="button" onClick={async () => {
        const client = window.prompt(zh ? "客户名称" : "Client name", doc.client || "");
        if (client === null) return;
        const r = await fetch("/api/expand/history", { method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: doc.id, client }) });
        if (r.ok) await load();
        else setText(zh ? "未保存，请检查名称和订阅。" : "Not saved. Check your label and subscription.");
      }}>{zh ? "按客户分组" : "Assign client"}</button>}
    </p>)}
    {text && <p style={{whiteSpace:"pre-wrap", overflowWrap:"anywhere"}}>{text}</p>}
  </details>;
}
