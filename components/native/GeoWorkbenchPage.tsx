"use client";

import type { NativeRouteProps } from "./registry";
import { uiStringsFor } from "@/lib/ui-strings";
import GeoAuditTool from "./GeoAuditTool";
import GeoVisibilityPanel from "./GeoVisibilityPanel";
import GeoConsultForm from "./GeoConsultForm";
import { Mdx, Faq, type SectionShape } from "@/components/site/prose";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import "./site-extra.css";

// GEO Audit 工作台页：工作台首屏（一行标题压着体检卡），页内小导航把
// Audit → Improve → Track visibility、Method、Consultation 串起来；说明段落在
// 工具下方；结尾用内容自带的 CTA 回到工具。
function Body({ text }: { text: string }) {
  const parts = String(text ?? "")
    .split(/\n\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  return (
    <>
      {parts.map((p, i) => (
        <p className="section-body" key={i}>
          <Mdx text={p} />
        </p>
      ))}
    </>
  );
}

export default function GeoWorkbenchPage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const sections = (content.sections ?? []) as unknown as SectionShape[];
  const whatIt = sections.find((s) => s.id === "what-it-checks");
  const howTo = sections.find((s) => s.id === "how-to-use");
  const after = sections.find((s) => s.id === "after-audit");
  const visibility = sections.find((s) => s.id === "visibility");
  const geoMethod = sections.find((s) => s.id === "geo-method");
  const consultation = sections.find((s) => s.id === "consultation");

  return (
    <>
      <a className="skip-link" href="#main">{t.skipLink}</a>
      <SiteHeader config={config} />
      <main id="main">
        <div className="container geo-top">
          <h1 className="geo-title">{content.h1}</h1>
          {content.dateModified ? (
            <p className="last-updated">
              Last updated: <time dateTime={String(content.dateModified)}>{String(content.dateModified)}</time>
            </p>
          ) : null}
          <nav className="geo-nav" aria-label="Workbench sections">
            <a href="#tool">Audit</a>
            <a href="#after-audit">Improve</a>
            <a href="#visibility">Track visibility</a>
            <a href="#geo-method">Method</a>
            <a href="#consultation">Consultation</a>
          </nav>
          <div className="geo-workbench" id="tool">
            <GeoAuditTool t={t} />
          </div>
          <p className="lede geo-shortanswer">
            <Mdx text={String(content.heroText ?? "")} />
          </p>

          {whatIt && (
            <section id={whatIt.id} className="page-section">
              <h2>{whatIt.title}</h2>
              <div className="geo-lead-cols">
                <p className="section-body">
                  <Mdx text={String(whatIt.body ?? "")} />
                </p>
                <ul className="geo-cards">
                  {(whatIt.items ?? []).map((it) => (
                    <li key={it.title}>
                      <strong>{it.title}</strong>
                      <p>
                        <Mdx text={it.body} />
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          )}

          {howTo && (
            <section id={howTo.id} className="page-section">
              <h2>{howTo.title}</h2>
              <p className="section-body">
                <Mdx text={String(howTo.body ?? "")} />
              </p>
              <ol className="step-list">
                {(howTo.steps ?? []).map((st) => (
                  <li key={st.title}>
                    <h3 className="point-title">{st.title}</h3>
                    <p>
                      <Mdx text={st.body} />
                    </p>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {after && (
            <section id={after.id} className="page-section">
              <h2>{after.title}</h2>
              <Body text={String(after.body ?? "")} />
              <div className="geo-closing">
                {(content.ctas ?? []).map((c) =>
                  c.primary ? (
                    <a key={c.href} className="btn btn-primary" href={c.href}>
                      {c.label}
                    </a>
                  ) : (
                    <a key={c.href} className="quiet" href={c.href}>
                      {c.label}
                    </a>
                  ),
                )}
              </div>
            </section>
          )}

          {visibility && (
            <section id={visibility.id} className="page-section">
              <h2>{visibility.title}</h2>
              <Body text={String(visibility.body ?? "")} />
              <GeoVisibilityPanel />
            </section>
          )}

          {geoMethod && (
            <section id={geoMethod.id} className="page-section">
              <h2>{geoMethod.title}</h2>
              <p className="section-body">
                <Mdx text={String(geoMethod.body ?? "")} />
              </p>
              <ul className="point-list">
                {(geoMethod.items ?? []).map((it) => (
                  <li key={it.title}>
                    <h3 className="point-title">{it.title}</h3>
                    <p>
                      <Mdx text={it.body} />
                    </p>
                  </li>
                ))}
              </ul>
              <p className="geo-back">
                <a href="#tool">← Back to the workbench</a>
              </p>
            </section>
          )}

          {consultation && (
            <section id={consultation.id} className="page-section">
              <h2>{consultation.title}</h2>
              <Body text={String(consultation.body ?? "")} />
              <GeoConsultForm />
            </section>
          )}

          <section id="faq" className="page-section">
            <h2>{t.faqTitle}</h2>
            <Faq items={content.faq ?? []} />
          </section>
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
