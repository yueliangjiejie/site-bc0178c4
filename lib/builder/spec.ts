// Builder workbench — site spec and sample content.
// Everything runs locally (in the browser): presets, one-sentence inference and
// drafts never leave the visitor's device, need no sign-in and make no /api
// calls. Preview and export share render.ts. The builder page ships in English
// (site default); Chinese sentences are still inferred with the Chinese hints.

export type SiteSpec = {
  action?: string;
  /** Industry id: drives the sample services and hero art */
  industry: IndustryId;
  brand: string;
  /** One-line brand statement (subheading under the hero title) */
  tagline: string;
  /** Brand and business description (hero lede + meta description) */
  description: string;
  /** Services / products: the "Services" section of the generated site */
  services: { name: string; body: string }[];
  /** Contact details: whichever fields are filled are shown */
  contact: { phone: string; email: string; wechat: string; address: string };
  /** Colors: page background, body text, accent (buttons/links/emphasis) */
  colors: { background: string; text: string; accent: string };
  /** Hero illustration (hand-drawn SVG style) */
  heroArt: HeroArtId;
  /**
   * Which sections the generated site includes (Services / Contact details /
   * Inquiry form; the hero always stays). Optional so drafts saved before this
   * field existed keep loading: missing modules mean "every section on".
   */
  modules?: SiteModules;
  /** Service area the business serves (shown in copy and emitted as JSON-LD areaServed) */
  serviceArea?: string;
  /** Target customer: who the business serves (edit, shown in the hero lede) */
  audience?: string;
  /** Visible FAQ section; a matching FAQPage JSON-LD is emitted from it */
  faqs?: Faq[];
  /** Optional SEO overrides; when empty the title/description fall back to the brand fields */
  seoTitle?: string;
  seoDescription?: string;
  /** Consultation channel: an https booking/inquiry link, else an email address (mailto) */
  booking?: { url?: string; email?: string };
  /** Optional: the visitor's published website https URL; handed to the GEO workbench only when the visitor opens it */
  publishedUrl?: string;
  /** Structured data (Organization/Service JSON-LD) is emitted once the user confirms the brand/service facts */
  structured?: boolean;
};

/** One visible question and its answer. */
export type Faq = { q: string; a: string };

export type SiteModules = { services: boolean; contact: boolean; inquiry: boolean };

export const ALL_MODULES_ON: SiteModules = { services: true, contact: true, inquiry: true };

/** Older drafts have no modules field — treat that as every section on. */
export function normalizeModules(spec: Pick<SiteSpec, "modules">): SiteModules {
  return spec.modules ? { ...ALL_MODULES_ON, ...spec.modules } : { ...ALL_MODULES_ON };
}

export type IndustryId = "garden" | "trade" | "design" | "software" | "generic";
export type HeroArtId = "mountains" | "waves" | "studio" | "code";

export const HERO_ART_LABEL: Record<HeroArtId, string> = {
  mountains: "Mountains (hand-drawn)",
  waves: "Sea-route waves",
  studio: "Studio composition",
  code: "Code window",
};

export const INDUSTRY_LABEL: Record<IndustryId, string> = {
  garden: "Gardens & home",
  trade: "Trade & wholesale",
  design: "Design studio",
  software: "Software product",
  generic: "General business",
};

