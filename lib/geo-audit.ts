import type { UiStrings } from "./ui-strings";

// GEO Audit 体检引擎 —— 全部为确定性规则，浏览器与测试脚本都能运行。
// 每项结论的 evidence 引用当次抓取/粘贴内容里的原始信号，保证结论可由
// 页面源码复现（PRD F1 护栏）；fix 给出可直接执行的具体改法。

export type CheckStatus = "pass" | "warn" | "fail" | "na";

export interface GeoCheck {
  id: string;
  label: string;
  status: CheckStatus;
  evidence: string;
  fix?: string;
}

export interface GeoGroup {
  id: string;
  label: string;
  score: number | null;
  items: GeoCheck[];
}

export interface GeoFetchFile {
  status: number;
  text: string;
}

export interface GeoReport {
  mode: "html" | "text";
  source: "url" | "paste" | "text";
  targetUrl?: string;
  finalUrl?: string;
  httpStatus?: number;
  contentType?: string;
  robots?: GeoFetchFile | null;
  llms?: GeoFetchFile | null;
  wordCount: number;
  title?: string;
  fetchedAt: number;
  groups: GeoGroup[];
  total: number | null;
  nonMeasurable: string[];
}

export interface AuditInput {
  html?: string;
  text?: string;
  targetUrl?: string;
  finalUrl?: string;
  httpStatus?: number;
  contentType?: string;
  robots?: GeoFetchFile | null;
  llms?: GeoFetchFile | null;
}

/** 主流 AI 引擎爬虫（PRD F1 点名的四个）。 */
export const AI_BOTS = ["GPTBot", "ClaudeBot", "PerplexityBot", "Google-Extended"] as const;

/** 首个验收样例（tool-specs.json html-audit）的示例页源码，预置在粘贴框里。 */
export const SAMPLE_PAGE_HTML =
  '<!doctype html><html><head><title>Handmade Candles for EU Families</title></head><body><h1>Handmade Candles</h1><script type="application/ld+json">{"@type":"Product"}</script><p>We ship soy candles across Europe in 3 days.</p></body></html>';

const ROBOTS_SAMPLE = "User-agent: *\nAllow: /";
const ORG_SNIPPET =
  '{"@context":"https://schema.org","@type":"Organization","name":"…","url":"…"}';
const ENTITY_TYPES =
  /Organization|WebSite|Product|Article|BlogPosting|NewsArticle|FAQPage|LocalBusiness|Person|Store/i;

export function fmt(tpl: string, vars: Record<string, string | number> = {}): string {
  return tpl.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ""));
}

export function statusWord(t: UiStrings, s: CheckStatus): string {
  return s === "pass" ? t.geoStatusPass : s === "warn" ? t.geoStatusWarn : s === "fail" ? t.geoStatusFail : t.geoStatusNa;
}

/* ------------------------------------------------------------------ */
/* 解析工具                                                             */
/* ------------------------------------------------------------------ */

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&#x27;/gi, "'");
}

function clean(s: string): string {
  return decodeEntities(s).replace(/\s+/g, " ").trim();
}

function stripTags(fragment: string): string {
  return fragment.replace(/<[^>]+>/g, " ");
}

function visibleText(html: string): string {
  return decodeEntities(
    html
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<(script|style|noscript|template|svg|head)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|li|h[1-6]|tr|section|article|blockquote)>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function metaContent(html: string, name: string): string | null {
  const tag = new RegExp(`<meta[^>]*name=["']${name}["'][^>]*>`, "i").exec(html);
  if (!tag) return null;
  const c = /content=["']([^"']*)["']/i.exec(tag[0]);
  return c ? c[1] : "";
}

function titleText(html: string): string | null {
  const m = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  return m ? clean(m[1]) : null;
}

interface Heading { level: number; text: string }

function headingOutline(html: string): Heading[] {
  const out: Heading[] = [];
  const re = /<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const text = clean(stripTags(m[2]));
    if (text) out.push({ level: Number(m[1]), text });
    if (out.length > 60) break;
  }
  return out;
}

interface JsonLdBlock { valid: boolean; types: string[] }

