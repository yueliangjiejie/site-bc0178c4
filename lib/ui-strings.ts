// Every word the site's own code shows a visitor lives here, by key.
// Server pages read them directly; client tools receive them as a prop so no
// client component imports lib/site-config.

export type UiStrings = Record<string, string>;

export const UI_LANGUAGE = "zh";

const zh: UiStrings = {
  // chrome
  "chrome.skip": "跳到主要内容",
  "chrome.mainNav": "主导航",
  "chrome.menuOpen": "菜单",
  "chrome.menuClose": "收起菜单",
  "chrome.cta": "开始测算",
  "chrome.signIn": "登录",
  "chrome.updated": "本页最近更新：",
  "chrome.home": "独立站网页开发 首页",
  "chrome.footerNav": "页脚导航",
  "chrome.footerNote": "独立站网页开发 · 建站成本测算",
  "chrome.builtWith": "由 ShipSite 提供",

  // shared tool words
  "tool.source": "来源",
  "tool.observed": "取数日期",
  "tool.retry": "重新算一次",

  // build-cost-calculator
  "build.title": "建站成本测算",
  "build.note": "在你自己的浏览器里算，填入的数字不会上传。",
  "build.field.business": "业务类型",
  "build.field.market": "目标市场",
  "build.field.aov": "客单价（US$）",
  "build.field.skus": "SKU 数量",
  "build.field.orders": "预计月订单",
  "build.ph.aov": "如 40",
  "build.ph.skus": "如 6",
  "build.ph.orders": "如 300",
  "build.run": "测算我的成本",
  "build.idle": "五个数填好，按「测算我的成本」，左右两栏账单当场生成。",
  "build.working": "正在按当前参数结算两条路线…",
  "build.error.aov": "请填写客单价（US$）",
  "build.error.skus": "请填写 SKU 数量",
  "build.error.orders": "请填写预计月订单",
  "build.firstYear": "首年总成本",
  "build.threeYear": "三年总成本",
  "build.lane.saas": "SaaS 平台",
  "build.lane.self": "自建站",
  "build.recommend": "推荐",
  "build.difference": "三年差额",
  "build.differenceNote": "一次性行只计首年，经常性行乘三年，所以三年总额不等于首年乘三。",
  "build.cadence.year": "每年",
  "build.cadence.once": "仅首年",
  "build.footnote": "外币按 US$1 = ¥7.10 折算；域名注册费未计入（未取到可引用的公开报价）。",
  "build.head": "这张账单按你填的参数结算",
  "build.unit": "US$/年",

  // card-fee-calculator
  "fee.title": "卡费率计算",
  "fee.note": "换一档费率，看每单被扣多少、一年差多少。",
  "fee.hint": "费率按收单行公开报价填写；差额按另一档同口径折算。",
  "fee.field.rate": "卡费率",
  "fee.field.aov": "平均客单价（US$）",
  "fee.field.orders": "预计月订单",
  "fee.ph.aov": "如 40",
  "fee.ph.orders": "如 300",
  "fee.run": "算每单被扣多少",
  "fee.idle": "选一档费率，填客单价与月订单，按「算每单被扣多少」。",
  "fee.error.aov": "请填写平均客单价（US$）",
  "fee.error.orders": "请填写预计月订单",
  "fee.perOrder": "每单被扣",
  "fee.monthly": "每月手续费",
  "fee.yearly": "每年手续费",
  "fee.ratio": "占营业额",
  "fee.takeHome": "每单到手",
  "fee.gapMore": "比另一档每年多付",
  "fee.gap": "与另一档的年度差额",
  "fee.gapLess": "比另一档每年少付",
  "fee.footnote": "固定费按每单计；费率取自行各行来源，实际费率以你签约的收单行报价为准。",
  "fee.dot": "·",

  // cloud-proposal (professional feature)
  "proposal.title": "云端需求书",
  "proposal.tag": "免费",
  "proposal.note": "把上面这张账单扩写成可以直接发给服务商或开发方的需求书，保留每条价格常量的来源与取数日期；生成时这段文字会发到本站服务器。",
  "proposal.field.summary": "你的测算结果",
  "proposal.ph.summary": "业务类型 3C数码，目标市场 北美，客单价 US$40，SKU 6，预计月订单 300。",
  "proposal.run": "生成需求书",
  "proposal.idle": "生成后给出站点与目标、页面清单、还没说到的部分和上线前检查，可直接复制或下载。",
  "proposal.working": "正在把测算改写成需求书…",
  "proposal.error.summary": "请先填一段测算摘要",
  "proposal.useBill": "填入上面的测算结果",
  "proposal.error.auth": "云端需求书需要登录：先用 Google 登录，免费版照样可以把上面的账单算完。",
  "proposal.error.quota": "本月 20 份额度已用完，下个月 1 日恢复。",
  "proposal.error.key": "云端需求书暂未接通，测算与账单不受影响。",
  "proposal.error.network": "生成请求没有送达，请再按一次。",
  "proposal.error.server": "生成服务这次没有返回结果，请再按一次。",
  "proposal.signIn": "用 Google 登录",
  "proposal.proLine": "专业版 US$19/月，首月 US$9，含每月 20 份云端需求书。",
  "proposal.resultTitle": "给你的需求书",
  "proposal.copy": "复制全文",
  "proposal.copied": "已复制",
  "proposal.download": "下载 .md",
  "proposal.notOpen": "现在免费生成，不需要登录，也不扣额度。",
  "proposal.engineRules": "按本站参数表生成",
  "home.feeLink": "看完整费率口径与取数日期",
  "home.feeLinkNote": "每单被扣多少，单独一页把来源、固定费和差额算清楚。",
  "home.proposalNote": "摘要可以自己写，也可以按卡片里的按钮把上面算出的账直接带进来。",
  "proposal.upsell": "看专业版包含什么",

  // shared section headings
  "faq.title": "常见问题",
  "section.contents": "这一页的内容",
  "contact.formTitle": "写给我们",

  // contact form
  "contact.field.email": "你的邮箱",
  "contact.field.message": "要补充的内容",
  "contact.ph.email": "name@example.com",
  "contact.ph.message": "哪一页、哪一行数字不对，或哪一个来源需要补上",
  "contact.submit": "发送",
  "contact.sending": "正在发送…",
  "contact.ok": "已收到，我们会在 2 个工作日内回到你的邮箱。",
  "contact.error": "没有发送成功，请稍后再试，或直接查看页面下方说明。",
  "contact.invalidEmail": "请填写可收信的邮箱",
  "contact.missingMessage": "请写一下要补充的内容",
  "contact.privacy": "我们只用这个邮箱回复你这一封信。",

  // pricing
  "pricing.toggle.monthly": "按月",
  "pricing.toggle.annual": "按年",
  "pricing.includesSame": "（按月、按年权益相同）",
  "pricing.perMonth": "/月",
  "pricing.perYear": "/年",
  "pricing.billedYearly": "按年一次付",
  "pricing.save": "比按月省",
  "pricing.firstMonth": "首月",
  "pricing.then": "之后",
  "pricing.free": "免费",
  "pricing.choose": "选这一档",
  "pricing.monthly": "按月",
  "pricing.annual": "按年",
  "pricing.current": "当前免费",
  "pricing.popular": "推荐",
  "pricing.compare": "两档有什么区别",
  "pricing.trust": "订阅由支付服务商处理，随时可取消；取消后当期用到期末。",
  "pricing.buyMonthly": "按月订阅专业版",
  "pricing.buyAnnual": "按年订阅专业版",
  "pricing.freeNote": "免费档不用注册，浏览器里就能算。",
  "pricing.startFree": "先用免费档测算",
  "pricing.notOpen": "销售暂未开通，问问站长",
  "pricing.notOpenNote": "专业版收银台正在接支付通道，开通前免费档照常可用。",
  "pricing.introNote": "首月优惠只对新订阅的第一个计费周期生效，之后按常规价续订。",
  "pricing.perMonthVat": "折合每月",
  "pricing.compareTitle": "免费档与专业版逐项对比",
  "pricing.compareCol.feature": "项目",
  "pricing.compareCol.free": "免费档",
  "pricing.compareCol.pro": "专业版",

  // closing band of a tool page, below the copy
  "home.closeLine": "想拿自己的数字算一遍？四个字段，结果当场出来。",
  "home.closeAction": "测算我的建站成本",
  "fee.closeLine": "想按自己的客单价和订单量算一次？填两个数就出结果。",
  "fee.closeAction": "算我的卡费率",
};

export function uiStringsFor(_language?: string): UiStrings {
  return zh;
}

export function t(u: UiStrings, key: string): string {
  return u[key] ?? "";
}
