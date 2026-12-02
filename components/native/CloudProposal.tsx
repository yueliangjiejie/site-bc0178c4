"use client";

import { useEffect, useMemo, useState } from "react";

import { t, type UiStrings } from "../../lib/ui-strings";
import { InlineText } from "../site/ContentBlocks";

type Section = { title: string; body: string; items?: string[] };
type Outcome =
  | { kind: "idle" }
  | { kind: "working" }
  | { kind: "done"; sections: Section[]; engine: string; at: string }
  | { kind: "error"; key: string };


/** The professional deliverable: turns the visitor's own bill into a written brief. */
export function CloudProposal({ strings, id }: { strings: UiStrings; id?: string }) {
  const [summary, setSummary] = useState("");
  const [billSummary, setBillSummary] = useState("");
  const [outcome, setOutcome] = useState<Outcome>({ kind: "idle" });
  const [copied, setCopied] = useState(false);

  // The bill above announces every run; its numbers are the brief's first paragraph.
  useEffect(() => {
    const onCost = (event: Event) => {
      const detail = (event as CustomEvent<{ summary?: string }>).detail;
      if (detail && typeof detail.summary === "string" && detail.summary.trim()) {
        setBillSummary(detail.summary.trim());
      }
    };
    window.addEventListener("bd:cost", onCost);
    return () => window.removeEventListener("bd:cost", onCost);
  }, []);

  const markdown = useMemo(() => {
    if (outcome.kind !== "done") return "";
    const blocks = outcome.sections.map((section) => {
      const items = section.items?.length
        ? `\n${section.items.map((item) => `- ${item}`).join("\n")}`
        : "";
      return `## ${section.title}\n\n${section.body}${items}`;
    });
    return `# 独立站建站需求书\n\n生成于 ${outcome.at}\n\n${blocks.join("\n\n")}\n`;
  }, [outcome]);

  async function run() {
    if (summary.trim().length < 12) {
      setOutcome({ kind: "error", key: "proposal.error.summary" });
      return;
    }
    setOutcome({ kind: "working" });
    try {
      const response = await fetch("/api/proposal", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ summary }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        sections?: Section[];
        engine?: string;
        at?: string;
        error?: string;
      };
      if (!response.ok || !data.sections?.length) {
        const key =
          data.error === "summary_required" ? "proposal.error.summary" : "proposal.error.server";
        setOutcome({ kind: "error", key });
        return;
      }
      setOutcome({
        kind: "done",
        sections: data.sections,
        engine: data.engine ?? "rules",
        at: data.at ?? new Date().toISOString().slice(0, 10),
      });
    } catch {
      setOutcome({ kind: "error", key: "proposal.error.network" });
    }
  }

  function fillFromBill() {
    setSummary(billSummary);
    setOutcome({ kind: "idle" });
  }

  async function copy() {
    if (!markdown) return;
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      setCopied(false);
    }
  }

  function download() {
    if (!markdown) return;
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "requirements-brief.md";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  return (
    <section
      id={id}
      className="bd-tool bd-tool-proposal"
      data-capability="cloud-proposal"
      data-operation="tool-spec"
      aria-labelledby="bd-proposal-title"
    >
      <div className="bd-tool-head">
        <h2 className="bd-tool-title" id="bd-proposal-title">
          {t(strings, "proposal.title")}
          <span className="bd-tag">{t(strings, "proposal.tag")}</span>
        </h2>
        <p className="bd-tool-note">{t(strings, "proposal.note")}</p>
      </div>

      <label className="bd-field bd-field-wide" htmlFor="bd-proposal-summary">
        <span className="bd-label">{t(strings, "proposal.field.summary")}</span>
        <textarea
          id="bd-proposal-summary"
          name="summary"
          className="bd-input bd-textarea"
          data-tool-input="summary"
          rows={3}
          placeholder={t(strings, "proposal.ph.summary")}
          value={summary}
          onChange={(event) => setSummary(event.target.value)}
        />
      </label>

      {billSummary && billSummary !== summary ? (
        <p className="bd-field-fill">
          <button type="button" className="bd-quiet-link" onClick={fillFromBill}>
            {t(strings, "proposal.useBill")}
          </button>
        </p>
      ) : null}

      <p className="bd-tool-line">{t(strings, "proposal.notOpen")}</p>

      <div className="capability-actions bd-actions">
        <button type="button" className="bd-btn bd-btn-primary primary" data-jtbd-action="run" onClick={run}>
          {t(strings, "proposal.run")}
        </button>
      </div>

      <div className="bd-proposal-out" data-tool-output aria-live="polite">
        {outcome.kind === "working" ? (
          <p className="bd-status" role="status">
            {t(strings, "proposal.working")}
          </p>
        ) : null}
        {outcome.kind === "error" ? (
          <p className="bd-status bd-status-error" role="status">
            {t(strings, outcome.key)}
          </p>
        ) : null}
        {outcome.kind === "done" ? (
          <article className="bd-brief" data-state="done">
            <header className="bd-brief-head">
              <h3 className="bd-brief-title">{t(strings, "proposal.resultTitle")}</h3>
              <span className="bd-brief-at">
                {t(strings, "proposal.engineRules")} · {outcome.at}
              </span>
            </header>
            {outcome.sections.map((section) => (
              <div className="bd-brief-block" key={section.title}>
                <h4 className="bd-brief-h">{section.title}</h4>
                <p className="bd-brief-body">
                  <InlineText text={section.body} />
                </p>
                {section.items?.length ? (
                  <ul className="bd-brief-list">
                    {section.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ))}
            <div className="bd-brief-actions">
              <button type="button" className="bd-btn bd-btn-quiet" onClick={copy}>
                {t(strings, copied ? "proposal.copied" : "proposal.copy")}
              </button>
              <button type="button" className="bd-btn bd-btn-quiet" onClick={download}>
                {t(strings, "proposal.download")}
              </button>
            </div>
          </article>
        ) : null}
      </div>
    </section>
  );
}