function jsonLdBlocks(html: string): JsonLdBlock[] {
  const blocks: JsonLdBlock[] = [];
  const re = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    try {
      blocks.push({ valid: true, types: collectTypes(JSON.parse(m[1].trim())) });
    } catch {
      blocks.push({ valid: false, types: [] });
    }
    if (blocks.length > 20) break;
  }
  return blocks;
}

function collectTypes(data: unknown, acc: string[] = []): string[] {
  if (!data || typeof data !== "object") return acc;
  if (Array.isArray(data)) {
    for (const d of data) collectTypes(d, acc);
    return acc;
  }
  const rec = data as Record<string, unknown>;
  const t = rec["@type"];
  if (typeof t === "string") acc.push(t);
  else if (Array.isArray(t)) for (const x of t) if (typeof x === "string") acc.push(x);
  if (rec["@graph"]) collectTypes(rec["@graph"], acc);
  return acc;
}

function hasMicrodata(html: string): boolean {
  return /itemtype=["'][^"']*schema\.org/i.test(html) || /typeof=["'][^"']*schema\.org/i.test(html);
}

function externalLinkCount(html: string, ownHost?: string): number {
  const re = /<a\s[^>]*href=["'](https?:\/\/[^"']+)["']/gi;
  let n = 0;
  let m: RegExpExecArray | null;
  const own = ownHost ? ownHost.replace(/^www\./, "").toLowerCase() : null;
  while ((m = re.exec(html))) {
    try {
      const host = new URL(m[1]).hostname.replace(/^www\./, "").toLowerCase();
      if (!own || host !== own) n++;
    } catch {
      /* 非法链接不算 */
    }
  }
  return n;
}

/** 词数：拉丁词按词元计，CJK 字符按两字一词折算。 */
export function countWords(text: string): number {
  const latin = text.match(/[A-Za-z0-9][A-Za-z0-9'’\u2019-]*/g) || [];
  const cjk = text.match(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g) || [];
  return latin.length + Math.round(cjk.length / 2);
}

function paragraphCount(html: string, text: string, mode: "html" | "text"): number {
  if (mode === "html") {
    const re = /<p(\s[^>]*)?>([\s\S]*?)<\/p>/gi;
    let n = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html))) {
      if (clean(stripTags(m[2])).length >= 20) n++;
    }
    if (n > 0) return n;
  }
  return text
    .split(/\n{2,}/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 20).length;
}

function isQuestion(s: string): boolean {
  const t = s.trim();
  if (!t) return false;
  if (/[?？]\s*$/.test(t)) return true;
  if (/^(how|what|why|when|which|who|can|could|does|do|did|is|are|should|will|where)\b[\s\S]*\?/i.test(t)) return true;
  return /^(为什么|如何|怎样|怎么|什么|哪些|多少|是否|几|哪)/.test(t);
}

function sentencesOf(text: string): string[] {
  return text
    .split(/(?<=[.!?。！？])\s+/)
    .flatMap((s) => s.split(/\n+/))
    .map((s) => s.trim())
    .filter(Boolean);
}

function qaSignals(html: string, text: string, mode: "html" | "text", jsonLdTypes: string[]): number {
  let count = 0;
  if (mode === "html") {
    for (const h of headingOutline(html)) {
      if (h.level >= 2 && h.level <= 4 && isQuestion(h.text)) count++;
    }
    count += (html.match(/<summary(\s[^>]*)?>/gi) || []).length;
    const dtRe = /<dt(\s[^>]*)?>([\s\S]*?)<\/dt>/gi;
    let m: RegExpExecArray | null;
    while ((m = dtRe.exec(html))) if (isQuestion(clean(stripTags(m[2])))) count++;
    if (jsonLdTypes.some((ty) => /FAQPage/i.test(ty))) count++;
  } else {
    for (const s of sentencesOf(text)) if (isQuestion(s)) count++;
  }
  return count;
}

function statSentences(text: string): string[] {
  return sentencesOf(text).filter(
    (s) =>
      /\d/.test(s) &&
      /(%|％|\$|€|£|USD|EUR|RMB|元|kg|km|ml|gb|days?|hours?|minutes?|seconds?|weeks?|months?|years?|percent|stars?|people|customers|orders)/i.test(s),
  );
}

