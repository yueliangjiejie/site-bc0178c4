"use client";

// SaaS 与自建成本测算器 (tool cost-roadmap), staged as the approved comp
// draws it: one ledger card, fields on the left, the 对账单 column on the
// right, and a status line along the card's bottom edge. All computation
// happens in the visitor's browser; nothing is uploaded (privacyLine). The
// result is the 对账单: two route cards, an itemised ledger whose every
// price carries its source URL and 取数日期, a three-year diff bar computed
// from the real output, per-business-type advice, and a tickable launch
// checklist kept in localStorage — visible, never folded into a <details>.

import { useMemo, useRef, useState } from "react";
import {
  CHECKLIST_KEYS,
  OBSERVED_AT,
  computeCost,
  fmt,
  formatMessage,
  usd,
  type BizType,
  type CostResult,
  type Market,
} from "@/lib/cost-model";
import type { UiStrings } from "@/lib/ui-strings";
import { trackTaskComplete, trackTaskStart, trackExport } from "@/lib/site-events";

type InputState = { bizType: BizType; market: Market; aov: string; sku: string; orders: string };

const DEFAULT_INPUT: InputState = { bizType: "b2c", market: "us-ca", aov: "40", sku: "6", orders: "150" };

function positive(n: string): boolean {
  return n.trim() !== "" && Number(n) > 0 && Number.isFinite(Number(n));
}

const CHECKLIST_STORAGE_KEY = "bss-launch-checklist";

// Ledger labels and the advice line come from ui-strings so the English
// default and the /zh/ pages each render their own wording; the cost model
// keeps numbers and sources only.
const ROW_UI: Record<string, "rowSaasPlan" | "rowTheme" | "rowDomain" | "rowHosting" | "rowMaint" | "rowCard"> = {
  "saas-plan": "rowSaasPlan",
  theme: "rowTheme",
  domain: "rowDomain",
  hosting: "rowHosting",
  maint: "rowMaint",
  card: "rowCard",
};
const ADVICE_UI: Record<BizType, "adviceB2c" | "adviceB2b" | "adviceSubscription"> = {
  b2c: "adviceB2c",
  b2b: "adviceB2b",
  subscription: "adviceSubscription",
};

