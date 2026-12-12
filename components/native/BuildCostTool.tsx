"use client";

// cost-compare — the SaaS vs 自建 cost calculator, first screen of the home
// page. Everything runs in the visitor's browser: no input leaves the page.
// The DOM contract the plan states: root carries data-capability /
// data-operation / data-state; every input answers to data-tool-input; the
// result region is data-tool-output; inputs open filled with the example
// (physical / single / aov 40 / ord 150 / sku 6), so the primary action is
// ready from the first paint.

import { useEffect, useMemo, useRef, useState } from "react";

import {
  ADVICE,
  CHECKLIST_KEYS,
  OBSERVED_AT,
  computeCost,
  usd,
  usdPlain,
  type BizType,
  type CostInput,
  type CostResult,
  type Market,
} from "@/lib/cost-model";
import { track, trackExport, trackTaskComplete, trackTaskStart } from "@/lib/site-events";
import { formatMessage, type UiStrings } from "@/lib/ui-strings";

const CHECKLIST_STORAGE_KEY = "bss-launch-checklist";

type InputState = { bizType: BizType; market: Market; aov: string; sku: string; orders: string };

const EXAMPLE: InputState = { bizType: "physical", market: "single", aov: "40", sku: "6", orders: "150" };

function positive(raw: string): boolean {
  const value = Number(raw);
  return raw !== "" && Number.isFinite(value) && value > 0;
}

