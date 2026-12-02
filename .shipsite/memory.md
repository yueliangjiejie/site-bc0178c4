# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
- 2026-12-02 · 模型密钥未接通时，需求书入口只能显示「暂未接通」并给出重试/先导出测算两条路，绝不输出分节模板假文档（prd.md 176、tool-specs.json cloud-proposal「不输出模板假文档」）。 — why: 2026-12-02 实测：没有文本模型密钥时首页仍生成「站点范围/功能清单/技术要求/上线步骤」的模板文档，访客会把它当成能发给服务商的需求书。 (from run_f7a2290d-f42)
- 2026-12-02 · 站点自检 checks/verify-live.mjs 必须真的按下「生成需求书」并读导出文件与清单 checkbox；它写着「every page, every control」却不碰这两条路径时，真实失败会被绿灯放过，不许再退回只跑测算数字的版本。 — why: 2026-12-02 的质检证明正是这两个缺失让首页两个致命缺陷在一整轮构建里保持绿色，上线前只能靠 QA 手工抓到。 (from run_63b4ae50-579)
- 2026-11-30 · 自建路线明细里的「域名 / 主机 / 主题」三行在构建时必须落到有来源网址与取数日期的真实数字（参数表里给出并显示同一来源）；拿不到来源的那一行不显示，绝不写「按注册商当期价」这类占位口径。 — why: 产品安全线：没有来源网址与取数日期的价格常量不上线；首页草稿里这三行暂用占位口径，若被照抄上线就与「每行都带来源」的承诺自相矛盾，QA 会按来源外链实测。 (from run_166e47a0-149-design)
- 2026-11-30 · 自建路线的三年总额不等于首年×3：域名与主题只计首年，主机与卡费率乘 3。默认示例（客单 US$40、150 单/月、6 个 SKU）自建首年 US$4,931.08、三年 US$14,675.24，SaaS 首年 US$2,976.00、三年 US$8,928.00，差额 US$1,955.08。 — why: 一次性行只计首年，QA 会按渲染数字核对；按「首年×3」写会与页面自己的明细自相矛盾。 (from run_166e47a0-149-design)

## Product decisions
- 2026-12-02 · Maker chose build: 首页（/）在 1440×900 与 390×844 上、/pricing/ 与 /privacy/ 说法一致，checks/verify-live.mjs 能自证：1) 工具循环一屏走完：五输入+「测算我的成本」+双联账单+「填入上面的测算结果」+「下载 .txt」「复制」+5 条上线清单（折叠或与账单并排），0 条 — why: 全是已建页面上的缺陷，不是计划/文案/设计方向错了：首页工具循环一屏走不完（route-1 实测 1035px）、需求书输入框没有 D16 要求的真实示例（全站 0 个 data-shipsite-example）、平台真实使用脚本点 saas/control/listings 读数为 null、首页「云端需求书免费不扣额度」与价格页「免费版不含、专业版每月 20 份」相反（合同 mon-accept-2、prd.md 56/98，按规则随 build 修页面、不改定价）、无 (from run_f7a2290d-f42)
- 2026-12-02 · 免费档不生成云端需求书（合同 mon-accept-2、prd.md 56/98）：首页不得出现「云端需求书免费」「现在免费生成，不需要登录，也不扣额度」；未付费访客点击生成必须停下并写「专业版 US$19/月，新客户首月 US$9」链到价格页，测算结果仍然可见，不显示假配额。定价不因页面说法而改。 — why: 2026-12-02 QA D08 与质检实测：首页不登录能无限生成需求书，价格页却卖「专业版每月 20 份、免费版不含」，两页说法相反，等于把付费主体免费送出。 (from run_f7a2290d-f42)
- 2026-12-02 · 免费档的纯文本导出（每行带来源网址与取数日期）和可勾选的上线步骤清单是计划里已写死的构建项（prd.md 25/31/80-81、mon-accept-1），不是文案或定价问题：首页缺它们时补 build，不要改计划、文案或价格。 — why: 2026-12-02 QA blocked 在首页没有导出与清单，而计划、定价页与对比表都写着「有」；若下一轮当成承诺未说清楚去写文案，会把已批准的产品决定改掉，而真正的缺口在组件里根本没有控件。 (from run_63b4ae50-579)
- 2026-11-30 · 视觉方向定为「账单台」：深橄榄墨 #1F2618 地面上一张纸色 #EFF1E7 的对折双联账单卡（左 SaaS / 右自建，虚线折缝上盖铜金 #C08A2E 差额章，每行末尾盖取数日期方章）；标题站酷小薇体 500、正文思源黑体 17px。 — why: 访客是拿两家报价单在桌上逐行对账的跨境卖家，这个母题（对折单据＋折缝上的章）只有本站的结果区这么长；调色不是建站平台的品牌蓝，也不是金融绿。 (from run_166e47a0-149-design)

## Open issues
- 2026-12-02 · 云端需求书真正跑通要等站长加 LLM_API_KEY（免费档必须被拦、要收钱还需 PAYMENT_* 密钥）：密钥到位前入口只能是「暂未接通 / 专业版 US$19 首月 US$9」的诚实状态，D02 与 real-use-example:cloud-proposal 过不了属于站长步骤，不是构建缺陷——不要为过检查去造模板文档、去掉付费拦截或改定价文案。 — why: prd.md 176 与 tool-specs.json cloud-proposal 明确要求密钥未配置时如实标注不可用、不输出模板假文档；mon-accept-2 要求免费档点击生成被拦。owner_waits 列出 LLM_API_KEY、PAYMENT_MERCHANT_ID 等仍未添加，所以这条能力上线前不可能真跑；把它记下来，下一轮才不会为了绿灯改产品承诺。 (from run_f7a2290d-f42)

## Lessons
- 2026-12-02 · 每个接收文本或文件的工具都要有真实示例控件：一个按钮填满它的输入，标 data-shipsite-example，示例的出处与署名放在 data-shipsite-example-credit（D16）；测算类工具也要有一键可点的示例/对照控件，点击后结果必须真的变。 — why: 2026-12-02 两个引擎的 real-use-example:cloud-proposal 都因缺标记失败（全站 0 个 data-shipsite-example），real-use-control:build-cost-calculator 的 saas/control/listings 三行点击后读数为 null。 (from run_f7a2290d-f42)
