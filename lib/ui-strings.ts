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
  btnCalc: "开始测算",
  btnNotReady: "填完五项数字再算",
  resultHint: "输入左侧数字后，这里直接出对账单。",
  privacyLine: "测算在你的浏览器里完成，不上传；免费版可随时导出。",
  diffLabel: "三年差额：{more}比{less}多 {amount}",
  diffByInput: "按当前输入",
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
  proposalButton: "用 AI 写成完整需求书 · 新客户首月 US$9",
  proposalNote: "把当前测算结果扩写成能直接发出去的中文需求书：免登录每天 1 份，登录后免费档每月 30 份，专业版 60 份/月。",
  errorInvalid: "请填写大于 0 的数字。",

  // 专业版入门口径（合同 offer intro_first_period）与限制卡的措辞
  offerButton: "用 AI 写成完整需求书 — 首月 US$9",
  proposalCopied: "已复制",
  offerTerms: "今天收 US$9，次月起 US$19/月，随时可取消",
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
  btnProposal: "用 AI 写成完整需求书",
  proposalWorking: "正在整理站点范围、功能清单与预算区间…",
  proposalNotConnected: "暂未接通",
  proposalNotConnectedBody: "云端撰写服务还没有接入模型密钥，暂时无法生成需求书。可以先复制或下载上面的测算结果与上线清单，稍后再回来点「重试」。",
  btnRetry: "重试",
  proposalPaywallTitle: "云端需求书额度",
  proposalPaywallBody: "免登录每天 1 份；登录后免费档每月 30 份；专业版 60 份/月；工作室版 150 份/月。",
  proposalPaywallPrice: "专业版 US$19/月，新客户首月 US$9",
  viewPricing: "看价格与套餐",
  proposalQuotaOut: "本档本月需求书额度已用完，升级后立即可继续，或等下月 1 日刷新。",
  quotaAnonTitle: "今天的 1 份免费需求书额度已用完",
  quotaFreeTitle: "本月 30 份免费需求书额度已用完",
  quotaProTitle: "本月 60 份专业版需求书额度已用完",
  quotaWorkaroundAnon: "明天还可以免登录再试 1 份；升级专业版后立即可继续。",
  quotaWorkaroundMonth: "升级后立即可继续，或等下月 1 日额度刷新后再免费用。",
  limitPaidStudioLabel: "工作室版（月付）",
  offerStudioButton: "升级工作室版 — US$49/月",
  offerStudioTerms: "按月计费，随时可取消",
  unitPerDay: "份/天",
  proposalCalcMissing: "先在上方完成测算，再生成需求书。",
  proposalValueLine: "付款后回到这个页面，测算现场立即生成完整需求书；文档保留每条价格的来源与取数日期，可复制或下载。",
  proposalFail: "生成失败了，请稍后再试一次。",
  proposalDone: "需求书已生成",
  proposalExport: "下载需求书（.txt）",
  proposalCopy: "复制需求书",
  proposalHeading: "生成需求书",
  phNotesCloud: "例如：需要多币种结算、批发价目、博客或评价模块",
  btnProposalWait: "先完成上方测算",
  proposalExportCalc: "先复制/导出测算结果",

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

  // ---------- GEO Audit 工作台（/geo-workbench/） ----------
  geoFUrl: "页面网址",
  geoHintUrl: "要体检的英文站页面地址",
  geoPhUrl: "https://example.com",
  geoFHtml: "或粘贴页面 HTML",
  geoPhHtml: "把页面源码整段粘贴进来（页面上右键 →「显示网页源代码」）",
  geoSampleNote: "已预置示例页源码，可清空后换成你自己的页面。",
  geoClearSample: "清空示例",
  geoBtnRun: "开始检测",
  geoBtnNotReady: "先填网址或粘贴 HTML",
  geoWorkingFetch: "正在抓取页面…（通常几秒）",
  geoWorkingCompute: "正在逐项计算…",
  geoPrivacy:
    "粘贴的 HTML 在浏览器内解析打分，不上传；填网址时经本站 /api/geo-fetch 代取该页 HTML 与该域的 robots.txt、llms.txt 供浏览器分析，不存档。",
  geoErrEmpty: "请填入页面网址，或把页面 HTML 粘贴进来。",
  geoErrShortUrl:
    "网址栏里是一段文字而不是网址。要体检线上页面请填完整网址（以 https:// 开头）；想体检这段文字本身，请把它粘贴到下面的 HTML 框。",
  geoErrFetch: "抓取失败：{detail}。可以把页面源码粘贴到左侧再检测，同一套计算。",
  geoNonHtml: "目标地址返回的不是网页（{type}），结构化数据与标题检查可能不准；建议改为粘贴页面 HTML。",
  geoTextMode: "网址栏里是正文文本，已按文本内容体检；要体检线上页面请填完整网址。",
  geoTextTarget: "网址栏中的正文文本",
  geoReportLabel: "GEO 体检报告",
  geoArchivedView: "正在查看本机档案的历史报告（{time}）",
  geoBackCurrent: "返回当前报告",
  geoTotal: "总分",
  geoTotalOnly: "{groups} 本次未能检查，总分仅基于可测项。",
  geoFirstFixes: "先改这些",
  geoNoFixes: "没有未通过项——基础扎实，可按分项继续打磨。",
  geoGroupCrawler: "爬虫访问",
  geoGroupSchema: "结构化数据",
  geoGroupMeta: "标题与层级",
  geoGroupQuotable: "可引用内容",
  geoStatusPass: "通过",
  geoStatusWarn: "警告",
  geoStatusFail: "未通过",
  geoStatusNa: "未能检查",
  geoEvidenceLabel: "依据",
  geoFixLabel: "建议",
  geoExportMd: "下载报告（.md）",
  geoExportJson: "下载报告（.json）",
  geoCopySummary: "复制摘要",
  geoCopied: "已复制",
  geoReAudit: "整改后复测",
  geoAdvisorLine: "AI 顾问（把报告扩写成按优先级排序的整改清单）：暂未接通，需站长接入模型密钥后开放。",
  geoArchiveTitle: "本机档案",
  geoArchiveEmpty: "体检完成后会自动存进本机档案——只存在你的浏览器里，随时可删。",
  geoArchiveView: "查看",
  geoArchiveDelete: "删除",
  ckRobotsFile: "robots.txt",
  ckBots: "AI 爬虫准入（GPTBot / ClaudeBot / PerplexityBot / Google-Extended）",
  ckLlms: "llms.txt",
  ckJsonLd: "JSON-LD 结构化数据",
  ckEntity: "主体与内容类型标注",
  ckTitle: "title 标题",
  ckDescription: "meta description",
  ckMetaRobots: "meta robots 自我封禁",
  ckH1: "h1 唯一性",
  ckHeadings: "标题层级",
  ckWordCount: "正文体量",
  ckParas: "段落划分",
  ckQa: "问答式内容",
  ckStats: "数据与实例",
  ckAuthorDate: "作者与日期",
  ckCitations: "外部引用",
  evRobotsFound: "robots.txt 可读（HTTP {status}，{bytes} 字节）",
  evRobots404: "未找到 robots.txt（HTTP {status}）——默认不禁止，但无法写明放行",
  evRobotsError: "robots.txt 抓取失败，本次未能检查",
  evBotsAll: "robots.txt 对 {bots} 均无封禁规则",
  evBotsBlocked: "robots.txt 封禁：{blocked}；放行：{allowed}",
  evBotsBlanket: "robots.txt 对所有爬虫全站 Disallow: /，四个 AI 爬虫都被挡在门外",
  evLlmsFound: "llms.txt 开头：{head}",
  evLlms404: "未找到 llms.txt（HTTP {status}）",
  evLlmsError: "llms.txt 抓取失败，本次未能检查",
  evJsonLdValid: "{n} 段 JSON-LD 可解析，@type：{types}",
  evJsonLdInvalid: "JSON-LD 第 {n} 段不是合法 JSON",
  evJsonLdNone: "页面没有 JSON-LD（application/ld+json）",
  evEntityOk: "标注类型：{types}",
  evEntityThin: "JSON-LD 可解析但只有 {types}，缺 Organization / WebSite 主体信息",
  evEntityNone: "没有任何 schema.org 标注（JSON-LD / Microdata / RDFa 均未检出）",
  evMicrodata: "检出 Microdata / RDFa 标注，无 JSON-LD",
  evTitleOk: "title（{len} 字符）：{text}",
  evTitleNone: "页面没有 <title>",
  evDescOk: "meta description（{len} 字符）：{text}",
  evDescNone: "没有 meta description",
  evMetaRobots: "meta robots：{content}",
  evMetaRobotsNone: "meta robots 未设置限制",
  evH1: "h1 × {n}：{text}",
  evH1None: "页面没有 h1",
  evHeadingsOk: "标题层级：{outline}",
  evHeadingsSkip: "标题层级跳级：{outline}",
  evHeadingsFlat: "没有 h2 小节：{outline}",
  evWords: "可见正文约 {n} 词（{chars} 字符）",
  evParas: "正文段落数：{n}",
  evQa: "问答式小标题 / FAQ 条目：{n} 个",
  evQaNone: "没有问答式小标题或 FAQ 块",
  evStats: "含数字的关键句，如：{sample}",
  evStatsNone: "正文没有带数字的关键句",
  evAuthorDate: "署名 / 日期信号：{sample}",
  evAuthorDateNone: "没有检出作者或日期信息",
  evCitations: "站外引用链接：{n} 个",
  evCitationsNone: "正文没有站外引用链接",
  evNaPaste: "粘贴模式无法检查线上文件——填网址可查",
  evNaText: "纯文本模式无法检查本项——填网址或粘贴 HTML 可查完整四类",
  fixBots: "在 robots.txt 放行被封的爬虫（删除对应 Disallow，或加入）：{lines}",
  fixBotsBlanket: "不要对全站 Disallow: /；至少写明对主流 AI 爬虫的放行",
  fixRobots404: "在站点根目录补一个 robots.txt，最简内容：{lines}",
  fixLlms: "在站点根目录加 llms.txt（Markdown）：首行站点简介，之后逐行列出核心页面与一句话说明",
  fixJsonLdNone: "在 <head> 内加一段 JSON-LD，例如：{snippet}",
  fixJsonLdInvalid: "用 validator.schema.org 校验 JSON-LD；常见错误是尾逗号、单引号或缺 @context",
  fixEntityThin: "补一段 Organization JSON-LD（名称、logo、sameAs），商品页另加 Product 与 offers",
  fixTitleLen: "title 建议 15–65 字符并包含核心关键词，当前 {len} 字符",
  fixTitleNone: "在 <head> 补 <title>，一句话说明页面主题",
  fixDesc: "补 meta description（70–160 字符），写一句带具体信息的摘要",
  fixMetaRobots: "把 meta robots 改为 content=\"index,follow\"，或删掉 noindex / nofollow",
  fixH1Multi: "保留一个 h1，其余改为 h2",
  fixH1None: "把页面主标题标为 h1",
  fixHeadingsSkip: "按 h2 → h3 逐级安排小标题，不要跳级",
  fixHeadingsFlat: "把长内容按主题分成若干 h2 小节",
  fixWords: "正文约 {n} 词，信息量偏薄；AI 引擎倾向引用内容充分的页面，建议扩到 300 词以上",
  fixParas: "把内容分成短段落（每段一个完整意思），当前只有 {n} 段",
  fixQa: "增加问答式小标题并紧跟完整回答（如 <h2>How long does shipping take?</h2>），或加 FAQPage 结构化数据",
  fixStats: "在关键句里给出具体数字与单位（时效、运费、规格、价格）",
  fixAuthorDate: "正文加署名与日期（meta author、文末 byline 或 <time>）",
  fixCitations: "给关键论断加 1–2 个权威来源外链；引用关系是 AI 引擎评估可信度的信号",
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
