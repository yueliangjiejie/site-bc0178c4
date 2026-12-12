// 筑页建站工作台 —— 站点规格与示例。
// 全部在本机（浏览器）运算：示例、一句话推断、草稿都不离开访客设备，
// 不需要登录，也没有任何 /api 调用。预览与导出共用 render.ts。

export type SiteSpec = {
  /** 行业标识，决定示例服务与主图风格 */
  industry: IndustryId;
  brand: string;
  /** 品牌一句话（首屏大标题下的副题） */
  tagline: string;
  /** 品牌与业务描述（首屏导语 + meta description） */
  description: string;
  /** 服务/产品列表，生成的站点的「服务」区 */
  services: { name: string; body: string }[];
  /** 联系方式：写了哪项就展示哪项 */
  contact: { phone: string; email: string; wechat: string; address: string };
  /** 配色：页面底色、正文色、主色（按钮/链接/强调） */
  colors: { background: string; text: string; accent: string };
  /** 主图（自绘 SVG 插图风格） */
  heroArt: HeroArtId;
};

export type IndustryId = "garden" | "trade" | "design" | "software" | "generic";
export type HeroArtId = "mountains" | "waves" | "studio" | "code";

export const HERO_ART_LABEL: Record<HeroArtId, string> = {
  mountains: "山景（自绘）",
  waves: "海浪航路",
  studio: "画板构成",
  code: "代码窗口",
};

export const INDUSTRY_LABEL: Record<IndustryId, string> = {
  garden: "庭院与家居",
  trade: "外贸批发",
  design: "设计工作室",
  software: "软件产品",
  generic: "通用企业",
};

const PRESETS: Record<IndustryId, Omit<SiteSpec, "industry">> = {
  garden: {
    brand: "素野庭院",
    tagline: "把院子还给生活",
    description:
      "素野庭院做庭院设计与养护：低维护的植物搭配、手绘平面方案与四季养护计划，让小院和阳台四季有景。",
    services: [
      { name: "庭院设计", body: "量房后手绘平面方案，植物、步道与座位区一次定稿。" },
      { name: "植物搭配", body: "按光照与朝向选低维护植物，四季有花开。" },
      { name: "四季养护", body: "季度上门养护计划，修剪、施肥与病虫害预防。" },
    ],
    contact: { phone: "138-0000-0000", email: "hello@suye-garden.example", wechat: "suyegarden", address: "杭州市西湖区" },
    colors: { background: "#f6f5f0", text: "#26332a", accent: "#3f7d4e" },
    heroArt: "mountains",
  },
  trade: {
    brand: "海桥外贸",
    tagline: "面向海外买家的批发与定制",
    description:
      "海桥外贸为海外批发商与品牌方供货：OEM/ODM 定制、小单起订、全流程出口单证与物流跟进。",
    services: [
      { name: "OEM / ODM 定制", body: "按买家图纸与规格打样，7 天出首样。" },
      { name: "小单起订", body: "首批 300 件起订，支持混款拼柜。" },
      { name: "出口与物流", body: "报关单证、海运与空运方案全程跟进。" },
    ],
    contact: { phone: "+86 571-8888-8888", email: "sales@haiqiao.example", wechat: "haiqiao-export", address: "宁波市鄞州区" },
    colors: { background: "#f4f7fb", text: "#1e2b3c", accent: "#1f6fb2" },
    heroArt: "waves",
  },
  design: {
    brand: "白石设计",
    tagline: "为小品牌做完整的视觉系统",
    description:
      "白石设计工作室服务新品牌与小店：logo 与 VI、包装与菜单、门店物料，一套视觉从头管到尾。",
    services: [
      { name: "品牌 VI", body: "logo、字体、配色与使用规范，一次交付全套文件。" },
      { name: "包装与印刷", body: "包装结构与印刷物料设计，跟印到出成品。" },
      { name: "门店物料", body: "菜单、招牌、名片与展架，风格统一。" },
    ],
    contact: { phone: "137-0000-0000", email: "hi@baishi.example", wechat: "baishi-design", address: "上海市徐汇区" },
    colors: { background: "#f7f4f1", text: "#2b2622", accent: "#b05c3f" },
    heroArt: "studio",
  },
  software: {
    brand: "简表软件",
    tagline: "给小团队用的轻量工具",
    description:
      "简表软件为 5–50 人团队做轻量数据工具：无需部署的在线表格应用、开放 API 与私有化导出。",
    services: [
      { name: "在线表格应用", body: "把表格变成团队协作的小应用，免部署。" },
      { name: "开放 API", body: "REST API 与 webhook，接入现有系统。" },
      { name: "数据导出", body: "随时导出全部数据，私有化不受限。" },
    ],
    contact: { phone: "", email: "support@jianbiao.example", wechat: "jianbiao", address: "深圳市南山区" },
    colors: { background: "#f3f6fa", text: "#1c2430", accent: "#2563eb" },
    heroArt: "code",
  },
  generic: {
    brand: "示例企业",
    tagline: "一句话，生成本站草稿",
    description: "这是一个由筑页生成的企业站草稿：介绍业务、展示服务、留下联系方式，可继续编辑并导出。",
    services: [
      { name: "核心业务", body: "写清你主要卖什么、服务谁。" },
      { name: "优势一", body: "写一条客户选你的理由。" },
      { name: "联系与咨询", body: "写清怎么找到你。" },
    ],
    contact: { phone: "", email: "hello@example.com", wechat: "", address: "" },
    colors: { background: "#f4f6f8", text: "#222831", accent: "#2563eb" },
    heroArt: "mountains",
  },
};

