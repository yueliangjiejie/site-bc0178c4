import type { NativeRouteProps } from "./registry";
import { uiStringsFor } from "@/lib/ui-strings";
import { Blocks, Faq, Mdx, type SectionShape } from "@/components/site/prose";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import "./site-extra.css";

// 通用文章页（/methodology/、/saas-vs-wordpress/）：hero + 区块 + FAQ，
// 与其它内页同一套容器与节奏；区块内的表格、列表由 prose 的 Blocks 渲染。
export default function ArticlePage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const sections = (content.sections ?? []) as unknown as SectionShape[];
  return (
    <>
      <a className="skip-link" href="#main">{t.skipLink}</a>
      <SiteHeader config={config} />
      <main id="main">
        <div className="container sections">
          <div className="home-hero">
            <h1>{content.h1}</h1>
            <p className="lede"><Mdx text={content.heroText ?? ""} /></p>
            {content.ctas?.length ? (
              <div className="home-ctas">
                {content.ctas.map((c) => (
                  <a key={c.href} className={c.primary ? "btn btn-primary" : "quiet"} href={c.href}>{c.label}</a>
                ))}
              </div>
            ) : null}
          </div>
          {sections.map((s) => (
            <section key={s.id} id={s.id} className="page-section">
              <h2>{s.title}</h2>
              <Blocks section={s} />
            </section>
          ))}
          {content.faq?.length ? (
            <section id="faq" className="page-section">
              <h2>{t.faqTitle}</h2>
              <Faq items={content.faq} />
            </section>
          ) : null}
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
