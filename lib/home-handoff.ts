// 首页两个工作台（Website builder / GEO workbench）的一次性输入交接。
// 值只经 sessionStorage 从首页传到目标工具：目标组件挂载时读到立即删除，
// 绝不写进 URL、锚点或分析事件；存储被禁用时静默跳过，访客仍可在工具内手填。

export const HOME_BUILDER_HANDOFF_KEY = "indieweb.home.builderSentence";
export const HOME_GEO_HANDOFF_KEY = "indieweb.home.geoUrl";

export type PageUrlProblem = "empty" | "format" | "credentials";

/**
 * 校验首页 GEO 输入的页面网址。允许 example.org 这样的裸域名与 https
 * （http 亦可审计），拒绝空值、含空格、非 http(s) 协议、内嵌用户名/密码
 * （user:pass@host）和不成形的主机名。
 */
export function pageUrlProblem(raw: string): PageUrlProblem | null {
  const value = raw.trim();
  if (!value) return "empty";
  if (/\s/.test(value)) return "format";
  let parsed: URL;
  try {
    parsed = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`);
  } catch {
    return "format";
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return "format";
  if (parsed.username || parsed.password) return "credentials";
  const host = parsed.hostname;
  const domainLike = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i;
  const ipv4 = /^\d{1,3}(\.\d{1,3}){3}$/;
  if (!domainLike.test(host) && !ipv4.test(host)) return "format";
  return null;
}
