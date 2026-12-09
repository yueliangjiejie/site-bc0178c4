"use client";

// The professional deliverable: turns the visitor's own bill into a written
// brief. Two things it never does: it never invents a document when the text
// model is not connected, and it never drops the money the visitor already
// measured — the 预算区间与来源 band is built from the bill's own numbers, so a
// brief that quotes US$5,604 in one paragraph carries it in the budget too.
//
// The server's answer is never trusted as a shape — every field is read
// defensively and anything unusable is dropped — because a bad payload must
// degrade into one honest line here, never into an unmounted page.

import { Component, useEffect, useMemo, useState, type ReactNode } from "react";

import {
  OBSERVED_AT,
  SAMPLE_INPUT,
  computeBuildCost,
  resultSummary,
  usd,
} from "../../lib/tools/cost-model";
import { t, type UiStrings } from "../../lib/ui-strings";
import { InlineText } from "../site/ContentBlocks";

type Section = { title: string; body: string; items: string[] };

type Lanes = {
  saas: { first: number; three: number };
  self: { first: number; three: number };
};

type Source = { label: string; url: string; observedAt: string };

type BillInfo = {
  summary: string;
  lanes: Lanes | null;
  difference: number;
  cheaper: "saas" | "self";
  sources: Source[];
};

type Outcome =
  | { kind: "idle" }
  | { kind: "working" }
  | { kind: "done"; sections: Section[]; engine: string; at: string }
  | { kind: "gate" }
  | { kind: "error"; key: string };

const MIN_SUMMARY = 12;
const MONEY = /US\$[\d,]+(?:\.\d+)?/g;

// The free-first launch sells nothing yet: no plan can be bought, so no
// visitor holds the professional entitlement this tool is part of. The gate is
// switched by the platform when payments go live, never by this file.
const PROFESSIONAL_ENTITLED = false;

// The price table behind every amount in the bill. A summary typed by hand
// carries no machine numbers, so the band cites these the same way the bill does.
const SOURCE_LINKS: Source[] = [
  { label: "Shopify 定价页", url: "https://www.shopify.com/pricing", observedAt: OBSERVED_AT },
  {
    label: "Stripe 费率页",
    url: "https://stripe.com/pricing",
    observedAt: OBSERVED_AT,
  },
  {
    label: "Ueeshop 独立站建站费用说明",
    url: "https://www.ueeshop.com/price.html",
    observedAt: OBSERVED_AT,
  },
  {
    label: "Cloudflare Pages 免费额度与限制",
    url: "https://developers.cloudflare.com/pages/platform/limits/",
    observedAt: OBSERVED_AT,
  },
  {
    label: "WordPress.org 主题目录",
    url: "https://wordpress.org/themes/",
    observedAt: OBSERVED_AT,
  },
];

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

function normalizeSources(raw: unknown): Source[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const sources: Source[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const record = entry as Record<string, unknown>;
    const url = str(record.url).trim();
    if (!url || seen.has(url)) continue;
    seen.add(url);
    sources.push({
      label: str(record.label).trim() || url,
      url,
      observedAt: str(record.observedAt).trim() || OBSERVED_AT,
    });
  }
  return sources;
}

function normalizeLanes(raw: unknown): Lanes | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const lane = (key: "saas" | "self") => {
    const value = record[key];
    if (!value || typeof value !== "object") return null;
    const pair = value as Record<string, unknown>;
    const first = Number(pair.first);
    const three = Number(pair.three);
    if (!Number.isFinite(first) || !Number.isFinite(three)) return null;
    return { first, three };
  };
  const saas = lane("saas");
  const self = lane("self");
  if (!saas || !self) return null;
  return { saas, self };
}

/**
 * The 预算区间与来源 band. Every road the brief can come from ends here with
 * numbers in it: the bill's own lanes, or the amounts written in the summary —
 * never the "no budget yet" sentence when the visitor already wrote money.
 */
