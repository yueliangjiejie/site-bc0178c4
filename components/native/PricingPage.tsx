import type { NativeRouteProps } from "./registry";
import { Blocks, Faq, Mdx, type SectionShape } from "@/components/site/prose";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { OBSERVED_AT } from "@/lib/cost-model";
import { formatMessage, uiStringsFor } from "@/lib/ui-strings";
import { BillingStatus, PlanCheckout } from "./PlanCheckout";
import ResultsProof from "./ResultsProof";
import "./site-extra.css";
import HelpButton from "./HelpButton";

type PlanItem = { title: string; body: string; checkout?: string };

// 把档卡正文末尾的价格句拆出来做大字排版：句子原样渲染，只调字号与划线，
// 不改字、不增删词。中英文正文的价格句都在第一句，其后是说明句；正文没有
// 独立价句时退回标题里的价签（Free US$0）。
function splitPriceSentence(body: string): { lead: string; sentence: string } {
  const sentences = body.split(/(?<=[。])|(?<=\.)\s+/);
  const idx = sentences.findIndex((s) => s.includes("US$"));
  if (idx >= 0 && (idx === sentences.length - 1 || idx === 0)) {
    const rest = idx === 0 ? sentences.slice(1) : sentences.slice(0, idx);
    return { lead: rest.join(" ").trim(), sentence: sentences[idx] };
  }
  return { lead: body, sentence: "" };
}

function PriceLine({ sentence, intro }: { sentence: string; intro: boolean }) {
  const parts = sentence.split(/(US\$[\d.]+(?:\/(?:月|month))?)/).filter((p) => p !== "");
  const amountIdxs: number[] = [];
  parts.forEach((p, i) => {
    if (/^US\$/.test(p)) amountIdxs.push(i);
  });
  return (
    <p className="plan-price-line">
      {parts.map((p, i) => {
        if (!/^US\$/.test(p)) return <span key={i}>{p}</span>;
        const pos = amountIdxs.indexOf(i);
        const last = pos === amountIdxs.length - 1;
        const cls = intro
          ? pos === 0
            ? "price-big"
            : "price-after"
          : last
            ? "price-big"
            : "price-mid";
        return <span key={i} className={cls}>{p}</span>;
      })}
    </p>
  );
}

export default function PricingPage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const sections = (content.sections ?? []) as unknown as SectionShape[];
  const plansSection = sections.find((s) => s.id === "plans");
  const rest = sections.filter((s) => s.id !== "plans");
  return (
    <>
      <a className="skip-link" href="#main">{t.skipLink}</a>
      <SiteHeader config={config} />
      <main id="main">
        {config.language === "en" ? (
          <div className="serviceIntro">
            <div className="container">
              <p className="serviceKicker">PRICING &amp; SERVICES</p>
              <h1>{content.h1}</h1>
              <p>{content.heroText}</p>
              <div className="services">
                <article>
                  <small>SELF-SERVE · FREE</small>
                  <h2>Build it yourself</h2>
                  <p>Estimate costs, create an editable draft and download the HTML. No sign-up needed.</p>
                  <a href="/#build">Build my site →</a>
                </article>
                <article>
                  <small>LAUNCH SUPPORT</small>
                  <h2>Get your site live</h2>
                  <p>Discuss hosting, domain setup and testing your contact button. A draft is enough to start.</p>
                  <HelpButton source="pricing_launch" label="Ask about launching" launch />
                </article>
                <article>
                  <small>GEO REVIEW</small>
                  <h2>Improve an existing site</h2>
                  <p>Choose one page. Get a prioritized plan for AI search, page edits and a follow-up check.</p>
                  <HelpButton source="pricing_geo" label="Request a site review" />
                </article>
              </div>
              <p className="serviceTerms">Expert help is scoped separately. Requesting a review doesn’t start a subscription or a charge.</p>
              <a href="#plans">Compare tool plans ↓</a>
            </div>
          </div>
        ) : <div className="container doc-top">
          <h1>{content.h1}</h1>
          <p className="lede"><Mdx text={content.heroText} /></p>
          {content.ctas?.length ? (
            <div className="home-ctas">
              {content.ctas.map((c) => (
                <a key={c.href} className={c.primary ? "btn btn-primary" : "quiet"} href={c.href}>{c.label}</a>
              ))}
            </div>
          ) : null}
        </div>}
        <div className="container sections">
          {plansSection ? (
            <section id={plansSection.id} className="page-section plans-section">
              {plansSection.title ? <h2>{plansSection.title}</h2> : null}
              {plansSection.body ? <p className="section-body"><Mdx text={plansSection.body} /></p> : null}
              <BillingStatus zh={config.language === "zh"}>
              <ul className="plan-list">
                {(plansSection.items ?? []).map((it) => {
                  const id = (it as PlanItem).checkout;
                  const annual = id?.endsWith("-annual");
                  const { lead, sentence } = splitPriceSentence(it.body);
                  const [name, tag] = it.title.split(" · ");
                  return (
                    <li id={id} key={id ?? it.title} className={`plan-card${annual ? " plan-recommended" : ""}`}>
                      <h3 className="plan-name">{name}</h3>
                      {sentence ? (
                        <PriceLine sentence={sentence} intro={sentence.includes("首月") || sentence.includes("first month")} />
                      ) : (
                        <p className="plan-price-line"><span className="price-big">{(tag ?? "").trim()}</span></p>
                      )}
                      {lead ? <p className="plan-body"><Mdx text={lead} /></p> : null}
                      {id ? (
                        <PlanCheckout id={id} zh={config.language === "zh"} closed={id === "pro" ? t.planNoteComing : ""} />
                      ) : (
                        <a className="btn btn-secondary plan-cta" href={config.language === "zh" ? "/zh/" : "/"}>{t.pricingFreeCta}</a>
                      )}
                    </li>
                  );
                })}
              </ul>
              </BillingStatus>
              <p className="plan-note">{formatMessage(t.pricingLastChecked, { date: OBSERVED_AT })}</p>
              {/* 报价旁的退款与取消说明（转化检查第 6 步「信任」）：措辞与
                  /refund/ 政策一致，完整条款链到政策页。 */}
              <p className="plan-trust">
                {t.pricingRefundLead} <a href={config.language === "zh" ? "/zh/refund/" : "/refund/"}>{t.refundPolicyLink}</a>.
              </p>
              <ResultsProof />
            </section>
          ) : null}
          {rest.map((s) => (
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
