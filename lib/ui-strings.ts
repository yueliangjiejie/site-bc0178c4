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
  navBackToTool: "开始测算",
  footerInlineNote: "成本测算与需求书工具，测算在你的浏览器里完成。",
  menuClose: "关闭菜单",

  // cost-compare（SaaS 与自建成本测算器）
  calcTitle: "SaaS 与自建成本测算器",
  fBusinesstype: "业务类型",
  fMarket: "目标市场",
  fAov: "平均客单价（美元）",
  fSku: "SKU 数量",
  fOrders: "预计月订单",
  phAov: "40",
  phSku: "6",
  phOrders: "150",
  optPhysical: "实物产品（B2C 零售）",
  optCustom: "定制生产（B2B/工厂）",
  optElectronics: "电子产品（3C 配件）",
  optSingle: "北美或欧洲单一主市场",
  optMulti: "欧美+多币种多站点",
  optGlobal: "全球多市场（含东南亚/中东）",
  btnCalc: "算我的两条路线成本",
  btnNotReady: "填完五项数字再算",
  workingLine: "正在对照两条路线的价格常量…",
  idleHint: "填完五个数字，这里会给出 SaaS 与自建两条路线的首年与三年总账；每行金额都带来源链接与取数日期。",
  errMissing: "客单价、SKU 数量或月订单还没填好——补上这三项再算。",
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
  diffLine: "首年差额 {diff}，{cheaper}",
  diffCheaperSaas: "SaaS 更低",
  diffCheaperSelf: "自建更低",
  threeYearLine: "三年口径：SaaS {saas} · 自建 {self}（域名与主题只计首年）",
  controlSaas: "控制权：数据可随时导出、主题可改代码；功能边界由平台决定，迁移时要搬数据。",
  controlSelf: "控制权：数据、模板与服务器都在自己手里，改版与迁移不受平台约束；日常维护由自己承担。",
  outsourceRef: "外包打包参考：展示型 ¥3,000 起、营销型 ¥5,000、专业型 ¥6,800（三行网络公开报价，取数日期 2026-12-11）",
  toolFoot: "免费测算，无需登录，全程在你的浏览器里完成；生成需求书时，这次的输入会发送到服务器。",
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
  errorInvalid: "请填写大于 0 的数字。",

  // requirement-doc（需求书生成）：入门口径与限制卡，数字取自定价合同
  proposalTitle: "生成完整需求书",
  proposalNote: "把这份测算扩写成能直接发给服务商的中文需求书：站点范围、功能清单、技术要求、上线步骤。",
  fNotes: "补充要求（可选）",
  phNotes: "例如：重点拿询盘，英文站，需要接 WhatsApp",
  btnProposal: "生成需求书",
  proposalWorking: "正在整理站点范围、功能清单与预算区间…",
  proposalNotConnected: "暂未接通",
  proposalNotConnectedBody: "云端撰写服务还没有接入模型密钥，暂时无法生成需求书。可以先复制上面的测算结果与上线清单，稍后再回来点「重试」。",
  btnRetry: "重试",
  docBlockedSecond: "先复制测算结果",
  proposalFail: "生成失败了，请稍后再试一次。",
  proposalDone: "需求书已生成",
  proposalExport: "下载需求书（.txt）",
  proposalCopy: "复制需求书",
  proposalCopied: "已复制",
  quotaFoot: "未登录每天 1 份；登录免费版每月 30 份。",
  privacyDoc: "生成时，这次的测算摘要与补充要求会发送到本站服务器，由文本模型排版成文档，不做其他用途。",

  // 专业版入门口径（合同 offer intro_first_period）与限制卡的措辞
  offerButton: "以首月 $5.49（¥39）开通专业版",
  offerTerms: "新客户首月 $5.49（¥39，原价 ¥79），之后 $11.05/月，随时取消；仅限首次购买",
  limitTitle: "今天的免费需求书用完了",
  limitFreeLabel: "免费（未登录，每天）",
  limitPaidLabel: "专业版（每月）",
  limitUnit: "份",
  limitFreeValue: "1 份 / 天",
  limitPaidValue: "100 份 / 月",
  limitWorkaround: "免费额度每天刷新：明天可再生成 1 份；测算结果与上线清单不受影响，仍可复制或下载。",
  viewPricing: "看价格与套餐",
  // 额度状态的三种卡（数字都从 /api/proposal 的响应体读，不写死）与剩余额度行
  anonLimitTitle: "今天的免费需求书已用完",
  anonLimitBody: "未登录每天可生成 {limit} 份，今天的这份已经用完。登录后每月可生成 {signinLimit} 份。",
  anonLimitAction: "登录（每月 {signinLimit} 份）",
  quotaTitle: "本月的免费额度已用完",
  quotaBody: "免费版本月已生成 {used}/{limit} 份。",
  quotaWorkaround: "额度每月 1 日刷新；已生成的需求书仍可复制、下载，测算与清单不受影响。",
  capTitle: "今天的免费额度已被全站用完",
  capBody: "免费额度每天 00:00（UTC）重新开放；升级付费档后不受此限制。",
  upgradeLine: "{name} · {price} · 每月 {limit} 份",
  allowanceToday: "今天剩余 {remaining}/{limit} 份",
  allowanceMonth: "本月剩余 {remaining}/{limit} 份",
  allowancePack: " + 次卡 {pack} 份",
  allowanceAnonHint: "登录后每月额度更高。",
  quotaUnavailable: "额度检查暂时不可用，请稍等片刻再点「重试」。",

  // 页眉的账单入口文案
  accSignIn: "登录",
  accComingSoon: "登录即将开放",
  accSignOut: "退出登录",
  accManage: "管理订阅",
  accUpgrade: "升级专业版",
  accLabel: "账户",
  planNames: { free: "免费版", pro: "专业版（月付）", "pro-annual": "专业版（年付）", studio: "工作室版（月付）", "studio-annual": "工作室版（年付）", "pack-10": "需求书次卡" } as Record<string, string>,
  billingPortal: "管理订阅（取消、换周期、发票）",

  // 页面与价格页的代码措辞（/pricing/ 销售暂停：各付费档标「即将推出」）
  comingSoonBadge: "即将推出",
  comingSoonNote: "购买入口开放后在此开通；标价即开放后的实际价格。",
  freePlanCta: "先免费测一次",
  billToggleAria: "计费周期：月付或年付",
  billMonthly: "月付",
  billAnnual: "年付",
  faqTitle: "常见问题",
  skipToMain: "跳到主内容",
  refundTrustBefore: "退款与取消：订阅随时可以取消，取消后当期付费周期结束前额度照常可用，到期不再扣费；未使用的部分按政策可退。完整条款见",
  refundTrustLink: "退款与取消政策",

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

  // cost-compare 上线清单（勾选状态存本地）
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
  btnSend: "发送留言",
  sending: "发送中…",
  contactOk: "已发送，消息已保存，我们会尽快回复。",
  contactFail: "发送失败，请稍后再试，或直接写信到页脚邮箱。",
  contactRequired: "请填写邮箱和正文，才能回复你。",
  contactInvalidEmail: "邮箱格式不对——改正邮箱后才能收到回复。",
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
