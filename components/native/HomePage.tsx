import type { PageContent, Route, SiteConfig } from "../../lib/content";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { ContentBlocks } from "../site/ContentBlocks";
import { BuildCostTool } from "./BuildCostTool";
import { uiStringsFor } from "../../lib/ui-strings";
import { splitHero } from "../../lib/hero";
import { Faq } from "../site/Faq";
import { ToolClose } from "../site/ToolClose";

type FaqItem = { question: string; answer: string };

export function HomePage({ content, config }: { content: PageContent; config: SiteConfig; route?: Route }) {
  const s = uiStringsFor("zh-CN");
  const faq = (content as PageContent & { faq?: FaqItem[] }).faq ?? [];
  const { lead, rest } = splitHero(content.heroText);

  return (
    <>
      <SiteHeader config={config} />
      <main id="main" className="bd-main">
        <section className="bd-hero">
          <div className="bd-container">
            <div className="bd-hero-head">
              <h1 className="bd-display">{content.h1}</h1>
              <p className="bd-lede">{lead}</p>
            </div>
            <div id="cost-tool" className="bd-tool-slot">
              <BuildCostTool strings={s} />
            </div>
            {rest ? <p className="bd-tool-aside">{rest}</p> : null}
          </div>
        </section>

        <ContentBlocks sections={content.sections} />
        <Faq items={faq} title={s["faq.title"]} />
        <ToolClose line={s["home.closeLine"]} action={s["home.closeAction"]} href="#cost-tool" />
      </main>
      <SiteFooter config={config} />
    </>
  );
}
