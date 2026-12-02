// The pricing contract (plan/pricing.md, §4.1 and §4.3) as one typed source.
// Cards, the comparison rows and the FAQ read these numbers and nothing else,
// so a price cannot drift between the page, the copy and the checkout link.
export type Billing = "monthly" | "annual";

export type Tier = {
  id: string;
  name: string;
  /** What the buyer pays today, in USD, for the selected billing period. */
  today: number;
  /** The regular price of this period, struck through beside an intro price. */
  regular: number;
  /** The monthly equivalent the big figure shows on the annual view. */
  monthlyEquivalent: number | null;
  /** Whole dollars charged once per year on the annual view. */
  yearlyTotal: number | null;
  /** Share saved against twelve monthly payments, in percent. */
  savePercent: number | null;
  /** Plan id the checkout route takes. */
  checkoutPlan: string;
  allowance: { proposals: number; savedPlans: number; sites: number; pdfExports: number };
  includes: string[];
};

export const INTRO = { firstMonthUsd: 9, after: 19, note: "首月 US$9，之后 US$19/月" } as const;

export const FREE_TIER: Tier = {
  id: "free",
  name: "免费版",
  today: 0,
  regular: 0,
  monthlyEquivalent: null,
  yearlyTotal: null,
  savePercent: null,
  checkoutPlan: "",
  allowance: { proposals: 0, savedPlans: 0, sites: 1, pdfExports: 0 },
  includes: [
    "两条路线的首年总额与逐项明细，全在浏览器里算",
    "按业务类型给路线建议与上线清单",
    "把清单下载成纯文本，每行带来源网址与取数日期",
  ],
};

export const PRO_TIERS: Record<Billing, Tier> = {
  monthly: {
    id: "pro_monthly",
    name: "专业版",
    today: INTRO.firstMonthUsd,
    regular: INTRO.after,
    monthlyEquivalent: null,
    yearlyTotal: null,
    savePercent: null,
    checkoutPlan: "pro",
    allowance: { proposals: 20, savedPlans: 10, sites: 3, pdfExports: 20 },
    includes: [
      "每月 20 份 AI 需求书，可离线发给服务商",
      "云端保存 10 套方案、3 个站点，随时对比",
      "每月 20 次预算书 PDF 导出",
      "免费版的全部内容",
    ],
  },
  annual: {
    id: "pro_annual",
    name: "专业版",
    today: 190,
    regular: 228,
    monthlyEquivalent: 15.83,
    yearlyTotal: 190,
    savePercent: 17,
    checkoutPlan: "pro_yearly",
    allowance: { proposals: 20, savedPlans: 10, sites: 3, pdfExports: 20 },
    includes: [
      "每月 20 份 AI 需求书，可离线发给服务商",
      "云端保存 10 套方案、3 个站点，随时对比",
      "每月 20 次预算书 PDF 导出",
      "免费版的全部内容",
    ],
  },
};

/** Rows of the one comparison table: the same facts for both plans. */
export const COMPARE_ROWS: { label: string; free: string; pro: string }[] = [
  { label: "双路线首年总额与逐项明细", free: "有", pro: "有" },
  { label: "路线建议与上线清单", free: "有", pro: "有" },
  { label: "纯文本导出", free: "有", pro: "有" },
  { label: "AI 需求书（云端生成）", free: "—", pro: "20 份/月" },
  { label: "云端保存的方案", free: "—", pro: "10 套 / 3 个站点" },
  { label: "预算书 PDF 导出", free: "—", pro: "20 次/月" },
];

/** The 30-day money-back terms, as the refund page states them. */
export const REFUND = { days: 30, appliesTo: "专业版首次订阅的首个计费周期" } as const;
