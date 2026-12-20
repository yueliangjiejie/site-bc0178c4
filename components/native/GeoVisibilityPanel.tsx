"use client";

// AI Search Visibility 面板（#visibility）：与页面规则分分开。
// - 手工录入：粘贴真实联网回答原文与真实来源 URL，标记 Manually recorded，
//   保留时间与来源；无来源可记零引用；未联网/缺失/失败可标记排除。
// - 服务器采样：POST /api/geo-search（未接入时明确 Not measured，不伪造测量）。
// - 区分品牌文字提及与实际引用：引用只认来源 URL 域名等于目标域名或其子域；
//   正文里出现 URL 不算引用。
// - 本机历史：保存、删除、导出（JSON/Markdown）、一键同条件复测与前后差异。
// - 不同问题/域名/品牌/平台/模型/模式/语言市场不可直接比较。

import { useEffect, useRef, useState } from "react";
import { useAccount } from "@/components/AccountArea";

type Source = { url: string; title: string };

type Sample = {
  id: string;
  brand: string;
  domain: string;
  question: string;
  market: string;
  platform: string;
  model: string;
  mode: "manual" | "live";
  /** Product mode the run actually used: web = it searched the web, none = it did not. Older samples have no value (mode unknown), so they are kept but never count as new web-search evidence. */
  productMode?: "web" | "none";
  /** Manual samples recorded as web: true only after the recorder ticked the confirmation that the run really searched the web and the sources were checked. */
  confirmedWeb?: boolean;
  modeDetail: string;
  recordedAt: string;
  answer: string;
  sources: Source[];
  excluded: boolean;
  excludedNote: string;
  action: string;
  actionUrl: string;
  actionDate: string;
  retestOf?: string;
};

const STORE_KEY = "geo-visibility-v1";
// 已登出时本标签页暂存测试条件（sessionStorage，仅本页）：登录回调回来后恢复到表单。
const COND_KEY = "geo-visibility-tab-conditions";
// Builder → GEO 一次性交接（同一标签页 sessionStorage，只在 /builder/ 跳转前写入）：
// 仅品牌名与访客明确提供的已发布域名；挂载时读取后立即删除，绝不自动采样。
// GEO_SPEC_STASH_KEY 仅探测存在性（草稿由 /builder/?geoReturn=1 恢复，本页不读写）。
const GEO_HANDOFF_KEY = "indieweb.geo.handoff";
const GEO_SPEC_STASH_KEY = "indieweb.geo.specStash";
const PLATFORMS = ["ChatGPT", "Perplexity", "Google AI Overviews", "Claude", "Copilot", "Other engine"];
const MODE_OPTIONS = [
  { value: "web", label: "With web search (connected)" },
  { value: "none", label: "Without web search" },
];

function normalizeDomain(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "")
    .replace(/^www\./, "");
}

function hostOf(raw: string): string {
  try {
    return new URL(raw).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

function sameDomain(url: string, domain: string): boolean {
  const d = normalizeDomain(domain);
  if (!d || !d.includes(".")) return false;
  const h = hostOf(url);
  return h === d || h.endsWith(`.${d}`);
}

function mentionOf(brand: string, text: string): boolean {
  const b = brand.trim();
  if (!b) return false;
  // URLs come out before the brand is matched: a brand written inside a URL
  // (in the domain or the path) is not a mention in the answer text.
  const withoutUrls = text.replace(/https?:\/\/[^\s<>"')\]]+/gi, " ");
  const escaped = b.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "iu").test(withoutUrls);
}

function compareKey(
  s: Pick<Sample, "brand" | "domain" | "question" | "market" | "platform" | "mode" | "productMode" | "model">,
): string {
  return [s.brand, s.domain, s.question, s.market, s.platform, s.mode, s.productMode ?? "", s.model]
    .map((v) => v.trim().toLowerCase())
    .join("||");
}

function parseSources(raw: string): { sources: Source[]; skipped: number } {
  const sources: Source[] = [];
  let skipped = 0;
  for (const line of raw.split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    const url = t.match(/https?:\/\/[^\s|,;)）\]]+/i)?.[0];
    if (!url) {
      skipped += 1;
      continue;
    }
    const title = t.replace(url, "").replace(/^[-–—|:\s]+|[-–—|:\s]+$/g, "").slice(0, 200);
    sources.push({ url, title });
  }
  return { sources, skipped };
}

function download(name: string, text: string, type: string) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function loadSamples(): Sample[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((s) => s && typeof s.id === "string" && typeof s.answer === "string");
  } catch {
    return [];
  }
}

