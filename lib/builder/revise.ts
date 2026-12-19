// 本机改稿（Revise this draft）—— 纯函数，无网络、无模型、不执行任意代码。
// 把一句自然语言指令映射到 SiteSpec 的白名单字段：先识别明确意图，
// 再把提取出的字符串写进固定字段；识别不了时保留原稿（返回 reason）。
// 英文为主，兼容常用中文指令。只做"改"，绝不重新生成整站。
import type { SiteSpec } from "./spec";
import { normalizeModules } from "./spec";

export type ReviseChange = { label: string; before: string; after: string };

export type ReviseOutcome =
  | { ok: true; spec: SiteSpec; changes: ReviseChange[]; unmatched: string[] }
  | { ok: false; reason: "empty" | "unknown" | "unchanged" | "badColor" | "badUrl" | "badEmail" };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HTTPS_RE = /^https:\/\/[^\s]+\.[^\s]+/i;
const CJK = /[\u4e00-\u9fff]/;

const cap = (v: string, n: number) => (v.length > n ? v.slice(0, n - 1) + "…" : v);
const stripEdgePunct = (v: string) => v.replace(/["“”'']+$/g, "").replace(/[。.,;；!！]+$/g, "").trim();

/** 去掉礼貌引导词与连接词，让意图匹配只看核心指令。 */
const clean = (clause: string) =>
  clause
    .trim()
    .replace(/^(?:请|麻烦|帮忙|帮我|帮|麻烦你|please\s+|pls\.?\s+|could you\s+|help me\s+)/i, "")
    .replace(/^(?:and|also|then|再|然后|另外|还有|同时)\s*/i, "")
    .trim();

/** #abc → #aabbcc；其余非法输入返回 null。 */
function normalizeHex(v: string): string | null {
  let s = v.trim();
  if (!/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(s)) return null;
  if (s.length === 4) s = "#" + s.slice(1).split("").map((c) => c + c).join("");
  return s.toLowerCase();
}

type Step = { spec: SiteSpec; changes: ReviseChange[] } | { error: "badColor" | "badUrl" | "badEmail" } | null;
type Handler = (clause: string, spec: SiteSpec) => Step;

const unchanged = (spec: SiteSpec): Step => ({ spec, changes: [] });

/** 改品牌名 */
const stepBrand: Handler = (clause, spec) => {
  const m =
    clause.match(/\b(?:rename (?:the |my |our )?(?:brand|business|company|studio|site|website)(?: name)?|change (?:the |my |our )?brand(?: name)?|call (?:the |my |our )?(?:brand|business|site))(?: to|:) (.+)/i) ||
    clause.match(/(?:把)?(?:品牌|品牌名|品牌名称|店名|公司名|名称|名字)\s*(?:改名|更名|改|换|设|设置)(?:成|为|作|做|一下)?\s*[:：]?\s*(.+)/) ||
    clause.match(/(?:改名为|改名叫|更名为|名字改为|名称改为)\s*[:：]?\s*(.+)/);
  if (!m) return null;
  const value = cap(stripEdgePunct(m[1]), 60);
  if (!value) return null;
  if (value === spec.brand) return unchanged(spec);
  return {
    spec: { ...spec, brand: value },
    changes: [{ label: "Brand name", before: spec.brand, after: value }],
  };
};

/** 改标题/标语 */
const stepTagline: Handler = (clause, spec) => {
  const m =
    clause.match(/\b(?:change|set|update|replace) (?:the |my |our )?(?:site |page |hero )?(?:title|tagline|headline|slogan)(?: text)? (?:to|as) (.+)/i) ||
    clause.match(/(?:把)?(?:标题|标语|口号|副标题)\s*(?:改|换|设|设置|更新)(?:成|为|作|一下)?\s*[:：]?\s*(.+)/);
  if (!m) return null;
  const value = cap(stripEdgePunct(m[1]), 120);
  if (!value) return null;
  if (value === spec.tagline) return unchanged(spec);
  return {
    spec: { ...spec, tagline: value },
    changes: [{ label: "Tagline", before: spec.tagline, after: value }],
  };
};

/** 改主色为指定 #hex（背景/文字/主色） */
const stepColor: Handler = (clause, spec) => {
  const strict =
    clause.match(/\b(?:change|set|switch|make)\s+(?:the\s+|my\s+)?(background|bg|backdrop|text|foreground|body\s+text|main|primary|accent|brand)?\s*colou?r\s*(?:to|as)\s*(#[0-9a-f]{3}(?:[0-9a-f]{3})?)\b/i) ||
    clause.match(/(?:把)?(背景|底色|正文|文字|主色|强调色|品牌色)?\s*色?(?:值)?\s*(?:改|换|调|设)(?:成|为|作|一下)?\s*[:：]?\s*(#[0-9a-f]{3}(?:[0-9a-f]{3})?)\b/i);
  if (!strict) {
    // 意图明确（改颜色）但值不是合法 #hex：明确拒绝，而不是当作未识别。
    const loose =
      clause.match(/\b(?:change|set|switch|make)\s+(?:the\s+|my\s+)?(?:background|bg|backdrop|text|foreground|main|primary|accent|brand)?\s*colou?r\s*(?:to|as|值?改为|值?改成)\s*(#[^\s,.，。;；]+)/i) ||
      clause.match(/(?:背景|底色|正文|文字|主色|强调色|品牌色)色?(?:值)?\s*(?:改|换|调|设)(?:成|为|作)?\s*[:：]?\s*(#[^\s,.，。;；]+)/i);
    return loose ? { error: "badColor" } : null;
  }
  const m = strict;
  const hex = normalizeHex(m[2]);
  if (!hex) return { error: "badColor" };
  const word = (m[1] ?? "").toLowerCase().replace(/\s+/g, " ");
  const key: "background" | "text" | "accent" =
    /^(background|bg|backdrop|背景|底色)$/.test(word)
      ? "background"
      : /^(text|foreground|body text|正文|文字)$/.test(word)
        ? "text"
        : "accent";
  if (spec.colors[key].toLowerCase() === hex) return unchanged(spec);
  return {
    spec: { ...spec, colors: { ...spec.colors, [key]: hex } },
    changes: [
      {
        label: key === "accent" ? "Accent color" : key === "background" ? "Background color" : "Text color",
        before: spec.colors[key],
        after: hex,
      },
    ],
  };
};

/** 自然极简风：只改配色，不杜撰内容 */
const stepMinimal: Handler = (clause, spec) => {
  const zh = /自然/.test(clause) && /(极简|简约|简洁|素雅)/.test(clause);
  const en = /\bnatural\b/i.test(clause) && /\b(minimal\w*|simple|clean|scandinavian|scandi|calm|soft)\b/i.test(clause);
  if (!zh && !en) return null;
  const palette = { background: "#f6f5f0", text: "#2e2e2a", accent: "#6b8f71" };
  if (
    spec.colors.background.toLowerCase() === palette.background &&
    spec.colors.text.toLowerCase() === palette.text &&
    spec.colors.accent.toLowerCase() === palette.accent
  ) {
    return unchanged(spec);
  }
  return {
    spec: { ...spec, colors: palette },
    changes: [
      { label: "Background color", before: spec.colors.background, after: palette.background },
      { label: "Text color", before: spec.colors.text, after: palette.text },
      { label: "Accent color", before: spec.colors.accent, after: palette.accent },
    ],
  };
};

const MODULE_WORDS: [RegExp, "services" | "contact" | "inquiry"][] = [
  [/^(inquiry|quote|enquir)/i, "inquiry"],
  [/^contact/i, "contact"],
  [/^询盘/, "inquiry"],
  [/^联系/, "contact"],
];
const moduleOf = (word: string): "services" | "contact" | "inquiry" => {
  for (const [re, key] of MODULE_WORDS) if (re.test(word)) return key;
  return "services";
};

/** 隐藏或显示 服务/联系/询盘 模块 */
const stepModules: Handler = (clause, spec) => {
  const enHide = clause.match(
    /\b(?:hide|remove|drop|turn off|disable) (?:the |my |our )?(services?(?: section)?|contact(?: section| info(?:rmation)?| details)?|inquiry(?: form)?|quote(?: form)?|enquir(?:y|ies)(?: form)?)/i,
  );
  const enShow = clause.match(
    /\b(?:show|restore|turn on|enable|bring back|add back) (?:the |my |our )?(services?(?: section)?|contact(?: section| info(?:rmation)?| details)?|inquiry(?: form)?|quote(?: form)?|enquir(?:y|ies)(?: form)?)/i,
  );
  const zhHide = clause.match(/(?:隐藏|去掉|移除|关闭|删掉|不要)(?:了)?(服务|联系(?:方式|信息)?|询盘(?:表单)?)/);
  const zhShow = clause.match(/(?:显示|恢复|开启|加回|重新显示)(服务|联系(?:方式|信息)?|询盘(?:表单)?)/);
  const word = (enHide?.[1] ?? enShow?.[1] ?? zhHide?.[1] ?? zhShow?.[1] ?? "").trim();
  if (!word) return null;
  const on = Boolean(enShow ?? zhShow);
  const target = moduleOf(word);
  const current = normalizeModules(spec);
  if (current[target] === on) return unchanged(spec);
  const label = target === "inquiry" ? "Inquiry form section" : target === "contact" ? "Contact section" : "Services section";
  return {
    spec: { ...spec, modules: { ...current, [target]: on } },
    changes: [{ label, before: on ? "hidden" : "shown", after: on ? "shown" : "hidden" }],
  };
};

/** 改服务地区 */
const stepArea: Handler = (clause, spec) => {
  const m =
    clause.match(/\b(?:change|set|update|narrow|expand) (?:the |my |our )?service (?:area|region|location)s? (?:to|as) (.+)/i) ||
    clause.match(/\bservice (?:area|region|location)s?[:：]\s*(.+)/i) ||
    clause.match(/(?:把)?服务(?:地区|区域|范围)\s*(?:改|换|设|设置|更新|定)?(?:成|为|作|在|到|是)?\s*[:：]?\s*(.+)/);
  if (!m) return null;
  const value = cap(stripEdgePunct(m[1]), 80);
  if (!value) return null;
  const before = spec.serviceArea ?? "";
  if (before === value) return unchanged(spec);
  return { spec: { ...spec, serviceArea: value }, changes: [{ label: "Service area", before, after: value }] };
};

/** 添加一条 FAQ（问题 + 答案都要有） */
const stepFaq: Handler = (clause, spec) => {
  const m =
    clause.match(/\b(?:add|append) (?:an? )?faq(?:\s*question)?\s*[:：]?\s*(.+)$/i) ||
    clause.match(/(?:添加|新增|加)(?:一个|一项)?(?:常见问题|问答)\s*[:：]?\s*(.+)$/);
  if (!m) return null;
  const rest = m[1].trim();
  let q = "";
  let a = "";
  const ans = rest.match(/^(.+?)\s+(?:answers?\s*(?:is|are)|answer|答案|回答)\s*(?:is|:|为|是|：)?\s*(.+)$/i);
  const dash = rest.match(/^(.+?)\s*[—–]\s*(.+)$/);
  const qa = rest.match(/^(?:q|question)\s*[:：]\s*(.+?)\s+(?:a|answer)\s*[:：]\s*(.+)$/i);
  if (qa) {
    q = qa[1];
    a = qa[2];
  } else if (ans) {
    q = ans[1];
    a = ans[2];
  } else if (dash) {
    q = dash[1];
    a = dash[2];
  }
  q = cap(stripEdgePunct(q.trim()), 160);
  a = cap(stripEdgePunct(a.trim()), 400);
  if (!q || !a) {
    // 意图明确但问答不全：不改稿，由界面提示需同时给出问题与答案。
    return unchanged(spec);
  }
  // 同问同答（忽略首尾空格与大小写）已存在：不重复追加。
  const key = (s: string) => s.trim().toLowerCase();
  if ((spec.faqs ?? []).some((f) => key(f.q) === key(q) && key(f.a) === key(a))) {
    return unchanged(spec);
  }
  const label = "FAQ";
  return {
    spec: { ...spec, faqs: [...(spec.faqs ?? []), { q, a }] },
    changes: [{ label, before: `${(spec.faqs ?? []).length} FAQs`, after: `+1 — ${q}` }],
  };
};

/** 添加一项服务（不重排既有服务） */
const stepAddService: Handler = (clause, spec) => {
  const zh = clause.match(/(?:新增|添加|增加|只加|只?加上?|加)(?:一个|一项|个|项|上)?([^，,。;；]+?)服务/);
  const en = clause.match(/\badd (?:an? |one )?(.{2,60}?) services?\b/i);
  if (!zh && !en) return null;
  const name = cap(stripEdgePunct(zh ? zh[1] : en![1]), 60);
  if (!name) return null;
  // 同名服务（忽略首尾空格与大小写）已存在：不重复追加。
  const key = (s: string) => s.trim().toLowerCase();
  if (spec.services.some((s) => key(s.name) === key(name))) return unchanged(spec);
  // 描述留空：编辑器用 placeholder 提示，导出页跳过空描述，绝不把编辑提示写进稿件。
  const body = "";
  return {
    spec: { ...spec, services: [...spec.services, { name, body }] },
    changes: [
      {
        label: "Services",
        before: `${spec.services.length} services`,
        after: `${spec.services.length + 1} services — added "${name}"`,
      },
    ],
  };
};

/** 设置 https 预约链接 */
const stepBooking: Handler = (clause, spec) => {
  const m =
    clause.match(/\b(?:set|change|use|add|update) (?:the |my |our )?booking (?:link|url|page)(?: to)?[:：]?\s*(https?:\/\/\S+|www\.\S+)/i) ||
    clause.match(/\bbooking (?:link|url|page)\s*(?:is|to)?[:：]?\s*(https?:\/\/\S+)/i) ||
    clause.match(/(?:预约|预订)链接\s*(?:设为|设置为|改成|改为|换成|是|设|:|：)?\s*(https?:\/\/\S+)/);
  if (!m) return null;
  let url = stripEdgePunct(m[1].trim());
  if (/^www\./i.test(url)) url = "https://" + url;
  if (!HTTPS_RE.test(url)) return { error: "badUrl" };
  const before = spec.booking?.url ?? "";
  if (before === url) return unchanged(spec);
  return {
    spec: { ...spec, booking: { url, email: spec.booking?.email ?? "" } },
    changes: [{ label: "Booking link", before: before || "(empty)", after: url }],
  };
};

/** 改联系邮箱 */
const stepEmail: Handler = (clause, spec) => {
  const m =
    clause.match(/\b(?:change|set|use|update) (?:the |my |our )?(?:contact |consultation |consult )?e-?mail(?: address)? (?:to|as) ([^\s,，;；]+)/i) ||
    clause.match(/(?:联系|咨询|接收)?邮箱\s*(?:地址)?\s*(?:改|换|设|更)(?:成|为|作|置为|一下)?\s*[:：]?\s*([^\s@]+@[^\s@]+\.[^\s@]+)/);
  if (!m) return null;
  const value = stripEdgePunct(m[1].trim());
  if (!EMAIL_RE.test(value)) return { error: "badEmail" };
  if (spec.contact.email === value) return unchanged(spec);
  return {
    spec: { ...spec, contact: { ...spec.contact, email: value } },
    changes: [{ label: "Contact email", before: spec.contact.email, after: value }],
  };
};

// 每个短句最多命中一个意图；顺序即优先级（更具体的在前）。
const HANDLERS: Handler[] = [
  stepBrand,
  stepTagline,
  stepMinimal,
  stepColor,
  stepModules,
  stepArea,
  stepFaq,
  stepAddService,
  stepBooking,
  stepEmail,
];

function applyClause(clause: string, spec: SiteSpec): Step {
  const c = clean(clause);
  if (!c) return null;
  for (const handler of HANDLERS) {
    const r = handler(c, spec);
    if (r !== null) return r;
  }
  return null;
}

/**
 * 修改草稿：解析一句话指令并只改动命中的白名单字段。
 * 保留未提及的一切（地区/服务/FAQ/联系及用户既有编辑）；
 * 未识别时返回原样（调用方据此保留原稿并提示能做什么）。
 */
export function reviseDraft(spec: SiteSpec, message: string): ReviseOutcome {
  const text = String(message ?? "").trim().slice(0, 500);
  if (!text) return { ok: false, reason: "empty" };
  // 分句：中文句读直接切；英文逗号只在其后跟着另一条指令动词时才切，
  // 避免把 "Portland, Oregon" 这类地名切开。
  const clauses = text
    .split(/[。；;\n]|，/)
    .flatMap((part) =>
      part.split(
        /,\s*(?=(?:and\s+then\s+|and\s+)?(?:add|change|set|hide|show|remove|rename|update|use|restore|enable|turn|新增|添加|增加|隐藏|显示|恢复|去掉|移除|把|改|设置|只?加))/i,
      ),
    )
    .map((s) => s.trim())
    .filter(Boolean);
  let next = spec;
  const changes: ReviseChange[] = [];
  const unmatched: string[] = [];
  let recognized = 0;
  let error: "badColor" | "badUrl" | "badEmail" | null = null;
  for (const clause of clauses) {
    const r = applyClause(clause, next);
    if (r === null) {
      unmatched.push(clause);
      continue;
    }
    if ("error" in r) {
      error = r.error;
      break;
    }
    recognized += 1;
    next = r.spec;
    changes.push(...r.changes);
  }
  if (error) return { ok: false, reason: error };
  if (changes.length === 0) {
    // 意图被识别但没有实际改动（如显示一个已显示的模块）：明确说“没有改变”，不算未识别。
    if (recognized > 0) return { ok: false, reason: "unchanged" };
    return { ok: false, reason: "unknown" };
  }
  return { ok: true, spec: next, changes, unmatched };
}
