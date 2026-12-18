// Builder workbench (/builder/) — site spec and presets.
// Everything runs locally in the browser: presets, one-sentence inference and
// drafts never leave the visitor's device, no sign-in and no /api calls.
// Preview and export share render.ts.

export type IndustryId = "garden" | "trade" | "design" | "software" | "generic";
export type HeroArtId = "mountains" | "waves" | "studio" | "code";

/** Which page modules the generated site includes. The hero is always present;
 *  Services, Contact and the inquiry form are optional and decided in the
 *  site plan. A deselected module renders no section and no nav anchor. */
export type SiteModules = { services: boolean; contact: boolean; inquiry: boolean };

export const DEFAULT_MODULES: SiteModules = { services: true, contact: true, inquiry: true };

export type SiteSpec = {
  /** Industry id: picks the sample services and hero art style */
  industry: IndustryId;
  brand: string;
  /** One-line headline (under the hero H1) */
  tagline: string;
  /** Brand and business description (hero lead + meta description) */
  description: string;
  /** Service/product cards: the generated site's "Services" section */
  services: { name: string; body: string }[];
  /** Contact details: every filled field is shown */
  contact: { phone: string; email: string; wechat: string; address: string };
  /** Colors: page background, text, accent (buttons/links) */
  colors: { background: string; text: string; accent: string };
  /** Hero illustration (SVG drawn in code) */
  heroArt: HeroArtId;
  /** Which modules this site includes (see SiteModules) */
  modules: SiteModules;
  /** Optional POST endpoint that receives inquiry form submissions. The
   *  exported file is a static page with no backend: without an endpoint the
   *  form's submit button stays disabled and says so — it never fakes a
   *  successful submission. */
  formEndpoint: string;
};

/** Old drafts (saved before modules existed) keep working: every module that
 *  the draft already rendered stays selected. */
export function withModules(spec: Partial<SiteSpec> & { industry: IndustryId } & Pick<SiteSpec, "brand" | "tagline" | "description" | "services" | "contact" | "colors" | "heroArt">): SiteSpec {
  return {
    ...(spec as SiteSpec),
    modules: spec.modules ?? { ...DEFAULT_MODULES },
    formEndpoint: spec.formEndpoint ?? "",
  };
}

export const HERO_ART_LABEL: Record<HeroArtId, string> = {
  mountains: "Mountain scene (drawn in code)",
  waves: "Sea route",
  studio: "Studio shapes",
  code: "Code window",
};

export const INDUSTRY_LABEL: Record<IndustryId, string> = {
  garden: "Gardens & outdoor living",
  trade: "Export & wholesale",
  design: "Design studio",
  software: "Software product",
  generic: "General business",
};

export const MODULE_LABEL: Record<keyof SiteModules, string> = {
  services: "Services section (cards)",
  contact: "Contact details section",
  inquiry: "Inquiry form",
};

