import type { PageContent, Route, SiteConfig } from "../../lib/content";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { ContentBlocks } from "../site/ContentBlocks";
import { CardFeeTool } from "./CardFeeTool";
import { uiStringsFor } from "../../lib/ui-strings";
import { Faq } from "../site/Faq";

type FaqItem = { question: string; answer: string };

export function PaymentFeesPage({ content, config }: { content: PageContent; config: SiteConfig; route?: Route }) {
  const s = uiStringsFor("zh-CN");
  const faq = (content as PageContent & { faq?: FaqItem[] }).faq ?? [];

  return (
    <>
      <SiteHeader config={config} />
      <main id="main" className="bd-main">
        <section className="bd-hero">
          <div className="bd-container">
            <div className="bd-hero-head bd-hero-head-narrow">
              <h1 className="bd-display">{content.h1}</h1>
              <p className="bd-lede">{content.heroText}</p>
            </div>
            <div id="card-fee-tool" className="bd-tool-slot">
              <CardFeeTool strings={s} />
            </div>
          </div>
        </section>

        <ContentBlocks sections={content.sections} />
        <Faq items={faq} title={s["faq.title"]} />
      </main>
      <SiteFooter config={config} />
    </>
  );
}
