import type { PageContent, SiteConfig } from "../../lib/content";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { ContentBlocks, InlineText } from "../site/ContentBlocks";
import { Faq } from "../site/Faq";
import { uiStringsFor } from "../../lib/ui-strings";
import { FREE_TIER, INTRO, PRO_TIERS } from "../../lib/pricing";
import { PageMedia } from "./PageMedia";

type FaqItem = { question: string; answer: string };
type Cta = { label: string; href: string; primary?: boolean };

function usd(value: number): string {
  return `US$${value.toFixed(2).replace(/\.00$/, "")}`;
}

/**
 * The buyer's page: what free gives, what Pro costs today, and what Pro adds.
 * The billing switch is two radios and CSS, so both price sets are in the HTML
 * and the switch works before (and without) JavaScript. It opens on the
 * contract's default view (monthly).
 */
export function PricingPage({ content, config }: { content: PageContent; config: SiteConfig }) {
  const s = uiStringsFor("zh-CN");
  const faq = ((content as PageContent & { faq?: FaqItem[] }).faq ?? []) as FaqItem[];
  const ctas = ((content as PageContent & { ctas?: Cta[] }).ctas ?? []) as Cta[];
  const primary = ctas.find((cta) => cta.primary) ?? ctas[0];
  // Sales are paused in the release contract (publicSalesAllowed false), so the
  // paid card carries no checkout link: it links to the contact page instead.
  const faqLead =
    (content.sections as { id?: string; body?: string }[]).find(
      (section) => section.id === "faq",
    )?.body ?? "";
  const pro = PRO_TIERS.monthly;
  const proYearly = PRO_TIERS.annual;

  return (
    <>
      <SiteHeader config={config} />
      <main id="main" className="bd-main">
        <section className="bd-hero">
          <div className="bd-container">
            <div className="bd-hero-head bd-hero-head-narrow">
              <h1 className="bd-display">{content.h1}</h1>
              <p className="bd-lede">
                <InlineText text={content.heroText} />
              </p>
            </div>
            {primary ? (
              <p className="bd-hero-cta">
                <a className="bd-btn bd-btn-primary" href={primary.href}>
                  {primary.label}
                </a>
              </p>
            ) : null}
          </div>
        </section>

        <section className="bd-plans-section" id="plans" aria-labelledby="plans-title">
          <div className="bd-container">
            <h2 className="bd-h2" id="plans-title">
              {s["pricing.choose"]}
            </h2>

            <div className="bd-billing" role="group" aria-labelledby="plans-title">
              <input
                className="bd-billing-radio"
                type="radio"
                name="billing"
                id="billing-monthly"
                value="monthly"
                aria-label={s["pricing.monthly"]}
                defaultChecked
              />
              <label className="bd-billing-opt" htmlFor="billing-monthly">
                {s["pricing.monthly"]}
              </label>
              <input
                className="bd-billing-radio"
                type="radio"
                name="billing"
                id="billing-annual"
                value="annual"
                aria-label={s["pricing.annual"]}
              />
              <label className="bd-billing-opt" htmlFor="billing-annual">
                {s["pricing.annual"]}
              </label>
            </div>

            <div className="bd-plans">
              <article className="bd-plan">
                <h3 className="bd-plan-name">{FREE_TIER.name}</h3>
                <p className="bd-plan-price">
                  <span className="bd-plan-figure">US$0</span>
                </p>
                <p className="bd-plan-note">{s["pricing.freeNote"]}</p>
                <p className="bd-plan-cta">
                  <a className="bd-btn bd-btn-quiet" href="/">
                    {s["pricing.startFree"]}
                  </a>
                </p>
              </article>

              <article className="bd-plan bd-plan-featured" data-billing="monthly">
                <h3 className="bd-plan-name">
                  {pro.name}
                  <span className="bd-plan-flag">{s["pricing.popular"]}</span>
                </h3>
                <p className="bd-plan-price">
                  <span className="bd-plan-figure">{usd(pro.today)}</span>
                  <span className="bd-plan-period">{s["pricing.firstMonth"]}</span>
                </p>
                <p className="bd-plan-terms">
                  <span className="bd-plan-strike">{usd(pro.regular)}</span>
                  <span>
                    {s["pricing.then"]} {usd(pro.regular)}
                    {s["pricing.perMonth"]}
                  </span>
                </p>
                <p className="bd-plan-cta">
                  <a className="bd-btn bd-btn-quiet" href="/contact/">
                    {s["pricing.notOpen"]}
                  </a>
                </p>
              </article>

              <article className="bd-plan bd-plan-featured" data-billing="annual">
                <h3 className="bd-plan-name">{proYearly.name}</h3>
                <p className="bd-plan-price">
                  <span className="bd-plan-figure">{usd(proYearly.monthlyEquivalent ?? 0)}</span>
                  <span className="bd-plan-period">{s["pricing.perMonthVat"]}</span>
                </p>
                <p className="bd-plan-terms">
                  <span className="bd-plan-save">
                    {s["pricing.save"]} {proYearly.savePercent}%
                  </span>
                  <span>
                    {s["pricing.billedYearly"]} {usd(proYearly.yearlyTotal ?? 0)}
                  </span>
                </p>
                <p className="bd-plan-cta">
                  <a className="bd-btn bd-btn-quiet" href="/contact/">
                    {s["pricing.notOpen"]}
                  </a>
                </p>
              </article>
            </div>
            <p className="bd-plan-fineprint bd-plans-note">{s["pricing.notOpenNote"]}</p>

            <div className="bd-plans-includes">
              <div className="bd-includes-col">
                <p className="bd-includes-title">{FREE_TIER.name}</p>
                <ul className="bd-plan-list">
                  {FREE_TIER.includes.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
              <div className="bd-includes-col">
                <p className="bd-includes-title">
                  {pro.name}
                  {s["pricing.includesSame"]}
                </p>
                <ul className="bd-plan-list">
                  {pro.includes.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>

            <p className="bd-plans-note">
              {INTRO.note}
              {s["pricing.introNote"]}
            </p>
          </div>
        </section>

        <ContentBlocks
          sections={content.sections.filter((section) => {
            const id = (section as { id?: string }).id;
            return id !== "plans" && id !== "faq";
          })}
        />
        <PageMedia route="/pricing/" />
        <Faq
          items={faq}
          title={s["faq.title"]}
          id="faq"
          lead={faqLead ? <InlineText text={faqLead} /> : undefined}
        />
      </main>
      <SiteFooter config={config} />
    </>
  );
}
