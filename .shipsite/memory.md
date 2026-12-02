# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
- 2026-12-02 · 站点自检 checks/verify-live.mjs 必须真的按下「生成需求书」并读导出文件与清单 checkbox；它写着「every page, every control」却不碰这两条路径时，真实失败会被绿灯放过，不许再退回只跑测算数字的版本。 — why: 2026-12-02 的质检证明正是这两个缺失让首页两个致命缺陷在一整轮构建里保持绿色，上线前只能靠 QA 手工抓到。 (from run_63b4ae50-579)
- 2026-11-30 · 自建路线明细里的「域名 / 主机 / 主题」三行在构建时必须落到有来源网址与取数日期的真实数字（参数表里给出并显示同一来源）；拿不到来源的那一行不显示，绝不写「按注册商当期价」这类占位口径。 — why: 产品安全线：没有来源网址与取数日期的价格常量不上线；首页草稿里这三行暂用占位口径，若被照抄上线就与「每行都带来源」的承诺自相矛盾，QA 会按来源外链实测。 (from run_166e47a0-149-design)
- 2026-11-30 · 自建路线的三年总额不等于首年×3：域名与主题只计首年，主机与卡费率乘 3。默认示例（客单 US$40、150 单/月、6 个 SKU）自建首年 US$4,931.08、三年 US$14,675.24，SaaS 首年 US$2,976.00、三年 US$8,928.00，差额 US$1,955.08。 — why: 一次性行只计首年，QA 会按渲染数字核对；按「首年×3」写会与页面自己的明细自相矛盾。 (from run_166e47a0-149-design)

## Product decisions
- 2026-12-02 · Maker chose build: 首页在算出两条路线账单后必须完成它自己写的工作，1440 与 390 宽都能一次跑完： 1) 纯文本导出（免费档承诺，prd.md 25/31/80-81、done-criteria mon-accept-1）：在成本结果区给出「下载 .txt」与「复制」两个控件，生成的纯文本逐行含：两条路线名称、首年总成本、三年总成 — why: 这一轮不是计划或文案的错，是构建没把计划已经写死的三件事做出来。计划里明确承诺：prd.md 25「五项内核全部要跑通……生成可勾选的上线清单、导出」、prd.md 31「免费到完整测算 + 双路线对照 + 推荐 + 清单 + 纯文本导出」、prd.md 80-81 把「上线清单（可勾选、存在本地）」与「免费：把清单与明细复制或下载成纯文本」列为工具内核，done-criteria D02 与 mon-accept-1 直接把「下载到含来源网址与取数日期的纯文本」和「生成需求 (from run_63b4ae50-579)
- 2026-12-02 · 免费档的纯文本导出（每行带来源网址与取数日期）和可勾选的上线步骤清单是计划里已写死的构建项（prd.md 25/31/80-81、mon-accept-1），不是文案或定价问题：首页缺它们时补 build，不要改计划、文案或价格。 — why: 2026-12-02 QA blocked 在首页没有导出与清单，而计划、定价页与对比表都写着「有」；若下一轮当成承诺未说清楚去写文案，会把已批准的产品决定改掉，而真正的缺口在组件里根本没有控件。 (from run_63b4ae50-579)
- 2026-11-30 · 视觉方向定为「账单台」：深橄榄墨 #1F2618 地面上一张纸色 #EFF1E7 的对折双联账单卡（左 SaaS / 右自建，虚线折缝上盖铜金 #C08A2E 差额章，每行末尾盖取数日期方章）；标题站酷小薇体 500、正文思源黑体 17px。 — why: 访客是拿两家报价单在桌上逐行对账的跨境卖家，这个母题（对折单据＋折缝上的章）只有本站的结果区这么长；调色不是建站平台的品牌蓝，也不是金融绿。 (from run_166e47a0-149-design)

## Open issues
_(none yet)_

## Lessons
- 2026-12-02 · 首页「生成需求书」的整页崩溃在页面渲染路径（Cannot read properties of undefined (reading 'length')）；/api/proposal 用 curl 直接调用返回正常，排查与修复先看客户端对返回值的形状校验、错误边界与 data-state，不要先改后端路由。 — why: QA 复现 2/2 次整页变 “This page couldn't load”，同时 curl 服务端有 sections；把这一层记下来，下一轮就不会去重做 build_backend 或重写需求书承诺。 (from run_63b4ae50-579)
