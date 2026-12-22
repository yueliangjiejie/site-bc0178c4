// 本站唯一的事件助手（owner-accounts.md「Events」，aggregate 匿名计数模式）：
// 1) window.__shipsiteEvents（预览与生产都推）；
// 2) 生产环境发给页面已加载的分析平台（GA4 gtag("event")）；
// 3) POST /api/_site/events（Worker 存入 shipsite_events；无 D1 时落 R2 桶）。
// 不写 cookie / sessionStorage / localStorage，不生成 sid（aggregate 模式）。
// 末尾逐字复制平台要求的 selling-funnel 代理 installShipsiteFunnel。

// probe 判定复用平台测量套件（lib/shipsite-events.ts）的两个导出：
// - automated()：读浏览器真实 navigator.webdriver，任何自动化浏览器（本站 QA、
//   outcome/验收检查、代理浏览器）自然点击 UI 产生的事件自动带上 probe 标记，
//   测试不需要也不能手动传 probe 参数；
// - mayReport()：该页面既有隐私设置（measurement 模式 + DNT/GPC），正常访客
//   的第三方转发仍按它执行。
// 显式 opts.probe = true 仍保留，供手动隔离验收探针使用。
import { automated, mayReport } from "./shipsite-events";

type EventProps = Record<string, string | number | boolean>;

type ShipsiteWindow = Window &
  typeof globalThis & {
    __shipsiteEvents?: { name: string; path: string; at: string; environment?: string }[];
    __shipsiteFunnel?: unknown;
    gtag?: (...args: unknown[]) => void;
    dataLayer?: unknown[];
  };

function win(): ShipsiteWindow | undefined {
  return typeof window === "undefined" ? undefined : (window as ShipsiteWindow);
}

// attempt id：每次页面加载生成，仅存内存（不落任何存储）
let attemptId = "";
function attempt(): string {
  if (!attemptId) {
    attemptId = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("");
  }
  return attemptId;
}

function pagePath(): string {
  return typeof location === "undefined" ? "" : location.pathname;
}

function isProduction(): boolean {
  return process.env.NEXT_PUBLIC_BUILD_ENV === "production";
}

// 漏斗事件的环境标记（strategist 记录 strat-2026-12-11-d8301923）：
// 每条事件都必须带 environment="production"，Worker 会把它并进
// shipsite_events.props 存档，漏斗看板按它过滤。
const EVENT_ENVIRONMENT = "production";

// opts 标记隔离验收探针：probe = 显式 opts.probe=true 或浏览器 automated()。
// probe 事件只走第一方：序列化时以 props.probe=1 落进 /api/_site/events 的
// props（Worker 原样存 shipsite_events.props，报表侧按它排除），也只写进浏览器
// 数组项；绝不发给任何第三方。正常访客（非 probe）保持原有属性与隐私设置不变。
export type TrackOptions = { probe?: boolean };

export function track(name: string, props: EventProps = {}, opts?: TrackOptions): void {
  const probe = opts?.probe === true || automated();
  const w = win();
  if (!w) return;
  try {
    w.__shipsiteEvents = w.__shipsiteEvents ?? [];
    w.__shipsiteEvents.push({
      name,
      path: pagePath(),
      at: new Date().toISOString(),
      environment: EVENT_ENVIRONMENT,
      ...(probe ? { probe: 1 } : {}),
    });
  } catch {
    /* 计数永不打断页面 */
  }
  if (isProduction() && !probe && mayReport() && typeof w.gtag === "function") {
    try {
      w.gtag("event", name, props);
    } catch {
      /* 忽略 */
    }
  }
  try {
    // probe 随 props（props.probe=1）原样落进 shipsite_events.props（后端不改），
    // 报表按 props.probe 过滤排除隔离探针。
    const body = JSON.stringify({
      name,
      path: pagePath(),
      props: probe ? { ...props, probe: 1 } : props,
      sid: "",
      environment: EVENT_ENVIRONMENT,
    });
    const route = "/api/_site/events";
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      let queued = false;
      try {
        queued = navigator.sendBeacon(route, new Blob([body], { type: "application/json" }));
      } catch {
        queued = false;
      }
      // sendBeacon 返回 false（被浏览器拒收）才回退 fetch；成功则绝不重发。
      if (!queued) sendFallback(body);
    } else {
      sendFallback(body);
    }
  } catch {
    /* 忽略 */
  }
}