function saveSamples(samples: Sample[]) {
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(samples));
  } catch {
    // 存不进去就留在内存里，页面功能不因此中断。
  }
}

function newId(): string {
  return `vis_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function evaluate(s: Sample): { mention: boolean; citation: boolean; citeCount: number } {
  const citationSources = s.sources.filter((src) => sameDomain(src.url, s.domain));
  return {
    mention: mentionOf(s.brand, s.answer),
    citation: citationSources.length > 0,
    citeCount: citationSources.length,
  };
}

export default function GeoVisibilityPanel({ zh }: { zh: boolean }) {
  const account = useAccount();
  const [pendingRetest, setPendingRetest] = useState<string | null>(null);
  const [brand, setBrand] = useState("");
  const [domain, setDomain] = useState("");
  const [question, setQuestion] = useState("");
  const [market, setMarket] = useState("");
  const [platform, setPlatform] = useState(PLATFORMS[0]);
  const [model, setModel] = useState("");
  const [mode, setMode] = useState("web");

  const [answer, setAnswer] = useState("");
  const [sourcesRaw, setSourcesRaw] = useState("");
  const [excludedManual, setExcludedManual] = useState(false);
  const [confirmedWeb, setConfirmedWeb] = useState(false);

  const [samples, setSamples] = useState<Sample[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [liveBusy, setLiveBusy] = useState(false);
  const [liveNote, setLiveNote] = useState("");
  const [channelReady, setChannelReady] = useState<boolean | null>(null);
  const [restoredFromTab, setRestoredFromTab] = useState(false);
  const [hasBuilderStash, setHasBuilderStash] = useState(false);

  useEffect(() => {
    setSamples(loadSamples());
  }, []);

  // 采样通道是否可用：来自 /api/auth/config 的 sampling_ready（一次探测，非采样请求）。
  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/config", { credentials: "same-origin", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((body: { sampling_ready?: boolean } | null) => {
        if (!cancelled) setChannelReady(Boolean(body?.sampling_ready));
      })
      .catch(() => {
        if (!cancelled) setChannelReady(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // 挂载时恢复本标签页暂存的条件（含登录回调回来后的同页恢复）；保留暂存直到登录成功。
  // 必须先于暂存 effect 执行，否则挂载顺序会把暂存值先覆盖成默认值。
  const restoredRef = useRef(false);
  useEffect(() => {
    let raw: string | null = null;
    try {
      raw = window.sessionStorage.getItem(COND_KEY);
    } catch {
      raw = null;
    }
    if (!raw) {
      restoredRef.current = true;
      return;
    }
    try {
      const saved: unknown = JSON.parse(raw);
      const s = saved as Record<string, unknown> | null;
      if (typeof s?.question === "string" && s.question.trim()) {
        setQuestion(s.question);
        if (typeof s.brand === "string") setBrand(s.brand);
        if (typeof s.domain === "string") setDomain(s.domain);
        if (typeof s.market === "string") setMarket(s.market);
        if (typeof s.model === "string") setModel(s.model);
        if (typeof s.platform === "string" && PLATFORMS.includes(s.platform)) setPlatform(s.platform);
        if (s.mode === "none" || s.mode === "web") setMode(s.mode);
        setRestoredFromTab(true);
      }
    } catch {
      // 暂存数据不可读：忽略，表单保持默认值
    }
    restoredRef.current = true;
    // 仅挂载时恢复一次；依赖不变化
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Builder 交接：挂载时一次性读取并删除品牌/域名，仅在字段为空时预填；
  // 不覆盖已有输入、不触碰任何已有采样记录，也绝不自动发起采样。
  const handoffRef = useRef(false);
  useEffect(() => {
    if (handoffRef.current) return;
    handoffRef.current = true;
    let handoffRaw: string | null = null;
    let stashRaw: string | null = null;
    try {
      handoffRaw = window.sessionStorage.getItem(GEO_HANDOFF_KEY);
      window.sessionStorage.removeItem(GEO_HANDOFF_KEY);
      stashRaw = window.sessionStorage.getItem(GEO_SPEC_STASH_KEY);
    } catch {
      handoffRaw = null;
    }
    if (stashRaw) setHasBuilderStash(true);
    if (!handoffRaw) return;
    try {
      const h = JSON.parse(handoffRaw) as Record<string, unknown>;
      const hb = typeof h.brand === "string" ? h.brand.trim() : "";
      const hd = typeof h.domain === "string" ? h.domain.trim() : "";
      if (hb) setBrand((b) => (b.trim() ? b : hb));
      if (hd) setDomain((d) => (d.trim() ? d : hd));
    } catch {
      // 交接数据不可读：忽略，表单保持当前值
    }
    // 仅挂载时读取一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 登录前：把本标签页填写的测试条件暂存到 sessionStorage（不经 URL，不自动发请求）。
  useEffect(() => {
    if (account.status !== "signed-out" || !restoredRef.current) return;
    try {
      window.sessionStorage.setItem(
        COND_KEY,
        JSON.stringify({ question, brand, domain, market, platform, model, mode }),
      );
    } catch {
      // sessionStorage 不可用（如隐私模式）时跳过暂存，其余功能不变
    }
  }, [account.status, brand, domain, market, model, mode, platform, question]);

  // 登录成功后清除暂存（条件已在表单中，也随样本一起保存）。
  useEffect(() => {
    if (account.status !== "signed-in") return;
    try {
      window.sessionStorage.removeItem(COND_KEY);
    } catch {
      // sessionStorage 不可用：无暂存可清
    }
  }, [account.status]);

  function conditionsValid(): Record<string, string> {
    const errs: Record<string, string> = {};
    if (!brand.trim()) errs.brand = "Enter the brand name.";
    else if (brand.trim().length > 120) errs.brand = "Brand name is too long (120 characters max).";
    if (!domain.trim()) errs.domain = "Enter the target domain.";
    else if (!normalizeDomain(domain).includes(".")) errs.domain = "Enter a domain, e.g. example.com.";
    else if (domain.trim().length > 200) errs.domain = "Target domain is too long (200 characters max).";
    if (!question.trim()) errs.question = "Enter the fixed question that was asked.";
    else if (question.trim().length < 8) errs.question = "The question is too short (at least 8 characters).";
    else if (question.trim().length > 500) errs.question = "The question is too long (500 characters max).";
    if (market.trim().length > 120) errs.market = "Market and language is too long (120 characters max).";
    return errs;
  }

  function addSample(s: Omit<Sample, "id">) {
    // A one-click "re-test" leaves pendingRetest pointing at the earlier
    // sample; the next recorded sample links back to it (before/after) only
    // when the conditions are truly the same — a different brand, domain,
    // question, market, platform, model, source mode (manual/live) or product
    // mode (with/without web search) never links, and neither sample may be
    // excluded.
    const origin = pendingRetest ? samples.find((x) => x.id === pendingRetest) : undefined;
    const same =
      !!origin &&
      !origin.excluded &&
      !origin.excludedNote &&
      !s.excluded &&
      !s.excludedNote &&
      origin.brand === (s.brand ?? "").trim() &&
      origin.domain === (s.domain ?? "").trim() &&
      origin.question === (s.question ?? "").trim() &&
      origin.market === (s.market ?? "").trim() &&
      origin.platform === s.platform &&
      origin.mode === s.mode &&
      (origin.productMode ?? "") === (s.productMode ?? "") &&
      origin.model === s.model;
    const entry: Sample = { ...s, retestOf: same ? origin?.id : undefined, id: newId() };
    setSamples((prev) => {
      const next = [entry, ...prev];
      saveSamples(next);
      return next;
    });
    setAnswer("");
    setSourcesRaw("");
    setExcludedManual(false);
    setConfirmedWeb(false);
    setPendingRetest(null);
    return entry;
  }

  function recordManual() {
    setLiveNote("");
    const errs = conditionsValid();
    if (!answer.trim() && !excludedManual) errs.answer = "Paste the answer text, or mark the sample as excluded.";
    if (answer.trim().length > 20000) errs.answer = "The answer text is too long (20000 characters max).";
    if (mode === "web" && !excludedManual && !confirmedWeb)
      errs.confirm =
        "Tick the confirmation that this run really used web search and that you checked the sources — or record it as Without web search, which is saved as excluded.";
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;
    const { sources, skipped } = parseSources(sourcesRaw);
    // Product mode decides whether the sample can ever count: a run without
    // web search is saved as excluded even when no one ticks the exclude box.
    const productMode: Sample["productMode"] = mode === "web" ? "web" : "none";
    const autoExcluded = productMode === "none";
    const excluded = excludedManual || autoExcluded;
    const entry = addSample({
      brand: brand.trim(),
      domain: normalizeDomain(domain),
      question: question.trim(),
      market: market.trim() || "English",
      platform,
      model: model.trim(),
      mode: "manual",
      productMode,
      confirmedWeb: productMode === "web" && !excludedManual ? confirmedWeb : false,
      modeDetail: "Manually recorded",
      recordedAt: new Date().toISOString(),
      answer: answer.trim(),
      sources,
      excluded,
      excludedNote: excludedManual
        ? "Excluded by you (no web access, failed or incomplete run)"
        : autoExcluded
          ? "Recorded without web search — excluded; a run that never searched the web is not evidence"
          : "",
      action: "",
      actionUrl: "",
      actionDate: "",
    });
    setNotice(
      excluded
        ? `Sample recorded as excluded${autoExcluded && !excludedManual ? " (recorded without web search)" : ""} (${skipped ? `${skipped} source line(s) had no valid URL and were dropped; ` : ""}it does not count in the denominator).`
        : `Sample recorded${skipped ? ` — ${skipped} source line(s) had no valid URL and were dropped` : ""}. No sources means zero citations.`,
    );
  }

  // The request id for /api/geo-search: one id per operation, reused when the
  // same failed operation is retried so the server can dedupe safely.
  const liveRequestIdRef = useRef<{ question: string; id: string } | null>(null);

  async function recordLive() {
    if (account.status !== "signed-in" || channelReady !== true) return;
    setNotice("");
    const errs = conditionsValid();
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;
    setLiveBusy(true);
    setLiveNote("");
    const q = question.trim();
    if (!liveRequestIdRef.current || liveRequestIdRef.current.question !== q) {
      liveRequestIdRef.current = { question: q, id: crypto.randomUUID() };
    }
    const requestId = liveRequestIdRef.current.id;
    try {
      const res = await fetch("/api/geo-search", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: q, requestId }),
      });
      const data = (await res.json().catch(() => null)) as
        | { ok?: boolean; error?: string; answer?: string; citations?: Source[]; model?: string; sampledAt?: string }
        | null;
      if (res.ok && data?.ok && typeof data.answer === "string" && data.answer.trim()) {
        const entry = addSample({
          brand: brand.trim(),
          domain: normalizeDomain(domain),
          question: question.trim(),
          market: market.trim() || "English",
          // A live sample is never filed under the platform a visitor picked in
      // the form: the answer came from this site's server through OpenRouter,
      // so it is recorded as OpenRouter with the model the API actually
      // returned.
      platform: "OpenRouter",
      model: String(data.model ?? "").slice(0, 120),
      mode: "live",
      productMode: "web",
      modeDetail: `Live sample (OpenRouter${data.model ? `, ${String(data.model)}` : ""})`,
          recordedAt: data.sampledAt ?? new Date().toISOString(),
          answer: data.answer.trim(),
          sources: Array.isArray(data.citations)
            ? data.citations.filter((c) => c && typeof c.url === "string" && /^https?:\/\//i.test(c.url)).slice(0, 50)
            : [],
          excluded: false,
          excludedNote: "",
          action: "",
          actionUrl: "",
          actionDate: "",
        });
        liveRequestIdRef.current = null;
        setNotice(`Live sample recorded — the server confirmed a real web search ran before storing it (${entry.sources.length} citation(s) returned).`);
      } else {
          // The server answered with an explicit refusal (not a network
          // failure): the operation did not run, so release this operation's
          // request id and let the next attempt send a fresh one. A network
          // error keeps the id in the catch below so a retry reuses it.
          liveRequestIdRef.current = null;
          const error = data?.error ?? "";
        const notes: Record<string, string> = {
          openrouter_not_connected:
            "Not measured: automatic sampling is not connected on this site yet. Record a real answer manually below instead.",
          auth_required:
            "Not measured: this run was not signed in, so the server refused to sample. Record a real answer manually below instead.",
          quota_exceeded:
            "Not measured: today's sampling limit for this account is used up. Record a real answer manually instead.",
          no_web_search: "Not measured: the engine did not run a web search this time, so there is nothing to record. Try again or record manually.",
          answer_truncated:
            "Not measured: the engine's answer was cut off before it finished, so it is not usable evidence. Try again or record manually.",
          duplicate_request:
            "Not measured: this sampling request is already recorded, so it was not run again. Record a real answer manually instead.",
          missing_question: "Enter the fixed question first.",
          invalid_question: "The question must be between 8 and 500 characters.",
          storage_unavailable: "Not measured: the server could not record the sampling request. Try again shortly, or record manually.",
        };
        setLiveNote(notes[error] ?? "Not measured: the sampling request failed. Record a real answer manually instead.");
      }
    } catch {
      setLiveNote("Not measured: the sampling request could not be sent. Record a real answer manually instead.");
    } finally {
      setLiveBusy(false);
    }
  }

  function updateSample(id: string, patch: Partial<Sample>) {
    setSamples((prev) => {
      const next = prev.map((s) => (s.id === id ? { ...s, ...patch } : s));
      saveSamples(next);
      return next;
    });
  }

  function deleteSample(id: string) {
    setSamples((prev) => {
      const next = prev.filter((s) => s.id !== id);
      saveSamples(next);
      return next;
    });
    setNotice("Sample deleted.");
  }

  function retest(s: Sample) {
    setBrand(s.brand);
    setDomain(s.domain);
    setQuestion(s.question);
    setMarket(s.market);
    setPlatform(PLATFORMS.includes(s.platform) ? s.platform : PLATFORMS[5]);
    setModel(s.model);
    setMode(s.productMode === "none" ? "none" : "web");
    setConfirmedWeb(false);
    setErrors({});
    setNotice(
      "Conditions restored from the earlier sample. Record a new sample under these same conditions and it is compared with the previous one.",
    );
    setLiveNote("");
    setPendingRetest(s.id);
    if (typeof document !== "undefined") {
      document.getElementById("geo-vis-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function exportJson() {
    download(
      `geo-visibility-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify({ exportedAt: new Date().toISOString(), samples }, null, 2),
      "application/json",
    );
  }

  function exportMarkdown() {
    const lines: string[] = ["# AI Search Visibility samples", "", `Exported: ${new Date().toISOString()}`, ""];
    for (const s of samples) {
      const ev = evaluate(s);
      lines.push(`## ${s.question || "(no question)"}`, "");
      lines.push(
        `- Brand: ${s.brand} · Target domain: ${s.domain} · Market/language: ${s.market}`,
        `- Platform: ${s.platform}${s.model ? ` · Model: ${s.model}` : ""} · Source mode: ${s.mode} · Product mode: ${s.productMode === "web" ? "with web search" : s.productMode === "none" ? "without web search" : "unknown (older sample)"} · ${s.modeDetail} · Recorded: ${s.recordedAt}`,
        `- ${s.excluded ? "Excluded from the denominator" : ev.citation ? `Mention: ${ev.mention ? "yes" : "no"} · Citation: yes (${ev.citeCount} source(s) on your domain)` : `Mention: ${ev.mention ? "yes" : "no"} · Citation: no`}`,
      );
      if (s.action || s.actionUrl || s.actionDate) {
        lines.push(`- Action: ${s.action || "—"}${s.actionUrl ? ` · Published: ${s.actionUrl}` : ""}${s.actionDate ? ` · Date: ${s.actionDate}` : ""}`);
      }
      lines.push("", "```", s.answer, "```", "");
      if (s.sources.length) {
        lines.push("Sources:", ...s.sources.map((c) => `- ${c.title || c.url} — ${c.url}`), "");
      }
    }
    download(`geo-visibility-${new Date().toISOString().slice(0, 10)}.md`, lines.join("\n"), "text/markdown");
  }

  // Valid denominator: complete, non-excluded samples known to have run with
  // web search — a live sample (the server confirmed the search ran) or a
  // manual sample whose recorder ticked the web-search confirmation. Older
  // samples carry no product mode: they stay on screen but their mode is
  // unknown, so they are never counted as new web-search evidence.
  const valid = samples.filter(
    (s) =>
      !s.excluded &&
      !s.excludedNote &&
      s.answer.trim() &&
      s.brand.trim() &&
      s.domain.trim() &&
      s.productMode === "web" &&
      (s.mode === "live" || s.confirmedWeb === true),
  );
  const mentionHits = valid.filter((s) => evaluate(s).mention).length;
  const citationHits = valid.filter((s) => evaluate(s).citation).length;

  return (
    <div role="group" className="geo-vis" aria-label="AI Search Visibility tracker">
      <div id="geo-vis-form" className="geo-vis-controls">
        {hasBuilderStash ? (
          <p className="geo-note-small">
            <a href={zh ? "/zh/builder/?geoReturn=1#tool" : "/builder/?geoReturn=1#tool"}>{zh ? "返回建站工作台" : "Back to the website builder"}</a>{zh ? "，草稿保存在当前标签页。" : " — your draft is kept in this browser tab."}
          </p>
        ) : null}
        <div className="geo-vis-grid">
          <div className="geo-field">
            <label htmlFor="geo-v-brand">{zh ? "品牌名" : "Brand name"}</label>
            <input
              id="geo-v-brand"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              aria-invalid={errors.brand ? true : undefined}
              aria-describedby={errors.brand ? "geo-v-brand-err" : undefined}
              placeholder={zh ? "填写回答中可能出现的品牌名" : "Your brand, as engines would write it"}
            />
            {errors.brand && (
              <p className="geo-err" id="geo-v-brand-err">
                {errors.brand}
              </p>
            )}
          </div>
          <div className="geo-field">
            <label htmlFor="geo-v-domain">{zh ? "目标域名" : "Target domain"}</label>
            <input
              id="geo-v-domain"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              aria-invalid={errors.domain ? true : undefined}
              aria-describedby={errors.domain ? "geo-v-domain-err" : undefined}
              placeholder="example.com"
            />
            {errors.domain && (
              <p className="geo-err" id="geo-v-domain-err">
                {errors.domain}
              </p>
            )}
          </div>
          <div className="geo-field geo-span2">
            <label htmlFor="geo-v-question">{zh ? "固定问题" : "Fixed question"}</label>
            <input
              id="geo-v-question"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              aria-invalid={errors.question ? true : undefined}
              aria-describedby={errors.question ? "geo-v-question-err" : undefined}
              placeholder={zh ? "粘贴实际提问，例如，商品少的店铺用哪个建站平台更省钱？" : "The exact question asked, e.g. which website builder is cheapest for a small catalogue"}
            />
            {errors.question && (
              <p className="geo-err" id="geo-v-question-err">
                {errors.question}
              </p>
            )}
          </div>
          <div className="geo-field">
            <label htmlFor="geo-v-market">{zh ? "市场和语言" : "Market and language"}</label>
            <input
              id="geo-v-market"
              value={market}
              onChange={(e) => setMarket(e.target.value)}
              placeholder={zh ? "例如，美国英语市场" : "e.g. United States — English"}
            />
          </div>
          <div className="geo-field">
            <label htmlFor="geo-v-platform">{zh ? "平台" : "Platform / engine"}</label>
            <select id="geo-v-platform" value={platform} onChange={(e) => setPlatform(e.target.value)}>
              {PLATFORMS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
          <div className="geo-field">
            <label htmlFor="geo-v-model">{zh ? "模型（选填）" : "Model (optional)"}</label>
            <input id="geo-v-model" value={model} onChange={(e) => setModel(e.target.value)} placeholder="e.g. GPT-4o" />
          </div>
          <div className="geo-field">
            <label htmlFor="geo-v-mode">{zh ? "联网模式" : "Product mode"}</label>
            <select id="geo-v-mode" value={mode} onChange={(e) => setMode(e.target.value)}>
              {MODE_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>
                  {zh ? (m.value === "web" ? "联网搜索" : "不联网") : m.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="geo-field">
          <label htmlFor="geo-v-answer">{zh ? "回答原文" : "Answer text (paste the real answer verbatim)"}</label>
          <textarea
            id="geo-v-answer"
            className="geo-answer"
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            aria-invalid={errors.answer ? true : undefined}
            aria-describedby={errors.answer ? "geo-v-answer-err" : undefined}
            placeholder={zh ? "请粘贴完整原文，保留所有来源。" : "Paste the full answer exactly as the engine gave it — do not edit or summarise it."}
          />
          {errors.answer && (
            <p className="geo-err" id="geo-v-answer-err">
              {errors.answer}
            </p>
          )}
        </div>

        <div className="geo-field">
          <label htmlFor="geo-v-sources">{zh ? "来源网址（按原顺序，每行一条）" : "Source URLs (one per line, as the engine showed them)"}</label>
          <textarea
            id="geo-v-sources"
            value={sourcesRaw}
            onChange={(e) => setSourcesRaw(e.target.value)}
            placeholder={"https://example.com/guide\nhttps://independent-source.com/review — Review title"}
          />
          <p className="geo-note-small">
            {zh ? "只统计来源列表中属于目标域名或其子域名的链接。回答文字中的网址不算引用。" : "A citation counts only when a source URL's domain is your target domain or a subdomain of it. A URL written inside the answer text is not a citation. No sources means the sample records zero citations."}
          </p>
        </div>

        <label className="geo-check" htmlFor="geo-v-confirm-web">
          <input
            id="geo-v-confirm-web"
            type="checkbox"
            checked={confirmedWeb}
            onChange={(e) => setConfirmedWeb(e.target.checked)}
            aria-invalid={errors.confirm ? true : undefined}
            aria-describedby={errors.confirm ? "geo-v-confirm-web-err" : undefined}
          />
          <span>{zh ? "我已确认这次回答使用了联网搜索，并核对了来源链接（可以没有来源）" : "This run really used web search, and I checked the source links it showed (zero sources is allowed)"}</span>
        </label>
        {errors.confirm && (
          <p className="geo-err" id="geo-v-confirm-web-err">
            {errors.confirm}
          </p>
        )}

        <label className="geo-check">
          <input type="checkbox" checked={excludedManual} onChange={(e) => setExcludedManual(e.target.checked)} />
          <span>{zh ? "排除此样本（未联网、失败或不完整，不计入有效样本）" : "Mark this sample as excluded (no web access, failed or incomplete run \u2014 it will not count in the denominator)"}</span>
        </label>

        <div className="geo-btn-row">
          <button type="button" className="btn btn-primary" onClick={recordManual} disabled={liveBusy}>
            {zh ? "手动记录样本" : "Record sample (Manually recorded)"}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => void recordLive()} disabled={liveBusy || account.status !== "signed-in" || channelReady !== true}>
            {liveBusy ? (zh ? "采样中…" : "Sampling…") : (zh ? "联网采样" : "Run a live sample")}
          </button>
        </div>
        {channelReady === false && (
          <p className="geo-note-small" data-shipsite-sampling="unavailable">
            {zh ? "当前未连接联网采样服务。可手动记录真实回答，未获取的结果不会计分。" : <>Live sampling unavailable: the site&apos;s sampling channel is not connected right now, so live samples stay
            &quot;Not measured&quot; — manual recording above is the way to record real measurements.</>}
          </p>
        )}
        {account.status === "signed-in" ? (
          <p className="geo-note-small" data-shipsite-account="signed-in">
            Signed in as {account.user.email}.{" "}
            {channelReady === false
              ? "Live sampling is unavailable right now (see the note above) — record real measurements manually instead."
              : "Live samples below run through the site&apos;s server sampling channel under this account&apos;s daily quota."}
          </p>
        ) : (
          <p className="geo-note-small" data-shipsite-account="signed-out">
            {account.status === "loading" ? (
              zh ? "正在检查登录状态…" : "Checking sign-in…"
            ) : (
              <>
                {zh ? "联网采样需要登录。你也可以先手动记录，当前测试条件会保留在此标签页。" : <>Live samples need a signed-in account, and sign-in is not connected on this site yet — manual
                recording above is the way to record real measurements meanwhile. Your test conditions are kept in this
                tab.</>}
              </>
            )}
          </p>
        )}
        {restoredFromTab && (
          <p className="geo-note-small" role="status">
            Test conditions restored from this tab — review them, then run a live sample or record manually. Nothing was
            sent automatically.
          </p>
        )}
        {liveNote && (
          <p className="geo-notmeasured" role="status">
            {liveNote}
          </p>
        )}
        {notice && (
          <p className="geo-ok" role="status">
            {notice}
          </p>
        )}
        <p className="geo-note-small">
          {zh ? "仅比较相同问题、域名、品牌、平台、模型、采样方式、联网模式、市场和语言的有效样本。" : "Samples that differ in question, domain, brand, platform, model, source mode (manual or live), product mode (with or without web search) or market and language are not comparable \u2014 compare only re-tests under the same conditions. Excluded samples are never compared."}
        </p>
      </div>

      <div className="geo-agg" role="status">
        <span>
          <strong>{zh ? "有效样本" : "Valid samples:"}</strong> {valid.length}
        </span>
        <span>
          <strong>{zh ? "品牌提及" : "Brand mentions:"}</strong> {mentionHits}{zh ? " / " : " of "}{valid.length}
        </span>
        <span>
          <strong>{zh ? "来源引用" : "Real citations:"}</strong> {citationHits}{zh ? " / " : " of "}{valid.length}
        </span>
      </div>

      <div className="geo-vis-history">
        <div className="geo-btn-row">
          <h3>{zh ? "样本" : "Samples"} ({samples.length})</h3>
          <span className="geo-btn-row">
            <button type="button" className="quiet" onClick={exportJson} disabled={samples.length === 0}>
              {zh ? "导出 JSON" : "Export JSON"}
            </button>
            <button type="button" className="quiet" onClick={exportMarkdown} disabled={samples.length === 0}>
              {zh ? "导出 Markdown" : "Export Markdown"}
            </button>
          </span>
        </div>
        {samples.length === 0 ? (
          <p className="geo-note">{zh ? "还没有样本。请在上方记录一次真实回答。" : "No samples yet. Record a real answer above \u2014 nothing is pre-filled."}</p>
        ) : (
          samples.map((s) => {
            const ev = evaluate(s);
            const prev = s.retestOf ? samples.find((x) => x.id === s.retestOf) : undefined;
            const comparable =
              !!prev &&
              !prev.excluded &&
              !prev.excludedNote &&
              !s.excluded &&
              !s.excludedNote &&
              compareKey(prev) === compareKey(s);
            return (
              <article key={s.id} className="geo-sample">
                <div className="geo-sample-head">
                  <strong>{s.question || "(no question)"}</strong>
                  <span className="geo-arch-meta">
                    {new Date(s.recordedAt).toLocaleString()} · {s.modeDetail}
                  </span>
                </div>
                <div className="geo-chip-row">
                  <span className="geo-chip geo-chip-neutral">
                    {s.brand} · {s.domain}
                  </span>
                  <span className="geo-chip geo-chip-neutral">{s.platform}</span>
                  {s.model && <span className="geo-chip geo-chip-neutral">model: {s.model}</span>}
                  <span className="geo-chip geo-chip-neutral">{s.market}</span>
                  <span className={`geo-chip ${s.productMode === "web" ? "geo-chip-neutral" : "geo-chip-warn"}`}>
                    {s.productMode === "web" ? "With web search" : s.productMode === "none" ? "Without web search" : "Product mode unknown (older sample)"}
                  </span>
                  <span className={`geo-chip ${s.excluded || s.excludedNote ? "geo-chip-fail" : ev.mention ? "geo-chip-pass" : "geo-chip-warn"}`}>
                    {s.excluded || s.excludedNote ? "Excluded — not in the denominator" : ev.mention ? "Mention: yes" : "Mention: no"}
                  </span>
                  {!s.excluded && !s.excludedNote && (
                    <span className={`geo-chip ${ev.citation ? "geo-chip-pass" : "geo-chip-warn"}`}>
                      {ev.citation ? `Citation: yes (${ev.citeCount} source link(s) on your domain)` : "Citation: no"}
                    </span>
                  )}
                </div>
                {s.excludedNote && <p className="geo-note-small">{s.excludedNote}</p>}
                <blockquote className="geo-quote">{s.answer}</blockquote>
                {s.sources.length > 0 && (
                  <div>
                    <p className="geo-note-small">Sources ({s.sources.length}):</p>
                    <ul className="geo-src-list">
                      {s.sources.map((c, i) => (
                        <li key={`${s.id}-src-${i}`}>
                          <a href={c.url} target="_blank" rel="noopener noreferrer nofollow">
                            {c.title || c.url}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {prev && (
                  <p className="geo-diff">
                    {comparable ? (
                      <>
                        Same conditions as the {new Date(prev.recordedAt).toLocaleString()} sample — before: mention{" "}
                        {evaluate(prev).mention ? "yes" : "no"}, citation {evaluate(prev).citation ? "yes" : "no"}; after: mention{" "}
                        {ev.mention ? "yes" : "no"}, citation {ev.citation ? "yes" : "no"}.
                      </>
                    ) : (
                      <>Recorded under different conditions than the earlier sample — not directly comparable.</>
                    )}
                  </p>
                )}
                <div className="geo-vis-grid geo-vis-actions">
                  <div className="geo-field">
                    <label htmlFor={`geo-v-action-${s.id}`}>Optimisation action taken</label>
                    <input
                      id={`geo-v-action-${s.id}`}
                      value={s.action}
                      onChange={(e) => updateSample(s.id, { action: e.target.value })}
                      placeholder="e.g. added FAQ markup to the pricing page"
                    />
                  </div>
                  <div className="geo-field">
                    <label htmlFor={`geo-v-action-url-${s.id}`}>Published URL</label>
                    <input
                      id={`geo-v-action-url-${s.id}`}
                      value={s.actionUrl}
                      onChange={(e) => updateSample(s.id, { actionUrl: e.target.value })}
                      placeholder="https://example.com/pricing"
                    />
                  </div>
                  <div className="geo-field">
                    <label htmlFor={`geo-v-action-date-${s.id}`}>Publish date</label>
                    <input
                      id={`geo-v-action-date-${s.id}`}
                      type="date"
                      value={s.actionDate}
                      onChange={(e) => updateSample(s.id, { actionDate: e.target.value })}
                    />
                  </div>
                </div>
                <div className="geo-btn-row">
                  <button
                    type="button"
                    className="quiet"
                    onClick={() => {
                      retest(s);
                    }}
                  >
                    Re-test under the same conditions
                  </button>
                  <button type="button" className="quiet" onClick={() => deleteSample(s.id)}>
                    Delete
                  </button>
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
