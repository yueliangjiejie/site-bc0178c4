"use client";

import { useEffect, useRef, useState } from "react";
import { LimitCard, type PaywallOffer } from "@/components/Paywall";
import type { UiStrings } from "@/lib/ui-strings";
import Delivery, {type Delivered} from "./Delivery";

/** The cost-calculator payload /api/expand takes (plan/backend-contract.md): the
 * visitor's own inputs plus the itemised rows, each keeping its source and 取数日期. */
export type CloudCalc = {
  biz: string;
  mkt: string;
  aov: number;
  sku: number;
  mo: number;
  lines: string[];
};

type QuotaState = { offer: "pro" | "studio" | null };

type Phase = "empty" | "loading" | "done" | "not-connected" | "quota" | "error";

export default function CloudProposal({
  pricingHref,
  strings: t,
  calc,
  calcReady,
}: {
  pricingHref: string;
  strings: UiStrings;
  calc: CloudCalc | null;
  calcReady: boolean;
}) {
  const [phase, setPhase] = useState<Phase>("empty");
  const zh = pricingHref.startsWith("/zh/");
  const [doc,setDoc] = useState<Delivered>({text:""});
  const text = doc.text;
  const [consent,setConsent] = useState(false);
  const [account,setAccount] = useState<{signed_in:boolean;tier:string;packs:number;used:number;limit:number}>();
  const [single,setSingle] = useState(false);
  const [templates,setTemplates] = useState<{id:string;name:string;payload:string}[]>([]);
  const [planId,setPlanId] = useState("");
  const [saved,setSaved] = useState<CloudCalc>();
  async function loadPlans(){
    const r=await fetch("/api/saved-plans");
    if(r.ok) setTemplates((await r.json()).plans);
  }
  useEffect(()=>{
    fetch("/api/expand/usage",{cache:"no-store"}).then(r=>r.json()).then(data=>{
      setAccount(data);
      if(data.packs>0 && data.tier==="free") setSingle(true);
      if(data.signed_in && data.tier!=="free") loadPlans();
    }).catch(()=>setHint(zh?"无法读取额度，请刷新。":"Refresh to check quota."));
  },[zh]);
  async function savePlan(){
    const name=window.prompt(zh?"方案名称":"Plan name")?.trim();
    if(!name)return;
    const r=await fetch("/api/saved-plans",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({name,payload:{calc:saved??calc,notes}})});
    if(r.ok) {await loadPlans();setHint(zh?"方案已保存":"Plan saved.");}
    else setHint(zh?"保存失败，请检查方案数量。":"Check your saved plan limit.");
  }
  const [notes, setNotes] = useState("");
  const [quota, setQuota] = useState<QuotaState | null>(null);
  const [hint, setHint] = useState("");
  const [usage, setUsage] = useState("");
  const [copied, setCopied] = useState(false);
  const startRef = useRef<HTMLButtonElement | null>(null);

  async function generate() {
    if (phase === "loading") return;
    if (!consent) return;
    if (!saved && (!calcReady || !calc)) {
      setHint(t.proposalCalcMissing);
      startRef.current?.focus();
      return;
    }
    setHint("");
    setPhase("loading");
    try {
      const res = await fetch("/api/expand", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ consent, useProject:single, calc:saved??calc, extra: notes.trim() ? notes.trim() : undefined }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (res.ok && data?.ok) {
        setDoc(data as Delivered);
        if(account) setAccount({...account,...(single?{packs:account.packs-1}:{used:Number(data.used)})});
        setSingle(false);
        setCopied(false);
        setUsage(data.period === "monthly" ? String(data.used) + "/" + String(data.limit).split("/")[0] : "");
        setPhase("done");
        return;
      }
      if (res.status === 429 && data?.error === "quota_exceeded") {
        setQuota({offer:data.offer==="studio"?"studio":data.offer==="pro"?"pro":null});
        setPhase("quota");
        return;
      }
      if (res.status === 503 && (data?.error === "openrouter_not_connected" || data?.error === "api_key_missing")) {
        setPhase("not-connected");
        return;
      }
      if (res.status === 401) {
        setAccount(undefined);
        setPhase("empty");
        setHint(zh?"登录已过期，请重新登录。":"Sign in again to continue.");
        return;
      }
      if (res.status === 409 || data?.error === "safety_unavailable") {
        setHint(res.status===409 ? (zh?"项目包已使用，请刷新后查看历史。":"This pack was already used. Refresh to view history.") :
          (zh?"安全检测暂时不可用，未扣额度。请稍后重试。":"Safety check unavailable. No credit used. Try again later."));
        setPhase("empty");
        return;
      }
      if (data?.error === "content_blocked") {
        setHint(t.proposalBlocked);
        setPhase("empty");
        return;
      }
      if (data?.error === "preview_ai_limit" || data?.error === "model_busy") {
        setHint(data.error === "model_busy" ? t.proposalBusy : t.proposalPreviewLimit);
        setPhase("empty");
        return;
      }
      if (res.status === 400) {
        setHint(t.proposalCalcMissing);
        setPhase("empty");
        return;
      }
      setPhase("error");
    } catch {
      setPhase("error");
    }
  }

  async function copyText() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // 复制失败时访客仍可手动选择文本复制。
    }
  }

  // Subscription checkout requires a signed-in POST from the pricing page.
  const proOffer: PaywallOffer = {
    id: "pro-intro",
    tierId: "pro",
    button: t.offerButton,
    terms: t.offerTerms,
    href: pricingHref + "#pro",
  };
  const studioOffer: PaywallOffer = {
    id: "studio-monthly",
    tierId: "studio",
    button: t.offerStudioButton,
    terms: t.offerStudioTerms,
    href: pricingHref + "#studio",
  };

  const busy = phase === "loading";
  const ready = calcReady || !!saved;

  return (
    <section className="proposal" id="proposal" aria-labelledby="proposal-h">
      <div className="proposal-head">
        <h2 id="proposal-h">{t.proposalHeading}</h2>
        <p className="proposal-note">{t.proposalNote}</p>
      </div>
      <div className="proposal-flow" role="img" aria-label={t.proposalFlowAlt}>
        <div className="proposal-flow-step">
          <span className="proposal-flow-name">{t.proposalFlow1Name}</span>
          <span className="proposal-flow-desc">{t.proposalFlow1Desc}</span>
        </div>
        <span className="proposal-flow-arrow" aria-hidden="true">
          →
        </span>
        <div className="proposal-flow-step">
          <span className="proposal-flow-name">{t.proposalFlow2Name}</span>
          <span className="proposal-flow-desc">{t.proposalFlow2Desc}</span>
        </div>
        <span className="proposal-flow-arrow" aria-hidden="true">
          →
        </span>
        <div className="proposal-flow-step">
          <span className="proposal-flow-name">{t.proposalFlow3Name}</span>
          <span className="proposal-flow-desc">{t.proposalFlow3Desc}</span>
        </div>
      </div>
      {account?.signed_in && account.tier!=="free" && <div className="proposal-actions">
        <select aria-label={zh?"复用已存方案":"Reuse saved plan"} value={planId} disabled={busy} onChange={e=>{
          setPlanId(e.target.value);
          const plan=templates.find(it=>it.id===e.target.value);
          if(!plan){setSaved(undefined);setNotes("");return;}
          try{
            const item=JSON.parse(plan.payload);
            if(!Array.isArray(item.calc?.lines))throw Error();
            setSaved(item.calc); setNotes(String(item.notes||""));setPhase("empty");
          }catch{setSaved(undefined);setHint(zh?"此方案无法复用":"This plan cannot be reused.");}
        }}>
          <option value="">{zh?"使用当前测算":"Use current estimate"}</option>
          {templates.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <button type="button" className="btn btn-secondary" disabled={!ready||busy} onClick={savePlan}>{zh?"保存测算和补充要求":"Save estimate and notes"}</button>
        {planId && <button type="button" className="btn btn-secondary" disabled={busy} onClick={async()=>{
          if(!window.confirm(zh?"删除这个测算模板？已生成的文件会保留。":"Delete this template? Existing documents will be kept."))return;
          const r=await fetch("/api/saved-plans/"+planId,{method:"DELETE"});
          if(r.ok){setPlanId("");setSaved(undefined);setNotes("");await loadPlans();}
          else setHint(zh?"删除失败，请重试。":"Unable to remove template.");
        }}>{zh?"删除模板":"Delete template"}</button>}
        {saved && <details><summary>{zh?"正在使用已存方案，查看原始测算":"Using saved estimate · View original figures"}</summary><p style={{whiteSpace:"pre-wrap"}}>{saved.lines.join("\n")}</p></details>}
      </div>}
      {account?.signed_in && <label className="proposal-notes">
        <span>{t.fNotes}</span>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={t.phNotesCloud}
          rows={2}
          maxLength={600}
        />
      </label>}
      {!account?.signed_in ? <div className="proposal-actions">
        {calc && <div className="proposal-doc">{calc.lines.slice(0,4).join("\n")}</div>}
        <p>{zh?"预览和测算免费。登录后每月可生成 3 份基础需求书。":"Free estimate preview. Sign in for 3 basic Chinese briefs per month."}</p>
        <a className="btn btn-primary" href={"/api/auth/google/start?next="+encodeURIComponent(zh?"/zh/#proposal":"/#proposal")}>{zh?"使用 Google 登录":"Sign in with Google"}</a>
      </div> : <>
        <p>{zh?"本月已用":"Used this month"} {account.used}/{account.limit} · <a href={pricingHref+"#plans"}>{zh?"我的文档和套餐":"Documents and plans"}</a></p>
        {account.packs>0 && <label><input type="checkbox" disabled={busy} checked={single} onChange={e=>{setSingle(e.target.checked);setPhase("empty");}}/> {zh?"使用单次项目包，不扣月额度。剩余":"Use a project pack instead of monthly quota. Remaining"} {account.packs}</label>}
        <p><label><input type="checkbox" disabled={busy} checked={consent} onChange={e=>setConsent(e.target.checked)}/> {zh?"我同意按上述方式检查输入并生成文档。":"I agree to the input screening and document generation described above."}</label> <a href={zh?"/zh/privacy/":"/privacy/"} target="_blank">{zh?"隐私说明":"Privacy"}</a></p>
        <div className="proposal-actions">
          <button ref={startRef} type="button" className="btn btn-primary btn-proposal" disabled={!consent || busy}
            aria-busy={busy} onClick={generate}>
            {busy?t.proposalWorking:!ready?t.btnProposalWait:single?(zh?"生成项目包 · 使用 1 次":"Generate pack · Use 1 credit"):t.btnProposal}
          </button>
          <p className="proposal-value">{t.proposalValueLine}</p>
        </div>
      </>}
      {hint ? (
        <p className="proposal-hint" role="status">
          {hint}
        </p>
      ) : null}
      {phase === "not-connected" ? (
        <div className="proposal-state" data-state="not-connected" role="status">
          <p>
            <strong>{t.proposalNotConnected}</strong> {t.proposalNotConnectedBody}
          </p>
          <div className="proposal-state-actions">
            <button type="button" className="btn btn-secondary" onClick={generate}>
              {t.btnRetry}
            </button>
            <a className="quiet" href="#result">
              {t.proposalExportCalc}
            </a>
          </div>
        </div>
      ) : null}
      {phase === "error" ? (
        <p className="proposal-state" data-state="error" role="alert">
          {t.proposalFail}
        </p>
      ) : null}
      {phase === "quota" && quota && (quota.offer ? <LimitCard
        offer={quota.offer==="studio"?studioOffer:proOffer}
        title={quota.offer==="studio"?t.quotaProTitle:t.quotaFreeTitle}
        limit={{free:quota.offer==="studio"?60:3,paid:quota.offer==="studio"?150:60,unit:t.unitProposals}}
        freeLabel={quota.offer==="studio"?"Pro":t.limitFreeLabel}
        paidLabel={quota.offer==="studio"?t.limitPaidStudioLabel:t.limitPaidLabel}
        workaround={t.quotaWorkaroundMonth}
      /> : <p>{zh?"本月额度已用完，下月 1 日刷新。":"Quota reached. Resets on the first of next month."}</p>)}
      {phase === "done" ? (
        <div className="proposal-doc-wrap">
          <p className="proposal-done" role="status">
            {t.proposalDone}{usage && " · " + t.proposalUsed + " " + usage}
          </p>
          <div className="proposal-doc">{text}</div>
          <div className="proposal-doc-actions">
            <button type="button" className="btn btn-secondary" onClick={copyText}>
              {copied ? t.proposalCopied : t.proposalCopy}
            </button>
          </div>
          <Delivery doc={doc} zh={zh}/>
          {!doc.pack && <a href={pricingHref+"#project"}>{zh?"需要三家比价表、开发范围和验收清单？查看单次项目包":"Compare vendor quotes and acceptance checks with a project pack"}</a>}
        </div>
      ) : null}
    </section>
  );
}
