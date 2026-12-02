"use client";

// The home tool: two lanes of one bill. It reads the visitor's five numbers,
// settles both routes year by year, and stamps every row with its source and
// the date that source was read. Below the bill it finishes the free tier's
// promise: the bill as plain text (download or copy, every row with its source
// URL and read date) and a tickable launch checklist kept on this device.

import { useEffect, useMemo, useState } from "react";
import {
  BUSINESS_TYPES,
  MARKETS,
  computeBuildCost,
  resultSummary,
  usd,
  type CostLane,
  type CostResult,
} from "../../lib/tools/cost-model";

type Ui = Record<string, string>;
type State = "idle" | "working" | "success" | "error";

type Values = { business: string; market: string; aov: string; skus: string; orders: string };

const START: Values = { business: "3C数码", market: "北美", aov: "40", skus: "6", orders: "300" };

const num = (raw: string): number => Number(raw.replace(/[^0-9.]/g, ""));

// The launch checklist: one executable step each, in the order a first store
// actually gets built. Kept in the component so the exported text carries it.
const STEPS: { id: string; text: string }[] = [
  { id: "domain", text: "定域名与主机：先把域名定下来；走 SaaS 路线不用买主机，走自建路线按账单里的主机行开一台。" },
  { id: "accounts", text: "选路线并按明细开账号：照账单里每一项去开平台或主机、主题账号，先按月付，不要一次买三年。" },
  { id: "payments", text: "配卡费率与收款：拿收单行报价核对每单费率，把结算周期、退款规则写进条款页。" },
  { id: "catalog", text: "上首屏与商品：先上首页首屏和 listings 里的商品页，再补分类页与政策页。" },
  { id: "leads", text: "接询盘与追踪：接上询盘表单和访问统计，自己发一封测试信，确认能收到每一封询盘。" },
];

const STORE_KEY = "bd.launch.steps.v1";
const FILE_NAME = "用 独立站网页开发 生成-建站成本账单.txt";

function billText(result: CostResult, checked: Record<string, boolean>): string {
  const stamp =
    result.saas.lines[0]?.source.observedAt ?? result.self.lines[0]?.source.observedAt ?? "";
  const recommended = result.cheaper === "self" ? result.self : result.saas;
  const lines: string[] = [];

  lines.push("独立站建站成本测算账单（首年与三年）");
  lines.push("用 独立站网页开发 生成");
  lines.push(
    `测算参数：业务类型 ${result.input.business}；目标市场 ${result.input.market}；客单价 ${usd(result.input.aov)}；SKU ${result.input.skus}；预计月订单 ${result.input.orders}`,
  );
  lines.push(
    `取数日期：${stamp}；外币按 US$1 = ¥7.10 折算；一次性行只计首年，经常性行乘三年。`,
  );
  lines.push("");

  for (const lane of [result.saas, result.self]) {
    lines.push(`【${lane.title}】${lane.id === recommended.id ? "（推荐）" : ""}`);
    lines.push(`首年总成本：${usd(lane.first)}`);
    lines.push(`三年总成本：${usd(lane.three)}`);
    lines.push("明细：");
    for (const line of lane.lines) {
      const cadence = line.cadence === "once" ? "仅首年" : "每年";
      lines.push(
        `- ${line.label}：${usd(line.amount)}；口径：${line.detail}（${cadence}）；来源：${line.source.url}；取数日期 ${line.source.observedAt}`,
      );
    }
    lines.push("");
  }

  lines.push(`三年差额：${usd(Math.abs(result.difference))}`);
  lines.push(
    `推荐路线：${recommended.title}（三年比另一条少花 ${usd(Math.abs(result.difference))}）`,
  );
  lines.push("");
  lines.push("上线步骤清单（在页面上勾选，勾选状态存在本机）：");
  STEPS.forEach((step, index) => {
    lines.push(`${checked[step.id] ? "[x]" : "[ ]"} ${index + 1}. ${step.text}`);
  });
  lines.push("");
  lines.push("来源网址与取数日期逐行附在上面；本账单由「独立站网页开发」的建站成本测算生成。");

  return lines.join("\n");
}

