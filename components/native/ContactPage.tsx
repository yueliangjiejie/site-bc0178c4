import type { PageContent, SiteConfig } from "../../lib/content";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { ContentBlocks } from "../site/ContentBlocks";
import { Faq } from "../site/Faq";
import { uiStringsFor } from "../../lib/ui-strings";
import { ContactForm } from "./ContactForm";

type FaqItem = { question: string; answer: string };
type Page = PageContent & { h1?: string; heroText?: string; faq?: FaqItem[] };

export function ContactPage({
  content,
  config,
}: {
  content: PageContent;
  config: SiteConfig;
}) {
  const s = uiStringsFor("zh-CN");
  const page = content as Page;
  const faq = page.faq ?? [];
  const sections = page.sections ?? [];

  return (
    <>
      <SiteHeader config={config} />
      <main id="main" className="bd-main">
        <section className="bd-hero bd-contact-hero">
          <div className="bd-container bd-contact-grid">
            <div className="bd-hero-head bd-hero-head-narrow">
              <h1 className="bd-display">{page.h1 ?? ""}</h1>
              <p className="bd-lede">{page.heroText ?? ""}</p>
            </div>
            <ContactForm strings={s} />
          </div>
        </section>

        <ContentBlocks sections={sections} />
        <Faq items={faq} title={s["faq.title"]} />
      </main>
      <SiteFooter config={config} />
    </>
  );
}
