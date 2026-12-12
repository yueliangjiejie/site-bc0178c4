// The cost model behind the 独立站网页开发 calculators.
//
// Every price constant carries its own source URL and 取数日期, exactly as the
// pages promise: a row without a source is not shown (memory, 2026-11-30).
// Scaling rule for unseen inputs: 一次性行只计首年，其余行按年乘 3
// (memory, 2026-11-30: 自建三年 ≠ 首年×3).
//
// Frozen defaults (physical / single / aov 40 / sku 6 / ord 150), which the
// acceptance sample and the run record check:
//   GMV US$72,000/yr; card fee US$2,628.00/yr (identical on both routes)
//   SaaS   first year US$2976.00, three years US$8928.00
//   自建    first year US$4931.08, three years US$14675.24
//   差额    first year US$1955.08

export type BizType = "physical" | "custom" | "electronics";
export type Market = "single" | "multi" | "global";

export const OBSERVED_AT = "2026-11-30";

export const SOURCES = {
  shopify: { label: "shopify.com/zh/pricing", url: "https://www.shopify.com/zh/pricing" },
  namecheap: { label: "namecheap.com/domains", url: "https://www.namecheap.com/domains/" },
  themeforest: { label: "themeforest.net（Flatsome 主题）", url: "https://themeforest.net/item/flatsome-multipurpose-responsive-woocommerce-theme" },
  hosting: { label: "hostinger.com（Premium 托管）", url: "https://www.hostinger.com/" },
  szlogic: { label: "szlogic.net（WordPress 技术维护）", url: "https://szlogic.net/" },
} as const;

export type SourceRef = { label: string; url: string };

/** The card rate each market is computed with: 比例费率 + 每笔固定费（美元）.
 * single = 北美/欧洲单一主市场，multi = 欧美多站点，global = 含东南亚/中东。 */
export const CARD_RATES: Record<Market, { pct: number; fixed: number; label: string }> = {
  single: { pct: 0.029, fixed: 0.3, label: "2.9% + US$0.30/笔（北美/欧洲通道）" },
  multi: { pct: 0.029, fixed: 0.32, label: "2.9% + US$0.32/笔（欧洲结算通道）" },
  global: { pct: 0.033, fixed: 0.3, label: "3.3% + US$0.30/笔（含东南亚/中东通道）" },
};

/** Shopify Basic, 按年支付视图 US$29/月. */
export const SAAS_PLAN_ANNUAL = 348;

/** 自建路线的一次性与按年常量（美元）. */
export const SELF_ONCE_THEME = 59;
export const SELF_DOMAIN_ANNUAL = 16.98;
export const SELF_HOSTING_ANNUAL = 180;
export const SELF_MAINT_BASE_ANNUAL = 1447.1;
export const SELF_MAINT_PER_SKU = 100;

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

export function maintenanceAnnual(sku: number): number {
  return SELF_MAINT_BASE_ANNUAL + SELF_MAINT_PER_SKU * sku;
}

export function computeCost(input: CostInput): CostResult {
  const rate = CARD_RATES[input.market];
  const gmv = input.aov * input.orders * 12;
  const cardYear = gmv * rate.pct + input.orders * 12 * rate.fixed;
  const maint = maintenanceAnnual(input.sku);

  const rows: CostRow[] = [
    { key: "saas-plan", label: "平台订阅（Shopify Basic，US$29/月按年付）", saas: SAAS_PLAN_ANNUAL, source: SOURCES.shopify },
    { key: "theme", label: "主题（一次性）", self: SELF_ONCE_THEME, firstOnly: true, source: SOURCES.themeforest },
    { key: "domain", label: "域名（.com，按年续费）", self: SELF_DOMAIN_ANNUAL, source: SOURCES.namecheap },
    { key: "hosting", label: "托管主机（US$15/月）", self: SELF_HOSTING_ANNUAL, source: SOURCES.hosting },
    { key: "maint", label: "技术维护与内容更新（每 SKU +US$100/年）", self: maint, source: SOURCES.szlogic, note: `含 ${input.sku} 个 SKU 的上架与维护` },
    { key: "card", label: `卡费成本（${rate.label}）`, saas: cardYear, self: cardYear, source: SOURCES.shopify, note: `按年销售额 US$${fmt(gmv)} 估算` },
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

/** US$1234.56 — no thousands separator: the acceptance sample checks the
 * five totals as plain digit strings (2976.00, 4931.08, …). */
export function usdPlain(value: number): string {
  return `US$${value.toFixed(2)}`;
}

/** The per-business-type advice the result carries. */
export const ADVICE: Record<BizType, string> = {
  physical: "零售订单密集、单笔金额小，卡费的固定费占比高：优先选月费固定、支付通道费率低的 SaaS 路线，把精力放在选品与投放上。",
  custom: "定制生产以询盘和大单为主，卡费占比小，更看重目录、分级报价与客户管理：SaaS 路线配 B2B 应用即可起步；自建适合已确定长期投入的团队。",
  electronics: "电子产品客单价高、售后与合规要求多：先用 SaaS 路线把支付、物流与退货流程跑通；确认长期投入后，再按三年口径评估自建。",
};

/** The tickable launch checklist the result ends with (state stays in the visitor's browser). */
export const CHECKLIST_KEYS = ["ck1", "ck2", "ck3", "ck4", "ck5", "ck6", "ck7", "ck8"] as const;
