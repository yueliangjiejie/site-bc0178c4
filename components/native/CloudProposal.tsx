"use client";

import { OBSERVED_AT } from "../../lib/tools/cost-model";

// The professional deliverable: turns the visitor's own bill into a written
// brief. The server's answer is never trusted as a shape — every field is
// read defensively and anything unusable is dropped — because a bad payload
// must degrade into one honest line here, never into an unmounted page.

import { Component, useEffect, useMemo, useState, type ReactNode } from "react";

import { t, type UiStrings } from "../../lib/ui-strings";
import { InlineText } from "../site/ContentBlocks";

type Section = { title: string; body: string; items: string[] };
type Outcome =
  | { kind: "idle" }
  | { kind: "working" }
  | { kind: "done"; sections: Section[]; engine: string; at: string }
  | { kind: "error"; key: string };

type BillInfo = {
  summary: string;
  budget: string;
  sources: { label: string; url: string; observedAt: string }[];
};

const MIN_SUMMARY = 12;

function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function normalizeSections(raw: unknown): Section[] {
  if (!Array.isArray(raw)) return [];
  const sections: Section[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const record = entry as Record<string, unknown>;
    const title = str(record.title).trim();
    const body = str(record.body).trim();
    const items = Array.isArray(record.items)
      ? record.items.map((item) => str(item).trim()).filter((item) => item.length > 0)
      : [];
    if (!title && !body && items.length === 0) continue;
    sections.push({ title: title || "说明", body, items });
  }
  return sections;
}

function normalizeSources(raw: unknown): BillInfo["sources"] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const sources: BillInfo["sources"] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const record = entry as Record<string, unknown>;
    const url = str(record.url).trim();
    if (!url || seen.has(url)) continue;
    seen.add(url);
    sources.push({
      label: str(record.label).trim() || url,
      url,
      observedAt: str(record.observedAt).trim(),
    });
  }
  return sources;
}

class ProposalBoundary extends Component<
  { strings: UiStrings; id?: string; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const s = this.props.strings;
    return (
      <section
        id={this.props.id}
        className="bd-tool bd-tool-proposal"
        data-capability="cloud-proposal"
        data-operation="tool-spec"
        data-state="error"
        aria-labelledby="bd-proposal-title"
      >
        <div className="bd-tool-head">
          <h2 className="bd-tool-title" id="bd-proposal-title">
            {t(s, "proposal.title")}
            <span className="bd-tag">{t(s, "proposal.tag")}</span>
          </h2>
        </div>
        <div className="bd-proposal-out" data-tool-output aria-live="polite">
          <p className="bd-status bd-status-error" role="status">
            {t(s, "proposal.crash")}
          </p>
        </div>
      </section>
    );
  }
}

/** The professional deliverable: turns the visitor's own bill into a written brief. */
export function CloudProposal({ strings, id }: { strings: UiStrings; id?: string }) {
  return (
    <ProposalBoundary strings={strings} id={id}>
      <ProposalBody strings={strings} id={id} />
    </ProposalBoundary>
  );
}

