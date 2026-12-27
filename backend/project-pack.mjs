// Extra materials are assembled locally from the delivered brief. No second AI call.
export function projectPack(text) {
  const section = (a,b) => text.split(a+"\n")[1]?.split("\n\n"+b+"\n")[0]?.trim();
  const scope = section("站点范围","功能清单") || text.slice(0,280);
  const features = section("功能清单","技术要求") || "按需求书逐项演示并签字";
  const items = features.split(/\n+|。/).map(s=>s.trim()).filter(Boolean);
  const quote = [...items,"域名、主机、证书及首年费用","主题和插件授权及次年续费","数据迁移、培训和售后期限","税费、第三方服务和变更单价","首年含税总价","第二年预计续费"];
  const acceptance = [...items.map(x=>"现场验证并记录结果　"+x),
    "手机和电脑均能打开首页及核心页面，导航无死链",
    "用测试资料走通询盘或下单流程，核对通知和失败提示",
    "核对域名、管理员账号和素材授权归属，完成备份恢复演示",
    "记录遗留问题、负责人、复验日期与双方签字"];
  const extra = [
    "附件一　开发范围确认单",scope,"本期交付",features,
    "报价前请逐项确认页面数量、语言、修改轮次和上线日期。未列明的开发、素材采购和长期运维单列报价，范围变更须先书面确认工期和费用。",
    "附件二　三家供应商比价表（可编辑表格另附）",...quote.map(x=>x+"　甲 ______　乙 ______　丙 ______"),
    "请统一币种和含税口径，注明已含、另计或不提供。",
    "附件三　上线验收记录",...acceptance.map(x=>"□ "+x+"　证据或问题 ______"),
    "项目负责人 __________　交付日期 __________　复验日期 __________"
  ].join("\n\n");
  const rows = [["询价项目","甲方报价","乙方报价","丙方报价","币种及备注"],...quote.map(x=>[x,"","","",""]),
    [],["验收项目","是否通过","问题或证据","责任人","复验日期"],...acceptance.map(x=>[x,"","","",""])];
  const csv = rows.map(row=>row.map(value=>'"'+value.replace(/^\s*[=+@-]/,"'$&").replaceAll('"','""')+'"').join(",")).join("\r\n");
  return {extra,csv};
}
