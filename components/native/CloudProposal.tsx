"use client";

// 云端需求书（tool cloud-proposal）。免费档 0 份/月（合同 mon-accept-2）：点
// 「生成需求书」停下 → 本站自制的限制卡写明免费 0 份、专业版 20 份/月、
// 「专业版 US$19/月，新客户首月 US$9」，按钮链到价格页。本站上线期免费先行：
// 页面上没有任何结账入口，付费说明只指向价格页，所以这里不用标准 Paywall 卡
// （那些卡的按钮按契约必须直达 /api/pay/checkout 结账）。模型密钥未接通 →
// 只显示「暂未接通」并给出重试/先导出测算两条路，绝不输出模板假文档。真正的
// 需求书由运营者配置的文本模型按摘要生成，接口返回 {sections} 五节，可复制、
// 可下载。

import { useRef, useState } from "react";
import type { UiStrings } from "@/lib/ui-strings";
import { trackTaskStart, trackTaskComplete, trackTaskError, trackExport } from "@/lib/site-events";

type Section = { title: string; body: string };
type ProposalResponse = { ok?: boolean; sections?: Section[]; error?: string };

type Phase = "idle" | "paywall" | "working" | "done" | "not-connected" | "quota" | "error";

export type CloudProposalProps = {
  strings: UiStrings;
  /** 当前测算摘要（BuildCostTool 的 onResult 给出）；为空时按钮不可用。 */
  summary: string | null;
  summaryReady: boolean;
};

export default function CloudProposal({ strings: t, summary, summaryReady }: CloudProposalProps) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [notes, setNotes] = useState("");
  const [sections, setSections] = useState<Section[]>([]);
  const [copied, setCopied] = useState(false);
  const [notReady, setNotReady] = useState(false);
  const resultRef = useRef<HTMLDivElement | null>(null);

  const doc = sections.length ? sections.map((s) => `${s.title}\n${s.body}`).join("\n\n") : "";

  async function generate() {
    if (!summaryReady || !summary) {
      setNotReady(true);
      return;
    }
    setPhase("working");
    setNotReady(false);
    trackTaskStart(phase === "done");
    try {
      const res = await fetch("/api/proposal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ summary, notes }),
      });
      const data = (await res.json()) as ProposalResponse;
      if (res.status === 402 && data.error === "plan_required") {
        trackTaskError("plan_required");
        setPhase("paywall");
        return;
      }
      if (res.status === 503 && data.error === "api_key_missing") {
        trackTaskError("llm_not_connected");
        setPhase("not-connected");
        return;
      }
      if (res.status === 429 && data.error === "quota_exceeded") {
        trackTaskError("quota_exceeded");
        setPhase("quota");
        return;
      }
      if (data.ok && data.sections?.length) {
        setSections(data.sections);
        setPhase("done");
        trackTaskComplete();
        requestAnimationFrame(() => {
          resultRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        });
        return;
      }
      trackTaskError("generate_failed");
      setPhase("error");
    } catch {
      trackTaskError("network");
      setPhase("error");
    }
  }

  function download() {
    trackExport("txt");
    const blob = new Blob([`${t.exportTitle}\n\n${doc}`], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "需求书.txt";
    a.click();
    URL.revokeObjectURL(url);
  }

  const buttonLabel = phase === "working" ? t.proposalWorking : t.btnProposal;

  return (
    <div className="proposal" data-tool-output={phase === "done" ? "proposal" : undefined}>
      <p className="proposal-note">{t.proposalNote}</p>
      {phase !== "paywall" && phase !== "quota" ? (
        <>
          <label htmlFor="proposal-notes">{t.fNotes}</label>
          <input
            id="proposal-notes"
            className="field"
            type="text"
            value={notes}
            placeholder={t.phNotes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <button
            type="button"
            className="btn btn-primary proposal-go"
            onClick={generate}
            aria-disabled={summaryReady && phase !== "working" ? undefined : "true"}
            aria-busy={phase === "working" || undefined}
          >
            {summaryReady ? buttonLabel : t.btnNotReady}
          </button>
          {notReady ? (
            <p className="field-hint" role="status">{t.btnNotReady}</p>
          ) : null}
        </>
      ) : null}

      {phase === "paywall" || phase === "quota" ? (
        <aside
          className="paywall-card"
          aria-label={phase === "quota" ? t.proposalQuotaOut : t.proposalPaywallTitle}
          data-shipsite-paywall=""
          data-shipsite-moment="limit"
          data-shipsite-offer="intro_first_period"
        >
          <h3 className="paywall-title">{phase === "quota" ? t.proposalQuotaOut : t.proposalPaywallTitle}</h3>
          <dl className="paywall-compare">
            <div className="paywall-row">
              <dt>{t.limitFreeLabel}</dt>
              <dd>{`0 ${t.unitProposals}`}</dd>
            </div>
            <div className="paywall-row">
              <dt>{t.limitPaidLabel}</dt>
              <dd>{`20 ${t.unitProposals}`}</dd>
            </div>
          </dl>
          <p className="paywall-price">{t.proposalPaywallPrice}</p>
          <a
            href="/pricing/"
            className="btn btn-secondary btn-block paywall-go"
            data-shipsite-cta=""
            data-shipsite-moment="limit"
            data-shipsite-offer="intro_first_period"
          >
            {t.offerButton}
          </a>
          <p className="fnote">{t.offerTerms}</p>
          <p className="fnote">{t.proposalWorkaround}</p>
        </aside>
      ) : null}

      {phase === "not-connected" ? (
        <div className="not-connected" role="status">
          <p><strong>{t.proposalNotConnected}</strong> {t.proposalNotConnectedBody}</p>
          <div className="proposal-actions">
            <button type="button" className="btn btn-secondary" onClick={generate}>{t.btnRetry}</button>
            <a href="#result" className="proposal-quiet-link">{t.proposalExport}</a>
          </div>
        </div>
      ) : null}

      {phase === "working" ? (
        <p className="working-line" role="status" aria-live="polite">{t.proposalWorking}</p>
      ) : null}

      {phase === "error" ? (
        <p className="field-error" role="alert">{t.proposalFail}</p>
      ) : null}

      {phase === "done" ? (
        <div className="proposal-result" ref={resultRef}>
          <h3>{t.proposalDone}</h3>
          <pre className="proposal-doc">{doc}</pre>
          <div className="proposal-actions">
            <button type="button" className="btn btn-secondary" onClick={download}>{t.proposalExport}</button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                navigator.clipboard
                  .writeText(`${t.exportTitle}\n\n${doc}`)
                  .then(() => setCopied(true))
                  .catch(() => setCopied(false));
              }}
            >
              {copied ? t.proposalCopied : t.proposalCopy}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