function ProposalBody({ strings, id }: { strings: UiStrings; id?: string }) {
  const [summary, setSummary] = useState("");
  const [bill, setBill] = useState<BillInfo>({ summary: "", budget: "", sources: [] });
  const [outcome, setOutcome] = useState<Outcome>({ kind: "idle" });
  const [copied, setCopied] = useState(false);

  // The bill above announces every run; its numbers are the brief's first paragraph.
  useEffect(() => {
    const onCost = (event: Event) => {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      if (!detail || typeof detail !== "object") return;
      const nextSummary = str(detail.summary).trim();
      if (!nextSummary) return;
      setBill({
        summary: nextSummary,
        budget: str(detail.budget).trim(),
        sources: normalizeSources(detail.sources),
      });
    };
    window.addEventListener("bd:cost", onCost);
    return () => window.removeEventListener("bd:cost", onCost);
  }, []);

  const markdown = useMemo(() => {
    if (outcome.kind !== "done") return "";
    const blocks = outcome.sections.map((section) => {
      const items = section.items.length
        ? `\n${section.items.map((item) => `- ${item}`).join("\n")}`
        : "";
      return `## ${section.title}\n\n${section.body}${items}`;
    });
    return `# 独立站建站需求书\n\n用 独立站网页开发 生成 · ${outcome.at}\n\n${blocks.join("\n\n")}\n`;
  }, [outcome]);

  async function run() {
    if (summary.trim().length < MIN_SUMMARY) {
      setOutcome({ kind: "error", key: "proposal.error.summary" });
      return;
    }
    setOutcome({ kind: "working" });
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch("/api/proposal", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ summary }),
        signal: controller.signal,
      });
      const payload: unknown = await response.json().catch(() => null);
      const data = (payload && typeof payload === "object" ? payload : {}) as Record<string, unknown>;
      const sections = normalizeSections(data.sections);

      if (!response.ok || sections.length === 0) {
        const code = str(data.error);
        const key =
          code === "summary_required"
            ? "proposal.error.summary"
            : code === "api_key_missing" || code === "not_configured"
              ? "proposal.error.key"
              : "proposal.error.server";
        setOutcome({ kind: "error", key });
        return;
      }

      // The budget band is the bill's own numbers plus every URL behind them.
      // The server cannot know them, so they travel beside its sections; with no
      // bill yet the band still names the price table and its read date.
      if (!sections.some((section) => section.title.includes("预算"))) {
        const budget = {
          title: t(strings, "proposal.budget.title"),
          body:
            bill.budget ||
            `${t(strings, "proposal.budget.empty")}（取数日期 ${OBSERVED_AT}）`,
          items: bill.sources.map(
            (source) => `${source.label}：${source.url}（取数日期 ${source.observedAt}）`,
          ),
        };
        const at = sections.findIndex((section) => section.title.includes("上线步骤"));
        if (at >= 0) sections.splice(at, 0, budget);
        else sections.push(budget);
      }

      setOutcome({
        kind: "done",
        sections,
        engine: str(data.engine) || "rules",
        at: str(data.at) || new Date().toISOString().slice(0, 10),
      });
    } catch {
      setOutcome({ kind: "error", key: "proposal.error.network" });
    } finally {
      window.clearTimeout(timer);
    }
  }

  function fillFromBill() {
    setSummary(bill.summary);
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
    link.download = "用 独立站网页开发 生成-需求书.md";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  const state =
    outcome.kind === "done"
      ? "success"
      : outcome.kind === "error"
        ? "error"
        : outcome.kind === "working"
          ? "working"
          : "idle";

  return (
    <section
      id={id}
      className="bd-tool bd-tool-proposal"
      data-capability="cloud-proposal"
      data-operation="tool-spec"
      data-state={state}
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

      {bill.summary && bill.summary !== summary ? (
        <p className="bd-field-fill">
          <button type="button" className="bd-quiet-link" onClick={fillFromBill}>
            {t(strings, "proposal.useBill")}
          </button>
        </p>
      ) : null}

      <p className="bd-tool-line">{t(strings, "proposal.notOpen")}</p>

      <div className="capability-actions bd-actions">
        <button
          type="button"
          className="bd-btn bd-btn-primary primary"
          data-jtbd-action="run"
          onClick={run}
        >
          {t(strings, "proposal.run")}
        </button>
      </div>

      <div
        className="bd-proposal-out"
        data-tool-output={outcome.kind === "idle" ? undefined : ""}
        aria-live="polite"
      >
        {outcome.kind === "working" ? (
          <p className="bd-status" role="status">
            {t(strings, "proposal.working")}
          </p>
        ) : null}
        {outcome.kind === "error" ? (
          <div className="bd-status bd-status-error" role="status">
            <p>{t(strings, outcome.key)}</p>
            <button type="button" className="bd-btn bd-btn-quiet" onClick={run}>
              {t(strings, "proposal.retry")}
            </button>
          </div>
        ) : null}
        {outcome.kind === "done" ? (
          <article className="bd-brief" data-state="done">
            <header className="bd-brief-head">
              <h3 className="bd-brief-title">{t(strings, "proposal.resultTitle")}</h3>
              <span className="bd-brief-at">
                {t(strings, "proposal.engineRules")} · {outcome.at}
              </span>
            </header>
            {outcome.sections.map((section, index) => (
              <div className="bd-brief-block" key={`${index}-${section.title}`}>
                <h4 className="bd-brief-h">{section.title}</h4>
                {section.body ? (
                  <p className="bd-brief-body">
                    <InlineText text={section.body} />
                  </p>
                ) : null}
                {section.items.length ? (
                  <ul className="bd-brief-list">
                    {section.items.map((item, i) => (
                      <li key={`${i}-${item.slice(0, 24)}`}>{item}</li>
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
