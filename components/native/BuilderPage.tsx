"use client";

// Builder — the site-building workbench (/builder/).
// No sign-in: a one-sentence brief or an industry preset drafts a site plan,
// everything runs locally in the browser, drafts are saved in localStorage,
// and the download is a single self-contained index.html.
// Preview (sandboxed iframe) and export share the same renderer, lib/builder/render.ts.
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { Blocks, Faq, Mdx, type SectionShape } from "../site/prose";
import type { NativeRouteProps } from "./registry";
import {
  DEFAULT_MODULES,
  DEFAULT_SPEC,
  HERO_ART_LABEL,
  MODULE_LABEL,
  generateFromSentence,
  presetFor,
  withModules,
  type HeroArtId,
  type SiteModules,
  type SiteSpec,
} from "@/lib/builder/spec";
import { renderSite } from "@/lib/builder/render";
import { trackExport, trackGeneration, trackSampleSaved } from "@/lib/site-events";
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
  { id: "garden", label: "Garden services" },
  { id: "trade", label: "Export & wholesale" },
  { id: "design", label: "Design studio" },
  { id: "software", label: "Software product" },
];

/** Old drafts (saved before module selection existed) keep every module. */
function draftSpec(d: Draft): SiteSpec {
  return withModules(d.spec);
}

