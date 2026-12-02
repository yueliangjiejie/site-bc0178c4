// 双路线建站成本测算：参数表与算式，无 JSX，浏览器与 Node 都能跑。
//
// 口径（与页面「默认示例」表一致）：
// - 一次性行（一次性建站与模板开发）只计入首年，三年总额不重复计；
// - 经常性行（平台订阅、卡费率、年度维护）按年计，三年即 × 3；
// - 外币按 CNY_PER_USD 折算，本地价与取数日期随每行给出（来源见 SOURCES）。

export const MARKETS = ["中国大陆", "港澳台", "北美", "欧洲", "东南亚", "全球"] as const;
export type Market = (typeof MARKETS)[number];

// The option list is the tool spec's (plan/tool-specs.json): its acceptance
// samples drive the select with these exact words.
export const BUSINESS_TYPES = ["服饰鞋包", "3C数码", "美妆个护", "家居生活", "食品生鲜", "其他"] as const;
export type BusinessType = (typeof BUSINESS_TYPES)[number];

export const CNY_PER_USD = 7.1;
export const SHOPIFY_BASIC_MONTHLY = 29;
export const SELF_BUILD_ONE_TIME_CNY = 5800;
export const SELF_MAINTENANCE_YEARLY_CNY = 15000;
export const OBSERVED_AT = "2026-11-30";

export type PricingSource = { label: string; url: string; observedAt: string };

export const SOURCES: Record<string, PricingSource> = {
  shopify: {
    label: "Shopify 定价页（基础版 US$29/月）",
    url: "https://www.shopify.com/pricing",
    observedAt: OBSERVED_AT,
  },
  ueeshop: {
    label: "Ueeshop 独立站建站费用说明（企业全球营销获客档 ¥5,800；年度维护 ¥15,000）",
    url: "https://www.ueeshop.com/news-3991.html",
    observedAt: OBSERVED_AT,
  },
  stripe: {
    label: "Stripe 费率页（2.9% + US$0.30）",
    url: "https://stripe.com/pricing",
    observedAt: OBSERVED_AT,
  },
  cloudflare: {
    label: "Cloudflare Pages 免费额度与限制",
    url: "https://developers.cloudflare.com/pages/platform/limits/",
    observedAt: OBSERVED_AT,
  },
  wordpress: {
    label: "WordPress.org 主题目录（免费主题）",
    url: "https://wordpress.org/themes/",
    observedAt: OBSERVED_AT,
  },
  shoplazza: {
    label: "店匠 Shoplazza 定价页（基础版佣金 2%）",
    url: "https://www.shoplazza.com/pricing",
    observedAt: OBSERVED_AT,
  },
};

export type CardRate = {
  /** The option's own words — the value the calculator is driven with. */
  value: string;
  /** Short name used in sentences. */
  short: string;
  percent: number;
  fixed: number;
  source: PricingSource;
};

export const CARD_RATES: CardRate[] = [
  { value: "2.9% + US$0.30", short: "2.9% + US$0.30", percent: 0.029, fixed: 0.3, source: SOURCES.stripe },
  { value: "3.4% + US$0.30", short: "3.4% + US$0.30", percent: 0.034, fixed: 0.3, source: SOURCES.stripe },
  { value: "店匠 2%，无固定费", short: "店匠 2%", percent: 0.02, fixed: 0, source: SOURCES.shoplazza },
];

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Money as a visitor reads it: US$348, US$5,256, US$1.46. */
export function usd(value: number): string {
  const rounded = round2(value);
  const whole = Math.abs(rounded - Math.round(rounded)) < 0.005;
  return `US$${rounded.toLocaleString("en-US", {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  })}`;
}

export function cny(value: number): string {
  return `¥${Math.round(value).toLocaleString("en-US")}`;
}

export function rateByValue(value: string): CardRate {
  return CARD_RATES.find((rate) => rate.value === value) ?? CARD_RATES[0];
}

/** One order's card fee at a given average order value and rate. */
export function perOrderFee(aov: number, rate: CardRate): number {
  return round2(Math.max(0, aov) * rate.percent + rate.fixed);
}

/** Share of the order value the fee takes, as a percentage (3.65). */
export function feeRatio(fee: number, aov: number): number {
  if (aov <= 0) return 0;
  return Math.round((fee / aov) * 10000) / 100;
}

export type CostLine = {
  key: string;
  label: string;
  detail: string;
  amount: number;
  cadence: "year" | "once";
  source: PricingSource;
};

export type CostLane = {
  id: "saas" | "self";
  title: string;
  lines: CostLine[];
  first: number;
  three: number;
};

export type CostInput = {
  business: string;
  market: string;
  aov: number;
  skus: number;
  orders: number;
};

