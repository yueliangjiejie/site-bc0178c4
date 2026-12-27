// 本站唯一的事件助手（owner-accounts.md「Events」，aggregate 匿名计数模式）：
// 1) window.__shipsiteEvents（预览与生产都推）；
// 2) 生产环境发给页面已加载的分析平台（GA4 gtag("event")）；
// 3) POST /api/_site/events（Worker 存入 shipsite_events；无 D1 时落 R2 桶）。
// 不写 cookie / sessionStorage / localStorage，不生成 sid（aggregate 模式）。
// 末尾逐字复制平台要求的 selling-funnel 代理 installShipsiteFunnel。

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

// Explicit QA and automated visits must not be reported to external analytics.
// Only remember an explicit QA flag in the current test tab; ordinary visitors
// still have no tracking identifier or browser storage written by this helper.
function measurementPrivacy(w: ShipsiteWindow): boolean {
  const nav = w.navigator as Navigator & { globalPrivacyControl?: boolean; msDoNotTrack?: string };
  return nav.doNotTrack === "1" || nav.doNotTrack === "yes" || nav.msDoNotTrack === "1" || nav.globalPrivacyControl === true || (w as Window & {doNotTrack?: string}).doNotTrack === "1";
}

function measurementTest(w: ShipsiteWindow, props: EventProps): boolean {
  const marked = (x: unknown) => x === 1 || x === true || (typeof x === "string" && /^(1|true)$/i.test(x.trim()));
  const tagged = new URLSearchParams(w.location.search).get("shipsite_test") === "1";
  let remembered = false;
  try {
    if (tagged) w.sessionStorage.setItem("shipsite-test-session", "1");
    remembered = w.sessionStorage.getItem("shipsite-test-session") === "1";
  } catch { /* storage unavailable; explicit marker still works */ }
  return !isProduction() || tagged || remembered || w.navigator.webdriver === true ||
    [props.probe, props.test_mode, props.self_test, props.own_or_test, props.ownOrTest, props.is_test, props.qa_probe, props.synthetic, props.test].some(marked) ||
    props.livemode === false || props.livemode === 0 || /^(false|0)$/i.test(String(props.livemode ?? "")) ||
    [props.test_run_id, props.testRunId].some(x => typeof x === "string" && x.trim().length > 0) ||
    /^(test|sandbox|preview)$/i.test(String(props.environment ?? props.mode ?? ""));
}

export function track(name: string, props: EventProps = {}): void {
  const w = win();
  if (!w || measurementPrivacy(w)) return;
  const test = measurementTest(w, props);
  const environment = test ? "test" : "production";
  // Never transmit QA run identifiers. This is anonymous event data only.
  const clean = Object.fromEntries(Object.entries(props).filter(([k]) => !["test_run_id", "testRunId"].includes(k)));
  const version = process.env.NEXT_PUBLIC_SHIPSITE_VERSION_ID;
  const versionTag: EventProps = {};
  if (version && /^git-[a-f0-9]{7,40}$/.test(version)) versionTag.release = version;
  if (version && /^ver_[a-zA-Z0-9_.-]{1,124}$/.test(version)) versionTag.site_version_id = version;
  const eventProps: EventProps = { ...clean, ...versionTag, ...(test ? { probe: 1, test_mode: true } : {}) };
  try {
    w.__shipsiteEvents = w.__shipsiteEvents ?? [];
    w.__shipsiteEvents.push({ name, path: pagePath(), at: new Date().toISOString(), environment });
  } catch { /* measurement never disrupts the page */ }
  if (isProduction() && !test && typeof w.gtag === "function") {
    try { w.gtag("event", name, eventProps); } catch { /* ignore vendor failure */ }
  }
  try {
    const body = JSON.stringify({ name, path: pagePath(), props: eventProps, sid: "", environment });
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      if (navigator.sendBeacon("/api/_site/events", new Blob([body], { type: "application/json" }))) return;
    }
    void w.fetch("/api/_site/events", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body }).catch(() => {});
  } catch { /* measurement never disrupts the page */ }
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
