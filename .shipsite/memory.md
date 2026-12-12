# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
- 2026-12-12 · GEO 工具并入本站：定位海外英文用户，为海外用户做网站的 GEO 服务，采用工作台形式（dashboard/工作台形态），不单独优化 MoonAI 仓库代码。 — owner's words: "定位做海外英文用户版，为海外用户做网站的 GEO 服务，采用工作台的形式。" — why: 业主在「优化 MoonAI 还是本站做」之间选了本站方向，并给出定位与产品形态；此决定决定后续 PRD 与建页方向。 (from dijiang:turn_4b485ec8aea6422f921e)
- 2026-12-12 · 本项目服务海外用户：所有分析与推荐（尤其域名）一律按海外/英文用户视角，不从中文角度分析 — owner's words: "这个项目是服务于海外用户，你不要从中文角度去分析。" — examples, not rules: 域名候选按海外用户阅读习惯评估; 面向海外用户的业务分析不用中文关键词贴合度 — why: 此前按中文关键词推荐了拼音域名 dulizhansite.com，业主明确纠正：受众在海外，评估视角要换成英文/海外用户 (from dijiang:turn_0e6c51c7e0f04c67b6ee)
- 2026-12-12 · 所有工作只落在同一个项目、同一份源码、同一个验收入口（本站的预览与线上）；不产出第二个产品；与外部工具（如 Codex）协作时，通过同一个 GitHub 仓库共享同一份源码，验收只看本站入口。 — owner's words: "你们两边不能各做各的，应该是你和 codex 做同一个项目，得到最终结，而不是两个产品。这次目标定为同一个项目、同一份源码、同一个验收入口。" — why: 业主明确要求我与 Codex 收敛为一个项目、一份源码、一个验收入口，不能两边各做各的产出两个产品。 (from dijiang:turn_470d2f7424cf456896d6)

## Never do
- 2026-12-02 · 需求书示例的署名必须同时写明许可（CC0 / CC BY / 公有领域之一，不得 NC/ND）、作者与来源页链接；配图同样要作者与来源页，来源不明的图换成本站自制图并署名「本站自制，CC0 1.0」。署名只有参数与取数日期不算数。 — why: 2026-12-02 平台真实使用检查连续挡住 D16：示例署名读作「示例用本站参数表里的同一组真实参数…取数日期 2026-11-30」不含任何许可词，/images/example-two-ways.jpg 也没有作者与来源；站内 verify-live 只要求「10 个字符且有任意 URL」才让它一路绿着。 (from run_8a287103-231)
- 2026-12-02 · 模型密钥未接通时，需求书入口只能显示「暂未接通」并给出重试/先导出测算两条路，绝不输出分节模板假文档（prd.md 176、tool-specs.json cloud-proposal「不输出模板假文档」）。 — why: 2026-12-02 实测：没有文本模型密钥时首页仍生成「站点范围/功能清单/技术要求/上线步骤」的模板文档，访客会把它当成能发给服务商的需求书。 (from run_f7a2290d-f42)
- 2026-12-02 · 站点自检 checks/verify-live.mjs 必须真的按下「生成需求书」并读导出文件与清单 checkbox；它写着「every page, every control」却不碰这两条路径时，真实失败会被绿灯放过，不许再退回只跑测算数字的版本。 — why: 2026-12-02 的质检证明正是这两个缺失让首页两个致命缺陷在一整轮构建里保持绿色，上线前只能靠 QA 手工抓到。 (from run_63b4ae50-579)
- 2026-11-30 · 自建路线明细里的「域名 / 主机 / 主题」三行在构建时必须落到有来源网址与取数日期的真实数字（参数表里给出并显示同一来源）；拿不到来源的那一行不显示，绝不写「按注册商当期价」这类占位口径。 — why: 产品安全线：没有来源网址与取数日期的价格常量不上线；首页草稿里这三行暂用占位口径，若被照抄上线就与「每行都带来源」的承诺自相矛盾，QA 会按来源外链实测。 (from run_166e47a0-149-design)
- 2026-11-30 · 自建路线的三年总额不等于首年×3：域名与主题只计首年，主机与卡费率乘 3。默认示例（客单 US$40、150 单/月、6 个 SKU）自建首年 US$4,931.08、三年 US$14,675.24，SaaS 首年 US$2,976.00、三年 US$8,928.00，差额 US$1,955.08。 — why: 一次性行只计首年，QA 会按渲染数字核对；按「首年×3」写会与页面自己的明细自相矛盾。 (from run_166e47a0-149-design)