export function BuildCostTool({ strings, id }: { strings: Ui; id?: string }) {
  const u = strings;
  const t = (key: string) => u[key] ?? "";
  const [values, setValues] = useState<Values>(START);
  const [state, setState] = useState<State>("idle");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CostResult | null>(null);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);
  const [showText, setShowText] = useState(false);
  const [fileUrl, setFileUrl] = useState("");

  const set = (key: keyof Values) => (event: { target: { value: string } }) => {
    const value = event.target.value;
    setValues((prev) => ({ ...prev, [key]: value }));
    // A bill computed from the previous numbers must not stand beside new ones.
    setResult(null);
    setState("idle");
  };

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

  function toggle(stepId: string) {
    setChecked((prev) => {
      const next = { ...prev, [stepId]: !prev[stepId] };
      try {
        window.localStorage.setItem(STORE_KEY, JSON.stringify(next));
      } catch {
        /* ignore: the ticks still work for this visit */
      }
      return next;
    });
  }

  function run() {
    const aov = num(values.aov);
    const skus = num(values.skus);
    const orders = num(values.orders);

    if (!values.aov.trim() || !Number.isFinite(aov) || aov <= 0) {
      setError(t("build.error.aov"));
      setState("error");
      return;
    }
    if (!values.skus.trim() || !Number.isFinite(skus) || skus < 0) {
      setError(t("build.error.skus"));
      setState("error");
      return;
    }
    if (!values.orders.trim() || !Number.isFinite(orders) || orders <= 0) {
      setError(t("build.error.orders"));
      setState("error");
      return;
    }

    setError(null);
    setState("working");
    const next = computeBuildCost({
      business: values.business,
      market: values.market,
      aov,
      skus,
      orders,
    });
    setResult(next);
    setState("success");
    setCopied(false);
    setShowText(false);
    if (typeof window !== "undefined") {
      const recommended = next.cheaper === "self" ? next.self : next.saas;
      window.dispatchEvent(
        new CustomEvent("bd:cost", {
          detail: {
            summary: resultSummary(next),
            budget: `按这次的参数，首年预算落在 ${usd(next.saas.first)}（SaaS 平台）到 ${usd(next.self.first)}（自建站）之间；三年是 ${usd(next.saas.three)} 到 ${usd(next.self.three)}，推荐 ${recommended.title}，三年比另一条少花 ${usd(Math.abs(next.difference))}。`,
            sources: [next.saas, next.self]
              .flatMap((lane) => lane.lines)
              .map((line) => ({
                label: line.source.label,
                url: line.source.url,
                observedAt: line.source.observedAt,
              })),
          },
        }),
      );
    }
  }

  const text = useMemo(
    () => (result ? billText(result, checked) : ""),
    [result, checked],
  );

  // A real href with a real blob behind it: the browser downloads the file the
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

  async function copyText() {
    setShowText(false);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2400);
        return;
      }
    } catch {
      /* falls through to the selectable copy below */
    }
    setShowText(true);
  }

  const head =
    result === null
      ? ""
      : `客单价 ${usd(result.input.aov)}，每月 ${result.input.orders} 单，${result.input.market}，${result.input.business}`;

  const recommended = result
    ? result.cheaper === "self"
      ? result.self
      : result.saas
    : null;

  return (
    <section
      className="bd-tool"
      id={id}
      data-capability="build-cost-calculator"
      data-operation="tool-spec"
      data-state={state}
      aria-labelledby="bd-cost-title"
    >
      <div className="bd-tool-head">
        <h2 className="bd-tool-title" id="bd-cost-title">
          {t("build.title")}
        </h2>
      </div>

      <div className="bd-fields">
        <label className="bd-field">
          <span className="bd-label">{t("build.field.business")}</span>
          <select
            className="bd-select"
            data-tool-input="business"
            value={values.business}
            onChange={set("business")}
          >
            {BUSINESS_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </label>

        <label className="bd-field">
          <span className="bd-label">{t("build.field.market")}</span>
          <select
            className="bd-select"
            data-tool-input="market"
            value={values.market}
            onChange={set("market")}
          >
            {MARKETS.map((market) => (
              <option key={market} value={market}>
                {market}
              </option>
            ))}
          </select>
        </label>

        <label className="bd-field">
          <span className="bd-label">{t("build.field.aov")}</span>
          <input
            className="bd-input"
            data-tool-input="aov"
            inputMode="decimal"
            autoComplete="off"
            value={values.aov}
            placeholder={t("build.ph.aov")}
            onChange={set("aov")}
          />
        </label>

        <label className="bd-field">
          <span className="bd-label">{t("build.field.skus")}</span>
          <input
            className="bd-input"
            data-tool-input="skus"
            inputMode="numeric"
            autoComplete="off"
            value={values.skus}
            placeholder={t("build.ph.skus")}
            onChange={set("skus")}
          />
        </label>

        <label className="bd-field">
          <span className="bd-label">{t("build.field.orders")}</span>
          <input
            className="bd-input"
            data-tool-input="orders"
            inputMode="numeric"
            autoComplete="off"
            value={values.orders}
            placeholder={t("build.ph.orders")}
            onChange={set("orders")}
          />
        </label>
      </div>

      <div className="capability-actions bd-actions">
        <button
          type="button"
          className="primary bd-btn bd-btn-primary"
          data-jtbd-action="run"
          onClick={run}
        >
          {t("build.run")}
        </button>
      </div>

      {state === "error" && error ? (
        <p className="bd-error" role="alert">
          {error}
        </p>
      ) : null}

      {result ? (
        <>
          <div className="bd-bill" data-tool-output>
            <div className="bd-bill-head">
              <p className="bd-bill-inputs">{head}</p>
              <div className="bd-bill-head-side">
                <p className="bd-stamp">
                  <strong>
                    {t("build.difference")} {usd(Math.abs(result.difference))}
                  </strong>
                </p>
                <div className="bd-export-row bd-export-row-head">
                  <a
                    className="bd-btn bd-btn-quiet bd-export-download"
                    href={fileUrl || undefined}
                    download={FILE_NAME}
                    data-export="txt"
                  >
                    {t("build.export.download")}
                  </a>
                  <button
                    type="button"
                    className="bd-btn bd-btn-quiet"
                    onClick={copyText}
                    data-export="copy"
                  >
                    {t(copied ? "build.export.copied" : "build.export.copy")}
                  </button>
                </div>
              </div>
            </div>
            <div className="bd-bill-grid">
              <Lane lane={result.saas} recommended={result.cheaper === "saas"} t={t} />
              <Lane lane={result.self} recommended={result.cheaper === "self"} t={t} />
            </div>
            <p className="bd-footnote">
              {t("build.differenceNote")}
              {" · "}
              {t("build.footnote")}
              {result.saas.lines[0] ? (
                <time dateTime={result.saas.lines[0].source.observedAt}>
                  {" · "}
                  {t("tool.observed")} {result.saas.lines[0].source.observedAt}
                </time>
              ) : null}
            </p>
          </div>

          <div className="bd-export" data-export-panel>
            <p className="bd-export-note">{t("build.export.note")}</p>
            {showText ? (
              <>
                <p className="bd-export-note" role="status">
                  {t("build.export.manual")}
                </p>
                <textarea
                  className="bd-input bd-export-fallback"
                  readOnly
                  rows={10}
                  value={text}
                  aria-label={t("build.export.title")}
                  onFocus={(event) => event.currentTarget.select()}
                />
              </>
            ) : null}
          </div>

          <div className="bd-checklist">
            <h3 className="bd-checklist-title">{t("build.checklist.title")}</h3>
            {recommended ? (
              <p className="bd-checklist-suggest" data-checklist-suggest>
                <strong>{t("build.checklist.suggest")}：{recommended.title}</strong>
                {" · "}
                {t("build.difference")} {usd(Math.abs(result.difference))}
                {" · "}
                {t("build.checklist.gap")}
              </p>
            ) : null}
            <p className="bd-checklist-note">{t("build.checklist.note")}</p>
            <ul className="bd-checks">
              {STEPS.map((step) => (
                <li className="bd-check" key={step.id}>
                  <label className="bd-check-label">
                    <input
                      type="checkbox"
                      checked={checked[step.id] === true}
                      onChange={() => toggle(step.id)}
                      data-checklist-step={step.id}
                    />
                    <span className="bd-check-text">{step.text}</span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        </>
      ) : null}
    </section>
  );
}

function Lane({
  lane,
  recommended,
  t,
}: {
  lane: CostLane;
  recommended: boolean;
  t: (key: string) => string;
}) {
  return (
    <div className={`bd-lane bd-lane-${lane.id}`}>
      <div className="bd-lane-top">
        <h3 className="bd-lane-title">{lane.title}</h3>
        {recommended ? <span className="bd-badge">{t("build.recommend")}</span> : null}
      </div>
      <p className="bd-lane-figure">
        {usd(lane.first)}
        <span className="bd-lane-figure-label">{t("build.firstYear")}</span>
      </p>
      <p className="bd-lane-three">
        {usd(lane.three)} <span>{t("build.threeYear")}</span>
      </p>
      <ul className="bd-lines">
        {lane.lines.map((line) => (
          <li className="bd-line" key={line.key}>
            <span className="bd-line-main">
              <span className="bd-line-label">{line.label}</span>
              <span className="bd-line-amount">{usd(line.amount)}</span>
            </span>
            <span className="bd-line-meta">
              <span className="bd-line-detail">
                {line.detail}，{line.cadence === "once" ? t("build.cadence.once") : t("build.cadence.year")}
              </span>
              <a href={line.source.url} target="_blank" rel="noreferrer noopener">
                {line.source.label.split("（")[0]}
              </a>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