// sendBeacon 不可用或返回 false 时的唯一回退：keepalive fetch，同一路由同一负载。
function sendFallback(body: string): void {
  if (typeof fetch !== "function") return;
  try {
    void fetch("/api/_site/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    /* 忽略 */
  }
}

// —— 任务事件（每次页面加载一个 attempt；仪表盘按 attempt 归组）——

let jobActive = false;
let jobNextReported = false;
let jobMs = 0;

export function trackTaskStart(retry = false, extra: EventProps = {}): void {
  jobActive = true;
  jobNextReported = false;
  const props: EventProps = { attempt_id: attempt(), ...extra };
  if (retry) props.retry = true;
  track("task_start", props);
}

export function trackTaskComplete(extra: EventProps = {}): void {
  jobActive = true;
  jobNextReported = false;
  track("task_complete", { attempt_id: attempt(), ...extra });
}

export function trackTaskError(reason: string): void {
  jobActive = true;
  jobNextReported = false;
  track("task_error", { attempt_id: attempt(), reason });
}

export function trackExport(format: string): void {
  track("export", { attempt_id: attempt(), format });
}

/** 结果或失败之后的第一个动作，一次 job 报一条 tool_job（next 是那个动作）。 */
export function trackToolJob(next: string, extra: EventProps = {}): void {
  if (!jobActive || jobNextReported) return;
  jobNextReported = true;
  const props: EventProps = { attempt_id: attempt(), next, outcome: "ok", ...extra };
  if (jobMs > 0) props.ms = jobMs;
  track("tool_job", props);
}

export function noteJobDuration(ms: number): void {
  if (Number.isFinite(ms) && ms >= 0) jobMs = Math.round(ms);
}

/** 页面隐藏/关闭时补报 leave（pagehide 里由 sendBeacon 送出）。 */
export function reportLeave(): void {
  if (jobActive && !jobNextReported) trackToolJob("leave");
}

// —— page_view：entrance 判定不落任何浏览器存储 ——

let pageViewSent = false;
export function trackPageView(): void {
  if (pageViewSent) return;
  pageViewSent = true;
  const props: EventProps = {};
  try {
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    const reloaded = nav?.type === "reload";
    const ref = document.referrer;
    let refHost = "";
    if (ref) {
      try {
        refHost = new URL(ref).hostname;
      } catch {
        refHost = "";
      }
    }
    if (refHost && refHost !== location.hostname) props.referrer = refHost;
    const utm = new URLSearchParams(location.search).get("utm_source");
    if (utm) props.utm_source = utm;
    const entrance = (!refHost || refHost !== location.hostname) && !reloaded;
    if (entrance) props.entrance = true;
  } catch {
    /* 忽略 */
  }
  // 漏斗第一步：page_view 即 visit。
  props.funnel_step = "visit";
  track("page_view", props);
}

export function installFunnel(): void {
  try {
    installShipsiteFunnel(track);
  } catch {
    /* 漏斗代理失败不影响工具 */
  }
}

// 以下函数逐字复制自 owner-accounts.md「The selling funnel」（selling-funnel.v1），
// 只加了 TypeScript 参数类型；其 moment 列表与检查就是 QA 用来判定的那份，不改一字。
function installShipsiteFunnel(track: (name: string, props: Record<string, string | number | boolean>) => void) {
  if (typeof window === "undefined" || typeof document === "undefined") return null;
  const w = window as ShipsiteWindow;
  if (w.__shipsiteFunnel) return w.__shipsiteFunnel;
  var MOMENTS = ["wait", "limit", "result", "export", "return", "page"];
  var TAG = /^[a-z0-9][a-z0-9_.-]{0,39}$/i;
  var VARIANT = /^(?:[a-z0-9][a-z0-9_.-]{0,39}|[a-z][a-z0-9_]{2,15}:[a-z][a-z0-9_]{0,7}(?:,[a-z][a-z0-9_]{2,15}:[a-z][a-z0-9_]{0,7})*)$/;
  var ref = Array.from(crypto.getRandomValues(new Uint8Array(8)), function (b) { return b.toString(16).padStart(2, "0"); }).join("");
  var state = { version: "selling-funnel.v1", ref: ref, events: [] as Array<{ name: string; props: Record<string, string>; at: string }> };
  w.__shipsiteFunnel = state;
  function own(el: Element) {
    var out: Record<string, string> = {};
    var moment = el.getAttribute("data-shipsite-moment");
    if (moment && MOMENTS.indexOf(moment) >= 0) out.moment = moment;
    var offer = el.getAttribute("data-shipsite-offer");
    if (offer && TAG.test(offer)) out.offer_id = offer;
    var variant = el.getAttribute("data-shipsite-variant");
    if (variant && variant.length <= 80 && VARIANT.test(variant)) out.variant = variant;
    return out;
  }
  function tagsOf(el: Element) {
    var out = own(el);
    var wall = el.closest("[data-shipsite-paywall]");
    if (wall && wall !== el) { var w2 = own(wall); for (var key in w2) if (!(key in out)) out[key] = w2[key]; }
    return out;
  }
  function report(name: string, props: Record<string, string>) {
    var body = Object.assign({}, props, { ref: ref });
    state.events.push({ name: name, props: body, at: new Date().toISOString() });
    try { track(name, body); } catch (e) {}
  }
  function decorate(a: Element) {
    if (!a || !a.getAttribute || !a.getAttribute("href")) return;
    try {
      var url = new URL(a.getAttribute("href") as string, location.href);
      if (url.origin !== location.origin) return;
      var t = tagsOf(a);
      url.searchParams.set("sfr", ref);
      if (t.offer_id) url.searchParams.set("offer", t.offer_id);
      if (t.variant) url.searchParams.set("variant", t.variant);
      if (t.moment) url.searchParams.set("moment", t.moment);
      var next = url.pathname + url.search + url.hash;
      if (a.getAttribute("href") !== next) a.setAttribute("href", next);
    } catch (e) {}
  }
  function shown(el: Element) {
    if (el.closest("[hidden]") || el.closest("[aria-hidden=true]")) return false;
    var r = el.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0)) return false;
    var s = getComputedStyle(el);
    return s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity || 1) > 0;
  }
  var showing = new WeakSet();
  function scan() {
    document.querySelectorAll("[data-shipsite-paywall]").forEach(function (el) {
      var now = shown(el);
      if (now && !showing.has(el)) { showing.add(el); report("paywall_shown", tagsOf(el)); }
      else if (!now && showing.has(el)) showing.delete(el);
    });
    document.querySelectorAll("a[data-shipsite-cta]").forEach(decorate);
  }
  document.addEventListener("click", function (event) {
    var el = event.target && (event.target as Element).closest ? (event.target as Element).closest("[data-shipsite-cta]") : null;
    if (!el) return;
    var a = el.closest("a[href]");
    if (a) decorate(a);
    report("cta_click", tagsOf(el));
  }, true);
  var pending = false;
  function later() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(function () { pending = false; scan(); });
  }
  new MutationObserver(later).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["hidden", "class", "style", "open", "data-state", "aria-hidden"] });
  // A card that fades or grows in becomes visible after its last mutation: read it again when the motion ends.
  document.addEventListener("transitionend", later, true);
  document.addEventListener("animationend", later, true);
  window.addEventListener("load", later);
  scan();
  return state;
}
