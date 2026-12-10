"use client";

import { useState } from "react";
import type { UiStrings } from "@/lib/ui-strings";

// 云端 AI 需求书（cloud-proposal，服务端执行）。
// 免费访客点「生成需求书」→ 付费卡（专业版 US$19/月，首月 US$9，链到价格页）；
// 密钥未接通（api_key_missing）→ 暂未接通 + 重试/先导出测算，绝不输出模板假文档；
// 专业版已付费 → POST /api/proposal，展示真实生成的需求书并可复制/下载。

export type CloudProposalProps = {
  strings: UiStrings;
  /** 当前测算摘要（BuildCostTool 的 onResult 给出）；为空时按钮不可用。 */
  summary: string | null;
  summaryReady: boolean;
};

type Phase = "idle" | "paywall" | "working" | "done" | "not-connected" | "quota" | "error";

export default function CloudProposal({ strings: t, summary, summaryReady }: CloudProposalProps) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [notes, setNotes] = useState("");
  const [doc, setDoc] = useState("");
  const [notReady, setNotReady] = useState(false);

  async function generate() {
    if (!summaryReady || !summary) {
      setNotReady(true);
      return;
    }
    if (phase === "done") {
      // 重新生成时回到工作态
      setPhase("working");
    } else {
      setPhase("working");
    }
    setNotReady(false);
    try {
      const res = await fetch("/api/proposal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ summary, notes }),
      });
      const data = (await res.json()) as { ok?: boolean; document?: string; error?: string };
      if (res.status === 402 && data.error === "plan_required") {
        setPhase("paywall");
        return;
      }
      if (res.status === 503 && data.error === "api_key_missing") {
        setPhase("not-connected");
        return;
      }
      if (res.status === 429 && data.error === "quota_exceeded") {
        setPhase("quota");
        return;
      }
      if (data.ok && data.document) {
        setDoc(data.document);
        setPhase("done");
        return;
      }
      setPhase("error");
    } catch {
      setPhase("error");
    }
  }

  function download() {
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
      {phase !== "paywall" && phase !== "not-connected" ? (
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

      {phase === "paywall" ? (
        <div className="paywall-card" data-shipsite-paywall="result" data-shipsite-cta="proposal-paywall">
          <h3>{t.proposalPaywallTitle}</h3>
          <p>{t.proposalPaywallBody}</p>
          <p className="paywall-price">{t.proposalPaywallPrice}</p>
          <a href="/pricing/" className="btn btn-primary paywall-go">{t.viewPricing}</a>
        </div>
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

      {phase === "quota" ? (
        <div className="not-connected" role="status">
          <p><strong>{t.proposalQuotaOut}</strong> {t.proposalPaywallBody}</p>
          <div className="proposal-actions">
            <a href="/pricing/" className="btn btn-secondary">{t.viewPricing}</a>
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
        <div className="proposal-result">
          <h3>{t.proposalDone}</h3>
          <pre className="proposal-doc">{doc}</pre>
          <div className="proposal-actions">
            <button type="button" className="btn btn-secondary" onClick={download}>{t.proposalExport}</button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                navigator.clipboard.writeText(doc).catch(() => {});
              }}
            >
              {t.proposalCopy}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
