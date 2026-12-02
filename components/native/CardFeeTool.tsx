"use client";

// The card-fee calculator: one order's fee, one month's, one year's, and the
// share of the order value the fee takes — with the rate's source beside it.

import { useState } from "react";
import { CARD_RATES, rateByValue, perOrderFee, usd, type CardRate } from "../../lib/tools/cost-model";

type Ui = Record<string, string>;
type State = "idle" | "working" | "success" | "error";

const num = (raw: string): number => Number(raw.replace(/[^0-9.]/g, ""));

function otherRate(rate: CardRate): CardRate {
  return CARD_RATES.find((candidate) => candidate.value !== rate.value) ?? CARD_RATES[0];
}

export function CardFeeTool({ strings, id }: { strings: Ui; id?: string }) {
  const u = strings;
  const t = (key: string) => u[key] ?? "";
  const [rateValue, setRateValue] = useState<string>(CARD_RATES[0].value);
  const [aov, setAov] = useState("40");
  const [orders, setOrders] = useState("300");
  const [state, setState] = useState<State>("idle");
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<null | {
    rate: CardRate;
    fee: number;
    monthly: number;
    yearly: number;
    ratio: number;
    takeHome: number;
    gap: number;
    gapRate: CardRate;
  }>(null);

  function run() {
    const orderValue = num(aov);
    const monthlyOrders = num(orders);
    if (!aov.trim() || !Number.isFinite(orderValue) || orderValue <= 0) {
      setError(t("fee.error.aov"));
      setState("error");
      return;
    }
    if (!orders.trim() || !Number.isFinite(monthlyOrders) || monthlyOrders <= 0) {
      setError(t("fee.error.orders"));
      setState("error");
      return;
    }
    const rate = rateByValue(rateValue);
    const fee = perOrderFee(orderValue, rate);
    const other = otherRate(rate);
    const otherFee = perOrderFee(orderValue, other);
    const monthly = Math.round(fee * monthlyOrders * 100) / 100;
    const yearly = Math.round(monthly * 12 * 100) / 100;
    const ratio = Math.round((fee / orderValue) * 10000) / 100;
    setError(null);
    setAnswer({
      rate,
      fee,
      monthly,
      yearly,
      ratio,
      takeHome: Math.round((orderValue - fee) * 100) / 100,
      gap: Math.abs(Math.round((fee - otherFee) * monthlyOrders * 12 * 100) / 100),
      gapRate: other,
    });
    setState("success");
  }

  return (
    <section
      className="bd-tool bd-tool-fee"
      id={id}
      data-capability="card-fee-calculator"
      data-operation="tool-spec"
      data-state={state}
      aria-labelledby="bd-fee-title"
    >
      <div className="bd-tool-head">
        <h2 className="bd-tool-title" id="bd-fee-title">
          {t("fee.title")}
        </h2>
        <p className="bd-tool-note">{t("fee.note")}</p>
      </div>

      <div className="bd-fields bd-fields-fee">
        <label className="bd-field">
          <span className="bd-label">{t("fee.field.rate")}</span>
          <select
            className="bd-select"
            data-tool-input="rate"
            value={rateValue}
            onChange={(event) => {
              setRateValue(event.target.value);
              setAnswer(null);
              setState("idle");
            }}
          >
            {CARD_RATES.map((rate) => (
              <option key={rate.value} value={rate.value}>
                {rate.value}
              </option>
            ))}
          </select>
        </label>

        <label className="bd-field">
          <span className="bd-label">{t("fee.field.aov")}</span>
          <input
            className="bd-input"
            data-tool-input="aov"
            inputMode="decimal"
            autoComplete="off"
            value={aov}
            placeholder={t("fee.ph.aov")}
            onChange={(event) => {
              setAov(event.target.value);
              setAnswer(null);
              setState("idle");
            }}
          />
        </label>

        <label className="bd-field">
          <span className="bd-label">{t("fee.field.orders")}</span>
          <input
            className="bd-input"
            data-tool-input="orders"
            inputMode="numeric"
            autoComplete="off"
            value={orders}
            placeholder={t("fee.ph.orders")}
            onChange={(event) => {
              setOrders(event.target.value);
              setAnswer(null);
              setState("idle");
            }}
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
          {t("fee.run")}
        </button>
        <p className="bd-hint">{t("fee.hint")}</p>
      </div>

      {state === "error" && error ? (
        <p className="bd-error" role="alert">
          {error}
        </p>
      ) : null}

      {answer ? (
        <div className="bd-fee-result" data-tool-output>
          <div className="bd-fee-hero">
            <p className="bd-fee-figure">
              {usd(answer.fee)}
              <span>{t("fee.perOrder")}</span>
            </p>
            <p className="bd-fee-sub">
              {t("fee.ratio")} {answer.ratio}% · {t("fee.takeHome")} {usd(answer.takeHome)}
            </p>
          </div>

          <dl className="bd-fee-grid">
            <div className="bd-fee-cell">
              <dt>{t("fee.monthly")}</dt>
              <dd>{usd(answer.monthly)}</dd>
            </div>
            <div className="bd-fee-cell">
              <dt>{t("fee.yearly")}</dt>
              <dd>{usd(answer.yearly)}</dd>
            </div>
            <div className="bd-fee-cell">
              <dt>{t("fee.gap")}</dt>
              <dd>
                {usd(answer.gap)}
                <span className="bd-fee-cell-note">
                  {answer.rate.percent > answer.gapRate.percent
                    ? t("fee.gapMore")
                    : t("fee.gapLess")}{" "}
                  {answer.gapRate.value}
                </span>
              </dd>
            </div>
          </dl>

          <p className="bd-footnote">
            {t("tool.source")}：
            <a href={answer.rate.source.url} target="_blank" rel="noreferrer noopener">
              {answer.rate.source.label.split("（")[0]}
            </a>{" "}
            <time dateTime={answer.rate.source.observedAt}>
              {t("tool.observed")} {answer.rate.source.observedAt}
            </time>
          </p>
        </div>
      ) : (
        <p className="bd-idle">{t("fee.idle")}</p>
      )}
    </section>
  );
}
