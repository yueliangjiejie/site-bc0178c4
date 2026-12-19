// The cost model behind the 独立站网页开发 calculators.
//
// Every price constant carries its own source URL and 取数日期, exactly as the
// pages promise: a row without a source is not shown (memory, 2026-11-30).
// Scaling rule for unseen inputs: 一次性行只计首年，其余行按年乘 3
// (memory, 2026-11-30: 自建三年 ≠ 首年×3).
//
// Frozen defaults (b2c / us-ca / aov 40 / sku 6 / orders 150), which the
// acceptance sample and the run record check:
//   GMV US$72,000/yr; card fee US$2,628.00/yr (identical on both routes)
//   SaaS   first year US$2,976.00, three years US$8,928.00
//   自建    first year US$3,725.90, three years US$11,059.70
//   差额    first year US$749.90

export type BizType = "b2c" | "b2b" | "subscription";
export type Market = "us-ca" | "eu" | "sea";

export const OBSERVED_AT = "2026-12-19";

export const SOURCES = {
  shopify: { label: "shopify.com/pricing", url: "https://www.shopify.com/pricing" },
  shopifyEu: { label: "shopify.com/ie/pricing (Europe online card rate)", url: "https://www.shopify.com/ie/pricing" },
  shopifySea: { label: "shopify.com/sg/pricing (Singapore online card rate)", url: "https://www.shopify.com/sg/pricing" },
  namecheap: { label: "namecheap.com/domains", url: "https://www.namecheap.com/domains/" },
  themeforest: { label: "themeforest.net (Flatsome theme)", url: "https://themeforest.net/item/flatsome-multipurpose-responsive-woocommerce-theme" },
  hosting: { label: "hostinger.com/web-hosting (Premium renews US$10.99/mo)", url: "https://www.hostinger.com/web-hosting" },
  wpbuffs: { label: "wpbuffs.com/plans (Maintain, billed yearly)", url: "https://wpbuffs.com/plans/" },
} as const;

export type SourceRef = { label: string; url: string };

/** The card rate each market is computed with: 比例费率 + 每笔固定费（美元）. */
export const CARD_RATES: Record<Market, { pct: number; fixed: number; label: string }> = {
  "us-ca": { pct: 0.029, fixed: 0.3, label: "2.9% + US$0.30/txn" },
  eu: { pct: 0.02, fixed: 0.25, label: "2% + €0.25/txn" },
  sea: { pct: 0.032, fixed: 0.5, label: "3.2% + S$0.50/txn" },
};

/** Shopify Basic, 按年支付视图 US$29/月. */
export const SAAS_PLAN_ANNUAL = 348;

/** 自建路线的一次性与按年常量（美元）. */
export const SELF_ONCE_THEME = 59;
export const SELF_DOMAIN_ANNUAL = 16.98;
export const SELF_HOSTING_ANNUAL = 131.88;
export const SELF_MAINT_BASE_ANNUAL = 890.04;

export type CostInput = { bizType: BizType; market: Market; aov: number; sku: number; orders: number };

export type CostRow = {
  key: string;
  label: string;
  /** 每年金额；firstOnly 行只计入首年. */
  saas?: number;
  self?: number;
  firstOnly?: boolean;
  source?: SourceRef;
  note?: string;
};

export type CostResult = {
  gmv: number;
  cardYear: number;
  rateLabel: string;
  saasFirst: number;
  saasThree: number;
  selfFirst: number;
  selfThree: number;
  selfRecurring: number;
  rows: CostRow[];
};

export function maintenanceAnnual(_sku: number): number {
  return SELF_MAINT_BASE_ANNUAL;
}

export function computeCost(input: CostInput): CostResult {
  const rate = CARD_RATES[input.market];
  const gmv = input.aov * input.orders * 12;
  const cardYear = gmv * rate.pct + input.orders * 12 * rate.fixed;
  const maint = maintenanceAnnual(input.sku);
  const cardSource =
    input.market === "eu" ? SOURCES.shopifyEu : input.market === "sea" ? SOURCES.shopifySea : SOURCES.shopify;

  const rows: CostRow[] = [
    { key: "saas-plan", label: "平台订阅（Shopify Basic，US$29/月按年付）", saas: SAAS_PLAN_ANNUAL, source: SOURCES.shopify },
    { key: "theme", label: "主题（一次性）", self: SELF_ONCE_THEME, firstOnly: true, source: SOURCES.themeforest },
    { key: "domain", label: "域名（.com，按年续费）", self: SELF_DOMAIN_ANNUAL, source: SOURCES.namecheap },
    { key: "hosting", label: "托管主机（US$10.99/月续费）", self: SELF_HOSTING_ANNUAL, source: SOURCES.hosting },
    { key: "maint", label: "技术维护与内容更新", self: maint, source: SOURCES.wpbuffs, note: `含 ${input.sku} 个 SKU 的上架与维护` },
    { key: "card", label: `卡费成本（${rate.label}）`, saas: cardYear, self: cardYear, source: cardSource, note: `按年销售额 US$${fmt(gmv)} 估算` },
  ];

  const saasFirst = SAAS_PLAN_ANNUAL + cardYear;
  const selfFirst = SELF_ONCE_THEME + SELF_DOMAIN_ANNUAL + SELF_HOSTING_ANNUAL + maint + cardYear;
  const selfRecurring = selfFirst - SELF_ONCE_THEME;

  return {
    gmv,
    cardYear,
    rateLabel: rate.label,
    saasFirst,
    saasThree: saasFirst * 3,
    selfFirst,
    selfThree: selfFirst + 2 * selfRecurring,
    selfRecurring,
    rows,
  };
}

/** US$1,234.56 — the ledger's own number style. */
export function fmt(value: number): string {
  return value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function usd(value: number): string {
  return `US$${fmt(value)}`;
}

/** Fill a {key} template — the result's diff line and status lines use it. */
export function formatMessage(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_m, key: string) => values[key] ?? "");
}

/** The per-business-type advice the result carries. */
export const ADVICE: Record<BizType, string> = {
  b2c: "零售订单密集、单笔金额小，卡费的固定费占比高：优先选月费固定、支付通道费率低的 SaaS 路线，把精力放在选品与投放上。",
  b2b: "批发订单单笔金额大、频率低，卡费占比小，更看重目录、询盘与分级价格：SaaS 路线配 B2B 应用即可起步；自建适合已确定长期投入的团队。",
  subscription: "订阅制需要循环扣款与客户门户：SaaS 路线自带订阅管理；自建需要额外的插件与开发，预算要按三年口径看，别只看首年。",
};

/** The tickable launch checklist the result ends with (state stays in the visitor's browser). */
export const CHECKLIST_KEYS = ["ck1", "ck2", "ck3", "ck4", "ck5", "ck6", "ck7", "ck8"] as const;
