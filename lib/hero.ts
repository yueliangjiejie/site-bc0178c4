// The first screen of a tool page carries one sentence of explanation above the
// tool; the rest of the approved lede belongs under the card, as the caption of
// the thing it describes. Nothing is rewritten: the approved text is split at
// its own sentence boundary and both halves are rendered.
export function splitHero(heroText: string, minFirst = 24): { lead: string; rest: string } {
  const text = (heroText ?? "").trim();
  if (!text) return { lead: "", rest: "" };
  let cut = -1;
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === "。" && i + 1 >= minFirst) {
      cut = i + 1;
      break;
    }
  }
  if (cut < 0 || cut >= text.length) return { lead: text, rest: "" };
  return { lead: text.slice(0, cut).trim(), rest: text.slice(cut).trim() };
}