export default function BuildCostTool({ t, onResult }: { t: UiStrings; onResult?: (input: CostInput, result: CostResult) => void }) {
  const [input, setInput] = useState<InputState>(EXAMPLE);
  const [phase, setPhase] = useState<"idle" | "working" | "done">("idle");
  const [result, setResult] = useState<CostResult | null>(null);
  const [usedInput, setUsedInput] = useState<InputState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checked, setChecked] = useState<string[]>([]);
  const [copyState, setCopyState] = useState<"idle" | "ok" | "fail">("idle");
  const aovRef = useRef<HTMLInputElement | null>(null);

  const ready = positive(input.aov) && positive(input.sku) && positive(input.orders);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(CHECKLIST_STORAGE_KEY);
      if (saved) setChecked(JSON.parse(saved) as string[]);
    } catch { /* private mode: the checklist just starts unchecked */ }
  }, []);

  function set<K extends keyof InputState>(key: K, value: string) {
    setInput((prev) => ({ ...prev, [key]: value }));
    if (error) setError(null);
  }

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  function calculate() {
    if (phase === "working") return;
    if (!ready) {
      setError(t.errMissing);
      aovRef.current?.focus();
      track("calc_invalid_input");
      return;
    }
    setError(null);
    setPhase("working");
    trackTaskStart("cost-compare");
    timer.current = setTimeout(() => {
      const parsed: CostInput = {
        bizType: input.bizType,
        market: input.market,
        aov: Number(input.aov),
        sku: Number(input.sku),
        orders: Number(input.orders),
      };
      const next = computeCost(parsed);
      setResult(next);
      setUsedInput(input);
      setPhase("done");
      trackTaskComplete("cost-compare", { gmv: next.gmv });
      onResult?.(parsed, next);
    }, 550);
  }

  function toggle(key: string) {
    setChecked((prev) => {
      const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key];
      try {
        window.localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(next));
      } catch { /* private mode */ }
      return next;
    });
  }

  const checklistText = useMemo(() => {
    const lines: string[] = [`${t.exportTitle}（取数日期 ${OBSERVED_AT}）`, ""];
    if (result && usedInput) {
      lines.push(
        `${t.rowGmv}：${usd(result.gmv)}／年`,
        `${t.ledgerSaas} ${t.firstYear}：${usd(result.saasFirst)}；${t.threeYear}：${usd(result.saasThree)}`,
        `${t.ledgerSelf} ${t.firstYear}：${usd(result.selfFirst)}；${t.threeYear}：${usd(result.selfThree)}`,
        "",
        t.checklistTitle + "：",
      );
    }
    for (const key of CHECKLIST_KEYS) lines.push(`[${checked.includes(key) ? "x" : " "}] ${t[key as keyof UiStrings]}`);
    return lines.join("\n");
  }, [t, result, usedInput, checked]);

  async function copyChecklist() {
    try {
      await navigator.clipboard.writeText(checklistText);
      setCopyState("ok");
    } catch {
      setCopyState("fail");
    }
  }

  function downloadChecklist() {
    trackExport("txt");
    const blob = new Blob([checklistText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "launch-checklist.txt";
    a.click();
    URL.revokeObjectURL(url);
  }

  const bizOptions: Array<{ value: BizType; label: string }> = [
    { value: "physical", label: t.optPhysical },
    { value: "custom", label: t.optCustom },
    { value: "electronics", label: t.optElectronics },
  ];
  const marketOptions: Array<{ value: Market; label: string }> = [
    { value: "single", label: t.optSingle },
    { value: "multi", label: t.optMulti },
    { value: "global", label: t.optGlobal },
  ];

  const diff = result ? Math.abs(result.selfFirst - result.saasFirst) : 0;
  const cheaper = result && result.selfFirst < result.saasFirst ? t.diffCheaperSelf : t.diffCheaperSaas;
  const saasShare = result ? Math.round((result.saasFirst / (result.saasFirst + result.selfFirst)) * 100) : 50;

  return (
    <div
      className="tool-card"
      data-tool="cost-compare"
      data-capability="cost-compare"
      data-operation="tool-spec"
      data-state={phase === "done" ? "success" : phase === "working" ? "working" : error ? "error" : "idle"}
    >
      <div className="tool-grid">
        <label className="field">
          <span>{t.fBusinesstype}</span>
          <select data-tool-input="biz" value={input.bizType} onChange={(e) => set("bizType", e.target.value)}>
            {bizOptions.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{t.fMarket}</span>
          <select data-tool-input="mkt" value={input.market} onChange={(e) => set("market", e.target.value)}>
            {marketOptions.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{t.fAov}</span>
          <input
            ref={aovRef}
            data-tool-input="aov"
            type="number"
            inputMode="decimal"
            min="1"
            placeholder={t.phAov}
            value={input.aov}
            onChange={(e) => set("aov", e.target.value)}
            aria-invalid={input.aov !== "" && !positive(input.aov) ? true : undefined}
          />
        </label>
        <label className="field">
          <span>{t.fOrders}</span>
          <input data-tool-input="ord" type="number" inputMode="numeric" min="1" placeholder={t.phOrders} value={input.orders}
            onChange={(e) => set("orders", e.target.value)} aria-invalid={input.orders !== "" && !positive(input.orders) ? true : undefined} />
        </label>
        <label className="field">
          <span>{t.fSku}</span>
          <input data-tool-input="sku" type="number" inputMode="numeric" min="1" placeholder={t.phSku} value={input.sku}
            onChange={(e) => set("sku", e.target.value)} aria-invalid={input.sku !== "" && !positive(input.sku) ? true : undefined} />
        </label>
      </div>

      {(input.aov !== "" && input.sku !== "" && input.orders !== "" && !ready) ? (
        <p className="field-error" role="alert">{t.errorInvalid}</p>
      ) : null}

      <div className="capability-actions">
        <button
          type="button"
          className="btn btn-primary btn-calc"
          data-jtbd-action="calculate"
          aria-disabled={!ready || phase === "working" ? "true" : undefined}
          aria-busy={phase === "working" ? "true" : undefined}
          onClick={calculate}
        >
          {phase === "working" ? t.workingLine : ready ? t.btnCalc : t.btnNotReady}
        </button>
      </div>
      {phase === "working" ? (
        <p className="working-line" role="status">
          <span className="working-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={70} aria-label={t.workingLine} />
          {t.workingLine}
        </p>
      ) : null}
      {error ? <p className="field-error result-error" role="alert" data-tool-output="error">{error}</p> : null}

      {phase !== "done" && !error ? (
        <div className="result-hint" aria-hidden="true">{t.idleHint}</div>
      ) : null}

      {phase === "done" && result && usedInput ? (
        <div className="result" id="result" data-tool-output="ledger" data-state="answered" aria-live="polite">
          <h3 className="result-title">{t.resultLabel}</h3>

          <div className="diffbar" role="img"
            aria-label={formatMessage(t.diffLine, { diff: usdPlain(diff), cheaper })}>
            <div className="diffbar-track">
              <span className="diffbar-saas" style={{ width: `${saasShare}%` }}>{t.ledgerSaas} {usdPlain(result.saasFirst)}</span>
              <span className="diffbar-self" style={{ width: `${100 - saasShare}%` }}>{t.ledgerSelf} {usdPlain(result.selfFirst)}</span>
            </div>
          </div>
          <p className="diffbar-note">
            {formatMessage(t.diffLine, { diff: usdPlain(diff), cheaper })}
            <span className="fnote">· {formatMessage(t.threeYearLine, { saas: usdPlain(result.saasThree), self: usdPlain(result.selfThree) })}</span>
          </p>

          <div className="table-wrap">
            <table>
              <caption className="fnote">
                {t.dateLabel} {OBSERVED_AT} · {t.rowGmv} {usd(result.gmv)}／年（{t.gmvNote}）· {result.rateLabel}
              </caption>
              <thead>
                <tr>
                  <th scope="col">{t.colItem}</th>
                  <th scope="col" className="num">{t.colSaas}</th>
                  <th scope="col" className="num">{t.colSelf}</th>
                  <th scope="col">{t.colSource}</th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map((row) => (
                  <tr key={row.key}>
                    <th scope="row">
                      {row.label}
                      {row.note ? <span className="fnote">{row.note}</span> : null}
                    </th>
                    <td className="num">{row.saas !== undefined ? usdPlain(row.saas) : "—"}</td>
                    <td className="num">
                      {row.self !== undefined ? usdPlain(row.self) : "—"}
                      {row.firstOnly && row.self !== undefined ? <span className="fnote">{t.onceOnly}</span> : null}
                    </td>
                    <td>
                      {row.source ? (
                        <a className="link-quiet" href={row.source.url} target="_blank" rel="noopener noreferrer">{row.source.label}</a>
                      ) : "—"}
                    </td>
                  </tr>
                ))}
                <tr className="total-row">
                  <th scope="row">{t.rowFirstYearTotal}</th>
                  <td className="num">{usdPlain(result.saasFirst)}</td>
                  <td className="num">{usdPlain(result.selfFirst)}</td>
                  <td />
                </tr>
                <tr className="total-row">
                  <th scope="row">{t.rowThreeYearTotal}</th>
                  <td className="num">{usdPlain(result.saasThree)}</td>
                  <td className="num">{usdPlain(result.selfThree)}</td>
                  <td />
                </tr>
              </tbody>
            </table>
          </div>

          <div className="route-notes">
            <p><strong>{t.ledgerSaas}</strong> — {t.controlSaas}</p>
            <p><strong>{t.ledgerSelf}</strong> — {t.controlSelf}</p>
            <p className="fnote">{t.outsourceRef}</p>
          </div>

          <div className="advice">
            <h4>{t.adviceTitle}</h4>
            <p>{ADVICE[usedInput.bizType]}</p>
          </div>

          <div className="checklist">
            <h4>{t.checklistTitle}</h4>
            <p className="fnote">{t.checklistNote}</p>
            <ul className="check-list">
              {CHECKLIST_KEYS.map((key) => (
                <li key={key}>
                  <label>
                    <input type="checkbox" checked={checked.includes(key)} onChange={() => toggle(key)} />
                    <span>{t[key as keyof UiStrings] as string}</span>
                  </label>
                </li>
              ))}
            </ul>
            <div className="check-actions">
              <button type="button" className="btn btn-secondary" onClick={copyChecklist}>
                {copyState === "ok" ? t.copied : t.copyChecklist}
              </button>
              <button type="button" className="btn btn-secondary" onClick={downloadChecklist}>{t.downloadChecklist}</button>
            </div>
            {copyState === "fail" ? <p className="field-error" role="alert">{t.copyFailed}</p> : null}
          </div>
        </div>
      ) : null}

      <p className="tool-foot">{t.toolFoot}</p>
    </div>
  );
}
