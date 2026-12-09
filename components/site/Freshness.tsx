// The page's last-checked date, said once on the page: the figures in the
// tables (host quotes, card rates) carry their own source line, and this is
// the date behind them.
import { LAST_UPDATED, formatUpdated } from "../../lib/updated";
import { uiStringsFor } from "../../lib/ui-strings";

export function Freshness({ className }: { className?: string }) {
  const s = uiStringsFor("zh-CN");
  return (
    <p className={className ? `bd-freshness ${className}` : "bd-freshness"}>
      {s["chrome.updated"]}
      <time dateTime={LAST_UPDATED}>{formatUpdated(LAST_UPDATED)}</time>
    </p>
  );
}
