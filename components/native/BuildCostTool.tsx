"use client";

// The home tool: two lanes of one bill. It reads the visitor's five numbers,
// settles both routes year by year, and stamps every row with its source and
// the date that source was read.

import { useState } from "react";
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

export function BuildCostTool({ strings, id }: { strings: Ui; id?: string }) {
  const u = strings;
  const t = (key: string) => u[key] ?? "";
  const [values, setValues] = useState<Values>(START);
  const [state, setState] = useState<State>("idle");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CostResult | null>(null);

  const set = (key: keyof Values) => (event: { target: { value: string } }) => {
    const value = event.target.value;
    setValues((prev) => ({ ...prev, [key]: value }));
    // A bill computed from the previous numbers must not stand beside new ones.
    setResult(null);
    setState("idle");
  };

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
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("bd:cost", { detail: { summary: resultSummary(next) } }),
      );
    }
  }

  const head =
    result === null
      ? ""
      : `客单价 ${usd(result.input.aov)}，每月 ${result.input.orders} 单，${result.input.market}，${result.input.business}`;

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
        <div className="bd-bill" data-tool-output>
          <div className="bd-bill-head">
            <p className="bd-bill-inputs">{head}</p>
            <p className="bd-stamp">
              <strong>
                {t("build.difference")} {usd(Math.abs(result.difference))}
              </strong>
            </p>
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