export default function BuildCostTool({ t, onResult }: { t: UiStrings; onResult?: (input: InputState) => void }) {
  const [input, setInput] = useState<InputState>(DEFAULT_INPUT);
  const [phase, setPhase] = useState<"idle" | "working" | "done">("idle");
  const [result, setResult] = useState<CostResult | null>(null);
  const [usedInput, setUsedInput] = useState<InputState | null>(null);
  const [advice, setAdvice] = useState<BizType>("b2c");
  const [checked, setChecked] = useState<string[]>([]);
  const [copyState, setCopyState] = useState<"idle" | "ok" | "fail">("idle");
  const timer = useRef<number | null>(null);

  const ready = positive(input.aov) && positive(input.sku) && positive(input.orders);

  function set<K extends keyof InputState>(key: K, value: string) {
    setInput((prev) => ({ ...prev, [key]: value }));
  }

  function calculate() {
    if (!ready) {
      // 未就绪时按下主按钮：把光标指向第一个没填好的数字框来回应按下，
      // 不无声返回（首屏一主路：按钮未就绪也要回答用户）。
      const missing = (["aov", "sku", "orders"] as const).find((k) => !positive(input[k]));
      const el = missing ? document.querySelector<HTMLInputElement>(`[data-tool-input="${missing}"]`) : null;
      if (el) el.focus();
      return;
    }
    trackTaskStart(false, {source: "full_cost"});
    setPhase("working");
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const parsed: { bizType: BizType; market: Market; aov: number; sku: number; orders: number } = {
        bizType: input.bizType,
        market: input.market,
        aov: Number(input.aov),
        sku: Number(input.sku),
        orders: Number(input.orders),
      };
      setResult(computeCost(parsed));
      setUsedInput(input);
      setAdvice(parsed.bizType);
      setPhase("done");
      trackTaskComplete({source: "full_cost"});
      onResult?.(input);
      try {
        const saved = window.localStorage.getItem(CHECKLIST_STORAGE_KEY);
        if (saved) setChecked(JSON.parse(saved) as string[]);
      } catch { /* private mode: the checklist just starts unchecked */ }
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
    const lines: string[] = [`${t.exportTitle} (${t.dateLabel} ${OBSERVED_AT})`, ""];
    if (result && usedInput) {
      lines.push(
        `${t.rowGmv}: ${usd(result.gmv)}${t.perYear}`,
        `${t.ledgerSaas} ${t.firstYear}: ${usd(result.saasFirst)}; ${t.threeYear}: ${usd(result.saasThree)}`,
        `${t.ledgerSelf} ${t.firstYear}: ${usd(result.selfFirst)}; ${t.threeYear}: ${usd(result.selfThree)}`,
        "",
        t.checklistTitle + ":",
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
    { value: "b2c", label: t.optB2c },
    { value: "b2b", label: t.optB2b },
    { value: "subscription", label: t.optSubscription },
  ];
  const marketOptions: Array<{ value: Market; label: string }> = [
    { value: "us-ca", label: t.optUsCa },
    { value: "eu", label: t.optEu },
    { value: "sea", label: t.optSea },
  ];

  // 三年差额条：由真实计算结果得出，显示哪条路线更省、省多少。
  let diff: { label: string; width: number } | null = null;
  if (result) {
    const more = result.saasThree >= result.selfThree ? t.ledgerSaas : t.ledgerSelf;
    const less = result.saasThree >= result.selfThree ? t.ledgerSelf : t.ledgerSaas;
    const gap = Math.abs(result.saasThree - result.selfThree);
    const bigger = Math.max(result.saasThree, result.selfThree, 1);
    const width = Math.max(8, Math.round((gap / bigger) * 100));
    diff = { label: formatMessage(t.diffLabel, { more, less, amount: usd(gap) }), width };
  }

  return (
    <div className="tool-card" data-tool="cost-roadmap" data-capability="cost-roadmap" data-operation="cost-roadmap" data-state={phase === "done" ? "success" : phase === "working" ? "working" : "idle"}>
      <div className="tool-body">
        <div className="tool-fields">
          <label className="field">
            <span>{t.fBusinesstype}</span>
            <select data-tool-input="businesstype" value={input.bizType} onChange={(e) => set("bizType", e.target.value)}>
              {bizOptions.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{t.fMarket}</span>
            <select data-tool-input="market" value={input.market} onChange={(e) => set("market", e.target.value)}>
              {marketOptions.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{t.fAov}</span>
            <input data-tool-input="aov" type="number" inputMode="decimal" min="1" placeholder={t.phAov} value={input.aov}
              onChange={(e) => set("aov", e.target.value)} aria-invalid={input.aov !== "" && !positive(input.aov) ? true : undefined} />
          </label>
          <label className="field">
            <span>{t.fSku}</span>
            <input data-tool-input="sku" type="number" inputMode="numeric" min="1" placeholder={t.phSku} value={input.sku}
              onChange={(e) => set("sku", e.target.value)} aria-invalid={input.sku !== "" && !positive(input.sku) ? true : undefined} />
          </label>
          <label className="field">
            <span>{t.fOrders}</span>
            <input data-tool-input="orders" type="number" inputMode="numeric" min="1" placeholder={t.phOrders} value={input.orders}
              onChange={(e) => set("orders", e.target.value)} aria-invalid={input.orders !== "" && !positive(input.orders) ? true : undefined} />
          </label>

          {input.aov !== "" && input.sku !== "" && input.orders !== "" && !ready ? (
            <p className="field-error" role="alert">{t.errorInvalid}</p>
          ) : null}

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

        <div className="tool-resultcol" aria-live="polite">
          {phase === "idle" ? <p className="result-hint">{t.resultHint}</p> : null}

          {phase === "working" ? (
            <div className="working" role="status">
              <p>{t.workingLine}</p>
              <div className="pbar" role="progressbar" aria-label={t.workingLine} aria-valuemin={0} aria-valuemax={100}>
                <div className="pfill" />
              </div>
            </div>
          ) : null}

          {phase === "done" && result && usedInput ? (
            <div className="result" id="result" data-tool-output="" data-state="answered">
              <h3 className="result-title">{t.resultLabel}</h3>
              <div className="route-cards">
                <div className="route-card route-saas">
                  <h4>{t.ledgerSaas}</h4>
                  <p className="route-total">{usd(result.saasFirst)}<span className="route-unit"> / {t.firstYear}</span></p>
                  <p className="route-sub">{t.threeYear} {usd(result.saasThree)}</p>
                </div>
                <div className="route-card route-self">
                  <h4>{t.ledgerSelf}</h4>
                  <p className="route-total">{usd(result.selfFirst)}<span className="route-unit"> / {t.firstYear}</span></p>
                  <p className="route-sub">{t.threeYear} {usd(result.selfThree)}</p>
                </div>
              </div>

              <div className="table-wrap">
                <table>
                  <caption className="fnote">
                    {t.dateLabel} {OBSERVED_AT} · {t.rowGmv} {usd(result.gmv)}{t.gmvUnit}{t.gmvNote}{t.gmvUnitEnd} · {result.rateLabel}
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
                          {t[ROW_UI[row.key] ?? "rowSaasPlan"]}
                          {row.key === "maint" && usedInput ? (
                            <span className="fnote">{formatMessage(t.noteMaint, { sku: usedInput.sku })}</span>
                          ) : row.key === "card" && result ? (
                            <span className="fnote">{formatMessage(t.noteCard, { gmv: fmt(result.gmv) })}</span>
                          ) : null}
                        </th>
                        <td className="num">{row.saas !== undefined ? usd(row.saas) : "—"}</td>
                        <td className="num">
                          {row.self !== undefined ? usd(row.self) : "—"}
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
                      <td className="num">{usd(result.saasFirst)}</td>
                      <td className="num">{usd(result.selfFirst)}</td>
                      <td />
                    </tr>
                    <tr className="total-row">
                      <th scope="row">{t.rowThreeYearTotal}</th>
                      <td className="num">{usd(result.saasThree)}</td>
                      <td className="num">{usd(result.selfThree)}</td>
                      <td />
                    </tr>
                  </tbody>
                </table>
              </div>

              {diff ? (
                <div className="diffbar">
                  <p className="bar-label"><span>{diff.label}</span><span>{t.diffByInput}</span></p>
                  <div className="bar"><div className="fill" style={{ width: `${diff.width}%` }} /></div>
                </div>
              ) : null}

              <div className="advice">
                <h4>{t.adviceTitle}</h4>
                <p>{t[ADVICE_UI[advice]]}</p>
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
        </div>
      </div>

      <p className="tool-statusline">{t.privacyLine}</p>
    </div>
  );
}
