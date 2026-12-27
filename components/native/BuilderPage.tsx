"use client";

// 筑页 —— 独立站建站工作台（/builder/）。
// 无需登录：一句话或行业示例生成草稿，全部在本机（浏览器）运算，
// 草稿保存在 localStorage，可下载独立运行的 index.html。
// 预览（iframe 沙箱）与导出共用 lib/builder/render.ts 的同一个渲染器。
import { useEffect, useMemo, useRef, useState } from "react";
import {openStudio} from "@/lib/builder/open-studio";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { Blocks, Faq, Mdx, type SectionShape } from "../site/prose";
import type { NativeRouteProps } from "./registry";
import {
  DEFAULT_SPEC,
  HERO_ART_LABEL,
  generateFromSentence,
  normalizeModules,
  presetFor,
  type HeroArtId,
  type SiteSpec,
} from "@/lib/builder/spec";
import { isDemoEmail, renderSite } from "@/lib/builder/render";
import { reviseDraft, type ReviseChange } from "@/lib/builder/revise";
import {
  applyPatchToSpec,
  checkBuilderAIEnabled,
  describeSpecChanges,
  requestBuilderAI,
} from "@/lib/builder/ai";
import { auditPage, statusWord, type GeoReport } from "@/lib/geo-audit";
import { track, trackExport } from "@/lib/site-events";
import { HOME_BUILDER_HANDOFF_KEY } from "@/lib/home-handoff";
import { uiStringsFor } from "@/lib/ui-strings";
import "./builder.css";
import HelpButton from "./HelpButton";
import "./site-extra.css";

const DRAFT_KEY = "zhuye.drafts.v1";
// Builder→GEO 同页接续：一次性 sessionStorage 键（仅本浏览器标签页，不经 URL、不传联系资料）。
const GEO_HANDOFF_KEY = "indieweb.geo.handoff";
const GEO_SPEC_STASH_KEY = "indieweb.geo.specStash";
const MAX_DRAFTS = 20;

type Draft = { id: string; name: string; spec: SiteSpec; savedAt: number };

function isDraft(v: unknown): v is Draft {
  if (typeof v !== "object" || v === null) return false;
  const d = v as Record<string, unknown>;
  return typeof d.id === "string" && typeof d.name === "string" && typeof d.spec === "object" && d.spec !== null;
}

/** GEO 返回恢复前的最小校验：确是这份草稿的 spec（brand/tagline/services 齐全）才恢复。 */
function looksLikeSpec(v: unknown): v is SiteSpec {
  if (typeof v !== "object" || v === null) return false;
  const s = v as Record<string, unknown>;
  return typeof s.brand === "string" && typeof s.tagline === "string" && Array.isArray(s.services);
}

type Strings = ReturnType<typeof uiStringsFor>;
const REVISE_EXAMPLE_KEYS = [
  "bldReviseExample1",
  "bldReviseExample2",
  "bldReviseExample3",
  "bldReviseExample4",
  "bldReviseExample5",
] as const;
type ReviseProposal = { base: SiteSpec; next: SiteSpec; changes: ReviseChange[] };
const PRESET_BUTTONS: { id: Parameters<typeof presetFor>[0]; label: (t: Strings) => string }[] = [
  { id: "garden", label: (t) => t.presetGarden },
  { id: "trade", label: (t) => t.presetTrade },
  { id: "design", label: (t) => t.presetDesign },
  { id: "software", label: (t) => t.presetSoftware },
];

