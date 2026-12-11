"use client";

// 卡费率与平台抽佣计算器 on /payment-fees/. Live computation in the browser:
// the visitor types 客单价, 月订单, the channel's 比例费率 and 固定费, and the
// per-order cost, monthly total and share of revenue update as they type.
// Nothing is uploaded.

import { useEffect, useRef, useState } from "react";
import { usd } from "@/lib/cost-model";
import type { UiStrings } from "@/lib/ui-strings";
import { track, trackTaskComplete, trackTaskStart } from "@/lib/site-events";

const RATES = { usCaPct: "2.9", usCaFixed: "0.30" };

function num(value: string): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export default function CardFeeTool({ t }: { t: UiStrings }) {
  const [aov, setAov] = useState("");
  const [orders, setOrders] = useState("");
  const [rate, setRate] = useState(RATES.usCaPct);
  const [fixed, setFixed] = useState(RATES.usCaFixed);

  const aovN = num(aov);
  const ordersN = num(orders);
  const rateN = num(rate) / 100;
  const fixedN = num(fixed);
  const hasInput = aovN > 0 && ordersN > 0;

  // 漏斗事件：本工具即时计算、没有等待阶段，访客第一次得到有效结果时
  // 记 task_start（tool-used 步）与 task_complete（result 步）。
  const fired = useRef(false);
  useEffect(() => {
    if (hasInput && !fired.current) {
      fired.current = true;
      trackTaskStart(false, { funnel_step: "tool-used", tool: "card-fee" });
      trackTaskComplete({ funnel_step: "result", tool: "card-fee" });
      // growth action strat-2026-12-11-d8301923：本页漏斗的 tool_used 与
      // result_shown 两步，独立命名，与上面的 task_* 并行记录。
      track("tool_used", { funnel_step: "tool-used", tool: "card-fee" });
      track("result_shown", { funnel_step: "result", tool: "card-fee" });
    }
  }, [hasInput]);

  const perOrder = aovN * rateN + fixedN;
  const monthly = perOrder * ordersN;
  const monthlyGmv = aovN * ordersN;
  const share = monthlyGmv > 0 ? (monthly / monthlyGmv) * 100 : 0;
  const yearly = monthly * 12;

  return (
    <div className="tool-card" data-tool="card-fee">
      <div className="tool-grid">
        <label className="field">
          <span>{t.fFeeAov}</span>
          <input data-tool-input="fee-aov" type="number" inputMode="decimal" min="1" placeholder="40" value={aov} onChange={(e) => setAov(e.target.value)} />
        </label>
        <label className="field">
          <span>{t.fFeeOrders}</span>
          <input data-tool-input="fee-orders" type="number" inputMode="numeric" min="1" placeholder="150" value={orders} onChange={(e) => setOrders(e.target.value)} />
        </label>
        <label className="field">
          <span>{t.fFeeRate}</span>
          <input data-tool-input="fee-rate" type="number" inputMode="decimal" step="0.1" min="0" placeholder={RATES.usCaPct} value={rate} onChange={(e) => setRate(e.target.value)} />
        </label>
        <label className="field">
          <span>{t.fFeeFixed}</span>
          <input data-tool-input="fee-fixed" type="number" inputMode="decimal" step="0.01" min="0" placeholder={RATES.usCaFixed} value={fixed} onChange={(e) => setFixed(e.target.value)} />
        </label>
      </div>

      <p className="fnote">{t.feeLive}</p>

      {hasInput ? (
        <div className="fee-result" data-tool-output="" data-state="answered">
          <dl className="fee-grid">
            <div>
              <dt>{t.feePerOrder}</dt>
              <dd>{usd(perOrder)}</dd>
            </div>
            <div>
              <dt>{t.feeMonthly}</dt>
              <dd>{usd(monthly)}</dd>
            </div>
            <div>
              <dt>{t.feeShare}</dt>
              <dd>{share.toFixed(2)}%</dd>
            </div>
          </dl>
          <p className="fnote">
            {t.feeYearlyNote
              .replace("{yearly}", usd(yearly))
              .replace("{gmv}", usd(monthlyGmv))
              .replace("{fee}", usd(monthly))}
          </p>
        </div>
      ) : null}
    </div>
  );
}
