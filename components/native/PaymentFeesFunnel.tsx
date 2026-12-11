"use client";

// 卡费率页漏斗第一步：页面打开即记 visit（growth action
// strat-2026-12-11-d8301923：本页漏斗的三个事件 visit / tool_used /
// result_shown 各自独立命名）。tool_used 与 result_shown 由 CardFeeTool 记。
import { useEffect } from "react";
import { track } from "@/lib/site-events";

export default function PaymentFeesFunnel() {
  useEffect(() => {
    track("visit", { funnel_step: "visit", tool: "card-fee" });
  }, []);
  return null;
}
