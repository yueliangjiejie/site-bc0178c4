// The words the site's own code writes, in every language the site serves.
//
// Page copy lives in content/*.json. Everything else a visitor reads comes
// from here: a tool's labels, buttons, placeholders, progress and result
// states, error messages and their fixes, aria-labels, the header's and the
// footer's own words. A component never writes a sentence inline.
//
// How a page uses it: the page (a server component) knows its language
// (the resolved locale's code, or siteConfig.language) and passes
// `uiStringsFor(language)` to its "use client" tool as a prop; the tool
// renders `t.someKey`. This module imports nothing, so a client component
// that does import it ships only these strings, never lib/site-config.json.
// A new language is then a data change: add its entry below and its pages
// under /{code}/, and no component changes.

/** Every string the site's code uses, in the primary language. */
const primary = {
  menuOpen: "菜单",
  menuOpenAria: "打开菜单",
  navAria: "主导航",
  navContact: "联系",
  navBackToTool: "回到测算器",
  footerInlineNote: "成本测算与需求书工具，测算在你的浏览器里完成。",
  menuClose: "关闭菜单",

  // cost-roadmap（SaaS 与自建成本测算器）
  calcTitle: "SaaS 与自建成本测算器",
  fBusinesstype: "业务类型",
  fMarket: "目标市场",
  fAov: "客单价（美元）",
  fSku: "SKU 数量",
  fOrders: "预计月订单",
  phAov: "40",
  phSku: "6",
  phOrders: "150",
  optB2c: "B2C 零售",
  optB2b: "B2B 批发",
  optSubscription: "订阅制",
  optUsCa: "美国/加拿大",
  optEu: "欧洲",
  optSea: "东南亚",
  btnCalc: "计算两条路线成本",
  btnNotReady: "填完五项数字再算",
  workingLine: "正在对照两条路线的价格常量…",
  resultLabel: "双路线成本对账单",
  colItem: "行项",
  colSaas: "SaaS（US$/年）",
  colSelf: "自建（US$/年）",
  colSource: "来源",
  ledgerSaas: "SaaS 建站路线",
  ledgerSelf: "自建 WordPress 路线",
  firstYear: "首年",
  threeYear: "三年",
  rowFirstYearTotal: "合计 · 首年",
  rowThreeYearTotal: "合计 · 三年",
  rowGmv: "年销售额（GMV）",
  gmvNote: "客单价 × 月订单 × 12",
  onceOnly: "仅首年",
  sourceCol: "来源",
  dateLabel: "取数日期",
  adviceTitle: "路线建议",
  checklistTitle: "上线清单",
  checklistNote: "勾选保存在你自己的浏览器里，不上传。",
  copyChecklist: "复制清单",
  copied: "已复制",
  downloadChecklist: "下载清单（.txt）",
  copyFailed: "复制失败，请手动选择文本复制。",
  exportTitle: "独立站建站成本测算与上线清单",
  exportTotals: "成本合计",
  exportSource: "来源",
  proposalButton: "生成需求书 — 专业版首月 US$9，之后 US$19/月",
  proposalNote: "把当前测算结果扩写成能直接发出去的中文需求书，专业版每月含 20 份。",
  errorInvalid: "请填写大于 0 的数字。",

  // 专业版入门口径（合同 offer intro_first_period）与限制卡的措辞
  offerButton: "专业版 — 首月 US$9，之后 US$19/月",
  proposalCopied: "已复制",
  offerTerms: "新客户首月 US$9，之后 US$19/月",
  unitProposals: "份需求书/月",
  limitFreeLabel: "免费版",
  limitPaidLabel: "专业版（月付）",
  proposalWorkaround: "测算结果与上线清单不受影响，仍可复制或下载。",

  // 页眉的账单入口文案
  accSignIn: "登录",
  accComingSoon: "登录即将开放",
  accSignOut: "退出登录",
  accManage: "管理订阅",
  accUpgrade: "升级专业版",
  accLabel: "账户",
  planNames: { free: "免费版", pro: "专业版（月付）", pro_yearly: "专业版（年付）" },
  billingPortal: "管理订阅（取消、换周期、发票）",

  // cloud-proposal（云端 AI 需求书）
  fNotes: "补充要求（可选）",
  phNotes: "例如：需要德语页面、只做询盘表单",
  btnProposal: "生成需求书",
  proposalWorking: "正在整理站点范围、功能清单与预算区间…",
  proposalNotConnected: "暂未接通",
  proposalNotConnectedBody: "云端撰写服务还没有接入模型密钥，暂时无法生成需求书。可以先复制或下载上面的测算结果与上线清单，稍后再回来点「重试」。",
  btnRetry: "重试",
  proposalPaywallTitle: "需求书由专业版生成",
  proposalPaywallBody: "免费档不含云端需求书。测算结果仍然可见，上面可直接复制或下载。",
  proposalPaywallPrice: "专业版 US$19/月，新客户首月 US$9",
  viewPricing: "看价格与套餐",
  proposalQuotaOut: "本月 20 份需求书额度已用完，额度按月重置。",
  proposalFail: "生成失败了，请稍后再试一次。",
  proposalDone: "需求书已生成",
  proposalExport: "下载需求书（.txt）",
  proposalCopy: "复制需求书",

  // card-fee（卡费率与平台抽佣计算器）
  feeTitle: "卡费率与平台抽佣计算器",
  fFeeAov: "客单价（美元）",
  fFeeOrders: "预计月订单",
  fFeeRate: "比例费率（%）",
  fFeeFixed: "固定费（美元/笔）",
  feeResultLabel: "每月支付成本",
  feePerOrder: "每笔卡费",
  feeMonthly: "每月合计",
  feeShare: "占销售额比例",
  feeLive: "填入数字后结果即时更新，不上传。",
  feeYearlyNote: "按一年计约 {yearly}；月销售额 {gmv}，其中 {fee} 交给支付通道。",

  // cost-roadmap 上线清单（勾选状态存本地）
  ck1: "域名已注册并解析",
  ck2: "主机或平台套餐已开通",
  ck3: "主题已购买并完成移动端适配检查",
  ck4: "支付通道已申请并跑通一笔测试收款",
  ck5: "全部 SKU 已上架并核对价格与运费",
  ck6: "SEO 基础已配置（标题、描述、sitemap）",
  ck7: "询盘或客服入口已就位",
  ck8: "数据追踪已接入（订单与转化）",

  // contact form
  fName: "称呼",
  fEmail: "邮箱（用于回复）",
  fMessage: "想核对或补充的内容",
  phName: "怎么称呼你",
  phEmail: "you@example.com",
  phMessage: "写清哪一项常量、哪个日期，或你想让我们补哪类成本。",
  btnSend: "发送",
  sending: "发送中…",
  contactOk: "已收到，消息已保存，我们会尽快回复。",
  contactFail: "发送失败，请稍后再试，或直接写信到页脚邮箱。",
  contactRequired: "请填写邮箱和正文，才能回复你。",
};

export type UiStringKey = keyof typeof primary;
export type UiStrings = typeof primary;

/** Each secondary language, keyed by its locale code ("es", "pt"). Written
 * for that market, not translated word for word: its examples, units and
 * genres are the ones its visitors know. A key left out shows the primary
 * text, which QA reports on that locale's pages. */
const translations: Record<string, Partial<UiStrings>> = {
};

/** The strings of one language, the primary text filling any key it lacks. */
export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

/** Fill "{name}" slots: formatMessage(t.toolErrorTooLarge, { limit: "50 MB" }). */
export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

/** A number as this language writes it (1,234.5 or 1.234,5). */
export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

/** A price in its own currency, as this language writes it (R$ 29,90, 9,99 €). */
export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}
