import type { PageContent, SiteConfig } from "../../lib/content";
import { SiteFooter, SiteHeader } from "./SiteChrome";
import { ContentBlocks, InlineText } from "./ContentBlocks";
import { Faq } from "./Faq";
import { uiStringsFor } from "../../lib/ui-strings";

type FaqItem = { question: string; answer: string };

// One kind of page: a document a visitor came to check a clause in. It opens
// with what the document covers, lists its own headings so a reader can jump
// straight to the clause, then sets the approved copy in one reading column.
export function LegalDoc({ content, config }: { content: PageContent; config: SiteConfig }) {
  const s = uiStringsFor("zh-CN");
  const faq = (content as PageContent & { faq?: FaqItem[] }).faq ?? [];
  const sections = content.sections ?? [];

  return (
    <>
      <SiteHeader config={config} />
      <main id="main" className="bd-main">
        <article className="bd-doc">
          <section className="bd-hero">
            <div className="bd-container">
              <div className="bd-hero-head bd-hero-head-narrow">
                <h1 className="bd-display">{content.h1}</h1>
                <p className="bd-lede">
                  <InlineText text={content.heroText} />
                </p>
              </div>
            </div>
          </section>

          {sections.length > 1 ? (
            <div className="bd-container">
              <nav className="bd-toc" aria-label={s["section.contents"]}>
                <p className="bd-toc-title">{s["section.contents"]}</p>
                <ol className="bd-toc-list">
                  {sections.map((section) => (
                    <li key={section.id}>{section.title}</li>
                  ))}
                </ol>
              </nav>
            </div>
          ) : null}

          <ContentBlocks sections={sections} />
        </article>
        <Faq items={faq} title={s["faq.title"]} />
      </main>
      <SiteFooter config={config} />
    </>
  );
}