function authorDateSignals(html: string, text: string, mode: "html" | "text"): string {
  const bits: string[] = [];
  if (mode === "html") {
    const author = metaContent(html, "author");
    if (author) bits.push(`author: ${author.slice(0, 40)}`);
    const prop = /<meta[^>]*property=["']article:(?:published_time|author)["'][^>]*content=["']([^"']+)["']/i.exec(html);
    if (prop) bits.push(prop[1].slice(0, 40));
    const time = /<time[^>]*datetime=["']([^"']+)["']/i.exec(html);
    if (time) bits.push(`time: ${time[1].slice(0, 40)}`);
  }
  const byline = /(written by|updated (?:on|:)|published (?:on|:)|last updated)[^\n.]{0,40}/i.exec(text);
  if (byline) bits.push(clean(byline[0]).slice(0, 60));
  const date = /20\d{2}[-/.年]\d{1,2}[-/.月]\d{1,2}/.exec(text);
  if (!bits.length && date) bits.push(date[0]);
  return bits.slice(0, 2).join(" · ");
}

/* ------------------------------------------------------------------ */
/* robots.txt 解析与判定                                                */
/* ------------------------------------------------------------------ */

interface RobotsGroup {
  bots: string[];
  allow: string[];
  disallow: string[];
  pending: boolean;
}

export function parseRobots(text: string): RobotsGroup[] {
  const groups: RobotsGroup[] = [];
  let current: RobotsGroup | null = null;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;
    const m = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(line);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const value = m[2].trim();
    if (key === "user-agent") {
      if (current && current.pending) current.bots.push(value);
      else {
        current = { bots: [value], allow: [], disallow: [], pending: true };
        groups.push(current);
      }
    } else if (current) {
      current.pending = false;
      if (key === "allow" && value) current.allow.push(value);
      else if (key === "disallow" && value) current.disallow.push(value);
    }
  }
  return groups;
}

export function robotVerdictFor(groups: RobotsGroup[], bot: string): "allowed" | "blocked" | "norules" {
  const g =
    groups.find((gr) => gr.bots.some((b) => b.toLowerCase() === bot.toLowerCase())) ||
    groups.find((gr) => gr.bots.includes("*"));
  if (!g) return "norules";
  let best = -1;
  let verdict: "allowed" | "blocked" | "norules" = "norules";
  for (const r of g.allow) {
    const base = r.replace(/\*.*$/, "");
    if ("/".startsWith(base) && base.length > best) {
      best = base.length;
      verdict = "allowed";
    }
  }
  for (const r of g.disallow) {
    const base = r.replace(/\*.*$/, "");
    if ("/".startsWith(base) && base.length > best) {
      best = base.length;
      verdict = "blocked";
    }
  }
  return verdict;
}

/* ------------------------------------------------------------------ */
/* 四类检查组                                                           */
/* ------------------------------------------------------------------ */

function scoreOf(items: GeoCheck[]): number | null {
  const applicable = items.filter((i) => i.status !== "na");
  if (!applicable.length) return null;
  const earned = applicable.reduce(
    (s, i) => s + (i.status === "pass" ? 1 : i.status === "warn" ? 0.5 : 0),
    0,
  );
  return Math.round((100 * earned) / applicable.length);
}

function naItem(t: UiStrings, id: string, label: string, evidence: string): GeoCheck {
  return { id, label, status: "na", evidence };
}

function crawlerGroup(
  t: UiStrings,
  mode: "html" | "text",
  source: GeoReport["source"],
  robots: GeoFetchFile | null | undefined,
  llms: GeoFetchFile | null | undefined,
): GeoGroup {
  const items: GeoCheck[] = [];
  const naEv = mode === "text" ? t.evNaText : t.evNaPaste;

  // robots.txt 可读性
  if (mode === "text" || source === "paste") {
    items.push(naItem(t, "robots", t.ckRobotsFile, naEv));
  } else if (!robots) {
    items.push({ id: "robots", label: t.ckRobotsFile, status: "na", evidence: t.evRobotsError });
  } else if (robots.status >= 400) {
    items.push({
      id: "robots",
      label: t.ckRobotsFile,
      status: "warn",
      evidence: fmt(t.evRobots404, { status: robots.status }),
      fix: fmt(t.fixRobots404, { lines: ROBOTS_SAMPLE }),
    });
  } else {
    items.push({
      id: "robots",
      label: t.ckRobotsFile,
      status: "pass",
      evidence: fmt(t.evRobotsFound, { status: robots.status, bytes: robots.text.length }),
    });
  }

  // 四个 AI 爬虫的准入
  if (mode === "text" || source === "paste") {
    items.push(naItem(t, "bots", t.ckBots, naEv));
  } else if (!robots) {
    items.push({ id: "bots", label: t.ckBots, status: "na", evidence: t.evRobotsError });
  } else if (robots.status >= 400) {
    items.push({
      id: "bots",
      label: t.ckBots,
      status: "warn",
      evidence: fmt(t.evRobots404, { status: robots.status }),
      fix: fmt(t.fixRobots404, { lines: ROBOTS_SAMPLE }),
    });
  } else {
    const groups = parseRobots(robots.text);
    const blocked: string[] = [];
    const allowed: string[] = [];
    let blanket = false;
    for (const bot of AI_BOTS) {
      const v = robotVerdictFor(groups, bot);
      if (v === "blocked") blocked.push(bot);
      else if (v === "allowed") allowed.push(bot);
      else {
        // 无规则 = 默认放行，但写明更稳
        allowed.push(bot);
      }
    }
    const starGroup = groups.find((g) => g.bots.includes("*"));
    if (
      starGroup &&
      blocked.length === AI_BOTS.length &&
      starGroup.disallow.some((d) => d === "/")
    ) {
      blanket = true;
    }
    if (blanket) {
      items.push({
        id: "bots",
        label: t.ckBots,
        status: "fail",
        evidence: t.evBotsBlanket,
        fix: t.fixBotsBlanket,
      });
    } else if (blocked.length) {
      items.push({
        id: "bots",
        label: t.ckBots,
        status: "fail",
        evidence: fmt(t.evBotsBlocked, {
          blocked: blocked.join(t.listSep),
          allowed: allowed.length ? allowed.join(t.listSep) : "—",
        }),
        fix: fmt(t.fixBots, {
          lines: blocked.map((b) => `User-agent: ${b}\nAllow: /`).join("\n"),
        }),
      });
    } else {
      items.push({ id: "bots", label: t.ckBots, status: "pass", evidence: fmt(t.evBotsAll, { bots: AI_BOTS.join(" / ") }) });
    }
  }

  // llms.txt
  if (mode === "text" || source === "paste") {
    items.push(naItem(t, "llms", t.ckLlms, naEv));
  } else if (!llms) {
    items.push({ id: "llms", label: t.ckLlms, status: "na", evidence: t.evLlmsError });
  } else if (llms.status >= 400) {
    items.push({
      id: "llms",
      label: t.ckLlms,
      status: "warn",
      evidence: fmt(t.evLlms404, { status: llms.status }),
      fix: t.fixLlms,
    });
  } else if (!llms.text.trim()) {
    items.push({ id: "llms", label: t.ckLlms, status: "warn", evidence: fmt(t.evLlms404, { status: llms.status }), fix: t.fixLlms });
  } else {
    items.push({
      id: "llms",
      label: t.ckLlms,
      status: "pass",
      evidence: fmt(t.evLlmsFound, { head: llms.text.trim().slice(0, 60) }),
    });
  }

  return { id: "crawler", label: t.geoGroupCrawler, score: scoreOf(items), items };
}

function schemaGroup(t: UiStrings, mode: "html" | "text", html: string): GeoGroup {
  if (mode !== "html") {
    const naEv = t.evNaText;
    return {
      id: "schema",
      label: t.geoGroupSchema,
      score: null,
      items: [naItem(t, "jsonld", t.ckJsonLd, naEv), naItem(t, "entity", t.ckEntity, naEv)],
    };
  }
  const blocks = jsonLdBlocks(html);
  const types = blocks.flatMap((b) => b.types);
  const invalidAt = blocks.findIndex((b) => !b.valid);
  const micro = hasMicrodata(html);
  const items: GeoCheck[] = [];

  if (!blocks.length) {
    items.push({
      id: "jsonld",
      label: t.ckJsonLd,
      status: "fail",
      evidence: t.evJsonLdNone,
      fix: fmt(t.fixJsonLdNone, { snippet: ORG_SNIPPET }),
    });
  } else if (invalidAt >= 0) {
    items.push({
      id: "jsonld",
      label: t.ckJsonLd,
      status: "fail",
      evidence: fmt(t.evJsonLdInvalid, { n: invalidAt + 1 }),
      fix: t.fixJsonLdInvalid,
    });
  } else {
    items.push({
      id: "jsonld",
      label: t.ckJsonLd,
      status: "pass",
      evidence: fmt(t.evJsonLdValid, { n: blocks.length, types: types.join(", ") || "—" }),
    });
  }

  const entityish = types.filter((ty) => ENTITY_TYPES.test(ty));
  if (entityish.length) {
    items.push({ id: "entity", label: t.ckEntity, status: "pass", evidence: fmt(t.evEntityOk, { types: entityish.join(", ") }) });
  } else if (types.length) {
    items.push({
      id: "entity",
      label: t.ckEntity,
      status: "warn",
      evidence: fmt(t.evEntityThin, { types: types.join(", ") }),
      fix: t.fixEntityThin,
    });
  } else if (micro) {
    items.push({ id: "entity", label: t.ckEntity, status: "warn", evidence: t.evMicrodata, fix: t.fixEntityThin });
  } else {
    items.push({
      id: "entity",
      label: t.ckEntity,
      status: "fail",
      evidence: t.evEntityNone,
      fix: fmt(t.fixJsonLdNone, { snippet: ORG_SNIPPET }),
    });
  }
  return { id: "schema", label: t.geoGroupSchema, score: scoreOf(items), items };
}

function metaGroup(t: UiStrings, mode: "html" | "text", html: string): GeoGroup {
  if (mode !== "html") {
    const naEv = t.evNaText;
    return {
      id: "meta",
      label: t.geoGroupMeta,
      score: null,
      items: [
        naItem(t, "title", t.ckTitle, naEv),
        naItem(t, "description", t.ckDescription, naEv),
        naItem(t, "metarobots", t.ckMetaRobots, naEv),
        naItem(t, "h1", t.ckH1, naEv),
        naItem(t, "headings", t.ckHeadings, naEv),
      ],
    };
  }
  const items: GeoCheck[] = [];

  const title = titleText(html);
  if (title === null) {
    items.push({ id: "title", label: t.ckTitle, status: "fail", evidence: t.evTitleNone, fix: t.fixTitleNone });
  } else {
    const len = title.length;
    const ok = len >= 15 && len <= 65;
    items.push({
      id: "title",
      label: t.ckTitle,
      status: ok ? "pass" : "warn",
      evidence: fmt(t.evTitleOk, { len, text: title.slice(0, 80) }),
      fix: ok ? undefined : fmt(t.fixTitleLen, { len }),
    });
  }

  const desc = metaContent(html, "description");
  if (desc === null || desc.trim() === "") {
    items.push({ id: "description", label: t.ckDescription, status: "warn", evidence: t.evDescNone, fix: t.fixDesc });
  } else {
    const len = desc.length;
    const ok = len >= 70 && len <= 160;
    items.push({
      id: "description",
      label: t.ckDescription,
      status: ok ? "pass" : "warn",
      evidence: fmt(t.evDescOk, { len, text: desc.slice(0, 80) }),
      fix: ok ? undefined : t.fixDesc,
    });
  }

  const metaRobots = metaContent(html, "robots");
  if (metaRobots && /noindex/i.test(metaRobots)) {
    items.push({
      id: "metarobots",
      label: t.ckMetaRobots,
      status: "fail",
      evidence: fmt(t.evMetaRobots, { content: metaRobots.slice(0, 60) }),
      fix: t.fixMetaRobots,
    });
  } else if (metaRobots && /nofollow/i.test(metaRobots)) {
    items.push({
      id: "metarobots",
      label: t.ckMetaRobots,
      status: "warn",
      evidence: fmt(t.evMetaRobots, { content: metaRobots.slice(0, 60) }),
      fix: t.fixMetaRobots,
    });
  } else {
    items.push({ id: "metarobots", label: t.ckMetaRobots, status: "pass", evidence: t.evMetaRobotsNone });
  }

  const outline = headingOutline(html);
  const h1s = outline.filter((h) => h.level === 1);
  if (h1s.length === 0) {
    items.push({ id: "h1", label: t.ckH1, status: "fail", evidence: t.evH1None, fix: t.fixH1None });
  } else if (h1s.length > 1) {
    items.push({
      id: "h1",
      label: t.ckH1,
      status: "warn",
      evidence: fmt(t.evH1, { n: h1s.length, text: h1s.map((h) => h.text).join(" | ").slice(0, 80) }),
      fix: t.fixH1Multi,
    });
  } else {
    items.push({ id: "h1", label: t.ckH1, status: "pass", evidence: fmt(t.evH1, { n: 1, text: h1s[0].text.slice(0, 80) }) });
  }

  const skip = outline.some((h, idx) => idx > 0 && h.level > outline[idx - 1].level + 1);
  const hasH2 = outline.some((h) => h.level === 2);
  const outlineStr = outline
    .slice(0, 6)
    .map((h) => `h${h.level} ${h.text.slice(0, 24)}`)
    .join(" · ");
  if (skip) {
    items.push({ id: "headings", label: t.ckHeadings, status: "warn", evidence: fmt(t.evHeadingsSkip, { outline: outlineStr }), fix: t.fixHeadingsSkip });
  } else if (!hasH2) {
    items.push({ id: "headings", label: t.ckHeadings, status: "warn", evidence: fmt(t.evHeadingsFlat, { outline: outlineStr }), fix: t.fixHeadingsFlat });
  } else {
    items.push({ id: "headings", label: t.ckHeadings, status: "pass", evidence: fmt(t.evHeadingsOk, { outline: outlineStr }) });
  }

  return { id: "meta", label: t.geoGroupMeta, score: scoreOf(items), items };
}

function quotableGroup(
  t: UiStrings,
  mode: "html" | "text",
  html: string,
  text: string,
  jsonLdTypes: string[],
  ownHost?: string,
): GeoGroup {
  const words = countWords(text);
  const items: GeoCheck[] = [];

  const wcStatus = words >= 300 ? "pass" : words >= 150 ? "warn" : "fail";
  items.push({
    id: "wordcount",
    label: t.ckWordCount,
    status: wcStatus,
    evidence: fmt(t.evWords, { n: words, chars: text.length }),
    fix: wcStatus === "pass" ? undefined : fmt(t.fixWords, { n: words }),
  });

  const paras = paragraphCount(html, text, mode);
  items.push({
    id: "paras",
    label: t.ckParas,
    status: paras >= 3 ? "pass" : "fail",
    evidence: fmt(t.evParas, { n: paras }),
    fix: paras >= 3 ? undefined : fmt(t.fixParas, { n: paras }),
  });

  const qa = qaSignals(html, text, mode, jsonLdTypes);
  items.push({
    id: "qa",
    label: t.ckQa,
    status: qa >= 1 ? "pass" : "warn",
    evidence: qa >= 1 ? fmt(t.evQa, { n: qa }) : t.evQaNone,
    fix: qa >= 1 ? undefined : t.fixQa,
  });

  const stats = statSentences(text);
  items.push({
    id: "stats",
    label: t.ckStats,
    status: stats.length >= 1 ? "pass" : "warn",
    evidence: stats.length ? fmt(t.evStats, { sample: stats[0].slice(0, 80) }) : t.evStatsNone,
    fix: stats.length ? undefined : t.fixStats,
  });

  const authorDate = authorDateSignals(html, text, mode);
  items.push({
    id: "authordate",
    label: t.ckAuthorDate,
    status: authorDate ? "pass" : "warn",
    evidence: authorDate ? fmt(t.evAuthorDate, { sample: authorDate }) : t.evAuthorDateNone,
    fix: authorDate ? undefined : t.fixAuthorDate,
  });

  if (mode !== "html") {
    items.push(naItem(t, "citations", t.ckCitations, t.evNaText));
  } else {
    const links = externalLinkCount(html, ownHost);
    items.push({
      id: "citations",
      label: t.ckCitations,
      status: links >= 1 ? "pass" : "warn",
      evidence: links >= 1 ? fmt(t.evCitations, { n: links }) : t.evCitationsNone,
      fix: links >= 1 ? undefined : t.fixCitations,
    });
  }

  return { id: "quotable", label: t.geoGroupQuotable, score: scoreOf(items), items };
}

/* ------------------------------------------------------------------ */
/* 入口：整页体检                                                       */
/* ------------------------------------------------------------------ */

export function auditPage(input: AuditInput, t: UiStrings): GeoReport {
  const mode: "html" | "text" = input.html ? "html" : "text";
  const source: GeoReport["source"] = input.finalUrl ? "url" : input.html ? "paste" : "text";
  const html = mode === "html" ? input.html || "" : "";
  const text = mode === "html" ? visibleText(html) : (input.text || "").trim();
  const words = countWords(text);
  const types = mode === "html" ? jsonLdBlocks(html).flatMap((b) => b.types) : [];

  const groups = [
    crawlerGroup(t, mode, source, input.robots, input.llms),
    schemaGroup(t, mode, html),
    metaGroup(t, mode, html),
    quotableGroup(t, mode, html, text, types, input.finalUrl ? safeHost(input.finalUrl) : undefined),
  ];

  const scored = groups.filter((g) => g.score !== null) as (GeoGroup & { score: number })[];
  const total = scored.length
    ? Math.round(scored.reduce((s, g) => s + g.score, 0) / scored.length)
    : null;

  return {
    mode,
    source,
    targetUrl: input.targetUrl,
    finalUrl: input.finalUrl,
    httpStatus: input.httpStatus,
    contentType: input.contentType,
    robots: input.robots ?? null,
    llms: input.llms ?? null,
    wordCount: words,
    title: mode === "html" ? titleText(html) || undefined : undefined,
    fetchedAt: Date.now(),
    groups,
    total,
    nonMeasurable: groups.filter((g) => g.score === null).map((g) => g.label),
  };
}

function safeHost(url: string): string | undefined {
  try {
    return new URL(url).hostname;
  } catch {
    return undefined;
  }
}

/* ------------------------------------------------------------------ */
/* 导出                                                                 */
/* ------------------------------------------------------------------ */

export function reportToJson(report: GeoReport): string {
  return JSON.stringify(report, null, 2);
}

export function reportToMarkdown(report: GeoReport, t: UiStrings, targetLabel: string): string {
  const lines: string[] = [];
  lines.push(`# ${t.geoReportLabel} — ${targetLabel}`);
  lines.push("");
  lines.push(`- ${t.geoTotal}: ${report.total === null ? "—" : `${report.total}/100`}`);
  lines.push(`- ${new Date(report.fetchedAt).toISOString()}`);
  if (report.finalUrl) lines.push(`- URL: ${report.finalUrl}`);
  if (report.nonMeasurable.length) lines.push(`- ${t.geoStatusNa}: ${report.nonMeasurable.join(t.listSep)}`);
  lines.push("");
  for (const g of report.groups) {
    lines.push(`## ${g.label}${g.score === null ? "" : ` — ${g.score}/100`}`);
    lines.push("");
    for (const item of g.items) {
      lines.push(`- [${statusWord(t, item.status)}] ${item.label}`);
      lines.push(`  ${t.geoEvidenceLabel}: ${item.evidence.replace(/\n/g, " / ")}`);
      if (item.fix) lines.push(`  ${t.geoFixLabel}: ${item.fix.replace(/\n/g, " / ")}`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

export function reportSummary(report: GeoReport, t: UiStrings, targetLabel: string): string {
  const parts = report.groups.map((g) => `${g.label} ${g.score === null ? t.geoStatusNa : `${g.score}`}`);
  const failing = report.groups
    .flatMap((g) => g.items.filter((i) => i.status === "fail" || i.status === "warn"))
    .length;
  return `${t.geoReportLabel} — ${targetLabel}: ${t.geoTotal} ${report.total === null ? "—" : `${report.total}/100`} | ${parts.join(" | ")} | ${t.geoFirstFixes}: ${failing}`;
}
