# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
- 2026-11-30 · 自建路线明细里的「域名 / 主机 / 主题」三行在构建时必须落到有来源网址与取数日期的真实数字（参数表里给出并显示同一来源）；拿不到来源的那一行不显示，绝不写「按注册商当期价」这类占位口径。 — why: 产品安全线：没有来源网址与取数日期的价格常量不上线；首页草稿里这三行暂用占位口径，若被照抄上线就与「每行都带来源」的承诺自相矛盾，QA 会按来源外链实测。 (from run_166e47a0-149-design)
- 2026-11-30 · 自建路线的三年总额不等于首年×3：域名与主题只计首年，主机与卡费率乘 3。默认示例（客单 US$40、150 单/月、6 个 SKU）自建首年 US$4,931.08、三年 US$14,675.24，SaaS 首年 US$2,976.00、三年 US$8,928.00，差额 US$1,955.08。 — why: 一次性行只计首年，QA 会按渲染数字核对；按「首年×3」写会与页面自己的明细自相矛盾。 (from run_166e47a0-149-design)

## Product decisions
- 2026-11-30 · 视觉方向定为「账单台」：深橄榄墨 #1F2618 地面上一张纸色 #EFF1E7 的对折双联账单卡（左 SaaS / 右自建，虚线折缝上盖铜金 #C08A2E 差额章，每行末尾盖取数日期方章）；标题站酷小薇体 500、正文思源黑体 17px。 — why: 访客是拿两家报价单在桌上逐行对账的跨境卖家，这个母题（对折单据＋折缝上的章）只有本站的结果区这么长；调色不是建站平台的品牌蓝，也不是金融绿。 (from run_166e47a0-149-design)

## Open issues
- 2026-11-30 · No working copy can be created while the owner's GitHub assigns no Actions runner: `run_command`, `quick_check` and `run_build_check` all refuse with owner_actions_unavailable, so nothing can be built, deployed or measur — why: Measured 2026-11-30 across five turns: actions/runners → total_count 0, both ShipSite Check runs failed in seconds on runner_id 0; repo Actions are enabled and the workflow is active, so this is the owner's GitHub account, not the site's code. (from run_db251fbc-993)
- 2026-11-30 · 本阶段首页首屏草稿已写全并 self_check_draft 通过，但 render_draft 连续 23 次返回 site_browser_busy:no_free_browser，始终没有取到任何首屏渲染图。 — why: 重试不再有效（跨 4 轮、多次间隔），下一次运行应先重发 render_draft（空 edits，草稿在平台保存着），拿到图再按 one-path / phone / colour / tells 四条核对；不要为了"出图"改动已经通过 check_design 的文档。 (from run_166e47a0-149-design)

## Lessons
_(none yet)_