const PRESETS: Record<IndustryId, Omit<SiteSpec, "industry">> = {
  garden: {
    brand: "Harborline Gardens",
    tagline: "Give the yard back to everyday life",
    description:
      "Harborline Gardens designs and cares for compact gardens: low-maintenance planting, hand-drawn plans and four-season care, so small yards and balconies look alive all year.",
    services: [
      { name: "Garden design", body: "A hand-drawn plan after the first visit: planting, paths and seating settled in one pass." },
      { name: "Planting plans", body: "Low-maintenance plants chosen for your light and aspect, with color in every season." },
      { name: "Seasonal care", body: "A quarterly care plan on site: pruning, feeding and pest prevention." },
    ],
    contact: { phone: "(206) 555-0142", email: "hello@harborline.example", wechat: "", address: "Seattle, WA" },
    colors: { background: "#f6f5f0", text: "#26332a", accent: "#3f7d4e" },
    heroArt: "mountains",
  },
  trade: {
    brand: "Bridgehead Trading",
    tagline: "Wholesale and custom manufacturing for overseas buyers",
    description:
      "Bridgehead Trading supplies overseas wholesalers and brands: OEM/ODM custom manufacturing, low minimum orders, and end-to-end export paperwork and logistics follow-up.",
    services: [
      { name: "OEM / ODM manufacturing", body: "Samples built to the buyer's drawings and specs; sample timing agreed per order." },
      { name: "Low minimum orders", body: "Pilot orders accepted, mixed styles in one container." },
      { name: "Export & logistics", body: "Customs paperwork, sea and air freight options tracked end to end." },
    ],
    contact: { phone: "+1 (555) 010-8888", email: "sales@bridgehead.example", wechat: "", address: "Ningbo, China" },
    colors: { background: "#f4f7fb", text: "#1e2b3c", accent: "#1f6fb2" },
    heroArt: "waves",
  },
  design: {
    brand: "Fieldnote Studio",
    tagline: "A complete visual system for small brands",
    description:
      "Fieldnote Studio works with new brands and small shops: logo and VI, packaging and menus, storefront collateral — one visual system managed from start to finish.",
    services: [
      { name: "Brand VI", body: "Logo, type, color and usage rules, delivered as one complete file set." },
      { name: "Packaging & print", body: "Package structure and print collateral, managed through to the finished piece." },
      { name: "Storefront collateral", body: "Menus, signs, cards and displays in one consistent style." },
    ],
    contact: { phone: "(212) 555-0137", email: "hi@fieldnote.example", wechat: "", address: "Brooklyn, NY" },
    colors: { background: "#f7f4f1", text: "#2b2622", accent: "#b05c3f" },
    heroArt: "studio",
  },
  software: {
    brand: "Ledgerlite",
    tagline: "Lightweight tools for small teams",
    description:
      "Ledgerlite builds lightweight data tools for teams of 5–50: spreadsheet-style web apps with no deployment step, an open API and private data export.",
    services: [
      { name: "Web spreadsheet apps", body: "Turn a spreadsheet into a small team app — no deployment needed." },
      { name: "Open API", body: "REST API and webhooks that plug into the systems you already run." },
      { name: "Data export", body: "Export all of your data at any time — your data stays yours to download." },
    ],
    contact: { phone: "", email: "support@ledgerlite.example", wechat: "", address: "" },
    colors: { background: "#f3f6fa", text: "#1c2430", accent: "#2563eb" },
    heroArt: "code",
  },
  generic: {
    brand: "Sample Business",
    tagline: "One sentence is enough to draft this site",
    description:
      "This is a business-site draft generated by the builder: it introduces the business, lists services and leaves contact details, and you can keep editing and export it.",
    services: [
      { name: "Core offer", body: "Say clearly what you sell and who you serve." },
      { name: "Why choose us", body: "One reason customers pick you over the alternative." },
      { name: "Contact", body: "Say clearly how people can reach you." },
    ],
    contact: { phone: "", email: "hello@example.com", wechat: "", address: "" },
    colors: { background: "#f4f6f8", text: "#222831", accent: "#2563eb" },
    heroArt: "mountains",
  },
};

export const DEFAULT_SPEC: SiteSpec = presetFor("garden");

export function presetFor(industry: IndustryId): SiteSpec {
  return { industry, ...PRESETS[industry], modules: { ...ALL_MODULES_ON } };
}

/** Chinese industry keywords → industry (most word hits wins) */
const INDUSTRY_HINTS: { industry: IndustryId; words: string[] }[] = [
  { industry: "trade", words: ["外贸", "出口", "跨境", "批发", "询盘", "B2B", "b2b", "工厂", "供货", "OEM", "odm", "阿里", "亚马逊"] },
  { industry: "design", words: ["设计", "工作室", "摄影", "视觉", "品牌设计", "装修", "室内", "插画", "画"] },
  { industry: "software", words: ["软件", "SaaS", "saas", "App", "app", "应用", "开发者", "系统", "工具", "小程序", "IT", "科技"] },
  { industry: "garden", words: ["庭院", "园艺", "花园", "绿植", "院子", "阳台", "景观", "养护"] },
];

/**
 * English industry hints, scored by weight. Concrete businesses (garden,
 * gardens, landscaping) carry more weight than the generic words studio and
 * design, so "Harbor Studio designs compact gardens" lands on garden, not
 * design. Matching is case-insensitive with whole-word boundaries.
 */
