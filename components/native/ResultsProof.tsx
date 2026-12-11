"use client";

// 价格页报价旁的信任行（转化检查第 6 步「信任」）：展示近 7 天的真实测算
// 结果数。数字来自 /api/_site/results-week（事件日志里 task_complete 的真实
// 计数——本站每个工具每次算出真实结果恰好记一条）。读不到就不显示任何数字，
// 绝不编造评价或结果数。
import { useEffect, useState } from "react";

export default function ResultsProof() {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    fetch("/api/_site/results-week")
      .then((r) => r.json())
      .then((d) => {
        if (d?.ok && Number.isFinite(d.count)) setCount(Number(d.count));
      })
      .catch(() => {});
  }, []);
  if (count === null) return null;
  return (
    <p className="plan-trust" data-results-proof="">
      近 7 天，访客在本站工具里算出了 <strong>{count}</strong> 次真实测算结果。
    </p>
  );
}