export type CostResult = {
  input: CostInput;
  saas: CostLane;
  self: CostLane;
  /** self.three - saas.three; positive means SaaS is the cheaper route. */
  difference: number;
  cheaper: "saas" | "self";
  perOrder: number;
  monthlyCard: number;
  annualCard: number;
  ratio: number;
  revenueMonth: number;
};

function totals(lines: CostLine[]): { first: number; three: number } {
  let first = 0;
  let three = 0;
  for (const line of lines) {
    first += line.amount;
    three += line.cadence === "year" ? line.amount * 3 : line.amount;
  }
  return { first: round2(first), three: round2(three) };
}

export function computeBuildCost(input: CostInput): CostResult {
  const aov = Math.max(0, Number.isFinite(input.aov) ? input.aov : 0);
  const orders = Math.max(0, Number.isFinite(input.orders) ? input.orders : 0);
  const fee = round2(aov * 0.029 + 0.3);
  const monthlyCard = round2(fee * orders);
  const annualCard = round2(monthlyCard * 12);
  const revenueMonth = round2(aov * orders);
  const ratio = revenueMonth > 0 ? Math.round((monthlyCard / revenueMonth) * 10000) / 100 : 0;

  const saasLines: CostLine[] = [
    {
      key: "shopify",
      label: "Shopify 基础版订阅",
      detail: `US$${SHOPIFY_BASIC_MONTHLY}/月 × 12`,
      amount: SHOPIFY_BASIC_MONTHLY * 12,
      cadence: "year",
      source: SOURCES.shopify,
    },
    {
      key: "card-saas",
      label: "卡费率",
      detail: `${usd(fee)}/单 × ${orders} 单/月 × 12`,
      amount: annualCard,
      cadence: "year",
      source: SOURCES.stripe,
    },
  ];

  const selfLines: CostLine[] = [
    {
      key: "build",
      label: "一次性建站与模板开发",
      detail: `${cny(SELF_BUILD_ONE_TIME_CNY)} ÷ ${CNY_PER_USD}`,
      amount: round2(SELF_BUILD_ONE_TIME_CNY / CNY_PER_USD),
      cadence: "once",
      source: SOURCES.ueeshop,
    },
    {
      key: "hosting",
      label: "主机与 CDN",
      detail: "Cloudflare Pages 免费额度内",
      amount: 0,
      cadence: "year",
      source: SOURCES.cloudflare,
    },
    {
      key: "theme",
      label: "主题",
      detail: "WordPress 免费主题",
      amount: 0,
      cadence: "year",
      source: SOURCES.wordpress,
    },
    {
      key: "card-self",
      label: "卡费率",
      detail: `${usd(fee)}/单 × ${orders} 单/月 × 12`,
      amount: annualCard,
      cadence: "year",
      source: SOURCES.stripe,
    },
    {
      key: "maintenance",
      label: "年度维护与插件",
      detail: `${cny(SELF_MAINTENANCE_YEARLY_CNY)}/年 ÷ ${CNY_PER_USD}`,
      amount: round2(SELF_MAINTENANCE_YEARLY_CNY / CNY_PER_USD),
      cadence: "year",
      source: SOURCES.ueeshop,
    },
  ];

  const saasTotals = totals(saasLines);
  const selfTotals = totals(selfLines);

  return {
    input: { ...input, aov, orders },
    saas: { id: "saas", title: "SaaS 平台", lines: saasLines, ...saasTotals },
    self: { id: "self", title: "自建站", lines: selfLines, ...selfTotals },
    difference: round2(selfTotals.three - saasTotals.three),
    cheaper: selfTotals.three <= saasTotals.three ? "self" : "saas",
    perOrder: fee,
    monthlyCard,
    annualCard,
    ratio,
    revenueMonth,
  };
}

/**
 * One real scene of the kind this tool serves: a cross-border seller's own
 * numbers. Both tools' example controls fill from it, and the amounts they show
 * are settled by the same parameter table — a real item of the kind visitors
 * bring, never a demo figure written by hand.
 */
export const SAMPLE_INPUT: CostInput = {
  business: "服饰鞋包",
  market: "欧洲",
  aov: 65,
  skus: 20,
  orders: 120,
};

/** The one-paragraph summary the cost result hands to the cloud proposal tool. */
export function resultSummary(result: CostResult): string {
  const { input } = result;
  const route = result.cheaper === "saas" ? "SaaS 平台" : "自建站";
  return [
    `业务类型 ${input.business}，目标市场 ${input.market}，客单价 ${usd(input.aov)}，SKU ${input.skus}，预计月订单 ${input.orders}。`,
    `SaaS 平台首年 ${usd(result.saas.first)}、三年 ${usd(result.saas.three)}；自建站首年 ${usd(result.self.first)}、三年 ${usd(result.self.three)}。`,
    `每单卡费 ${usd(result.perOrder)}，占营业额 ${result.ratio}%。`,
    `三年差额 ${usd(Math.abs(result.difference))}，推荐路线 ${route}。`,
  ].join("");
}