const PRESETS: Record<IndustryId, Omit<SiteSpec, "industry">> = {
  garden: {
    brand: "Evergreen Courtyard",
    tagline: "Bring the yard back to life",
    description:
      "Evergreen Courtyard designs and maintains gardens: low-care planting plans, hand-drawn layouts and a four-season care schedule, so small yards and balconies look good all year.",
    services: [
      { name: "Garden design", body: "A hand-drawn layout after the site visit — plants, paths and seating settled in one pass." },
      { name: "Planting plans", body: "Low-maintenance plants chosen for your light and aspect, with something in bloom each season." },
      { name: "Seasonal care", body: "A quarterly care plan: pruning, feeding and pest prevention on a fixed schedule." },
    ],
    contact: { phone: "555-010-0400", email: "hello@evergreen-courtyard.example", wechat: "", address: "Portland, OR" },
    colors: { background: "#f6f5f0", text: "#26332a", accent: "#3f7d4e" },
    heroArt: "mountains",
    modules: { ...DEFAULT_MODULES },
    formEndpoint: "",
  },
  trade: {
    brand: "SeaBridge Trade",
    tagline: "Wholesale and custom manufacturing for overseas buyers",
    description:
      "SeaBridge Trade supplies overseas wholesalers and brands: OEM/ODM production, low minimum orders, and end-to-end export documents and logistics follow-up.",
    services: [
      { name: "OEM / ODM production", body: "Samples made to your drawings and specs — first sample within 7 days." },
      { name: "Low minimum orders", body: "First orders from 300 units, mixed styles in one container." },
      { name: "Export & logistics", body: "Customs paperwork, sea and air freight options, followed to delivery." },
    ],
    contact: { phone: "+1 555-010-0888", email: "sales@seabridge.example", wechat: "", address: "Long Beach, CA" },
    colors: { background: "#f4f7fb", text: "#1e2b3c", accent: "#1f6fb2" },
    heroArt: "waves",
    modules: { ...DEFAULT_MODULES },
    formEndpoint: "",
  },
  design: {
    brand: "WhiteStone Studio",
    tagline: "A complete visual system for small brands",
    description:
      "WhiteStone Studio works with new brands and small shops: logo and identity, packaging and menus, retail collateral — one visual system managed end to end.",
    services: [
      { name: "Brand identity", body: "Logo, type, color and usage rules, delivered as a complete kit." },
      { name: "Packaging & print", body: "Packaging structure and print design, press-checked to the finished piece." },
      { name: "Retail collateral", body: "Menus, signage, cards and displays in one consistent style." },
    ],
    contact: { phone: "555-010-0700", email: "hi@whitestone.example", wechat: "", address: "Austin, TX" },
    colors: { background: "#f7f4f1", text: "#2b2622", accent: "#b05c3f" },
    heroArt: "studio",
    modules: { ...DEFAULT_MODULES },
    formEndpoint: "",
  },
  software: {
    brand: "LiteSheet",
    tagline: "Lightweight tools for small teams",
    description:
      "LiteSheet builds lightweight data tools for teams of 5–50: spreadsheet apps that need no deployment, an open API, and export you can host yourself.",
    services: [
      { name: "Web spreadsheet apps", body: "Turn a spreadsheet into a small team app — no deployment needed." },
      { name: "Open API", body: "REST API and webhooks that plug into the systems you already run." },
      { name: "Data export", body: "Export all of your data at any time; self-hosting is never restricted." },
    ],
    contact: { phone: "", email: "support@litesheet.example", wechat: "", address: "" },
    colors: { background: "#f3f6fa", text: "#1c2430", accent: "#2563eb" },
    heroArt: "code",
    modules: { ...DEFAULT_MODULES },
    formEndpoint: "",
  },
  generic: {
    brand: "Example Business",
    tagline: "One sentence is enough to start",
    description: "A business site draft generated by the builder: introduces the business, shows its services and leaves contact details — ready to edit and export.",
    services: [
      { name: "Core service", body: "State clearly what you sell and who you serve." },
      { name: "Why choose us", body: "One reason customers pick you over the alternative." },
      { name: "Contact & inquiries", body: "Make it obvious how to reach you." },
    ],
    contact: { phone: "", email: "hello@example.com", wechat: "", address: "" },
    colors: { background: "#f4f6f8", text: "#222831", accent: "#2563eb" },
    heroArt: "mountains",
    modules: { ...DEFAULT_MODULES },
    formEndpoint: "",
  },
};

export const DEFAULT_SPEC: SiteSpec = { industry: "garden", ...PRESETS.garden };

export function presetFor(industry: IndustryId): SiteSpec {
  return { industry, ...PRESETS[industry] };
}

/** Industry keywords → inferred industry (the industry with the most hits). */
const INDUSTRY_HINTS: { industry: IndustryId; words: string[] }[] = [
  { industry: "trade", words: ["外贸", "出口", "跨境", "批发", "询盘", "B2B", "b2b", "工厂", "供货", "OEM", "ODM", "odm", "阿里", "亚马逊", "export", "wholesale", "factory", "supplier", "overseas", "freight", "trading"] },
  { industry: "design", words: ["设计", "工作室", "摄影", "视觉", "品牌设计", "装修", "室内", "插画", "画", "design", "studio", "photography", "illustration", "interior", "branding", "visual"] },
  { industry: "software", words: ["软件", "SaaS", "saas", "App", "app", "应用", "开发者", "系统", "工具", "小程序", "IT", "科技", "software", "developer", "platform", "web app", "tool", "tech"] },
  { industry: "garden", words: ["庭院", "园艺", "花园", "绿植", "院子", "阳台", "景观", "养护", "garden", "gardening", "landscap", "plants", "planting", "yard", "courtyard", "balcony", "lawn", "greenery"] },
];

