"use client";

// The home tool: two lanes of one bill. It reads the visitor's five numbers,
// settles both routes year by year, and stamps every row with its source and
// the date that source was read. The whole loop — inputs, run, bill, export
// and the launch checklist — is built to sit inside one 1440x900 screen: the
// checklist folds away, the bill rows are one line each, and the export row
// lives in the bill's head.
//
// A plain bill, not a form of its own: once it is on the page it follows the
// numbers, so any control the visitor touches leaves a result beside it.

import { useEffect, useMemo, useState } from "react";

import {
  BUSINESS_TYPES,
  MARKETS,
  SAMPLE_INPUT,
  computeBuildCost,
  resultSummary,
  usd,
  type CostInput,
  type CostResult,
} from "../../lib/tools/cost-model";
import { t, type UiStrings } from "../../lib/ui-strings";

const FILE_NAME = "用 独立站网页开发 生成-建站成本账单.txt";
const STORE_KEY = "bd-cost-checklist";

type FieldKey = "business" | "market" | "aov" | "skus" | "orders";
type Values = Record<FieldKey, string>;

const START: Values = {
  business: "3C数码",
  market: "北美",
  aov: "40",
  skus: "6",
  orders: "300",
};

// The five steps a seller works through after the bill. They live folded in
// the tool so the loop still fits one screen; the counter stays visible.
const STEPS = [
  {
    id: "domain",
    text: "定域名与主机：先把域名定下来；走 SaaS 路线不用买主机，走自建路线按账单里的主机行开一台。",
  },
  {
    id: "accounts",
    text: "选路线并按明细开账号：照账单里每一项去开平台或主机、主题账号，先按月付，不要一次付三年。",
  },
  {
    id: "payments",
    text: "配卡费率与收款：拿收单行报价核对每单费率，把结算周期、退款规则写进条款页。",
  },
  {
    id: "catalog",
    text: "上首屏与商品：先上首页首屏和 listings 里的商品页，再补分类页与政策页。",
  },
  {
    id: "leads",
    text: "接询盘与追踪：接上询盘表单和访问统计，自己发一封测试信，确认能收到每一封询盘。",
  },
];

function toInput(values: Values): CostInput {
  return {
    business: values.business,
    market: values.market,
    aov: Number(values.aov),
    skus: Number(values.skus),
    orders: Number(values.orders),
  };
}

function budgetText(result: CostResult): string {
  const cheaper = result.cheaper === "saas" ? "SaaS 平台" : "自建站";
  return [
    `SaaS 平台首年 ${usd(result.saas.first)}、三年 ${usd(result.saas.three)}；`,
    `自建站首年 ${usd(result.self.first)}、三年 ${usd(result.self.three)}；`,
    `三年差额 ${usd(Math.abs(result.difference))}，推荐路线 ${cheaper}。`,
    `每单卡费 ${usd(result.perOrder)}，占营业额 ${result.ratio}%。`,
  ].join("");
}

function billText(result: CostResult, checked: Record<string, boolean>): string {
  const lanes = [result.saas, result.self];
  const rows: string[] = [];
  rows.push("用 独立站网页开发 生成 · 建站成本账单");
  rows.push(
    `业务类型 ${result.input.business}；目标市场 ${result.input.market}；客单价 ${usd(result.input.aov)}；SKU ${result.input.skus}；预计月订单 ${result.input.orders}。`,
  );
  rows.push("");
  for (const lane of lanes) {
    rows.push(`【${lane.title}】首年总成本 ${usd(lane.first)}；三年总成本 ${usd(lane.three)}`);
    for (const line of lane.lines) {
      rows.push(
        `- ${line.label}：${usd(line.amount)}（${line.detail}；${line.cadence === "once" ? "仅首年" : "每年"}） 来源：${line.source.url}（取数日期 ${line.source.observedAt}）`,
      );
    }
    rows.push("");
  }
  rows.push(
    `三年差额 ${usd(Math.abs(result.difference))}，推荐路线 ${result.cheaper === "saas" ? "SaaS 平台" : "自建站"}。`,
  );
  rows.push("一次性行只计首年，经常性行乘三年，所以三年总额不等于首年乘三。");
  rows.push(`外币按 US$1 = ¥7.10 折算；取数日期 2026-11-30。`);
  rows.push("");
  rows.push("上线步骤清单：");
  for (const step of STEPS) {
    rows.push(`[${checked[step.id] ? "x" : " "}] ${step.text}`);
  }
  return `${rows.join("\n")}\n`;
}