export default function BuilderPage({ route, content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const [spec, setSpec] = useState<SiteSpec>(DEFAULT_SPEC);
  const [history, setHistory] = useState<SiteSpec[]>([]);
  const [sentence, setSentence] = useState("");
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [pane, setPane] = useState<"edit" | "preview">("edit");
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [draftName, setDraftName] = useState("");
  const [draftsLoaded, setDraftsLoaded] = useState(false);
  // 待审计划：一句话/预设先落在这里，Review plan 确认后才 commit 生成。
  const [pending, setPending] = useState<SiteSpec | null>(null);
  // 本页 GEO 体检：auditPage 直接对预览/导出同一份 renderSite HTML 本地打分；
  // 草稿再编辑后提示待复测，切换草稿/生成新站时清空前后对比。
  const [report, setReport] = useState<GeoReport | null>(null);
  const [auditedHtml, setAuditedHtml] = useState<string | null>(null);
  const [comparison, setComparison] = useState<{ before: number | null; after: number | null; changed: string[] } | null>(null);
  const [auditMsg, setAuditMsg] = useState<"applied" | "cleared" | null>(null);
  // —— 本机改稿（Local mode · Cloud AI off）——
  // 提案以提出时的 spec 快照为基准：之后手动编辑或换稿（基准引用变了）提案即作废，需重新预览。
  const [reviseMsg, setReviseMsg] = useState("");
  const [reviseProposal, setReviseProposal] = useState<ReviseProposal | null>(null);
  const [reviseLog, setReviseLog] = useState<{ message: string; before: SiteSpec; after: SiteSpec }[]>([]);
  const [reviseStatus, setReviseStatus] = useState<
    "unknown" | "badColor" | "badUrl" | "badEmail" | "unchanged" | "applied" | "undone" | null
  >(null);
  // —— 云端 AI（/api/builder-ai）：默认关闭。只有服务端状态 enabled=true 且用户
  // 勾选才显示云端操作；API 未开启时不发送任何草稿。过期答复按请求序号丢弃。
  const [cloudEnabled, setCloudEnabled] = useState(false);
  const [cloudOptIn, setCloudOptIn] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiStatus, setAiStatus] = useState<string | null>(null);
  const aiReqRef = useRef(0);

  useEffect(() => {
    let alive = true;
    checkBuilderAIEnabled().then((on) => {
      if (alive) setCloudEnabled(on);
    });
    return () => {
      alive = false;
    };
  }, []);

  /** 待审计划的模块开关（老草稿无 modules 时归一化为全开）。 */
  const pendingModules = pending ? normalizeModules(pending) : undefined;

  const lang = config.language === "zh" ? "zh" : "en";
  const html = useMemo(() => renderSite(spec, lang), [spec, lang]);

  /** 预览沙箱：iframe 由 DOM API 动态创建，renderSite 的 HTML 经 srcdoc 注入（与导出共用同一渲染结果）。 */
  const stageRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    let frame = frameRef.current;
    if (!frame || !frame.isConnected) {
      frame?.remove();
      frame = document.createElement("iframe");
      frame.title = t.bldFrameTitle;
      frame.setAttribute("sandbox", "allow-scripts");
      stage.appendChild(frame);
      frameRef.current = frame;
    }
    frame.srcdoc = html;
  }, [html]);

  useEffect(() => () => frameRef.current?.remove(), []);

  useEffect(() => {
    loadDrafts();
    // 仅在首次挂载时读取本地草稿
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 从 GEO 工作台明确返回（/builder/?geoReturn=1）时恢复离开前暂存的同一份草稿。
  // ref 守卫让 React strict mode 的双跑在第一次消费后成为空操作；无暂存时保持当前草稿。
  const geoReturnRef = useRef(false);
  useEffect(() => {
    if (geoReturnRef.current) return;
    if (typeof window === "undefined") return;
    if (!window.location.search.includes("geoReturn=1")) return;
    geoReturnRef.current = true;
    try {
      const raw = window.sessionStorage.getItem(GEO_SPEC_STASH_KEY);
      window.sessionStorage.removeItem(GEO_SPEC_STASH_KEY);
      if (!raw) return;
      const parsed: unknown = JSON.parse(raw);
      if (looksLikeSpec(parsed)) setSpec(parsed);
    } catch {
      // 暂存损坏时保留当前草稿，不中断页面
    }
    // 仅挂载时恢复一次；依赖不变化
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 首页需求输入的一次性交接（lib/home-handoff 独立键）：读到即删；GEO 返回
  // （?geoReturn=1）优先，绝不覆盖其恢复的草稿。直接走本机 generateFromSentence
  // → Review plan，不调云端 AI，不触碰已保存的本地草稿。
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.location.search.includes("geoReturn=1")) return;
    let raw: string | null = null;
    try {
      raw = window.sessionStorage.getItem(HOME_BUILDER_HANDOFF_KEY);
      window.sessionStorage.removeItem(HOME_BUILDER_HANDOFF_KEY);
    } catch {
      return;
    }
    if (!raw || !raw.trim()) return;
    const sentence = raw.trim();
    setSentence(sentence);
    openReview(generateFromSentence(sentence));
    // 仅挂载时消费一次；依赖不变化
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadDrafts = () => {
    if (draftsLoaded) return;
    setDraftsLoaded(true);
    try {
      const raw = window.localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) setDrafts(parsed.filter(isDraft));
      }
    } catch {
      // 本地数据损坏时按无草稿处理
    }
  };

  const persistDrafts = (next: Draft[]) => {
    setDrafts(next);
    try {
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(next));
    } catch {
      // 存储满或被禁用时仍保留本次会话内的草稿列表
    }
  };

  /** 离散操作（选示例、生成、换主图/配色、增删服务）记入撤销栈。 */
  const commit = (next: SiteSpec) => {
    setHistory((h) => [...h.slice(-49), spec]);
    setSpec(next);
  };

  /** 文本输入在获得焦点时记一次撤销点，逐字修改不刷栈。 */
  const remember = () => setHistory((h) => [...h.slice(-49), spec]);

  const undo = () => {
    if (!history.length) return;
    const prev = history[history.length - 1];
    setHistory(history.slice(0, -1));
    setSpec(prev);
  };

  /** 一句话或预设先生成待审计划（不直接生成）；确认后记一次匿名成功动作，不上传输入内容。 */
  const openReview = (next: SiteSpec) => {
    // 老草稿可能没有 modules 字段：进入待审计划前归一化（缺省视为全开）。
    setPending({ ...next, modules: normalizeModules(next) });
    setPane("edit");
  };

  const confirmGenerate = () => {
    if (!pending) return;
    commit(pending);
    setPending(null);
    setPane("preview");
    clearComparison();
    track("builder_generate");
  };

  /** 云端创作：patch 只合到本机安全新稿上，仍进入同一 Review plan；失败回落本机生成。 */
  const cloudCreate = async () => {
    const safe = generateFromSentence(sentence);
    const id = ++aiReqRef.current;
    setAiBusy(true);
    setAiStatus(t.bldCloudBusy);
    const r = await requestBuilderAI({ mode: "create", message: sentence, spec: safe });
    if (id !== aiReqRef.current) return; // 过期答复丢弃
    setAiBusy(false);
    setAiStatus(null);
    const merged = r.ok ? applyPatchToSpec(safe, r.patch) : null;
    openReview(merged ?? safe);
    if (!r.ok) setAiStatus(t.bldCloudCreateFail);
  };

  const generate = () => {
    if (cloudEnabled && cloudOptIn && !aiBusy) {
      void cloudCreate();
      return;
    }
    openReview(generateFromSentence(sentence));
  };

  const saveDraft = () => {
    const name = draftName.trim() || spec.brand || t.bldDraftUntitled;
    const draft: Draft = { id: `${Date.now()}`, name, spec, savedAt: Date.now() };
    persistDrafts([draft, ...drafts].slice(0, MAX_DRAFTS));
    setDraftName("");
  };

  // 咨询渠道现状（与 render.ts safeHref 同一规则：仅 https 预约链接算已接通）
  const bookingUrl = spec.booking?.url?.trim() ?? "";
  const bookingOk = /^https:\/\/[^\s]+\.[^\s]+/i.test(bookingUrl);
  const consultEmail = spec.booking?.email?.trim() ?? "";
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(consultEmail);
  // 与 render.ts consultHref 同一条链：https 预约链接 → 预约邮箱 → 联系邮箱；
  // .example 之类的演示占位邮箱不算已接通，不显示成咨询渠道。
  const contactEmailRaw = spec.contact.email?.trim() ?? "";
  const contactOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmailRaw) && !isDemoEmail(contactEmailRaw);
  const receiveStatus = bookingOk
    ? t.bldReceiveBooking.replace("{url}", bookingUrl)
    : emailOk && !isDemoEmail(consultEmail)
      ? t.bldReceiveEmail.replace("{email}", consultEmail)
      : contactOk
        ? t.bldReceiveContact.replace("{email}", contactEmailRaw)
        : t.bldReceiveNone;

  const restoreDraft = (id: string) => {
    const d = drafts.find((x) => x.id === id);
    if (d) {
      commit(d.spec);
      clearComparison();
    }
  };

  const deleteDraft = (id: string) => persistDrafts(drafts.filter((d) => d.id !== id));

  const downloadHtml = () => {
    trackExport("html");
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "index.html";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const setField = <K extends keyof SiteSpec>(key: K, value: SiteSpec[K]) => setSpec({ ...spec, [key]: value });
  const setColor = (key: keyof SiteSpec["colors"], value: string) =>
    setSpec({ ...spec, colors: { ...spec.colors, [key]: value } });
  const setContact = (key: keyof SiteSpec["contact"], value: string) =>
    setSpec({ ...spec, contact: { ...spec.contact, [key]: value } });
  const setService = (i: number, key: "name" | "body", value: string) =>
    setSpec({ ...spec, services: spec.services.map((s, j) => (j === i ? { ...s, [key]: value } : s)) });
  const addService = () => commit({ ...spec, services: [...spec.services, { name: t.bldSvcNewName, body: t.bldSvcNewBody }] });
  const removeService = (i: number) => commit({ ...spec, services: spec.services.filter((_, j) => j !== i) });

  // —— 本页 GEO 体检 ——
  /** 草稿在体检后又被编辑（HTML 已变化）→ 提示待复测。 */
  const pendingRecheck = report !== null && auditedHtml !== null && auditedHtml !== html;

  const diffItems = (before: GeoReport, after: GeoReport): string[] => {
    const changed: string[] = [];
    for (const g of after.groups) {
      const prevGroup = before.groups.find((x) => x.id === g.id);
      if (!prevGroup) continue;
      for (const item of g.items) {
        const prev = prevGroup.items.find((x) => x.id === item.id);
        if (prev && prev.status !== item.status) changed.push(item.label);
      }
    }
    return changed;
  };

  /** 对当前草稿 HTML 本地打分；recheck 时与上一次结果比较并保存前后分数/变化项。 */
  const runAudit = (recheck?: boolean) => {
    const r = auditPage({ html }, t);
    if (recheck && report) {
      const changed = diffItems(report, r);
      // 复测没有发生任何变化时保留最近一次有意义的前后对比，不覆盖成空差异。
      if (report.total !== r.total || changed.length > 0) {
        setComparison({ before: report.total, after: r.total, changed });
      }
      setAuditMsg(null);
    } else {
      setComparison(null);
    }
    setReport(r);
    setAuditedHtml(html);
  };

  /**
   * 应用修复：只写入有依据的事实——SEO 标题取品牌/标语、描述取已填简介，
   * 保留用户已填 FAQ；无 FAQ 且用户填了服务地区时补一条可编辑的
   * “Where does <品牌> work?”（只陈述用户已填的地区，不杜撰）。
   * commit 走撤销栈，预览/导出随之改变。
   */
  const applyFix = () => {
    if (!report) return;
    const brand = spec.brand.trim() || t.bldDraftUntitled;
    const tagline = spec.tagline.trim();
    const area = spec.serviceArea?.trim() ?? "";
    const keptFaqs = (spec.faqs ?? []).filter((f) => f.q.trim() && f.a.trim());
    const faqs = keptFaqs.length ? keptFaqs : area ? [{ q: `Where does ${brand} work?`, a: `${brand} serves ${area}.` }] : [];
    const next: SiteSpec = {
      ...spec,
      structured: true,
      faqs,
      seoTitle: (spec.seoTitle?.trim() || [brand, tagline].filter(Boolean).join(" — ")).slice(0, 65),
      seoDescription: (spec.seoDescription?.trim() || spec.description.trim() || tagline || brand).slice(0, 155),
    };
    const nextHtml = renderSite(next, lang);
    const r = auditPage({ html: nextHtml }, t);
    setComparison({ before: report.total, after: r.total, changed: diffItems(report, r) });
    commit(next);
    setReport(r);
    setAuditedHtml(nextHtml);
    setAuditMsg("applied");
  };

  /** 换稿/生成新站时彻底清掉体检报告、前后对比与旧改稿提案（它们只属于同一份草稿）。 */
  const clearComparison = () => {
    setComparison(null);
    setReport(null);
    setAuditedHtml(null);
    setReviseProposal(null);
    setReviseLog([]);
    setReviseStatus(null);
    setReviseMsg(""); // 旧对话输入一并清空
    setAiStatus(null); // 旧诊断结果一并清空
    setAuditMsg("cleared");
  };

  const newDraft = () => {
    commit(presetFor("generic"));
    clearComparison();
  };

  const setFaq = (i: number, key: "q" | "a", value: string) =>
    setSpec({ ...spec, faqs: (spec.faqs ?? []).map((f, j) => (j === i ? { ...f, [key]: value } : f)) });
  const addFaq = () => commit({ ...spec, faqs: [...(spec.faqs ?? []), { q: "", a: "" }] });
  const removeFaq = (i: number) => commit({ ...spec, faqs: (spec.faqs ?? []).filter((_, j) => j !== i) });

  const setBooking = (key: "url" | "email", value: string) =>
    setSpec({ ...spec, booking: { url: spec.booking?.url ?? "", email: spec.booking?.email ?? "", [key]: value } });

  /** 可选的已发布网址：只接受 https，本站绝不自动访问该网址（仅前往 GEO 时由用户主动带去）。 */
  const publishedUrlRaw = (spec.publishedUrl ?? "").trim();
  const publishedUrlOk = publishedUrlRaw === "" || /^https:\/\/[^\s]+\.[^\s]+/i.test(publishedUrlRaw);

  /** 改稿输入一旦变动（手输、示例），旧提案立即作废，必须重新预览。 */
  const updateReviseMsg = (v: string) => {
    setReviseMsg(v);
    setReviseProposal(null);
  };

  /** 前往 GEO 复测：同标签页一次性写入品牌与用户明确填写的域名（不含联系资料/HTML），并暂存本草稿供返回恢复。 */
  const goGeoWorkbench = () => {
    try {
      const handoff: { brand: string; domain?: string } = { brand: spec.brand.trim() };
      if (publishedUrlOk && publishedUrlRaw) {
        handoff.domain = publishedUrlRaw.replace(/^https:\/\//i, "").replace(/\/.*$/, "");
      }
      window.sessionStorage.setItem(GEO_HANDOFF_KEY, JSON.stringify(handoff));
      window.sessionStorage.setItem(GEO_SPEC_STASH_KEY, JSON.stringify(spec));
    } catch {
      // sessionStorage 不可用（如隐私模式）时跳过接续，链接照常打开
    }
  };

  // —— 本机改稿：reviseDraft 纯函数在浏览器里把指令映射到白名单字段，不调用任何 AI。 ——
  const reviseStale = reviseProposal !== null && reviseProposal.base !== spec;
  /** 云端改稿：patch 只改指令涉及的白名单字段，走同一 ReviseProposal 确认/撤销；失败保留旧稿。 */
  const cloudRevise = async () => {
    const id = ++aiReqRef.current;
    setAiBusy(true);
    setAiStatus(t.bldCloudBusy);
    const r = await requestBuilderAI({ mode: "revise", message: reviseMsg, spec });
    if (id !== aiReqRef.current) return; // 过期答复丢弃
    setAiBusy(false);
    if (!r.ok) {
      setAiStatus(t.bldCloudFail);
      setReviseProposal(null); // 预览失败：旧提案作废
      return;
    }
    const next = applyPatchToSpec(spec, r.patch);
    if (!next) {
      setAiStatus(t.bldReviseNoChange);
      return;
    }
    setReviseProposal({ base: spec, next, changes: describeSpecChanges(spec, next) });
    setReviseStatus(null);
    setAiStatus(null);
  };

  const proposeRevise = () => {
    if (pending) return;
    if (cloudEnabled && cloudOptIn && !aiBusy) {
      void cloudRevise();
      return;
    }
    const r = reviseDraft(spec, reviseMsg);
    if (!r.ok) {
      setReviseStatus(r.reason === "empty" ? null : r.reason);
      return;
    }
    setReviseProposal({ base: spec, next: r.spec, changes: r.changes });
    setReviseStatus(null);
  };
  const applyRevise = () => {
    if (!reviseProposal || reviseProposal.base !== spec) return;
    if (pending) return; // 待审计划打开时不允许应用旧提案
    setHistory((h) => [...h.slice(-49), spec]);
    setSpec(reviseProposal.next);
    setReviseLog((log) => [{ message: reviseMsg.trim(), before: reviseProposal.base, after: reviseProposal.next }, ...log].slice(0, 5));
    setReviseProposal(null);
    setReviseMsg("");
    setReviseStatus("applied");
  };
  const cancelRevise = () => {
    setReviseProposal(null);
    setReviseStatus(null);
    setReviseMsg("");
  };
  const undoRevise = () => {
    if (!reviseLog.length) return;
    const [last, ...rest] = reviseLog;
    if (spec === last.after) {
      // 仅当草稿仍停留在该次改稿的结果上时回滚到改稿前快照；
      // 之后已有手工编辑/Apply fix 时走通用撤销，不覆盖后续内容。
      setHistory((h) => [...h.slice(-49), spec]);
      setSpec(last.before);
      setReviseLog(rest);
      setReviseStatus("undone");
    } else {
      undo();
    }
  };
  const reviseStatusText = reviseStatus
    ? reviseStatus === "unknown"
      ? t.bldReviseNone
      : reviseStatus === "badColor"
        ? t.bldReviseBadColor
        : reviseStatus === "badUrl"
          ? t.bldReviseBadUrl
          : reviseStatus === "badEmail"
            ? t.bldReviseBadEmail
            : reviseStatus === "unchanged"
              ? t.bldReviseNoChange
              : reviseStatus === "applied"
                ? t.bldReviseApplied
                : t.bldReviseUndone
    : null;

  return (
    <div className="page">
      <a className="skip-link" href="#main">{t.skipLink}</a>
      <SiteHeader config={config} />
      <main id="main" className="container builder-main">
        <p className="eyebrow">{route.navLabel}</p>
        <h1>{content.h1}</h1>
        {content.dateModified ? (
          <p className="last-updated">{t.lastUpdated}: <time dateTime={String(content.dateModified)}>{String(content.dateModified)}</time></p>
        ) : null}
        <div className="builder-toolbar">
          <Link href={config.language === "zh" ? "/zh/#tool" : "/#tool"} className="body-link">
            {t.bldBack}
          </Link>
        </div>

        <section
          id="tool"
          className="bld-tool"
          data-capability="builder"
          data-operation="builder"
          data-state={pane === "preview" ? (device === "mobile" ? "preview_mobile" : "preview_desktop") : "editing"}
          aria-label={t.bldToolAria}
        >
          <div className="bld-generate">
            <label htmlFor="bld-sentence">{t.bldSentenceLabel}</label>
            <div className="bld-row">
              <input
                id="bld-sentence"
                type="text"
                value={sentence}
                onChange={(e) => setSentence(e.target.value)}
                placeholder={t.bldSentencePh}
              />
              <button type="button" className="btn btn-primary" onClick={generate} disabled={aiBusy}>
                {t.bldGenerate}
              </button>
            </div>
            <div className="bld-presets">
              <span className="bld-presets-label">{t.bldOrPreset}</span>
              <div className="bld-preset-btns" role="group" aria-label={t.bldPresetAria}>
                {PRESET_BUTTONS.map((p) => (
                  <button key={p.id} type="button" className="btn btn-secondary" onClick={() => openReview(presetFor(p.id))}>
                    {p.label(t)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <details className="bld-group bld-revise">
            <summary className="bld-group-title">{t.bldMoreOptions}</summary>
            <div className="bld-revise-head">
              <h2 className="bld-group-title">{t.bldReviseTitle}</h2>
              {cloudEnabled && cloudOptIn ? <span className="bld-revise-badge">{t.bldCloudOnBadge}</span> : null}
              {cloudEnabled ? (
                <label className="bld-cloud-toggle">
                  <input
                    type="checkbox"
                    checked={cloudOptIn}
                    onChange={(e) => {
                      setCloudOptIn(e.target.checked);
                      setAiStatus(null);
                    }}
                  />
                  {t.bldCloudToggle}
                </label>
              ) : null}
            </div>
            <p className="bld-review-hint">{t.bldReviseHint}</p>
            {cloudEnabled && cloudOptIn ? <p className="bld-review-hint">{t.bldCloudNote}</p> : null}
            {pending ? <p className="bld-review-hint bld-revise-warn">{t.bldRevisePending}</p> : null}
            <label htmlFor="bld-revise-msg">{t.bldReviseLabel}</label>
            <div className="bld-row">
              <input
                id="bld-revise-msg"
                type="text"
                value={reviseMsg}
                onChange={(e) => updateReviseMsg(e.target.value)}
                placeholder={t.bldRevisePh}
                maxLength={500}
              />
              <button type="button" className="btn btn-primary" onClick={proposeRevise} disabled={!!pending}>
                {t.bldReviseBtn}
              </button>
            </div>
            <div className="bld-presets">
              <span className="bld-presets-label">{t.bldReviseExamples}</span>
              <div className="bld-preset-btns" role="group" aria-label={t.bldReviseExamples}>
                {REVISE_EXAMPLE_KEYS.map((k) => (
                  <button key={k} type="button" className="btn btn-secondary" onClick={() => updateReviseMsg(t[k])}>
                    {t[k]}
                  </button>
                ))}
              </div>
            </div>
            {reviseStatusText ? <p className="bld-review-hint">{reviseStatusText}</p> : null}
            {aiStatus ? (
              <p className="bld-review-hint" role="status">
                {aiStatus}
              </p>
            ) : null}
            {reviseProposal ? (
              <div className="bld-revise-proposal">
                <h3 className="bld-revise-subtitle">{t.bldReviseChangesTitle}</h3>
                <ul className="bld-revise-changes">
                  {reviseProposal.changes.map((c, i) => (
                    <li key={i}>
                      <strong>{c.label}</strong> — {c.before === "" ? t.bldReviseEmptyValue : c.before} →{" "}
                      {c.after === "" ? t.bldReviseEmptyValue : c.after}
                    </li>
                  ))}
                </ul>
                {reviseStale ? <p className="bld-review-hint bld-revise-warn">{t.bldReviseStale}</p> : null}
                <div className="bld-row">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={applyRevise}
                    disabled={reviseStale}
                  >
                    {t.bldReviseApply}
                  </button>
                  <button type="button" className="quiet" onClick={cancelRevise}>
                    {t.bldReviseCancel}
                  </button>
                </div>
              </div>
            ) : null}
            {reviseLog.length ? (
              <div className="bld-revise-history">
                <h3 className="bld-revise-subtitle">{t.bldReviseHistoryTitle}</h3>
                <ul className="bld-revise-history-list">
                  {reviseLog.map((e, i) => (
                    <li key={i}>{e.message}</li>
                  ))}
                </ul>
                <button type="button" className="quiet" onClick={undoRevise}>
                  {t.bldReviseUndo}
                </button>
              </div>
            ) : null}
          </details>

          <div className="bld-pane-tabs" role="group" aria-label={t.bldPaneAria}>
            <button type="button" className={pane === "edit" ? "bld-tab bld-tab-on" : "bld-tab"} onClick={() => setPane("edit")}>
              {t.bldTabEdit}
            </button>
            <button type="button" className={pane === "preview" ? "bld-tab bld-tab-on" : "bld-tab"} onClick={() => setPane("preview")}>
              {t.bldTabPreview}
            </button>
          </div>

          {pending ? (
            <div className="bld-group bld-review" role="group" aria-label={t.bldReviewTitle}>
              <h2 className="bld-group-title">{t.bldReviewTitle}</h2>
              <p className="bld-review-hint">{t.bldReviewHint}</p>
              <label htmlFor="bld-review-brand">{t.bldBrandLabel}</label>
              <input
                id="bld-review-brand"
                type="text"
                value={pending.brand}
                onChange={(e) => setPending({ ...pending, brand: e.target.value })}
              />
              <label htmlFor="bld-review-tagline">{t.bldTaglineLabel}</label>
              <input
                id="bld-review-tagline"
                type="text"
                value={pending.tagline}
                onChange={(e) => setPending({ ...pending, tagline: e.target.value })}
              />
              <fieldset className="bld-modules">
                <legend>{t.bldModulesLegend}</legend>
                <p className="bld-modules-hint">{t.bldModulesHint}</p>
                <label>
                  <input
                    type="checkbox"
                    checked={pendingModules?.services ?? false}
                    onChange={(e) =>
                      setPending({
                        ...pending,
                        modules: { ...normalizeModules(pending), services: e.target.checked },
                      })
                    }
                  />{" "}
                  {t.bldModServices}
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={pendingModules?.contact ?? false}
                    onChange={(e) =>
                      setPending({
                        ...pending,
                        modules: { ...normalizeModules(pending), contact: e.target.checked },
                      })
                    }
                  />{" "}
                  {t.bldModContact}
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={pendingModules?.inquiry ?? false}
                    onChange={(e) =>
                      setPending({
                        ...pending,
                        modules: { ...normalizeModules(pending), inquiry: e.target.checked },
                      })
                    }
                  />{" "}
                  {t.bldModInquiry}
                </label>
              </fieldset>
              <div className="bld-row">
                <button type="button" className="btn btn-primary" onClick={confirmGenerate}>
                  {t.bldGenerate}
                </button>
                <button type="button" className="quiet" onClick={() => setPending(null)}>
                  {t.bldReviewDiscard}
                </button>
              </div>
            </div>
          ) : null}

          <div className="bld-workbench">
            <div className={pane === "edit" ? "bld-editor" : "bld-editor bld-pane-off"}>
              <div className="bld-group bld-audit">
                <h2 className="bld-group-title">{t.bldAuditTitle}</h2>
                <p className="bld-review-hint">{t.bldAuditHint}</p>
                <div className="bld-row">
                  <button type="button" className="quiet" onClick={() => runAudit()}>
                    {t.bldAuditRun}
                  </button>
                  <button type="button" className="quiet" onClick={() => runAudit(true)} disabled={!report}>
                    {t.bldAuditRecheck}
                  </button>
                  <button type="button" className="quiet" onClick={applyFix} disabled={!report}>
                    {t.bldAuditApply}
                  </button>
                </div>
                <p className="bld-review-hint">
                  <a className="body-link" href={config.language === "zh" ? "/zh/geo-workbench/#visibility" : "/geo-workbench/#visibility"} onClick={goGeoWorkbench}>
                    {t.bldAuditWorkbench}
                  </a>
                </p>
                {pendingRecheck ? <p className="bld-review-hint">{t.bldAuditRetest}</p> : null}
                {auditMsg === "cleared" ? <p className="bld-review-hint">{t.bldAuditCleared}</p> : null}
                {auditMsg === "applied" ? <p className="bld-review-hint">{t.bldApplyDone}</p> : null}
                {comparison ? (
                  <p className="bld-review-hint">
                    {t.bldAuditBefore}: {comparison.before === null ? t.geoStatusNa : comparison.before} · {t.bldAuditAfter}:{" "}
                    {comparison.after === null ? t.geoStatusNa : comparison.after}
                    {comparison.changed.length
                      ? ` · ${t.bldAuditChanged.replace("{n}", String(comparison.changed.length))}: ${comparison.changed.join(", ")}`
                      : ""}
                  </p>
                ) : null}
                {report ? (
                  <div className="bld-audit-report">
                    <p className="bld-review-hint">
                      {t.geoTotal}: {report.total === null ? t.geoStatusNa : `${report.total}/100`}
                    </p>
                    {report.groups.map((g) => (
                      <div key={g.id} className="bld-audit-group">
                        <h3 className="bld-audit-group-title">
                          {g.label} — {g.score === null ? t.geoStatusNa : g.score}
                        </h3>
                        <ul className="bld-audit-list">
                          {g.items.map((it) => (
                            <li key={it.id} className={`bld-audit-item bld-audit-${it.status}`}>
                              <span className="bld-audit-status">{statusWord(t, it.status)}</span>
                              <strong>{it.label}</strong>
                              <span className="bld-audit-evidence">{it.evidence}</span>
                              {it.fix ? <span className="bld-audit-fix">{t.geoFixLabel}: {it.fix}</span> : null}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="bld-group">
                <h2 className="bld-group-title">{t.bldGroupBrand}</h2>
                <label htmlFor="bld-brand">{t.bldBrandLabel}</label>
                <input id="bld-brand" type="text" value={spec.brand} onFocus={remember} onChange={(e) => setField("brand", e.target.value)} />
                <label htmlFor="bld-tagline">{t.bldTaglineLabel}</label>
                <input id="bld-tagline" type="text" value={spec.tagline} onFocus={remember} onChange={(e) => setField("tagline", e.target.value)} />
                <label htmlFor="bld-desc">{t.bldDescLabel}</label>
                <textarea id="bld-desc" rows={3} value={spec.description} onFocus={remember} onChange={(e) => setField("description", e.target.value)} />
              </div>

              <div className="bld-group">
                <h2 className="bld-group-title">{t.bldGroupAudience}</h2>
                <label htmlFor="bld-area">{t.bldServiceArea}</label>
                <input id="bld-area" type="text" value={spec.serviceArea ?? ""} onFocus={remember} onChange={(e) => setField("serviceArea", e.target.value)} />
                <label htmlFor="bld-audience">{t.bldAudience}</label>
                <input id="bld-audience" type="text" value={spec.audience ?? ""} onFocus={remember} onChange={(e) => setField("audience", e.target.value)} />
              </div>

              <div className="bld-group">
                <h2 className="bld-group-title">{t.bldGroupFaq}</h2>
                <p className="bld-review-hint">{t.bldFaqHint}</p>
                {(spec.faqs ?? []).map((f, i) => (
                  <div key={i} className="bld-faq">
                    <label htmlFor={`bld-faq-q-${i}`}>{`${t.bldFaqQ} ${i + 1}`}</label>
                    <input id={`bld-faq-q-${i}`} type="text" value={f.q} onFocus={remember} onChange={(e) => setFaq(i, "q", e.target.value)} />
                    <label htmlFor={`bld-faq-a-${i}`}>{`${t.bldFaqA} ${i + 1}`}</label>
                    <textarea id={`bld-faq-a-${i}`} rows={2} value={f.a} onFocus={remember} onChange={(e) => setFaq(i, "a", e.target.value)} />
                    <button type="button" className="quiet" onClick={() => removeFaq(i)}>
                      {t.bldFaqRemove}
                    </button>
                  </div>
                ))}
                <button type="button" className="quiet" onClick={addFaq}>
                  {t.bldFaqAdd}
                </button>
              </div>

              <div className="bld-group">
                <h2 className="bld-group-title">{t.bldGroupSeo}</h2>
                <label htmlFor="bld-seo-title">{t.bldSeoTitle}</label>
                <input id="bld-seo-title" type="text" maxLength={65} value={spec.seoTitle ?? ""} onFocus={remember} onChange={(e) => setField("seoTitle", e.target.value)} />
                <label htmlFor="bld-seo-desc">{t.bldSeoDesc}</label>
                <textarea id="bld-seo-desc" rows={2} maxLength={155} value={spec.seoDescription ?? ""} onFocus={remember} onChange={(e) => setField("seoDescription", e.target.value)} />
              </div>

              <div className="bld-group">
                <h2 className="bld-group-title">{t.bldGroupServices}</h2>
                {spec.services.map((s, i) => (
                  <div key={i} className="bld-service">
                    <label htmlFor={`bld-svc-name-${i}`}>{t.bldSvcName.replace("{n}", String(i + 1))}</label>
                    <input id={`bld-svc-name-${i}`} type="text" value={s.name} onFocus={remember} onChange={(e) => setService(i, "name", e.target.value)} />
                    <label htmlFor={`bld-svc-body-${i}`}>{t.bldSvcBody.replace("{n}", String(i + 1))}</label>
                    <textarea id={`bld-svc-body-${i}`} rows={2} value={s.body} onFocus={remember} onChange={(e) => setService(i, "body", e.target.value)} />
                    {spec.services.length > 1 ? (
                      <button type="button" className="quiet" onClick={() => removeService(i)}>
                        {t.bldSvcRemove.replace("{n}", String(i + 1))}
                      </button>
                    ) : null}
                  </div>
                ))}
                <button type="button" className="quiet" onClick={addService}>
                  {t.bldSvcAdd}
                </button>
              </div>

              <div className="bld-group">
                <h2 className="bld-group-title">{t.bldGroupContact}</h2>
                <label htmlFor="bld-phone">{t.bldPhone}</label>
                <input id="bld-phone" type="text" value={spec.contact.phone} onFocus={remember} onChange={(e) => setContact("phone", e.target.value)} />
                <label htmlFor="bld-email">{t.bldEmail}</label>
                <input id="bld-email" type="text" value={spec.contact.email} onFocus={remember} onChange={(e) => setContact("email", e.target.value)} />
                <label htmlFor="bld-wechat">{t.bldWechat}</label>
                <input id="bld-wechat" type="text" value={spec.contact.wechat} onFocus={remember} onChange={(e) => setContact("wechat", e.target.value)} />
                <label htmlFor="bld-address">{t.bldAddress}</label>
                <input id="bld-address" type="text" value={spec.contact.address} onFocus={remember} onChange={(e) => setContact("address", e.target.value)} />
              </div>

              <div className="bld-group">
                <h2 className="bld-group-title">{t.bldGroupConsult}</h2>
                <label htmlFor="bld-booking">{t.bldBookingUrl}</label>
                <input id="bld-booking" type="url" value={spec.booking?.url ?? ""} onFocus={remember} onChange={(e) => setBooking("url", e.target.value)} aria-invalid={bookingUrl && !bookingOk ? true : undefined} aria-describedby="bld-booking-err" />
                {bookingUrl && !bookingOk ? (
                  <p id="bld-booking-err" className="bld-field-err">
                    {t.bldBookingErr}
                  </p>
                ) : null}
                <label htmlFor="bld-consult-email">{t.bldBookingEmail}</label>
                <input id="bld-consult-email" type="email" value={spec.booking?.email ?? ""} onFocus={remember} onChange={(e) => setBooking("email", e.target.value)} />
                <label htmlFor="bld-published-url">{t.bldPublishedUrl}</label>
                <input id="bld-published-url" type="url" value={spec.publishedUrl ?? ""} onFocus={remember} onChange={(e) => setField("publishedUrl", e.target.value)} aria-invalid={publishedUrlRaw && !publishedUrlOk ? true : undefined} aria-describedby="bld-published-url-err" />
                {publishedUrlRaw && !publishedUrlOk ? (
                  <p id="bld-published-url-err" className="bld-field-err">
                    {t.bldPublishedUrlErr}
                  </p>
                ) : null}
                <h3 className="bld-receive-title">{t.bldReceiveTitle}</h3>
                <p className="bld-review-hint">{receiveStatus}</p>
                <p className="bld-review-hint">{t.bldReceiveForm}</p>
              </div>

              <div className="bld-group">
                <h2 className="bld-group-title">{t.bldGroupDesign}</h2>
                <div className="bld-colors">
                  <label htmlFor="bld-c-bg">{t.bldBg}</label>
                  <input id="bld-c-bg" type="color" value={spec.colors.background} onChange={(e) => setColor("background", e.target.value)} />
                  <label htmlFor="bld-c-fg">{t.bldFg}</label>
                  <input id="bld-c-fg" type="color" value={spec.colors.text} onChange={(e) => setColor("text", e.target.value)} />
                  <label htmlFor="bld-c-accent">{t.bldAccent}</label>
                  <input id="bld-c-accent" type="color" value={spec.colors.accent} onChange={(e) => setColor("accent", e.target.value)} />
                </div>
                <label htmlFor="bld-art">{t.bldArt}</label>
                <select id="bld-art" value={spec.heroArt} onChange={(e) => commit({ ...spec, heroArt: e.target.value as HeroArtId })}>
                  {(Object.keys(HERO_ART_LABEL) as HeroArtId[]).map((id) => (
                    <option key={id} value={id}>
                      {HERO_ART_LABEL[id]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="bld-group">
                <h2 className="bld-group-title">{t.bldExportGroup}</h2>
                <p className="bld-review-hint">{t.bldNotLive}</p>
                <h3 className="bld-receive-title">{t.bldHostTitle}</h3>
                <ul className="bld-audit-list bld-host-steps">
                  <li className="bld-review-hint">{t.bldHostStep1}</li>
                  <li className="bld-review-hint">{t.bldHostStep2}</li>
                  <li className="bld-review-hint">{t.bldHostStep3}</li>
                  <li className="bld-review-hint">{t.bldHostStep4}</li>
                </ul>
              </div>
            </div>

            <div className={pane === "preview" ? "bld-stage-pane" : "bld-stage-pane bld-pane-off"}>
              <div className="bld-stage-bar">
                <div className="bld-device" role="group" aria-label={t.bldDeviceAria}>
                  <button type="button" className={device === "desktop" ? "bld-tab bld-tab-on" : "bld-tab"} onClick={() => setDevice("desktop")}>
                    {t.bldDesktop}
                  </button>
                  <button type="button" className={device === "mobile" ? "bld-tab bld-tab-on" : "bld-tab"} onClick={() => setDevice("mobile")}>
                    {t.bldMobile}
                  </button>
                </div>
                {lang === "en" && <HelpButton source="builder_export" label="Help me launch" launch />}
                {process.env.NEXT_PUBLIC_STUDIO_REVIEW==="1" && <button type="button" className="btn btn-secondary" onClick={()=>openStudio(spec)}>{lang==="zh"?"进入模板与发布预览":"Design & publish a test site ↗"}</button>}
                <button type="button" className="btn btn-primary" onClick={downloadHtml}>
                  {t.bldDownload}
                </button>
              </div>
              <div
                ref={stageRef}
                className={device === "mobile" ? "bld-stage bld-stage-mobile" : "bld-stage"}
                data-tool-output
              />
            </div>
          </div>

          <div className="bld-drafts">
            <h2 className="bld-group-title">{t.bldDraftsTitle}</h2>
            <div className="bld-row">
              <label className="bld-sr" htmlFor="bld-draft-name">
                {t.bldDraftName}
              </label>
              <input id="bld-draft-name" type="text" placeholder={t.bldDraftPh} value={draftName} onChange={(e) => setDraftName(e.target.value)} />
              <button type="button" className="quiet" onClick={saveDraft}>
                {t.bldDraftSave}
              </button>
              <button type="button" className="quiet" onClick={undo} disabled={history.length === 0}>
                {t.bldUndo}
              </button>
              <button type="button" className="quiet" onClick={newDraft}>
                {t.bldDraftNew}
              </button>
              <button type="button" className="quiet" onClick={() => openReview(spec)}>
                {t.bldReviewOpen}
              </button>
            </div>
            {drafts.length ? (
              <ul className="bld-draft-list">
                {drafts.map((d) => (
                  <li key={d.id}>
                    <span className="bld-draft-name">{d.name}</span>
                    <span className="bld-draft-time">
                      <time dateTime={new Date(d.savedAt).toISOString()}>
                        {new Date(d.savedAt).toLocaleString(lang === "zh" ? "zh-CN" : "en-US", { hour12: false })}
                      </time>
                    </span>
                    <button type="button" className="quiet" onClick={() => { restoreDraft(d.id); setPane("preview"); }}>
                      {t.bldDraftRestore}
                    </button>
                    <button type="button" className="quiet" onClick={() => deleteDraft(d.id)}>
                      {t.bldDraftDelete}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="bld-draft-empty">{t.bldDraftEmpty}</p>
            )}
          </div>
        </section>

        <p className="section-body builder-lede"><Mdx text={content.heroText} /></p>

        {(content.sections as unknown as SectionShape[]).map((s) => (
          <section key={s.id} id={s.id} className="page-section builder-section">
            <h2>{s.title}</h2>
            <Blocks section={s} />
          </section>
        ))}
        {content.faq?.length ? (
          <section className="page-section builder-section">
            <h2>{t.faqHeading}</h2>
            <Faq items={content.faq} />
          </section>
        ) : null}
        <section className="page-section builder-section">
          <h2>{t.bldClosingTitle}</h2>
          <p className="section-body">{t.bldClosingBody}</p>
          <p><a className="btn btn-primary" href="#tool">{t.bldStartNow}</a></p>
        </section>
      </main>
      <SiteFooter config={config} />
    </div>
  );
}