/** Hero-art keywords (art can differ from the industry's default). */
const ART_HINTS: { art: HeroArtId; words: string[] }[] = [
  { art: "waves", words: ["海", "船", "港", "外贸", "跨境", "出口", "sea", "ocean", "ship", "port", "export", "freight", "harbor", "harbour"] },
  { art: "studio", words: ["设计", "画", "视觉", "摄影", "design", "studio", "visual", "photography", "art"] },
  { art: "code", words: ["软件", "代码", "SaaS", "saas", "应用", "系统", "工具", "software", "code", "app", "developer", "platform", "tool"] },
  { art: "mountains", words: ["山", "庭院", "园艺", "自然", "景观", "mountain", "garden", "nature", "landscape", "outdoor"] },
];

const BRAND_SUFFIXES = ["工作室", "公司", "品牌", "店"];
const BRAND_ACTION_WORDS = ["做", "建", "生成", "搭", "开", "的网站", "官网", "展示站点", "网站", "页面"];
const LEAD_WORDS = ["帮我", "帮", "给", "为", "我要", "我想", "需要", "想"];

/** Brand name from a one-sentence brief: prefer a phrase ending in an industry
 *  suffix word; otherwise take the phrase before the first action word; strip
 *  leading particles (max 12 characters). */
function guessBrandZh(sentence: string): string {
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

// English briefs: "Make a website for Acme Design Studio showing our portfolio."
const EN_TRAILING = /\b(?:website|web\s*site|site|page|landing\s+page)\b/gi;
const EN_CUT = /\s+(?:showing|show|showcasing|that|which|with|featuring|featuring|displaying|including|selling|to|and|so|i|we|,|\.|!|\?|;|:)/i;
const EN_LEAD =
  /^(?:please\s+|hey\s+|hi\s+)?(?:(?:help\s+(?:me\s+)?)|(?:i\s+(?:want|need|would\s+like)\s+(?:a|an|the)?\s*)|(?:we\s+(?:want|need)\s+(?:a|an|the)?\s*))?(?:build|make|create|generate|design|set\s+up)?\s*(?:a\s+|an\s+|the\s+|my\s+|our\s+)?/i;

/** Brand name from an English brief: strip the lead verbs, cut the phrase after
 *  "for"/"of", and stop at the first describing clause (max 32 characters). */
function guessBrandEn(sentence: string): string {
  let s = sentence.trim().replace(EN_LEAD, "");
  s = s.replace(/^(?:a\s+|an\s+|the\s+)?(?:website|web\s*site|site|page|landing\s*page)\s+(?:for|of)\s+/i, "");
  const forAt = s.match(/\b(?:for|of)\s+/i);
  if (forAt && forAt.index !== undefined && forAt.index < 40) s = s.slice(forAt.index + forAt[0].length);
  const cut = s.search(EN_CUT);
  if (cut > 0) s = s.slice(0, cut);
  s = s.replace(EN_TRAILING, "").replace(/[\s,.;:!?"'（）()「」]+$/g, "").trim();
  return s.length >= 2 && s.length <= 32 ? s : "";
}

/**
 * Generate a site draft from a one-sentence brief: infer industry and hero art
 * from keywords, take the brand name from the sentence (falling back to the
 * industry's sample brand). Inference is local; there are no network requests.
 */
export function generateFromSentence(sentence: string): SiteSpec {
  const s = sentence.trim();
  if (!s) return DEFAULT_SPEC;
  let best: IndustryId = "generic";
  let bestHits = 0;
  for (const h of INDUSTRY_HINTS) {
    const hits = h.words.filter((w) => s.includes(w)).length;
    if (hits > bestHits) {
      best = h.industry;
      bestHits = hits;
    }
  }
  const spec = presetFor(best);
  let art: HeroArtId | null = null;
  for (const h of ART_HINTS) {
    if (h.words.some((w) => s.includes(w))) {
      art = h.art;
      break;
    }
  }
  if (art) spec.heroArt = art;
  const brand = guessBrandZh(s) || guessBrandEn(s);
  if (brand) spec.brand = brand;
  return spec;
}
