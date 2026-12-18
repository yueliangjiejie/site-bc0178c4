"use client";

// 筑页 —— 独立站建站工作台（/builder/）。
// 无需登录：一句话或行业示例生成草稿，全部在本机（浏览器）运算，
// 草稿保存在 localStorage，可下载独立运行的 index.html。
// 预览（iframe 沙箱）与导出共用 lib/builder/render.ts 的同一个渲染器。
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { Blocks, Faq, Mdx, type SectionShape } from "../site/prose";
import type { NativeRouteProps } from "./registry";
import {
  DEFAULT_SPEC,
  HERO_ART_LABEL,
  generateFromSentence,
  presetFor,
  type HeroArtId,
  type SiteSpec,
} from "@/lib/builder/spec";
import { renderSite } from "@/lib/builder/render";
import { trackExport } from "@/lib/site-events";
import { uiStringsFor } from "@/lib/ui-strings";
import "./builder.css";
import "./site-extra.css";

const DRAFT_KEY = "zhuye.drafts.v1";
const MAX_DRAFTS = 20;

type Draft = { id: string; name: string; spec: SiteSpec; savedAt: number };

function isDraft(v: unknown): v is Draft {
  if (typeof v !== "object" || v === null) return false;
  const d = v as Record<string, unknown>;
  return typeof d.id === "string" && typeof d.name === "string" && typeof d.spec === "object" && d.spec !== null;
}

