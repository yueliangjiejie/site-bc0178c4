"use client";

// GEO Audit 工作台（tool geo-audit）。全部打分在浏览器内完成（execution:
// client, privacy: in-browser）。填网址时经本站 /api/geo-fetch 代取该页 HTML
// 与同域 robots.txt / llms.txt；粘贴 HTML 不经过服务器。体检结果自动存进
// 本机档案（localStorage，可查看 / 删除），报告可导出 Markdown / JSON。

import { useCallback, useEffect, useRef, useState } from "react";
import type { UiStrings } from "@/lib/ui-strings";
import {
  auditPage,
  fmt,
  reportToJson,
  reportToMarkdown,
  reportSummary,
  SAMPLE_PAGE_HTML,
  statusWord,
  type CheckStatus,
  type GeoCheck,
  type GeoGroup,
  type GeoReport,
} from "@/lib/geo-audit";
import HelpButton from "./HelpButton";
import { trackExport, trackTaskComplete, trackTaskStart } from "@/lib/site-events";
import { HOME_GEO_HANDOFF_KEY } from "@/lib/home-handoff";

type Phase = "empty" | "loading" | "success" | "error";

interface ArchiveEntry {
  id: string;
  time: number;
  label: string;
  total: number | null;
  report: GeoReport;
}

interface Shown {
  report: GeoReport;
  label: string;
  archivedAt?: number;
}

const ARCHIVE_KEY = "geo-archive-v1";
const MAX_PASTE = 1_500_000;

function loadArchive(): ArchiveEntry[] {
  try {
    const raw = window.localStorage.getItem(ARCHIVE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ArchiveEntry[]) : [];
  } catch {
    return [];
  }
}

const URL_LIKE = /^(https?:\/\/)?[^\s/:]+\.[^\s/:]+(:\d+)?(\/\S*)?$/i;

