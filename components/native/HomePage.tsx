import type { PageContent, Route, SiteConfig } from "../../lib/content";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { ContentBlocks } from "../site/ContentBlocks";
import { BuildCostTool } from "./BuildCostTool";
import { CardFeeTool } from "./CardFeeTool";
import { CloudProposal } from "./CloudProposal";
import { uiStringsFor } from "../../lib/ui-strings";
import { splitHero } from "../../lib/hero";
import { Faq } from "../site/Faq";
import { ToolClose } from "../site/ToolClose";
import { PageMedia } from "./PageMedia";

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
        <PageMedia route="/" />

        {/* The bill settles the yearly total; the card fee is the part a seller
            checks order by order, so it gets its own calculator here and the
            rate sources on its own page. */}
        <section className="bd-embed" id="fee-tool" aria-label={s["fee.title"]}>
          <div className="bd-container">
            <p className="bd-embed-note">{s["home.feeLinkNote"]}</p>
            <CardFeeTool strings={s} />
            <p className="bd-embed-link">
              <a href="/payment-fees/">{s["home.feeLink"]}</a>
            </p>
          </div>
        </section>

        {/* The Pro deliverable: the same numbers, written up as a brief the
            visitor can hand to a developer or an agency. */}
        <section className="bd-embed bd-embed-alt" id="proposal-tool" aria-label={s["proposal.title"]}>
          <div className="bd-container">
            <p className="bd-embed-note">{s["home.proposalNote"]}</p>
            <CloudProposal strings={s} />
          </div>
        </section>

        <Faq items={faq} title={s["faq.title"]} />
        <ToolClose line={s["home.closeLine"]} action={s["home.closeAction"]} href="#cost-tool" />
      </main>
      <SiteFooter config={config} />
    </>
  );
}