const PRESET_BUTTONS: { id: Parameters<typeof presetFor>[0]; label: string }[] = [
  { id: "garden", label: "素野庭院" },
  { id: "trade", label: "外贸询盘" },
  { id: "design", label: "设计工作室" },
  { id: "software", label: "软件产品" },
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

  const html = useMemo(() => renderSite(spec), [spec]);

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
      frame.title = "站点实时预览";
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

  const generate = () => {
    commit(generateFromSentence(sentence));
    setPane("preview");
  };

  const saveDraft = () => {
    const name = draftName.trim() || spec.brand || "未命名草稿";
    const draft: Draft = { id: `${Date.now()}`, name, spec, savedAt: Date.now() };
    persistDrafts([draft, ...drafts].slice(0, MAX_DRAFTS));
    setDraftName("");
  };

  const restoreDraft = (id: string) => {
    const d = drafts.find((x) => x.id === id);
    if (d) commit(d.spec);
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
  const addService = () => commit({ ...spec, services: [...spec.services, { name: "新服务", body: "一句话说明这项服务。" }] });
  const removeService = (i: number) => commit({ ...spec, services: spec.services.filter((_, j) => j !== i) });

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
        <p className="section-body builder-lede"><Mdx text={content.heroText} /></p>
        <div className="builder-toolbar">
          <Link href="/#tool" className="body-link">
            ← 回到成本测算器
          </Link>
        </div>

        <section
          id="tool"
          className="bld-tool"
          data-capability="builder"
          data-operation="builder"
          data-state={pane === "preview" ? (device === "mobile" ? "preview_mobile" : "preview_desktop") : "editing"}
          aria-label="筑页建站工作台"
        >
          <div className="bld-generate">
            <label htmlFor="bld-sentence">一句话描述品牌与需求</label>
            <div className="bld-row">
              <input
                id="bld-sentence"
                type="text"
                value={sentence}
                onChange={(e) => setSentence(e.target.value)}
                placeholder="例如：帮我为山语设计工作室做一个展示作品与联系方式的网站"
              />
              <button type="button" className="btn btn-primary bld-btn" onClick={generate}>
                生成草稿
              </button>
            </div>
            <div className="bld-presets">
              <span className="bld-presets-label">或选行业示例：</span>
              <div className="bld-preset-btns" role="group" aria-label="行业示例">
                {PRESET_BUTTONS.map((p) => (
                  <button key={p.id} type="button" className="bld-chip" onClick={() => { commit(presetFor(p.id)); setPane("preview"); }}>
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="bld-pane-tabs" role="group" aria-label="编辑或预览">
            <button type="button" className={pane === "edit" ? "bld-tab bld-tab-on" : "bld-tab"} onClick={() => setPane("edit")}>
              编辑
            </button>
            <button type="button" className={pane === "preview" ? "bld-tab bld-tab-on" : "bld-tab"} onClick={() => setPane("preview")}>
              预览
            </button>
          </div>

          <div className="bld-workbench">
            <div className={pane === "edit" ? "bld-editor" : "bld-editor bld-pane-off"}>
              <div className="bld-group">
                <h2 className="bld-group-title">品牌</h2>
                <label htmlFor="bld-brand">品牌名</label>
                <input id="bld-brand" type="text" value={spec.brand} onFocus={remember} onChange={(e) => setField("brand", e.target.value)} />
                <label htmlFor="bld-tagline">一句话标题</label>
                <input id="bld-tagline" type="text" value={spec.tagline} onFocus={remember} onChange={(e) => setField("tagline", e.target.value)} />
                <label htmlFor="bld-desc">描述</label>
                <textarea id="bld-desc" rows={3} value={spec.description} onFocus={remember} onChange={(e) => setField("description", e.target.value)} />
              </div>

              <div className="bld-group">
                <h2 className="bld-group-title">服务列表</h2>
                {spec.services.map((s, i) => (
                  <div key={i} className="bld-service">
                    <label htmlFor={`bld-svc-name-${i}`}>服务 {i + 1} 名称</label>
                    <input id={`bld-svc-name-${i}`} type="text" value={s.name} onFocus={remember} onChange={(e) => setService(i, "name", e.target.value)} />
                    <label htmlFor={`bld-svc-body-${i}`}>服务 {i + 1} 说明</label>
                    <textarea id={`bld-svc-body-${i}`} rows={2} value={s.body} onFocus={remember} onChange={(e) => setService(i, "body", e.target.value)} />
                    {spec.services.length > 1 ? (
                      <button type="button" className="bld-mini" onClick={() => removeService(i)}>
                        删除服务 {i + 1}
                      </button>
                    ) : null}
                  </div>
                ))}
                <button type="button" className="bld-mini" onClick={addService}>
                  + 添加服务
                </button>
              </div>

              <div className="bld-group">
                <h2 className="bld-group-title">联系方式</h2>
                <label htmlFor="bld-phone">电话</label>
                <input id="bld-phone" type="text" value={spec.contact.phone} onFocus={remember} onChange={(e) => setContact("phone", e.target.value)} />
                <label htmlFor="bld-email">邮箱</label>
                <input id="bld-email" type="text" value={spec.contact.email} onFocus={remember} onChange={(e) => setContact("email", e.target.value)} />
                <label htmlFor="bld-wechat">微信</label>
                <input id="bld-wechat" type="text" value={spec.contact.wechat} onFocus={remember} onChange={(e) => setContact("wechat", e.target.value)} />
                <label htmlFor="bld-address">地址</label>
                <input id="bld-address" type="text" value={spec.contact.address} onFocus={remember} onChange={(e) => setContact("address", e.target.value)} />
              </div>

              <div className="bld-group">
                <h2 className="bld-group-title">配色与主图</h2>
                <div className="bld-colors">
                  <label htmlFor="bld-c-bg">页面底色</label>
                  <input id="bld-c-bg" type="color" value={spec.colors.background} onChange={(e) => setColor("background", e.target.value)} />
                  <label htmlFor="bld-c-fg">正文颜色</label>
                  <input id="bld-c-fg" type="color" value={spec.colors.text} onChange={(e) => setColor("text", e.target.value)} />
                  <label htmlFor="bld-c-accent">主色</label>
                  <input id="bld-c-accent" type="color" value={spec.colors.accent} onChange={(e) => setColor("accent", e.target.value)} />
                </div>
                <label htmlFor="bld-art">主图风格</label>
                <select id="bld-art" value={spec.heroArt} onChange={(e) => commit({ ...spec, heroArt: e.target.value as HeroArtId })}>
                  {(Object.keys(HERO_ART_LABEL) as HeroArtId[]).map((id) => (
                    <option key={id} value={id}>
                      {HERO_ART_LABEL[id]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className={pane === "preview" ? "bld-stage-pane" : "bld-stage-pane bld-pane-off"}>
              <div className="bld-stage-bar">
                <div className="bld-device" role="group" aria-label="预览设备">
                  <button type="button" className={device === "desktop" ? "bld-tab bld-tab-on" : "bld-tab"} onClick={() => setDevice("desktop")}>
                    桌面
                  </button>
                  <button type="button" className={device === "mobile" ? "bld-tab bld-tab-on" : "bld-tab"} onClick={() => setDevice("mobile")}>
                    手机
                  </button>
                </div>
                <button type="button" className="btn btn-primary bld-btn" onClick={downloadHtml}>
                  下载 index.html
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
            <h2 className="bld-group-title">草稿（只保存在本机）</h2>
            <div className="bld-row">
              <label className="bld-sr" htmlFor="bld-draft-name">
                草稿名称
              </label>
              <input id="bld-draft-name" type="text" placeholder="草稿名称（默认用品牌名）" value={draftName} onChange={(e) => setDraftName(e.target.value)} />
              <button type="button" className="bld-mini" onClick={saveDraft}>
                保存当前草稿
              </button>
              <button type="button" className="bld-mini" onClick={undo} disabled={history.length === 0}>
                撤销
              </button>
              <button type="button" className="bld-mini" onClick={() => commit(presetFor("generic"))}>
                新建空白草稿
              </button>
            </div>
            {drafts.length ? (
              <ul className="bld-draft-list">
                {drafts.map((d) => (
                  <li key={d.id}>
                    <span className="bld-draft-name">{d.name}</span>
                    <span className="bld-draft-time">
                      <time dateTime={new Date(d.savedAt).toISOString()}>
                        {new Date(d.savedAt).toLocaleString("zh-CN", { hour12: false })}
                      </time>
                    </span>
                    <button type="button" className="bld-mini" onClick={() => { restoreDraft(d.id); setPane("preview"); }}>
                      恢复
                    </button>
                    <button type="button" className="bld-mini" onClick={() => deleteDraft(d.id)}>
                      删除
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="bld-draft-empty">还没有保存的草稿。改好后点「保存当前草稿」，下次打开本页还能恢复。</p>
            )}
          </div>
        </section>

        {(content.sections as unknown as SectionShape[]).map((s) => (
          <section key={s.id} id={s.id} className="page-section builder-section">
            <h2>{s.title}</h2>
            <Blocks section={s} />
          </section>
        ))}
        {content.faq?.length ? (
          <section className="page-section builder-section">
            <h2>常见问题</h2>
            <Faq items={content.faq} />
          </section>
        ) : null}
        <section className="page-section builder-section">
          <h2>一句话描述品牌与需求，草稿当场生成</h2>
          <p className="section-body">回到上方的工作台：一句话描述品牌与需求，生成可编辑、可下载的独立站草稿。</p>
          <p><a className="btn btn-primary" href="#tool">现在开始</a></p>
        </section>
      </main>
      <SiteFooter config={config} />
    </div>
  );
}