export default function GeoAuditTool({ t, zh }: { t: UiStrings; zh?: boolean }) {
  const [url, setUrl] = useState("");
  const [htmlText, setHtmlText] = useState<string>(SAMPLE_PAGE_HTML);
  const [phase, setPhase] = useState<Phase>("empty");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [shown, setShown] = useState<Shown | null>(null);
  const [current, setCurrent] = useState<Shown | null>(null);
  const [archive, setArchive] = useState<ArchiveEntry[]>([]);
  const [copied, setCopied] = useState(false);
  const urlRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setArchive(loadArchive());
  }, []);

  // 首页网址输入的一次性交接（lib/home-handoff 独立键）：读到即删，
  // 只预填原 Page URL 输入框并聚焦；抓取仍由访客在工具内点审计按钮才发生，
  // 不自动发请求、不开始采样。存储被禁用时跳过，访客手动填写。
  useEffect(() => {
    if (typeof window === "undefined") return;
    let raw: string | null = null;
    try {
      raw = window.sessionStorage.getItem(HOME_GEO_HANDOFF_KEY);
      window.sessionStorage.removeItem(HOME_GEO_HANDOFF_KEY);
    } catch {
      return;
    }
    const value = (raw ?? "").trim();
    if (!value) return;
    setUrl(value);
    urlRef.current?.focus();
    // 仅挂载时消费一次；依赖不变化
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hasInput = url.trim() !== "" || htmlText.trim() !== "";

  const finish = useCallback(
    (report: GeoReport, label: string, noticeText: string) => {
      setShown({ report, label });
      setCurrent({ report, label });
      setNotice(noticeText);
      setPhase("success");
      trackTaskComplete({source:"geo_workbench"});
      try {
        const list = loadArchive();
        const entry: ArchiveEntry = {
          id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
          time: Date.now(),
          label,
          total: report.total,
          report,
        };
        const next = [entry, ...list].slice(0, 20);
        window.localStorage.setItem(ARCHIVE_KEY, JSON.stringify(next));
        setArchive(next);
      } catch {
        /* 档案不可用（隐私模式等）不影响体检本身 */
      }
    },
    [],
  );

  async function run() {
    if (phase === "loading") return;
    const rawUrl = url.trim();
    const pasted = htmlText.trim().slice(0, MAX_PASTE);
    setError("");
    setNotice("");

    if (!rawUrl && !pasted) {
      // 未就绪按下也要回答（验收样例 no-input）：报错、指向网址输入框，
      // 而不是无声返回。
      setError(t.geoErrEmpty);
      setPhase("error");
      urlRef.current?.focus();
      return;
    }

    if (rawUrl) {
      if (URL_LIKE.test(rawUrl)) {
        trackTaskStart(false, {source:"geo_workbench"});
        setPhase("loading");
        try {
          const res = await fetch(`/api/geo-fetch?url=${encodeURIComponent(rawUrl)}`);
          const data: unknown = await res.json();
          const d = data as {
            ok?: boolean;
            url?: string;
            finalUrl?: string;
            status?: number;
            contentType?: string;
            html?: string;
            robots?: { status: number; text: string } | null;
            llms?: { status: number; text: string } | null;
            detail?: string;
          };
          if (!d || !d.ok) {
            const detail = d && d.detail ? String(d.detail) : t.netError;
            setError(fmt(t.geoErrFetch, { detail }));
            setPhase("error");
            return;
          }
          const nonHtml =
            typeof d.contentType === "string" &&
            d.contentType !== "" &&
            !/html|xml|text|json|markdown/i.test(d.contentType);
          const report = auditPage(
            {
              html: String(d.html || ""),
              targetUrl: String(d.url || rawUrl),
              finalUrl: d.finalUrl ? String(d.finalUrl) : undefined,
              httpStatus: typeof d.status === "number" ? d.status : undefined,
              contentType: d.contentType ? String(d.contentType) : undefined,
              robots: d.robots ?? null,
              llms: d.llms ?? null,
            },
            t,
          );
          const label = report.finalUrl || String(d.url || rawUrl);
          finish(report, label, nonHtml ? fmt(t.geoNonHtml, { type: String(d.contentType) }) : "");
        } catch (err) {
          const detail = (err as Error)?.name === "AbortError" ? t.cancelled : t.netError;
          setError(fmt(t.geoErrFetch, { detail }));
          setPhase("error");
        }
        return;
      }
      if (rawUrl.length > 200 || rawUrl.includes("\n")) {
        // 网址栏里粘的是整段正文：按文本体检（同一套可引用性检查）
        trackTaskStart(false, {source:"geo_workbench"});
        const report = auditPage({ text: rawUrl }, t);
        finish(report, t.geoTextTarget, t.geoTextMode);
        return;
      }
      setError(t.geoErrShortUrl);
      setPhase("error");
      return;
    }

    if (pasted) {
      trackTaskStart(false, {source:"geo_workbench"});
      const report = auditPage({ html: pasted }, t);
      finish(report, report.title || t.geoReportLabel, "");
    }
  }

  function viewArchived(entry: ArchiveEntry) {
    setShown({ report: entry.report, label: entry.label, archivedAt: entry.time });
    setNotice("");
    setError("");
    setPhase("success");
  }

  function backToCurrent() {
    if (current) {
      setShown(current);
      setNotice("");
    }
  }

  function deleteEntry(id: string) {
    try {
      const next = loadArchive().filter((e) => e.id !== id);
      window.localStorage.setItem(ARCHIVE_KEY, JSON.stringify(next));
      setArchive(next);
    } catch {
      /* 忽略 */
    }
  }

  function download(kind: "md" | "json") {
    if (!shown) return;
    const stamp = new Date(shown.report.fetchedAt).toISOString().slice(0, 10);
    const content =
      kind === "md" ? reportToMarkdown(shown.report, t, shown.label) : reportToJson(shown.report);
    const blob = new Blob([content], {
      type: kind === "md" ? "text/markdown" : "application/json",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `geo-audit-${stamp}.${kind}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    trackExport(kind);
  }

  async function copySummary() {
    if (!shown) return;
    try {
      await navigator.clipboard.writeText(reportSummary(shown.report, t, shown.label));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* 忽略 */
    }
  }

  const report = shown?.report ?? null;
  const fixItems: { group: GeoGroup; item: GeoCheck }[] = report
    ? report.groups
        .flatMap((group) =>
          group.items
            .filter((item) => item.status === "fail" || item.status === "warn")
            .map((item) => ({ group, item })),
        )
        .sort((a, b) => (a.item.status === "fail" ? 0 : 1) - (b.item.status === "fail" ? 0 : 1))
    : [];

  return (
    <form
      noValidate
      data-tool="geo-audit"
      data-capability="geo-audit"
      data-operation="geo-audit"
      data-state={phase}
      className="tool-card"
      onSubmit={(e) => {
        e.preventDefault();
        void run();
      }}
    >
      <div className="geo-grid">
        <div className="geo-inputs">
          <label className="field">
            <span>{t.geoFUrl}</span>
            <input
              ref={urlRef}
              id="geo-url"
              data-tool-input="target-url"
              type="text"
              inputMode="url"
              placeholder={t.geoPhUrl}
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
          </label>
          <label className="field">
            <span>{t.geoFHtml}</span>
            <textarea
              id="geo-html"
              data-tool-input="page-html"
              rows={9}
              placeholder={t.geoPhHtml}
              value={htmlText}
              onChange={(e) => setHtmlText(e.target.value)}
            />
          </label>
          {htmlText.trim() === SAMPLE_PAGE_HTML && (
            <>
              <p className="geo-note">{t.geoSampleNote}</p>
              <button type="button" className="quiet" onClick={() => setHtmlText("")}>
                {t.geoClearSample}
              </button>
            </>
          )}
          <div className="capability-actions">
            <button
              type="submit"
              className={`btn btn-primary btn-calc${hasInput ? "" : " not-ready"}`}
              data-jtbd-action="audit"
              aria-busy={phase === "loading" ? "true" : undefined}
              onClick={(e) => {
                e.preventDefault();
                // 未就绪（两个输入都空）时按下也照常运行：run() 给出
                // 「请填入页面网址…」的报错并把光标指到网址输入框（验收样例
                // no-input 要按下后出现 error 态），所以按钮不加 aria-disabled，
                // 未就绪感由 not-ready 的降对比样式与按钮文字表达。
                if (phase === "loading") return;
                void run();
              }}
            >
              {hasInput ? t.geoBtnRun : t.geoBtnNotReady}
            </button>
          </div>
          {phase === "loading" && (
            <p className="geo-status-line" role="status">
              <progress aria-label={t.geoWorkingFetch} />
              {url.trim() !== "" && URL_LIKE.test(url.trim()) ? t.geoWorkingFetch : t.geoWorkingCompute}
            </p>
          )}
        </div>

        <div className="geo-out" data-tool-output data-filled={phase === "empty" ? "false" : "true"}>
          {phase === "empty" && (
            <p className="geo-empty-hint">{t.geoEmptyHint}</p>
          )}
          {phase === "loading" && (
            <p className="geo-status-line" role="status">
              <progress aria-label={t.geoWorkingFetch} />
              {url.trim() !== "" && URL_LIKE.test(url.trim()) ? t.geoWorkingFetch : t.geoWorkingCompute}
            </p>
          )}
          {phase === "error" && (
            <p className="geo-error" role="alert">
              {error}
            </p>
          )}
          {phase === "success" && shown && report && (
            <div className="geo-report">
              {shown.archivedAt !== undefined && (
                <p className="geo-archived-banner">
                  {fmt(t.geoArchivedView, { time: new Date(shown.archivedAt).toLocaleString() })}
                  {current && (
                    <>
                      {" · "}
                      <button type="button" className="quiet" onClick={backToCurrent}>
                        {t.geoBackCurrent}
                      </button>
                    </>
                  )}
                </p>
              )}
              {notice && <p className="geo-notice">{notice}</p>}
              <div className="geo-total-head">
                <div className="geo-total">
                  <span className="geo-total-num">{report.total === null ? "—" : report.total}</span>
                  <span className="geo-total-label">/100 · {t.geoTotal}</span>
                </div>
                <div className="geo-total-side">
                  <p className="geo-target">{shown.label}</p>
                  {report.nonMeasurable.length > 0 && (
                    <p className="geo-note">{fmt(t.geoTotalOnly, { groups: report.nonMeasurable.join(t.listSep) + " " })}</p>
                  )}
                </div>
              </div>

              {!zh && <HelpButton source="geo_report" label="Get help fixing this page"
                website={report.finalUrl} issues={fixItems.map(({ item }) => item.label)} />}
              <div className="geo-firstfixes">
                <h3>{t.geoFirstFixes}</h3>
                {fixItems.length === 0 ? (
                  <p className="geo-note">{t.geoNoFixes}</p>
                ) : (
                  <ul className="geo-items">
                    {fixItems.map(({ group, item }) => (
                      <FixRow key={`${group.id}-${item.id}`} t={t} item={item} groupLabel={group.label} />
                    ))}
                  </ul>
                )}
              </div>

              {report.groups.map((group) => (
                <GroupBlock key={group.id} t={t} group={group} />
              ))}

              <div className="geo-report-actions">
                <button type="button" className="btn btn-secondary" onClick={() => download("md")}>
                  {t.geoExportMd}
                </button>
                <div className="geo-report-quiet">
                  <button type="button" className="quiet" onClick={() => download("json")}>
                    {t.geoExportJson}
                  </button>
                  <button type="button" className="quiet" onClick={() => void copySummary()}>
                    {copied ? t.geoCopied : t.geoCopySummary}
                  </button>
                  <button type="button" className="quiet" onClick={() => void run()}>
                    {t.geoReAudit}
                  </button>
                </div>
                <p className="geo-note">{t.geoAdvisorLine}</p>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="geo-archive">
        <h3>
          {t.geoArchiveTitle} ({archive.length})
        </h3>
        {archive.length === 0 ? (
          <p className="geo-note">{t.geoArchiveEmpty}</p>
        ) : (
          <ul className="geo-archive-list">
            {archive.map((entry) => (
              <li key={entry.id}>
                <span className="geo-arch-label">{entry.label}</span>
                <span className="geo-arch-meta">
                  {new Date(entry.time).toLocaleString()} · {t.geoTotal} {entry.total === null ? "—" : entry.total}
                </span>
                <span className="geo-arch-actions">
                  <button type="button" className="quiet" onClick={() => viewArchived(entry)}>
                    {t.geoArchiveView}
                  </button>
                  <button type="button" className="quiet" onClick={() => deleteEntry(entry.id)}>
                    {t.geoArchiveDelete}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="geo-privacy">{t.geoPrivacy}</p>
    </form>
  );
}

function FixRow({ t, item, groupLabel }: { t: UiStrings; item: GeoCheck; groupLabel: string }) {
  return (
    <li className={`geo-item geo-${item.status}`}>
      <div className="geo-item-head">
        <span className={`geo-chip geo-chip-${item.status}`}>{statusWord(t, item.status)}</span>
        <strong>{item.label}</strong>
        <span className="geo-item-group">{groupLabel}</span>
      </div>
      <p className="geo-evidence">
        <span>{t.geoEvidenceLabel}</span> {item.evidence}
      </p>
      {item.fix && (
        <p className="geo-fix">
          <span>{t.geoFixLabel}</span> {item.fix}
        </p>
      )}
    </li>
  );
}

function GroupBlock({ t, group }: { t: UiStrings; group: GeoGroup }) {
  return (
    <section className="geo-group" data-status={group.score === null ? "na" : group.score >= 80 ? "good" : group.score >= 50 ? "mid" : "low"}>
      <div className="geo-group-head">
        <h3>{group.label}</h3>
        {group.score !== null && (
          <div className="geo-bar" aria-hidden="true">
            <span style={{ width: `${Math.max(0, Math.min(100, group.score))}%` }} />
          </div>
        )}
        <span className="geo-score">{group.score === null ? "—" : group.score}</span>
      </div>
      <ul className="geo-items">
        {group.items.map((item) => (
          <li key={item.id} className={`geo-item geo-${item.status}`}>
            <div className="geo-item-head">
              <span className={`geo-chip geo-chip-${item.status}`}>{statusWord(t, item.status as CheckStatus)}</span>
              <strong>{item.label}</strong>
            </div>
            <p className="geo-evidence">
              <span>{t.geoEvidenceLabel}</span> {item.evidence}
            </p>
            {item.fix && (
              <p className="geo-fix">
                <span>{t.geoFixLabel}</span> {item.fix}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