const EN_INDUSTRY_HINTS: { industry: IndustryId; weight: number; words: RegExp[] }[] = [
  {
    industry: "garden",
    weight: 3,
    words: [/\bgardens?\b/i, /\bgardening\b/i, /\blandscap(?:e|ing|er)\b/i, /\blawns?\b/i, /\byard\b/i, /\bplant(?:s|ing|ings)?\b/i, /\bhardscape\b/i],
  },
  {
    industry: "software",
    weight: 2,
    words: [/\bsoftware\b/i, /\bsaas\b/i, /\bapps?\b/i, /\bdevelopers?\b/i, /\bdevelopments?\b/i, /\btools?\b/i, /\bplatforms?\b/i],
  },
  {
    industry: "trade",
    weight: 2,
    words: [/\bwholesale\b/i, /\bexports?(?:er|ing)?\b/i, /\bimports?(?:er)?\b/i, /\bmanufactur(?:e|es|er|ers|ing)\b/i, /\bfactories?\b/i, /\bsuppliers?\b/i, /\bsourcing\b/i, /\bOEM\b/i, /\bODM\b/i, /\bB2B\b/i],
  },
  {
    industry: "design",
    weight: 1,
    words: [/\bstudios?\b/i, /\bdesign(?:s|er|ers|ing|ed)?\b/i, /\bgraphic\b/i, /\bbranding\b/i, /\bphotograph(?:y|er|ers)?\b/i, /\billustrat(?:or|ion)s?\b/i, /\bvisuals?\b/i],
  },
];

/** Hero art keywords (can be set independently of the industry colors) */
const ART_HINTS: { art: HeroArtId; words: string[] }[] = [
  { art: "waves", words: ["海", "船", "港", "外贸", "跨境", "出口"] },
  { art: "studio", words: ["设计", "画", "视觉", "摄影"] },
  { art: "code", words: ["软件", "代码", "SaaS", "saas", "应用", "系统", "工具"] },
  { art: "mountains", words: ["山", "庭院", "园艺", "自然", "景观"] },
];

const EN_ART_HINTS: { art: HeroArtId; words: RegExp[] }[] = [
  { art: "waves", words: [/\bseas?\b/i, /\bharbors?\b/i, /\bports?\b/i, /\bships?\b/i, /\bcoast(?:al)?\b/i, /\btrades?\b/i, /\bexports?\b/i] },
  { art: "studio", words: [/\bstudios?\b/i, /\bdesigns?\b/i, /\bart\b/i, /\bvisuals?\b/i, /\bphotograph(?:y|er)s?\b/i] },
  { art: "code", words: [/\bsoftware\b/i, /\bcode\b/i, /\bsaas\b/i, /\bapps?\b/i, /\btools?\b/i] },
  { art: "mountains", words: [/\bmountains?\b/i, /\bgardens?\b/i, /\blandscap(?:e|ing)\b/i, /\bnature\b/i, /\byard\b/i] },
];

const BRAND_SUFFIXES = ["工作室", "公司", "品牌", "店"];
const BRAND_ACTION_WORDS = ["做", "建", "生成", "搭", "开", "的网站", "官网", "展示站点", "网站", "页面"];
const LEAD_WORDS = ["帮我", "帮", "给", "为", "我要", "我想", "需要", "想"];

/** 从一句话里取品牌名（中文）：优先取行业后缀词（工作室/公司/店）结尾的完整短语，
 * 没有后缀词时取首个动作词之前的短语；再去掉开头的助词（最多 12 字）。 */