export function BuildCostTool({ strings }: { strings: UiStrings }) {
  const [values, setValues] = useState<Values>(START);
  const [result, setResult] = useState<CostResult | null>(null);
  const [error, setError] = useState("");
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);
  const [fileUrl, setFileUrl] = useState("");

  // The checklist lives on the visitor's own device, so a refresh keeps it.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORE_KEY);
      const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
      if (parsed && typeof parsed === "object") {
        const next: Record<string, boolean> = {};
        for (const step of STEPS) next[step.id] = parsed[step.id] === true;
        setChecked(next);
      }
    } catch {
      /* a browser without storage still gets an unticked checklist */
    }
  }, []);

  const text = useMemo(() => (result ? billText(result, checked) : ""), [result, checked]);

  // A real href with real bytes behind it: the browser downloads the file the
  // visitor sees named, and a right-click gives the same bytes.
  useEffect(() => {
    if (!text) {
      setFileUrl("");
      return;
    }
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    setFileUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [text]);

  function settle(input: CostInput) {
    const next = computeBuildCost(input);
    setResult(next);
    setError("");
    setCopied(false);
    if (typeof window === "undefined") return;
    const sources: { label: string; url: string; observedAt: string }[] = [];
    const seen = new Set<string>();
    for (const lane of [next.saas, next.self]) {
      for (const line of lane.lines) {
        if (seen.has(line.source.url)) continue;
        seen.add(line.source.url);
        sources.push({
          label: line.source.label,
          url: line.source.url,
          observedAt: line.source.observedAt,
        });
      }
    }
    // The proposal card below listens for this: it writes the same numbers into
    // its 预算区间与来源 band, so a generated brief can never lose the money.
    window.dispatchEvent(
      new CustomEvent("bd:cost", {
        detail: {
          summary: resultSummary(next),
          budget: budgetText(next),
          lanes: {
            saas: { first: next.saas.first, three: next.saas.three },
            self: { first: next.self.first, three: next.self.three },
          },
          difference: next.difference,
          cheaper: next.cheaper,
          perOrder: next.perOrder,
          monthlyCard: next.monthlyCard,
          annualCard: next.annualCard,
          sources,
          checked,
        },
      }),
    );
  }

  function set(key: FieldKey) {
    return (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      const next: Values = { ...values, [key]: event.target.value };
      setValues(next);
      setError("");
      // Once the bill is on the page it follows the numbers: the visitor never
      // has to hunt for the run button again to see what a change costs.
      if (result) settle(toInput(next));
    };
  }

  function validate(input: CostInput): string {
    if (!Number.isFinite(input.aov) || input.aov <= 0) return t(strings, "build.error.aov");
    if (!Number.isFinite(input.skus) || input.skus < 0) return t(strings, "build.error.skus");
    if (!Number.isFinite(input.orders) || input.orders <= 0) return t(strings, "build.error.orders");
    return "";
  }

  function run(event?: React.FormEvent) {
    event?.preventDefault();
    const input = toInput(values);
    const problem = validate(input);
    if (problem) {
      setError(problem);
      setResult(null);
      return;
    }
    settle(input);
  }

  // One real scene of the kind this tool serves: the numbers are the same
  // parameter table the bill settles, not an invented demo.
  function applyExample() {
    const next: Values = {
      business: SAMPLE_INPUT.business,
      market: SAMPLE_INPUT.market,
      aov: String(SAMPLE_INPUT.aov),
      skus: String(SAMPLE_INPUT.skus),
      orders: String(SAMPLE_INPUT.orders),
    };
    setValues(next);
    settle(toInput(next));
  }

  function toggle(stepId: string) {
    setChecked((prev) => {
      const next = { ...prev, [stepId]: !prev[stepId] };
      try {
        window.localStorage.setItem(STORE_KEY, JSON.stringify(next));
      } catch {
        /* ignore: the tick still works for this visit */
      }
      return next;
    });
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      setCopied(false);
    }
  }

  const done = STEPS.filter((step) => checked[step.id]).length;
  const cheaper = result ? (result.cheaper === "saas" ? result.saas.title : result.self.title) : "";

  return (
    <section
      id="cost-tool"
      className="bd-tool ct-tool"
      data-tool="build-cost-calculator"
      data-capability="build-cost-calculator"
      data-operation="tool-spec"
      data-state={error ? "error" : result ? "success" : "idle"}
      aria-labelledby="bd-tool-title"
    >
      <div className="bd-tool-head">
        <h2 className="bd-tool-title" id="bd-tool-title">
          {t(strings, "build.title")}
        </h2>
        <p className="bd-tool-note">{t(strings, "build.note")}</p>
      </div>

      <form className="ct-form" onSubmit={run}>
        <label className="bd-field">
          <span className="bd-label">{t(strings, "build.field.business")}</span>
          <select
            className="bd-input"
            data-tool-input="business"
            value={values.business}
            onChange={set("business")}
          >
            {BUSINESS_TYPES.map((item) => (
              <option value={item} key={item}>
                {item}
              </option>
            ))}
          </select>
        </label>

        <label className="bd-field">
          <span className="bd-label">{t(strings, "build.field.market")}</span>
          <select
            className="bd-input"
            data-tool-input="market"
            value={values.market}
            onChange={set("market")}
          >
            {MARKETS.map((item) => (
              <option value={item} key={item}>
                {item}
              </option>
            ))}
          </select>
        </label>

        <label className="bd-field">
          <span className="bd-label">{t(strings, "build.field.aov")}</span>
          <input
            className="bd-input"
            data-tool-input="aov"
            inputMode="decimal"
            autoComplete="off"
            value={values.aov}
            placeholder={t(strings, "build.ph.aov")}
            onChange={set("aov")}
          />
        </label>

        <label className="bd-field">
          <span className="bd-label">{t(strings, "build.field.skus")}</span>
          <input
            className="bd-input"
            data-tool-input="skus"
            inputMode="numeric"
            autoComplete="off"
            value={values.skus}
            placeholder={t(strings, "build.ph.skus")}
            onChange={set("skus")}
          />
        </label>

        <label className="bd-field">
          <span className="bd-label">{t(strings, "build.field.orders")}</span>
          <input
            className="bd-input"
            data-tool-input="orders"
            inputMode="numeric"
            autoComplete="off"
            value={values.orders}
            placeholder={t(strings, "build.ph.orders")}
            onChange={set("orders")}
          />
        </label>

        <div className="ct-actions">
          <button type="submit" className="bd-btn bd-btn-primary ct-run" data-jtbd-action="run">
            {t(strings, "build.run")}
          </button>
          <button
            type="button"
            className="ct-example"
            data-shipsite-example="cost"
            onClick={applyExample}
          >
            {t(strings, "build.example")}
          </button>
        </div>
      </form>

      <p className="ct-credit" data-shipsite-example-credit="cost">
        {t(strings, "build.example.credit")}
      </p>

      {error ? (
        <p className="bd-error" role="alert">
          {error}
        </p>
      ) : null}

      {result ? (
        <div className="ct-bill" data-tool-output aria-live="polite">
          <div className="ct-bill-head">
            <p className="ct-bill-inputs">
              {t(strings, "build.head")}：{result.input.business} · {result.input.market} ·{" "}
              {usd(result.input.aov)} · {result.input.skus} SKU · {result.input.orders} 单/月
            </p>
            <div className="ct-export">
              <a
                className="ct-export-btn ct-export-primary"
                href={fileUrl || undefined}
                download={FILE_NAME}
                data-export="txt"
              >
                {t(strings, "build.export.download")}
              </a>
              <button type="button" className="ct-export-btn" data-export="copy" onClick={copy}>
                {copied ? t(strings, "build.export.copied") : t(strings, "build.export.copy")}
              </button>
            </div>
          </div>

          <div className="ct-lanes">
            {[result.saas, result.self].map((lane) => (
              <div className={`ct-lane ct-lane-${lane.id}`} key={lane.id}>
                <div className="ct-lane-top">
                  <h3 className="ct-lane-title">{lane.title}</h3>
                  {result.cheaper === lane.id ? (
                    <span className="ct-badge">{t(strings, "build.recommend")}</span>
                  ) : null}
                </div>
                <p className="ct-lane-figure">
                  <span>{t(strings, "build.firstYear")}</span>
                  <strong>{usd(lane.first)}</strong>
                </p>
                <p className="ct-lane-three">
                  {t(strings, "build.threeYear")} {usd(lane.three)}
                </p>
                <ul className="ct-lines">
                  {lane.lines.map((line) => (
                    <li className="ct-line" key={line.key} data-cadence={line.cadence}>
                      <span className="ct-line-label">
                        {line.label}
                        <small>{line.detail}</small>
                      </span>
                      <span className="ct-line-amount">
                        {usd(line.amount)}
                        <small>
                          {line.cadence === "once"
                            ? t(strings, "build.cadence.once")
                            : t(strings, "build.cadence.year")}
                        </small>
                      </span>
                      <a
                        className="ct-line-src"
                        href={line.source.url}
                        target="_blank"
                        rel="noreferrer noopener"
                        title={`${line.source.label}（${t(strings, "tool.observed")} ${line.source.observedAt}）`}
                      >
                        {t(strings, "tool.source")}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <p className="ct-stamp">
            {t(strings, "build.difference")} {usd(Math.abs(result.difference))}
            <span>
              {t(strings, "build.checklist.suggest")}：{cheaper}
            </span>
          </p>
          <p className="ct-footnote">
            {t(strings, "build.differenceNote")} {t(strings, "tool.observed")} {result.saas.lines[0].source.observedAt}
          </p>

          <details className="ct-checklist bd-checklist">
            <summary>
              {t(strings, "build.checklist.title")}
              <span className="ct-count">
                {done}/{STEPS.length}
              </span>
            </summary>
            <p className="bd-checklist-suggest">{t(strings, "build.checklist.suggest")}：{result.cheaper === "saas" ? "SaaS 平台" : "自建站"}，{t(strings, "build.checklist.gap")} {usd(Math.abs(result.difference))}。{t(strings, "build.checklist.note")}</p>
            <ul className="ct-checks bd-checks">
              {STEPS.map((step) => (
                <li className="ct-check bd-check" key={step.id}>
                  <label className="bd-check-label">
                    <input
                      type="checkbox"
                      checked={checked[step.id] === true}
                      onChange={() => toggle(step.id)}
                      data-checklist-step={step.id}
                    />
                    <span>{step.text}</span>
                  </label>
                </li>
              ))}
            </ul>
          </details>
        </div>
      ) : null}
    </section>
  );
}
