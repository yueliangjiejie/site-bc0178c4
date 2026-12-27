"use client";

import { useRef, useState } from "react";
import { LimitCard, type PaywallOffer } from "@/components/Paywall";
import type { UiStrings } from "@/lib/ui-strings";
import { trackExport } from "@/lib/site-events";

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

type QuotaState = {
  offer: "pro" | "studio";
  period: "daily_anonymous" | "monthly";
  limit: string;
};

type Phase = "empty" | "loading" | "done" | "not-connected" | "quota" | "error";

// 首页测算结果下方：把测算扩写成云端需求书（POST /api/expand）。
// 免登录每天 1 份、登录免费档每月 30 份、专业版 60 份/月；额度用尽时按合同的档位
// 弹标准 LimitCard（免费档→专业版卡，专业版→工作室卡）。密钥未接通时如实显示
// 「暂未接通」，给重试与先导出测算两条路，绝不输出模板假文档（memory 2026-12-02）。
export default function CloudProposal({
  strings: t,
  calc,
  calcReady,
}: {
  strings: UiStrings;
  calc: CloudCalc | null;
  calcReady: boolean;
}) {
  const [phase, setPhase] = useState<Phase>("empty");
  const [text, setText] = useState("");
  const [notes, setNotes] = useState("");
  const [quota, setQuota] = useState<QuotaState | null>(null);
  const [hint, setHint] = useState("");
  const [usage, setUsage] = useState("");
  const [copied, setCopied] = useState(false);
  const startRef = useRef<HTMLButtonElement | null>(null);

  async function generate() {
    if (phase === "loading") return;
    if (!calcReady || !calc) {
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
        body: JSON.stringify({ calc, extra: notes.trim() ? notes.trim() : undefined }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (res.ok && data?.ok) {
        setText(String(data.text ?? ""));
        setUsage(data.period === "monthly" ? String(data.used) + "/" + String(data.limit).split("/")[0] : "");
        setPhase("done");
        return;
      }
      if (res.status === 429 && data?.error === "quota_exceeded") {
        setQuota({
          offer: data.offer === "studio" ? "studio" : "pro",
          period: data.period === "daily_anonymous" ? "daily_anonymous" : "monthly",
          limit: String(data.limit ?? ""),
        });
        setPhase("quota");
        return;
      }
      if (res.status === 503 && (data?.error === "openrouter_not_connected" || data?.error === "api_key_missing")) {
        setPhase("not-connected");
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

  function download() {
    trackExport("txt");
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "proposal.txt";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  // 免费首launch（site-config freeFirstLaunch，publicSalesAllowed=false）：
  // 不渲染任何结账控件，额度卡按钮链到价格页；Paywall 对非结账 href 不打
  // 结账属性标记。支付接通后把 href 换回结账地址即可自动带上。
  const proOffer: PaywallOffer = {
    id: "pro-intro",
    tierId: "pro",
    button: t.offerButton,
    terms: t.offerTerms,
    href: "/pricing/",
  };
  const studioOffer: PaywallOffer = {
    id: "studio-monthly",
    tierId: "studio",
    button: t.offerStudioButton,
    terms: t.offerStudioTerms,
    href: "/pricing/",
  };

  const quotaUnit = quota && quota.period === "daily_anonymous" ? t.unitPerDay : t.unitProposals;
  const busy = phase === "loading";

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
      <label className="proposal-notes">
        <span>{t.fNotes}</span>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={t.phNotesCloud}
          rows={2}
          maxLength={600}
        />
      </label>
      <div className="proposal-actions">
        <button
          ref={startRef}
          type="button"
          className={calcReady ? "btn btn-primary btn-proposal" : "btn btn-primary btn-proposal not-ready"}
          aria-disabled={!calcReady || busy ? "true" : undefined}
          aria-busy={busy ? "true" : undefined}
          onClick={generate}
        >
          {busy ? t.proposalWorking : !calcReady ? t.btnProposalWait : t.btnProposal}
        </button>
        <p className="proposal-value">{t.proposalValueLine}</p>
      </div>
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
      {phase === "quota" && quota ? (
        <LimitCard
          offer={quota.offer === "studio" ? studioOffer : proOffer}
          title={
            quota.period === "daily_anonymous"
              ? t.quotaAnonTitle
              : quota.offer === "studio"
                ? t.quotaProTitle
                : t.quotaFreeTitle
          }
          limit={{
            free: quota.period === "daily_anonymous" ? 1 : 30,
            paid: quota.offer === "studio" ? 150 : 60,
            unit: quotaUnit,
          }}
          freeLabel={t.limitFreeLabel}
          paidLabel={quota.offer === "studio" ? t.limitPaidStudioLabel : t.limitPaidLabel}
          workaround={quota.period === "daily_anonymous" ? t.quotaWorkaroundAnon : t.quotaWorkaroundMonth}
        />
      ) : null}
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
            <button type="button" className="btn btn-secondary" onClick={download}>
              {t.proposalExport}
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
