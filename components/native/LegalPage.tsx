import type { NativeRouteProps } from "./registry";
import { Blocks, Faq, Mdx, type SectionShape } from "@/components/site/prose";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import "./site-extra.css";

// Legal and explainer pages (privacy / terms / refund / cookies) share this
// skeleton: title and lede first, body sections in copy order, back to the
// tool at the end. Each page keeps its own component file. Fixed strings come
// from ui-strings so the English default and the /zh/ paths each render their
// own wording.
export default function LegalPage({ content, config }: NativeRouteProps) {
  const sections = (content.sections ?? []) as unknown as SectionShape[];
  const t = uiStringsFor(config.language);
  return (
    <>
      <a className="skip-link" href="#main">{t.skipLink}</a>
      <SiteHeader config={config} />
      <main id="main">
        <div className="container doc-top">
          <h1>{content.h1}</h1>
          {content.dateModified ? (
            <p className="last-updated">{t.lastUpdated}: <time dateTime={String(content.dateModified)}>{String(content.dateModified)}</time></p>
          ) : null}
          <p className="lede"><Mdx text={content.heroText} /></p>
          <div className="home-ctas">
            {content.ctas?.map((c) => (
              <a key={c.href} className={c.primary ? "btn btn-primary" : "quiet"} href={c.href}>{c.label}</a>
            ))}
          </div>
        </div>
        <div className="container sections">
          {sections.map((s) => (
            <section key={s.id} id={s.id} className="page-section">
              <h2>{s.title}</h2>
              <Blocks section={s} language={config.language} />
            </section>
          ))}
          {content.faq?.length ? (
            <section id="faq" className="page-section">
              <h2>{t.faqHeading}</h2>
              <Faq items={content.faq} />
            </section>
          ) : null}
          <section className="page-section back-to-tool">
            <p><a className="btn btn-primary" href={config.language === "zh" ? "/zh/" : "/"}>{t.backToCalc}</a></p>
          </section>
        </div>
      </main>
      <SiteFooter config={config} />

    </>
  );
}
