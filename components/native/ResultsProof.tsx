"use client";

// Trust line beside the pricing plans: the real count of estimates computed
// with this site's tools in the last 7 days. The number comes from
// /api/_site/results-week (the event log's task_complete count — one entry
// per real result each tool produces). Nothing is shown when the count cannot
// be read; an evaluation or a result count is never invented.
import { useEffect, useState } from "react";
import { uiStringsFor } from "@/lib/ui-strings";

export default function ResultsProof({ language }: { language?: string }) {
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
      {uiStringsFor(language ?? "en").proofLine.replace("{count}", String(count))}
    </p>
  );
}