## Product decisions
- 2026-12-12 · 本站与 codex 侧产品合并为同一个项目：唯一源码是本仓库（shipsite/run 分支），唯一验收入口是本树上的 run_build_check；QA 引用本仓库不存在的文案（如「免费与额度」「扣费方式」「登录免费版每月 30 份」）属于另一产品的源码，不在本站修复。 — why: 2026-12-10 owner in chat: 「你们两边不能各做各的……同一个项目、同一份源码、同一个验收入口」；git log -S 证实那些 gate 字符串从未在本仓库任何提交中存在。 (from run_71c90e0f-e42)
- 2026-12-02 · Maker chose build: Five page-side defects on an otherwise working site; nothing here changes the plan, the offer or the price. 1) 上线步骤清单 must be tickable as it is shown. The teste — why: 这一轮挡住的 21 条里，11 条是已经建好的页面上的缺陷，根因在构建层，不在计划、文案或设计方向：质检这次把清单点不动的根因查出来了——五个上线步骤被包在收起的 <details class="ct-checklist"> 里（open:false，盒子 22×22 已排布），手动展开后就能勾，说明上一轮为了把工具循环压进一屏而把清单折起来，正好把控件藏进了折叠区，这是构建回归，不是设计理念错，也不是计划没写（prd.md 80-81 明确「可勾选清单，勾选状态存在本地」） (from run_8a287103-231)
- 2026-12-02 · 数据口径全站只有一句：测算的数字只在你自己的浏览器里算、不上传；只有点「生成需求书」时，这次摘要与请求时间发到本站服务器，由本站配置的文本模型提供商处理，只用于本次文档、不长期保存。/ 与 /privacy/ 原话一致，删掉「没有第三方模型服务收到这段文字」这类相反说法。 — why: 2026-12-02 质检：首页 hero 写「填入的数字不会上传」而事实表（tool-specs privacyNote）写着摘要发到服务器，隐私页还同页自相矛盾（一段说发给文本模型提供商，下一段说没发给第三方），访客无法判断谁收到文字。 (from run_8a287103-231)
- 2026-12-02 · Maker chose build: 首页（/）在 1440×900 与 390×844 上、/pricing/ 与 /privacy/ 说法一致，checks/verify-live.mjs 能自证：1) 工具循环一屏走完：五输入+「测算我的成本」+双联账单+「填入上面的测算结果」+「下载 .txt」「复制」+5 条上线清单（折叠或与账单并排），0 条 — why: 全是已建页面上的缺陷，不是计划/文案/设计方向错了：首页工具循环一屏走不完（route-1 实测 1035px）、需求书输入框没有 D16 要求的真实示例（全站 0 个 data-shipsite-example）、平台真实使用脚本点 saas/control/listings 读数为 null、首页「云端需求书免费不扣额度」与价格页「免费版不含、专业版每月 20 份」相反（合同 mon-accept-2、prd.md 56/98，按规则随 build 修页面、不改定价）、无 (from run_f7a2290d-f42)
- 2026-12-02 · 免费档不生成云端需求书（合同 mon-accept-2、prd.md 56/98）：首页不得出现「云端需求书免费」「现在免费生成，不需要登录，也不扣额度」；未付费访客点击生成必须停下并写「专业版 US$19/月，新客户首月 US$9」链到价格页，测算结果仍然可见，不显示假配额。定价不因页面说法而改。 — why: 2026-12-02 QA D08 与质检实测：首页不登录能无限生成需求书，价格页却卖「专业版每月 20 份、免费版不含」，两页说法相反，等于把付费主体免费送出。 (from run_f7a2290d-f42)
- 2026-12-02 · 免费档的纯文本导出（每行带来源网址与取数日期）和可勾选的上线步骤清单是计划里已写死的构建项（prd.md 25/31/80-81、mon-accept-1），不是文案或定价问题：首页缺它们时补 build，不要改计划、文案或价格。 — why: 2026-12-02 QA blocked 在首页没有导出与清单，而计划、定价页与对比表都写着「有」；若下一轮当成承诺未说清楚去写文案，会把已批准的产品决定改掉，而真正的缺口在组件里根本没有控件。 (from run_63b4ae50-579)
- 2026-11-30 · 视觉方向定为「账单台」：深橄榄墨 #1F2618 地面上一张纸色 #EFF1E7 的对折双联账单卡（左 SaaS / 右自建，虚线折缝上盖铜金 #C08A2E 差额章，每行末尾盖取数日期方章）；标题站酷小薇体 500、正文思源黑体 17px。 — why: 访客是拿两家报价单在桌上逐行对账的跨境卖家，这个母题（对折单据＋折缝上的章）只有本站的结果区这么长；调色不是建站平台的品牌蓝，也不是金融绿。 (from run_166e47a0-149-design)

