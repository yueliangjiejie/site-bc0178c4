import type { NativeRouteProps } from "./registry";
import { uiStringsFor } from "@/lib/ui-strings";
import { Blocks, Faq, Mdx, type SectionShape } from "@/components/site/prose";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import CardFeeTool from "./CardFeeTool";
import PaymentFeesFunnel from "./PaymentFeesFunnel";
import "./site-extra.css";

// 卡费率与平台抽佣页：计算器在首屏，区块按文案顺序排在下方。
export default function PaymentFeesPage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const sections = (content.sections ?? []) as unknown as SectionShape[];
  return (
    <>
      <a className="skip-link" href="#main">{t.skipLink}</a>
      <SiteHeader config={config} />
      <main id="main">
        <PaymentFeesFunnel />
        <div className="container home-top">
          <div className="home-hero">
            <h1>{content.h1}</h1>
            <p className="lede"><Mdx text={content.heroText} /></p>
            <div className="home-ctas">
              {content.ctas?.map((c) => (
                <a key={c.href} className={c.primary ? "btn btn-primary" : "quiet"} href={c.href}>{c.label}</a>
              ))}
            </div>
          </div>
          <div className="home-tool" id="tool">
            <CardFeeTool t={t} />
          </div>
        </div>
        <div className="container sections">
          {sections.map((s) => (
            <section key={s.id} id={s.id} className="page-section">
              <h2>{s.title}</h2>
              <Blocks section={s} />
            </section>
          ))}
          {content.faq?.length ? (
            <section id="faq" className="page-section">
              <h2>{t.faqHeading}</h2>
              <Faq items={content.faq} />
            </section>
          ) : null}
        </div>
      </main>
      <SiteFooter config={config} />

    </>
  );
}