export default function BuilderPage({ route, content, config }: NativeRouteProps) {
  const [spec, setSpec] = useState<SiteSpec>(DEFAULT_SPEC);
  const [history, setHistory] = useState<SiteSpec[]>([]);
  const [sentence, setSentence] = useState("");
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [pane, setPane] = useState<"edit" | "preview">("edit");
  // The short flow: brief → Review plan (editable plan with module checkboxes)
  // → Generate draft. `plan` holds the spec under review; null shows the workbench.
  const [plan, setPlan] = useState<SiteSpec | null>(null);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [draftName, setDraftName] = useState("");
  const [draftsLoaded, setDraftsLoaded] = useState(false);

  const html = useMemo(() => renderSite(spec), [spec]);

  /** Preview sandbox: the iframe is created via DOM APIs and renderSite's HTML is injected through srcdoc (same result as export). */
  const stageRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    let frame = frameRef.current;
    if (!frame || !frame.isConnected) {
      frame?.remove();
      frame = document.createElement("iframe");
      frame.title = "Live site preview";
      frame.setAttribute("sandbox", "allow-scripts");
      stage.appendChild(frame);
      frameRef.current = frame;
    }
    frame.srcdoc = html;
  }, [html]);

  useEffect(() => () => frameRef.current?.remove(), []);

  useEffect(() => {
    loadDrafts();
    // Read local drafts on first mount only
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
      // Corrupt local data is treated as no drafts
    }
  };

  const persistDrafts = (next: Draft[]) => {
    setDrafts(next);
    try {
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(next));
      return true;
    } catch {
      // Storage full or disabled: keep this session's draft list in memory
      return false;
    }
  };

  /** Discrete operations (pick a preset, generate, change art/colors, add or remove services) go on the undo stack. */
  const commit = (next: SiteSpec) => {
    setHistory((h) => [...h.slice(-49), spec]);
    setSpec(next);
  };

  /** Text inputs take one undo point when focused, not on every keystroke. */
  const remember = () => setHistory((h) => [...h.slice(-49), spec]);

  const undo = () => {
    if (!history.length) return;
    const prev = history[history.length - 1];
    setHistory(history.slice(0, -1));
    setSpec(prev);
  };

  // —— The short flow ——

  const reviewPlan = (from: SiteSpec) => {
    setPlan({ ...withModules(from) });
  };

  const confirmPlan = () => {
    if (!plan) return;
    commit(withModules(plan));
    setPlan(null);
    setPane("preview");
    // Success point: the draft now exists. A failed run never reaches this line.
    trackGeneration("builder");
  };

  const setPlanField = <K extends keyof SiteSpec>(key: K, value: SiteSpec[K]) =>
    setPlan((p) => (p ? { ...p, [key]: value } : p));
  const toggleModule = (key: keyof SiteModules, on: boolean) =>
    setPlan((p) => (p ? { ...p, modules: { ...p.modules, [key]: on } } : p));

  const saveDraft = () => {
    const name = draftName.trim() || spec.brand || "Untitled draft";
    const draft: Draft = { id: `${Date.now()}`, name, spec, savedAt: Date.now() };
    const saved = persistDrafts([draft, ...drafts].slice(0, MAX_DRAFTS));
    setDraftName("");
    // Success point: the draft is on the device. A failed save never reports success.
    if (saved) trackSampleSaved("builder");
  };

  const restoreDraft = (id: string) => {
    const d = drafts.find((x) => x.id === id);
    if (d) commit(draftSpec(d));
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
  const addService = () =>
    commit({ ...spec, services: [...spec.services, { name: "New service", body: "One sentence describing this service." }] });
  const removeService = (i: number) => commit({ ...spec, services: spec.services.filter((_, j) => j !== i) });

  return (
    <div className="page">
      <a className="skip-link" href="#main">Skip to main content</a>
      <SiteHeader config={config} />
      <main id="main" className="container builder-main">
        <p className="eyebrow">{route.navLabel}</p>
        <h1>{content.h1}</h1>
        {content.dateModified ? (
          <p className="last-updated">
            Last updated: <time dateTime={String(content.dateModified)}>{String(content.dateModified)}</time>
          </p>
        ) : null}
        <p className="section-body builder-lede"><Mdx text={content.heroText} /></p>
        <div className="builder-toolbar">
          <Link href="/#tool" className="body-link">
            ← Back to the cost calculator
          </Link>
        </div>

        <section
          id="tool"
          className="bld-tool"
          data-capability="builder"
          data-operation="builder"
          data-state={plan ? "plan" : pane === "preview" ? (device === "mobile" ? "preview_mobile" : "preview_desktop") : "editing"}
          aria-label="Site builder workbench"
        >
          <div className="bld-generate">
            <label htmlFor="bld-sentence">Describe the brand and what you need in one sentence</label>
            <div className="bld-row">
              <input
                id="bld-sentence"
                type="text"
                value={sentence}
                onChange={(e) => setSentence(e.target.value)}
                placeholder="e.g. Build a website for Acme Design Studio that shows our portfolio and contact details"
              />
              <button type="button" className="btn btn-primary bld-btn" onClick={() => reviewPlan(generateFromSentence(sentence))}>
                Review plan
              </button>
            </div>
            <div className="bld-presets">
              <span className="bld-presets-label">Or pick an industry example:</span>
              <div className="bld-preset-btns" role="group" aria-label="Industry examples">
                {PRESET_BUTTONS.map((p) => (
                  <button key={p.id} type="button" className="bld-chip" onClick={() => reviewPlan(presetFor(p.id))}>
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {plan ? (
            <div className="bld-plan" aria-label="Site plan review">
              <h2 className="bld-group-title">Site plan</h2>
              <p className="bld-plan-note">
                The hero (name, headline, description) is always included. Tick the modules your site needs, then confirm.
              </p>

              <div className="bld-group">
                <h3 className="bld-plan-sub">Hero — fixed</h3>
                <label htmlFor="bld-plan-brand">Brand name</label>
                <input id="bld-plan-brand" type="text" value={plan.brand} onChange={(e) => setPlanField("brand", e.target.value)} />
                <label htmlFor="bld-plan-tagline">Headline</label>
                <input id="bld-plan-tagline" type="text" value={plan.tagline} onChange={(e) => setPlanField("tagline", e.target.value)} />
                <label htmlFor="bld-plan-desc">Description</label>
                <textarea id="bld-plan-desc" rows={2} value={plan.description} onChange={(e) => setPlanField("description", e.target.value)} />
              </div>

              <div className="bld-group" role="group" aria-label="Modules">
                <h3 className="bld-plan-sub">Modules</h3>
                <label className="bld-check">
                  <input
                    type="checkbox"
                    checked={plan.modules.services}
                    onChange={(e) => toggleModule("services", e.target.checked)}
                  />
                  {MODULE_LABEL.services} — {plan.services.length} card{plan.services.length === 1 ? "" : "s"} from your brief
                </label>
                <label className="bld-check">
                  <input
                    type="checkbox"
                    checked={plan.modules.contact}
                    onChange={(e) => toggleModule("contact", e.target.checked)}
                  />
                  {MODULE_LABEL.contact}
                </label>
                <label className="bld-check">
                  <input
                    type="checkbox"
                    checked={plan.modules.inquiry}
                    onChange={(e) => toggleModule("inquiry", e.target.checked)}
                  />
                  {MODULE_LABEL.inquiry}
                </label>
                <label htmlFor="bld-plan-endpoint">Form receiving endpoint (optional URL)</label>
                <input
                  id="bld-plan-endpoint"
                  type="url"
                  placeholder="https://form.example.com/your-endpoint"
                  value={plan.formEndpoint}
                  onChange={(e) => setPlanField("formEndpoint", e.target.value)}
                />
                <ul className="bld-plan-facts">
                  <li>
                    How the form receives submissions: with an endpoint set, the exported form posts to it; without one,
                    the submit button stays disabled and says so — it never pretends a message was sent.
                  </li>
                  <li>
                    Is a backend needed? No. The exported file is one static HTML page that runs on any host; a backend
                    (or a hosted form service) is only needed to receive inquiry submissions.
                  </li>
                  <li>
                    Go-live conditions: self-host the exported index.html on your own host and domain with HTTPS, and
                    set a receiving endpoint before you publish the inquiry form.
                  </li>
                </ul>
              </div>

              <div className="bld-row">
                <button type="button" className="btn btn-primary bld-btn" onClick={confirmPlan}>
                  Generate draft
                </button>
                <button type="button" className="bld-mini" onClick={() => setPlan(null)}>
                  Back to the workbench
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="bld-pane-tabs" role="group" aria-label="Edit or preview">
                <button type="button" className={pane === "edit" ? "bld-tab bld-tab-on" : "bld-tab"} onClick={() => setPane("edit")}>
                  Edit
                </button>
                <button type="button" className={pane === "preview" ? "bld-tab bld-tab-on" : "bld-tab"} onClick={() => setPane("preview")}>
                  Preview
                </button>
                <button type="button" className="bld-mini" onClick={() => reviewPlan(spec)}>
                  Modify selections
                </button>
              </div>

              <div className="bld-workbench">
                <div className={pane === "edit" ? "bld-editor" : "bld-editor bld-pane-off"}>
                  <div className="bld-group">
                    <h2 className="bld-group-title">Brand</h2>
                    <label htmlFor="bld-brand">Brand name</label>
                    <input id="bld-brand" type="text" value={spec.brand} onFocus={remember} onChange={(e) => setField("brand", e.target.value)} />
                    <label htmlFor="bld-tagline">Headline</label>
                    <input id="bld-tagline" type="text" value={spec.tagline} onFocus={remember} onChange={(e) => setField("tagline", e.target.value)} />
                    <label htmlFor="bld-desc">Description</label>
                    <textarea id="bld-desc" rows={3} value={spec.description} onFocus={remember} onChange={(e) => setField("description", e.target.value)} />
                  </div>

                  <div className="bld-group">
                    <h2 className="bld-group-title">Services</h2>
                    {spec.services.map((s, i) => (
                      <div key={i} className="bld-service">
                        <label htmlFor={`bld-svc-name-${i}`}>Service {i + 1} name</label>
                        <input id={`bld-svc-name-${i}`} type="text" value={s.name} onFocus={remember} onChange={(e) => setService(i, "name", e.target.value)} />
                        <label htmlFor={`bld-svc-body-${i}`}>Service {i + 1} description</label>
                        <textarea id={`bld-svc-body-${i}`} rows={2} value={s.body} onFocus={remember} onChange={(e) => setService(i, "body", e.target.value)} />
                        {spec.services.length > 1 ? (
                          <button type="button" className="bld-mini" onClick={() => removeService(i)}>
                            Delete service {i + 1}
                          </button>
                        ) : null}
                      </div>
                    ))}
                    <button type="button" className="bld-mini" onClick={addService}>
                      + Add a service
                    </button>
                  </div>

                  <div className="bld-group">
                    <h2 className="bld-group-title">Contact details</h2>
                    <label htmlFor="bld-phone">Phone</label>
                    <input id="bld-phone" type="text" value={spec.contact.phone} onFocus={remember} onChange={(e) => setContact("phone", e.target.value)} />
                    <label htmlFor="bld-email">Email</label>
                    <input id="bld-email" type="text" value={spec.contact.email} onFocus={remember} onChange={(e) => setContact("email", e.target.value)} />
                    <label htmlFor="bld-wechat">WeChat</label>
                    <input id="bld-wechat" type="text" value={spec.contact.wechat} onFocus={remember} onChange={(e) => setContact("wechat", e.target.value)} />
                    <label htmlFor="bld-address">Address</label>
                    <input id="bld-address" type="text" value={spec.contact.address} onFocus={remember} onChange={(e) => setContact("address", e.target.value)} />
                  </div>

                  <div className="bld-group">
                    <h2 className="bld-group-title">Colors and hero art</h2>
                    <div className="bld-colors">
                      <label htmlFor="bld-c-bg">Page background</label>
                      <input id="bld-c-bg" type="color" value={spec.colors.background} onChange={(e) => setColor("background", e.target.value)} />
                      <label htmlFor="bld-c-fg">Text color</label>
                      <input id="bld-c-fg" type="color" value={spec.colors.text} onChange={(e) => setColor("text", e.target.value)} />
                      <label htmlFor="bld-c-accent">Accent color</label>
                      <input id="bld-c-accent" type="color" value={spec.colors.accent} onChange={(e) => setColor("accent", e.target.value)} />
                    </div>
                    <label htmlFor="bld-art">Hero art style</label>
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
                    <div className="bld-device" role="group" aria-label="Preview device">
                      <button type="button" className={device === "desktop" ? "bld-tab bld-tab-on" : "bld-tab"} onClick={() => setDevice("desktop")}>
                        Desktop
                      </button>
                      <button type="button" className={device === "mobile" ? "bld-tab bld-tab-on" : "bld-tab"} onClick={() => setDevice("mobile")}>
                        Mobile
                      </button>
                    </div>
                    <button type="button" className="btn btn-primary bld-btn" onClick={downloadHtml}>
                      Download index.html
                    </button>
                  </div>
                  <div
                    ref={stageRef}
                    className={device === "mobile" ? "bld-stage bld-stage-mobile" : "bld-stage"}
                    data-tool-output
                  />
                </div>
              </div>
            </>
          )}

          <div className="bld-drafts">
            <h2 className="bld-group-title">Drafts (saved on this device only)</h2>
            <div className="bld-row">
              <label className="bld-sr" htmlFor="bld-draft-name">
                Draft name
              </label>
              <input id="bld-draft-name" type="text" placeholder="Draft name (defaults to the brand name)" value={draftName} onChange={(e) => setDraftName(e.target.value)} />
              <button type="button" className="bld-mini" onClick={saveDraft}>
                Save current draft
              </button>
              <button type="button" className="bld-mini" onClick={undo} disabled={history.length === 0}>
                Undo
              </button>
              <button type="button" className="bld-mini" onClick={() => commit(presetFor("generic"))}>
                New blank draft
              </button>
            </div>
            {drafts.length ? (
              <ul className="bld-draft-list">
                {drafts.map((d) => (
                  <li key={d.id}>
                    <span className="bld-draft-name">{d.name}</span>
                    <span className="bld-draft-time">
                      <time dateTime={new Date(d.savedAt).toISOString()}>
                        {new Date(d.savedAt).toLocaleString("en-US", { hour12: false })}
                      </time>
                    </span>
                    <button type="button" className="bld-mini" onClick={() => { restoreDraft(d.id); setPane("preview"); }}>
                      Restore
                    </button>
                    <button type="button" className="bld-mini" onClick={() => deleteDraft(d.id)}>
                      Delete
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="bld-draft-empty">No saved drafts yet. When your draft looks right, click “Save current draft” and it will still be here next time you open this page.</p>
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
            <h2>FAQ</h2>
            <Faq items={content.faq} />
          </section>
        ) : null}

        <section className="page-section builder-section">
          <h2>Describe your brand in one sentence and get a draft on the spot</h2>
          <p className="section-body">Back to the workbench above: describe the brand and what you need in one sentence, review the plan, and generate an editable, downloadable draft site.</p>
          <p><a className="btn btn-primary" href="#tool">Start now</a></p>
        </section>
      </main>
      <SiteFooter config={config} />
    </div>
  );
}
