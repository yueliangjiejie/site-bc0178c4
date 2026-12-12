"use client";

// requirement-doc — turns the calculator's summary into a Chinese requirements
// document a seller can hand to a vendor. Server-side (POST /api/proposal):
// the pricing contract fixes what each caller may generate — anonymous one a
// day (401 login_required), signed-in free thirty a month (402
// quota_exhausted), Pro a hundred, Studio three-thirty, pack credits last.
// Every state is named on the root (data-state / data-tool-blocker) and its
// card is built from the response body's own numbers, never hard-coded; an
// unconfigured model key shows 暂未接通 with a retry, never a template
// document (memory, 2026-12-02).

import { useState } from "react";

import { track, trackExport, trackTaskStart, trackTaskComplete } from "@/lib/site-events";
import { type UiStrings } from "@/lib/ui-strings";
import { Mdx } from "@/components/site/prose";

export type CloudProposalProps = {
  /** uiStringsFor(<language>) — passed by the page, never imported. */
  strings: UiStrings;
  /** 当前测算摘要（BuildCostTool 的 onResult 给出）；为空时按钮不可用。 */
  summary: string | null;
  summaryReady?: boolean;
};

/* 销售暂停期间（site-config publicSalesAllowed=false）页面不出现结账控件：
 * 各限制卡链到价格页；接入支付后换回 @/components/Paywall 的对应卡，
 * offer.href 用 /api/pay/checkout?plan=pro。 */

type Phase = "idle" | "working" | "done" | "limit" | "blocked" | "error";
type LimitKind = "anon" | "quota" | "cap";
type Allowance = { plan: string; period: string; limit: number; remaining: number; pack?: number };
type LimitBody = {
  allowance?: { limit?: number; used?: number; plan?: string };
  sign_in?: { limit?: number };
  upgrade?: { tier?: string; name?: string; price_usd?: number; limit?: number };
  resets_at?: string;
};

/** {slot} 模板填充——文案在 ui-strings，数字来自响应体。 */
function fill(tpl: string, vars: Record<string, string | number>): string {
  return tpl.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ""));
}

function readAllowance(headers: Headers): Allowance | null {
  const remaining = headers.get("X-Allowance-Remaining");
  const limit = headers.get("X-Allowance-Limit");
  if (remaining === null || limit === null) return null;
  const pack = headers.get("X-Allowance-Pack");
  return {
    plan: headers.get("X-Allowance-Plan") ?? "",
    period: headers.get("X-Allowance-Period") ?? "month",
    limit: Number(limit),
    remaining: Number(remaining),
    pack: pack === null ? undefined : Number(pack),
  };
}

