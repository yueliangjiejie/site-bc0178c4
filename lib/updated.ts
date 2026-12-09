// The date the page copy and every figure on it were last checked. It is the
// same value lib/site-config.json gives each route as `lastModified`, and the
// sitemap reads it from there, so the one date stands behind both.
export const LAST_UPDATED = "2026-11-30";

export function formatUpdated(iso: string): string {
  const [y, m, d] = iso.split("-").map((part) => Number(part));
  if (!y || !m || !d) return iso;
  return `${y}年${m}月${d}日`;
}