function guessBrand(sentence: string): string {
  let s = sentence.trim();
  for (const w of LEAD_WORDS) {
    if (s.startsWith(w)) {
      s = s.slice(w.length);
      break;
    }
  }
  if (s.startsWith("我的")) s = s.slice(2);
  else if (s.startsWith("我")) s = s.slice(1);
  let name: string;
  let end = -1;
  for (const w of BRAND_SUFFIXES) {
    const i = s.indexOf(w);
    if (i > 0 && i + w.length > end) end = i + w.length;
  }
  if (end > 0) {
    name = s.slice(0, end);
  } else {
    let cut = s.length;
    for (const w of BRAND_ACTION_WORDS) {
      const i = s.indexOf(w);
      if (i > 0 && i < cut) cut = i;
    }
    name = s.slice(0, cut);
  }
  name = name.replace(/^[的与和及]+/, "").replace(/[「」"'：:，,。.、\s]+$/g, "").trim();
  return name.length >= 1 && name.length <= 12 ? name : "";
}

/**
 * English brand extraction. Strip the request lead-in ("Make a website for…"),
 * then cut the brand before the first full action verb — whole-word boundaries
 * only, never prefix cuts, so "…designs compact gardens in Seattle for busy
 * families" keeps "for busy families" intact and yields "Harbor Studio".
 */
function guessBrandEn(sentence: string): string {
  let s = sentence.trim().replace(/[.!?]+$/, "");
  s = s.replace(
    /^(?:help\s+(?:me|us)\s+(?:to\s+)?|please\s+|(?:i\s+)?(?:want|need|would\s+like)\s+(?:to\s+)?|(?:make|build|create|design|generate|get)\s+(?:me\s+)?(?:an?\s+|the\s+)?(?:website|site|web\s*site|landing\s*page|homepage|home\s*page|web\s*page|page|portfolio)\s+)+/i,
    "",
  );
  s = s.replace(/^for\s+(?:me|us|my|our)\b[,.!]?\s*/i, "");
  s = s.replace(/^for\s+/i, "");
  const verb = /\b(?:designs|designed|designing|builds|built|building|offers|offered|offering|sells|sold|selling|creates|created|creating|makes|made|making|provides|provided|providing|serves|served|serving|specializes|specializing|specialises|specialising|focuses|focusing|focuses|helps|helping|shows|showing|showcases|showcasing|delivers|delivering|crafts|crafting|teaches|teaching|hosts|hosting|runs|running|rents|renting|repairs|repairing|installs|installing|maintains|maintaining)\b/i;
  const m = verb.exec(s);
  let name = m ? s.slice(0, m.index) : s;
  name = name.replace(/[\s,;:!.'"]+$/g, "").trim();
  name = name.replace(/\s+(?:in|at|near|from|around)\s+[^,]*$/i, "");
  name = name.replace(/^(?:a|an|the|my|our)\s+/i, "").trim();
  return name.length >= 1 && name.length <= 60 ? name : "";
}

/**
 * One sentence → site draft. Keyword-inferred industry and hero art, brand
 * taken from the sentence (falls back to the industry's sample brand). All
 * inference is local; no network requests. English sentences use the English
 * brand and industry logic; Chinese sentences keep the Chinese hints.
 */
export function generateFromSentence(sentence: string): SiteSpec {
  const s = sentence.trim();
  if (!s) return DEFAULT_SPEC;
  const zh = /[\u4e00-\u9fff]/.test(s);
  let best: IndustryId = "generic";
  let bestScore = 0;
  if (zh) {
    for (const h of INDUSTRY_HINTS) {
      const hits = h.words.filter((w) => s.includes(w)).length;
      if (hits > bestScore) {
        best = h.industry;
        bestScore = hits;
      }
    }
  } else {
    for (const h of EN_INDUSTRY_HINTS) {
      let score = 0;
      for (const re of h.words) if (re.test(s)) score += h.weight;
      if (score > bestScore) {
        best = h.industry;
        bestScore = score;
      }
    }
  }
  const spec = presetFor(best);
  let art: HeroArtId | null = null;
  const artHints: { art: HeroArtId; words: string[] | RegExp[] }[] = zh ? ART_HINTS : EN_ART_HINTS;
  for (const h of artHints) {
    const hit = zh
      ? (h.words as string[]).some((w) => s.includes(w))
      : (h.words as RegExp[]).some((re) => re.test(s));
    if (hit) {
      art = h.art;
      break;
    }
  }
  if (art) spec.heroArt = art;
  const brand = zh ? guessBrand(s) : guessBrandEn(s);
  if (brand) spec.brand = brand;
  if (s.trim()) {
    // A real sentence means a real draft: never carry the preset's sample
    // phone/email/address (or its sample brand name) into it. Only facts from
    // the sentence itself may appear in the draft.
    spec.contact = { phone: "", email: "", wechat: "", address: "" };
    // "… designs compact gardens in Seattle for busy families." → the place
    // after "in" is the service area and the group after "for" is the target
    // audience (English only; a capitalized token keeps "specializes in
    // garden design" out). Only facts from the sentence are copied.
    if (!zh) {
      const tail = (v: string) => v.replace(/\s+/g, " ").replace(/[,.;:!?]+$/, "").trim();
      const inMatch = /\bin\s+((?:[A-Z][\w'’.-]*|\d{4,5})(?:\s+(?:[A-Z][\w'’.-]*|City|County|Bay|Area|Hills|Heights))?)(?=\s+(?:for|near|and|with)\b|[,.;:!?]|$)/.exec(s);
      if (inMatch) {
        const area = tail(inMatch[1]);
        if (area) spec.serviceArea = area;
      }
      const forMatch = /\bfor\s+((?:the\s+)?[A-Za-z][\w'’-]*(?:\s+[A-Za-z][\w'’-]*){0,4})(?=\s+(?:in|near|around|with|who|and)\b|[,.;:!?]|$)/.exec(s);
      if (forMatch) {
        const aud = tail(forMatch[1]);
        const low = aud.toLowerCase();
        const brandLow = (spec.brand || "").toLowerCase();
        if (aud && !/^(?:me|us|him|her|them|my|our)$/.test(low) && !brandLow.includes(low)) {
          spec.audience = aud;
        }
      }
    }
    const sampleBrand = PRESETS[best].brand;
    if (brand && brand !== sampleBrand) {
      spec.tagline = spec.tagline.split(sampleBrand).join(brand);
      spec.description = spec.description.split(sampleBrand).join(brand);
    }
  }
  return spec;
}
