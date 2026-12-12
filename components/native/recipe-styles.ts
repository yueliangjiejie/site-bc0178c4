// The site's own visual recipe, written by the design stage and owned by the
// site's engineer from then on. PageRenderer links it in every page's <head>.
// The page's geometry is the platform's layout kit (app/frame.css); the site's
// look is this recipe and the styles its engineer writes. Rules that fetch,
// execute or cover the page are not allowed in it.
export const recipeStyles: string = "全站不出现装饰性细线：页眉与内容之间、工具卡底缘与卡内小字之间、区块之间一律用留白、底色明度台阶或字号变化分隔；细线只允许出现在真表格与表单字段上。结果区入场：.ss-result 在 data-state=result 时 opacity 0→1、translateY(8px)→0，240ms cubic-bezier(0.3,0,0.2,1)；差额条随后 240ms 展开宽度；@media (prefers-reduced-motion: reduce){ .ss-result,.ss-diffbar{opacity:1;transform:none;transition:none} }。输入与下拉：1.5px #8AA39B 边（≥3:1），hover #5F7E74，focus 杉绿 2px 外圈，错误 #A33A2E。主按钮 #0E5A50，hover #0B4C43 且文字转亮阶，按下 #09403A，aria-disabled 时 opacity .55 与 not-allowed 光标。长句与来源小字 overflow-wrap:anywhere。";