## Open issues
- 2026-12-03 · QA keeps finding: route-1:field-edge-contrast:390px field select.bd-input has an edge of 2.66:1 against #eff1e7 (a field's border or fill needs 3:1, WCAG 1.4.11) — why: it blocked 2 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 2×] (from run_f674426d-90f)
- 2026-12-03 · QA keeps finding: route-1:jtbd-e2e-failed:tool-spec,tool-spec,tool-spec:cloud-proposal:sample:proposal-sections:tool_primary_action_no_terminal_state: after clicking this surface's primary action its data-state stayed "( — why: it blocked 3 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 3×] (from run_f674426d-90f)
- 2026-12-03 · QA keeps finding: content:site-fact-conflict:/:/ says "在你自己的浏览器里算，填入的数字不会上传。", but the site fact sheet (the approved plan) says otherwise: one says nothing leaves the visitor's device, the other that files go to a server — why: it blocked 2 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 2×] (from run_f674426d-90f)
- 2026-12-02 · 云端需求书真正跑通要等站长加 LLM_API_KEY（免费档必须被拦、要收钱还需 PAYMENT_* 密钥）：密钥到位前入口只能是「暂未接通 / 专业版 US$19 首月 US$9」的诚实状态，D02 与 real-use-example:cloud-proposal 过不了属于站长步骤，不是构建缺陷——不要为过检查去造模板文档、去掉付费拦截或改定价文案。 — why: prd.md 176 与 tool-specs.json cloud-proposal 明确要求密钥未配置时如实标注不可用、不输出模板假文档；mon-accept-2 要求免费档点击生成被拦。owner_waits 列出 LLM_API_KEY、PAYMENT_MERCHANT_ID 等仍未添加，所以这条能力上线前不可能真跑；把它记下来，下一轮才不会为了绿灯改产品承诺。 (from run_f7a2290d-f42)

## Lessons
- 2026-12-12 · check_design 的 components 检查实际认 prose 里的英文「Components」控件关键词段落；只改 design_system.variant_defaults 的中文键不会触发它，控件状态必须同时写进 prose 的英文组件段与 visual_recipe.css。 — why: 本站 2026-12-13 设计轮：渲染实测控件对比度/hover/未就绪态被挡，修复写进 variant_defaults 中文键后检查不认，需在 prose 组件段用英文控件名（primary button, select, input, dropzone）逐条写状态。 (from run_273c5e43-7bf-design)
- 2026-12-12 · 控件描边与 hover 的对比在渲染时按像素量：输入框静止描边至少 #8AA39B（≥3:1）且 hover 要明显加深，主按钮 hover 必须双重变色，not-ready 要有 :disabled 视觉规则；细线分隔（页眉、工具卡底缘）一律换成留白或色阶。 — why: 2026-12 首页渲染实测 5 条阻断：输入描边 1.5:1、按钮 hover 发丝级、not-ready 缺 disabled 规则、结果无入场动画、两根装饰细线，均已写回契约。 (from run_e46a68db-a86-design)
- 2026-12-10 · check_design 的 components 判定认正文里的英文术语：「控件规格」段必须逐项写出 primary button、secondary button、upload area、text input、select (dropdown)、slider 及各状态，中文泛称不通过。 — why: 2026-12-03 本站设计轮：纯中文控件规格段被 components 检查连拒多次，改写英文术语项后全绿。 (from run_5ab3b139-912-design)
- 2026-12-03 · 「不上传」只对免费档的测算成立；文件会发到服务器这一步，同一页上说到的每一处都要用同一句口径写清楚。 — why: QA sent it back on / (from copy agent)
- 2026-12-02 · LLM_BASE_URL / LLM_MODEL 是工程侧自己的配置，不是站长的待办：路由默认写死计划里的 generativelanguage.googleapis.com/v1beta/openai + gemini-3.5-flash-lite（backend-contract.md），上线时由工程师写到 preview 与 production 两个 Worker；只有 LLM_API_KEY（以及 GOOGLE_*、PAYME — why: 2026-12-02 质检 D11 与工程师报告：Worker 上 LLM_BASE_URL/LLM_MODEL 未设置，被误读成还要等站长；实际 check_site_setup 写的是 who:"engineer"，即工程侧补默认值并在部署时写入。云端需求的唯一站长阻塞是 LLM_API_KEY。 (from run_8a287103-231)
- 2026-12-02 · 上线步骤清单的五条勾选框绝不能放进收起的 <details>：折叠只能包住每一步的说明文字，勾选框行本身必须始终可见可点，并在 check/verify-live 里不展开任何折叠就直接点五下、读到 1/5→5/5。 — why: 2026-12-02 质检为此挡了 4 轮：上一轮为把工具循环压进 1440×900 一屏，把清单折成 <details class="ct-checklist">（open:false），盒子仍排布 22×22，但点击落在折叠区上，0/5 不变；手动展开后五步全部能勾。这是「压一屏」引入的回归，不是缺事件处理器。 (from run_8a287103-231)
- 2026-12-02 · 每个接收文本或文件的工具都要有真实示例控件：一个按钮填满它的输入，标 data-shipsite-example，示例的出处与署名放在 data-shipsite-example-credit（D16）；测算类工具也要有一键可点的示例/对照控件，点击后结果必须真的变。 — why: 2026-12-02 两个引擎的 real-use-example:cloud-proposal 都因缺标记失败（全站 0 个 data-shipsite-example），real-use-control:build-cost-calculator 的 saas/control/listings 三行点击后读数为 null。 (from run_f7a2290d-f42)