export const DEFAULT_SPEC: SiteSpec = { industry: "garden", ...PRESETS.garden };

export function presetFor(industry: IndustryId): SiteSpec {
  return { industry, ...PRESETS[industry] };
}

/** 行业关键词 → 推断行业（按命中数取最多者） */
const INDUSTRY_HINTS: { industry: IndustryId; words: string[] }[] = [
  { industry: "trade", words: ["外贸", "出口", "跨境", "批发", "询盘", "B2B", "b2b", "工厂", "供货", "OEM", "odm", "阿里", "亚马逊"] },
  { industry: "design", words: ["设计", "工作室", "摄影", "视觉", "品牌设计", "装修", "室内", "插画", "画"] },
  { industry: "software", words: ["软件", "SaaS", "saas", "App", "app", "应用", "开发者", "系统", "工具", "小程序", "IT", "科技"] },
  { industry: "garden", words: ["庭院", "园艺", "花园", "绿植", "院子", "阳台", "景观", "养护"] },
];

/** 主图关键词（配色与行业无关时可单独指定） */
const ART_HINTS: { art: HeroArtId; words: string[] }[] = [
  { art: "waves", words: ["海", "船", "港", "外贸", "跨境", "出口"] },
  { art: "studio", words: ["设计", "画", "视觉", "摄影"] },
  { art: "code", words: ["软件", "代码", "SaaS", "saas", "应用", "系统", "工具"] },
  { art: "mountains", words: ["山", "庭院", "园艺", "自然", "景观"] },
];

const BRAND_SUFFIXES = ["工作室", "公司", "品牌", "店"];
const BRAND_ACTION_WORDS = ["做", "建", "生成", "搭", "开", "的网站", "官网", "展示站点", "网站", "页面"];
const LEAD_WORDS = ["帮我", "帮", "给", "为", "我要", "我想", "需要", "想"];

/** 从一句话里取品牌名：优先取行业后缀词（工作室/公司/店）结尾的完整短语，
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
 * 一句话生成站点草稿：按关键词推断行业与主图，从句中取品牌名（取不到时
 * 用该行业的示例品牌）。全部在本机推断，无网络请求。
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
  const brand = guessBrand(s);
  if (brand) spec.brand = brand;
  return spec;
}