export default function CloudProposal({ strings: t, summary, summaryReady = false }: CloudProposalProps) {
  const [notes, setNotes] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [doc, setDoc] = useState<string | null>(null);
  const [allowance, setAllowance] = useState<Allowance | null>(null);
  const [limitKind, setLimitKind] = useState<LimitKind>("quota");
  const [limitBody, setLimitBody] = useState<LimitBody>({});
  const [quotaBroken, setQuotaBroken] = useState(false);
  const [copied, setCopied] = useState(false);

  const working = phase === "working";

  async function run() {
    if (!summary || working) return;
    setPhase("working");
    trackTaskStart("requirement-doc");
    try {
      const res = await fetch("/api/proposal", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ summary, notes, source: "home" }),
      });
      if (res.ok) {
        const data = (await res.json()) as { markdown?: string; sections?: { title: string; body: string }[] };
        const md = data.markdown ?? (data.sections?.length ? data.sections.map((s) => `## ${s.title}\n${s.body}`).join("\n\n") : "");
        if (md) {
          setDoc(md);
          setAllowance(readAllowance(res.headers));
          setPhase("done");
          trackTaskComplete("requirement-doc", {});
          return;
        }
      } else if (res.status === 401 || res.status === 402 || res.status === 429) {
        const body = (await res.json().catch(() => ({}))) as LimitBody & { error?: string };
        const kind: LimitKind = res.status === 401 ? "anon" : res.status === 429 ? "cap" : "quota";
        setLimitKind(kind);
        setLimitBody(body);
        setPhase("limit");
        track("paywall_shown", {
          moment: "limit",
          offer: kind === "anon" ? "signin-free" : String(body.upgrade?.tier ?? "pro"),
        });
        return;
      } else {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (res.status === 503 && data.error === "api_key_missing") {
          setPhase("blocked");
          return;
        }
        if (res.status === 503 && data.error === "quota_unavailable") {
          setQuotaBroken(true);
          setPhase("error");
          return;
        }
      }
      setQuotaBroken(false);
      setPhase("error");
    } catch {
      setQuotaBroken(false);
      setPhase("error");
    }
  }

  async function copyDoc() {
    if (!doc) return;
    try {
      await navigator.clipboard.writeText(doc);
      setCopied(true);
    } catch { /* clipboard unavailable — the download button still works */ }
  }

  function downloadDoc() {
    if (!doc) return;
    trackExport("proposal-txt");
    const blob = new Blob([doc], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "建站需求书.txt";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function copySummary() {
    if (!summary) return;
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
    } catch { /* clipboard unavailable */ }
  }

  const stateAttr =
    phase === "done" ? "result"
    : phase === "working" ? "working"
    : phase === "blocked" ? "blocked"
    : phase === "limit" ? (limitKind === "anon" ? "error" : "limit")
    : phase === "error" ? "error"
    : "idle";
  const blocker = phase === "blocked" ? "api_key_missing" : phase === "limit" ? limitKind : undefined;
  const anonLimit = limitBody.allowance?.limit ?? 1;
  const signinLimit = limitBody.sign_in?.limit ?? 30;
  const upgrade = limitBody.upgrade;

  return (
    <div
      className="proposal"
      data-tool="requirement-doc"
      data-capability="requirement-doc"
      data-operation="tool-spec"
      data-state={stateAttr}
      data-tool-blocker={blocker}
    >
      <div className="proposal-head">
        <h3>{t.proposalTitle}</h3>
        <p className="fnote">{t.proposalNote}</p>
      </div>

      <label className="field">
        <span>{t.fNotes}</span>
        <textarea
          data-tool-input="notes"
          rows={3}
          placeholder={t.phNotes}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </label>

      <div className="capability-actions">
        <button
          type="button"
          className="btn btn-primary"
          data-jtbd-action="generate-proposal"
          aria-disabled={!summaryReady || working ? "true" : undefined}
          aria-busy={working ? "true" : undefined}
          onClick={run}
        >
          {working ? t.proposalWorking : t.btnProposal}
        </button>
        {working ? <p className="fnote" role="status">{t.proposalWorking}</p> : null}
      </div>

      {phase === "limit" && limitKind === "anon" ? (
        <div
          className="paywall-card"
          role="alert"
          data-shipsite-paywall=""
          data-shipsite-moment="limit"
          data-shipsite-offer="signin-free"
        >
          <p className="paywall-title">{t.anonLimitTitle}</p>
          <p className="paywall-price">{fill(t.anonLimitBody, { limit: anonLimit, signinLimit })}</p>
          <button
            type="button"
            className="btn btn-primary paywall-btn"
            data-jtbd-action="sign-in"
            onClick={() => { window.location.assign("/api/auth/google/start?next=%2F"); }}
          >
            {fill(t.anonLimitAction, { signinLimit })}
          </button>
          <p className="fnote paywall-workaround">
            {t.limitWorkaround}
            {" "}
            <a className="body-link" href="/pricing/">{t.viewPricing}</a>
          </p>
        </div>
      ) : null}

      {phase === "limit" && limitKind === "quota" ? (
        <div
          className="paywall-card"
          role="alert"
          data-shipsite-paywall=""
          data-shipsite-moment="limit"
          data-shipsite-offer={upgrade?.tier ?? "pro"}
        >
          <p className="paywall-title">{t.quotaTitle}</p>
          <p className="paywall-price">{fill(t.quotaBody, { used: limitBody.allowance?.used ?? 30, limit: limitBody.allowance?.limit ?? 30 })}</p>
          {upgrade ? <p className="paywall-upgrade">{fill(t.upgradeLine, { name: upgrade.name ?? "专业版", price: `US$${upgrade.price_usd ?? 11.05}`, limit: upgrade.limit ?? 100 })}</p> : null}
          {upgrade?.tier === "pro" ? <p className="fnote">{t.offerTerms}</p> : null}
          <a className="btn btn-primary paywall-btn" href="/pricing/">{t.viewPricing}</a>
          <p className="fnote paywall-workaround">{t.quotaWorkaround}</p>
        </div>
      ) : null}

      {phase === "limit" && limitKind === "cap" ? (
        <div
          className="paywall-card"
          role="alert"
          data-shipsite-paywall=""
          data-shipsite-moment="limit"
          data-shipsite-offer={upgrade?.tier ?? "pro"}
        >
          <p className="paywall-title">{t.capTitle}</p>
          <p className="paywall-price">{t.capBody}</p>
          {upgrade ? <p className="paywall-upgrade">{fill(t.upgradeLine, { name: upgrade.name ?? "专业版", price: `US$${upgrade.price_usd ?? 11.05}`, limit: upgrade.limit ?? 100 })}</p> : null}
          <a className="btn btn-primary paywall-btn" href="/pricing/">{t.viewPricing}</a>
          <p className="fnote paywall-workaround">{t.quotaWorkaround}</p>
        </div>
      ) : null}

      {phase === "blocked" ? (
        <div className="proposal-blocked" role="status">
          <p><strong>{t.proposalNotConnected}</strong> — {t.proposalNotConnectedBody}</p>
          <div className="check-actions">
            <button type="button" className="btn btn-primary" onClick={run}>{t.btnRetry}</button>
            <button type="button" className="btn btn-secondary" onClick={copySummary}>{copied ? t.copied : t.docBlockedSecond}</button>
          </div>
        </div>
      ) : null}

      {phase === "error" ? (
        <p className="field-error" role="alert">
          {quotaBroken ? t.quotaUnavailable : t.proposalFail}
          <button type="button" className="btn btn-secondary btn-inline" onClick={run}>{t.btnRetry}</button>
        </p>
      ) : null}

      {phase === "done" && doc ? (
        <div className="doc" data-tool-output="doc" data-state="answered" aria-live="polite">
          <p className="proposal-done" role="status">{t.proposalDone}</p>
          {doc.split("\n").map((line, i) => {
            const l = line.trim();
            if (!l) return null;
            if (l.startsWith("## ")) return <h3 key={i} className="doc-h"><Mdx text={l.slice(3)} /></h3>;
            if (l.startsWith("### ")) return <h4 key={i} className="doc-sub"><Mdx text={l.slice(4)} /></h4>;
            return <p key={i}><Mdx text={l} /></p>;
          })}
          {allowance ? (
            <p className="fnote allowance-line" data-tool-quota={allowance.remaining}>
              {fill(allowance.period === "day" ? t.allowanceToday : t.allowanceMonth, allowance)}
              {allowance.pack ? fill(t.allowancePack, { pack: allowance.pack }) : ""}
              {allowance.plan === "anonymous" ? ` ${t.allowanceAnonHint}` : ""}
            </p>
          ) : null}
          <div className="check-actions">
            <button type="button" className="btn btn-secondary" onClick={copyDoc}>{copied ? t.proposalCopied : t.proposalCopy}</button>
            <button type="button" className="btn btn-secondary" onClick={downloadDoc}>{t.proposalExport}</button>
          </div>
        </div>
      ) : null}

      <p className="fnote proposal-foot">{t.quotaFoot} {t.privacyDoc}</p>
    </div>
  );
}