function budgetBand(
  summary: string,
  bill: BillInfo,
  strings: UiStrings,
): { body: string; items: string[] } {
  const sources = bill.sources.length ? bill.sources : SOURCE_LINKS;
  const items = sources.map(
    (source) => `${source.label}：${source.url}（${t(strings, "tool.observed")} ${source.observedAt}）`,
  );

  if (bill.lanes) {
    const saas = bill.lanes.saas;
    const self = bill.lanes.self;
    const route = bill.cheaper === "saas" ? "SaaS 平台" : "自建站";
    return {
      body: [
        `SaaS 平台首年 ${usd(saas.first)}、三年 ${usd(saas.three)}；`,
        `自建站首年 ${usd(self.first)}、三年 ${usd(self.three)}；`,
        `三年差额 ${usd(Math.abs(bill.difference))}，推荐路线 ${route}。`,
        `金额按参数表算出，每条价格的来源网址与${t(strings, "tool.observed")} ${OBSERVED_AT} 列在下面。`,
      ].join(""),
      items,
    };
  }

  const amounts = Array.from(new Set(summary.match(MONEY) ?? []));
  if (amounts.length > 0) {
    return {
      body: [
        `照你摘要里的金额写入：${amounts.join("、")}。`,
        `这些数字出自本站测算器的同一张参数表（${t(strings, "tool.observed")} ${OBSERVED_AT}），`,
        "下面是每一条价格的来源网址；服务商的书面报价与这里不同时，以对方报价单为准。",
      ].join(""),
      items,
    };
  }

  return {
    body: `${t(strings, "proposal.budget.empty")}（${t(strings, "tool.observed")} ${OBSERVED_AT}）`,
    items,
  };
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
  const [bill, setBill] = useState<BillInfo>({
    summary: "",
    lanes: null,
    difference: 0,
    cheaper: "saas",
    sources: [],
  });
  const [outcome, setOutcome] = useState<Outcome>({ kind: "idle" });
  const [copied, setCopied] = useState(false);

  // The bill above announces every run; its numbers are the brief's budget band.
  useEffect(() => {
    const onCost = (event: Event) => {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      if (!detail || typeof detail !== "object") return;
      const nextSummary = str(detail.summary).trim();
      if (!nextSummary) return;
      const difference = Number(detail.difference);
      setBill({
        summary: nextSummary,
        lanes: normalizeLanes(detail.lanes),
        difference: Number.isFinite(difference) ? difference : 0,
        cheaper: detail.cheaper === "self" ? "self" : "saas",
        sources: normalizeSources(detail.sources),
      });
    };
    window.addEventListener("bd:cost", onCost);
    return () => window.removeEventListener("bd:cost", onCost);
  }, []);

  const band = useMemo(() => budgetBand(summary, bill, strings), [summary, bill, strings]);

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
    // The plan gate comes before any request: nothing is generated, nothing is
    // counted, and the measured bill above stays exactly as it is.
    if (!PROFESSIONAL_ENTITLED) {
      setOutcome({ kind: "gate" });
      return;
    }
    setOutcome({ kind: "working" });
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch("/api/proposal", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ summary, budget: band }),
        signal: controller.signal,
      });
      const payload: unknown = await response.json().catch(() => null);
      const data = (payload && typeof payload === "object" ? payload : {}) as Record<string, unknown>;
      const sections = normalizeSections(data.sections);
      const code = str(data.error);

      if (code === "api_key_missing" || code === "not_configured" || response.status === 503) {
        setOutcome({ kind: "gate" });
        return;
      }
      if (!response.ok || sections.length === 0) {
        const key =
          code === "summary_required" || code === "summary_too_short"
            ? "proposal.error.summary"
            : "proposal.error.server";
        setOutcome({ kind: "error", key });
        return;
      }

      // The budget band is the bill's own numbers plus every URL behind them.
      // The server cannot know them, so they travel beside its sections.
      if (!sections.some((section) => section.title.includes("预算"))) {
        const budget = {
          title: t(strings, "proposal.budget.title"),
          body: band.body,
          items: band.items,
        };
        const at = sections.findIndex((section) => section.title.includes("上线步骤"));
        if (at >= 0) sections.splice(at, 0, budget);
        else sections.push(budget);
      }

      setOutcome({
        kind: "done",
        sections,
        engine: str(data.engine) || "model",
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

  // One real scene of the kind this tool serves: a seller's own numbers, settled
  // by the same parameter table the bill uses — never filler text.
  function fillExample() {
    const example = computeBuildCost(SAMPLE_INPUT);
    const next = resultSummary(example);
    setSummary(next);
    setBill({
      summary: next,
      lanes: {
        saas: { first: example.saas.first, three: example.saas.three },
        self: { first: example.self.first, three: example.self.three },
      },
      difference: example.difference,
      cheaper: example.cheaper,
      sources: SOURCE_LINKS,
    });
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

  function exportBill() {
    window.dispatchEvent(new CustomEvent("bd:export"));
  }

  const state =
    outcome.kind === "done"
      ? "success"
      : outcome.kind === "error" || outcome.kind === "gate"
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

      <div className="bd-field-fill">
        <button
          type="button"
          className="ct-example"
          data-shipsite-example="proposal"
          onClick={fillExample}
        >
          {t(strings, "proposal.example")}
        </button>
        {bill.summary && bill.summary !== summary ? (
          <button type="button" className="bd-quiet-link" onClick={fillFromBill}>
            {t(strings, "proposal.useBill")}
          </button>
        ) : null}
      </div>
      <p className="ct-credit" data-shipsite-example-credit="proposal">
        {t(strings, "proposal.example.credit")}
      </p>

      <p className="bd-tool-line">{t(strings, "proposal.notOpen")}</p>

      <div className="capability-actions bd-actions">
        <button type="button" className="bd-btn bd-btn-primary primary" data-jtbd-action="run" onClick={run}>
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

        {outcome.kind === "gate" ? (
          <div className="bd-status bd-status-error" role="status" data-status="not-connected">
            <p>
              {t(strings, "proposal.gate")}{" "}
              <a className="bd-inline-link" href="/pricing/">
                {t(strings, "proposal.seePricing")}
              </a>
            </p>
            <p>{t(strings, "proposal.notConnected")}</p>
            <p className="bd-status-note">
              {t(strings, "proposal.budget.title")}：{band.body}
            </p>
            <div className="bd-actions">
              <button type="button" className="bd-btn bd-btn-quiet" onClick={run}>
                {t(strings, "proposal.retry")}
              </button>
              <button type="button" className="bd-btn bd-btn-quiet" onClick={exportBill}>
                {t(strings, "proposal.exportTxt")}
              </button>
            </div>
          </div>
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
