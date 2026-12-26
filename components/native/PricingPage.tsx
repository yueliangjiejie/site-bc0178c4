import type { NativeRouteProps } from "./registry";
import { Blocks, Faq, Mdx, type SectionShape } from "@/components/site/prose";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { OBSERVED_AT } from "@/lib/cost-model";
import { formatMessage, uiStringsFor } from "@/lib/ui-strings";
import ResultsProof from "./ResultsProof";
import "./site-extra.css";
import HelpButton from "./HelpButton";

// 价格页：三张档卡并排（Free / Pro 月付 / Pro 年付），大字价格就是
// 今天实付的价：月付卡大字「首月 US$9」、划线 US$19/月 写「之后」；年付卡
// 大字折合月价 US$15.83，按年 US$190 与省 17% 并列。价格句原样排版，只调
// 字号与划线，不改字。上线初期未接支付（free_first_entry_points）：付费档
// 只作预告，页面上不放任何结账控件；接入支付后再在这里恢复直达结账的按钮。
// 所有可见文案经 uiStringsFor(config.language)：英文路径出英文，/zh/ 出中文。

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
              <ul className="plan-list">
                {(plansSection.items ?? []).map((it) => {
                  // 英文标题 Free / Pro / Pro, billed yearly / Studio /
                  // Studio, billed yearly，中文标题 免费版 / 专业版 / 工作室版：
                  // 免费卡按标题判别，其余都是付费档（Studio 如实显示「支付
                  // 即将开放」，不误挂免费 CTA）。
                  const paid = !/^(Free|免费版)/.test(it.title);
                  // 每句提示整页只出现一次：月付/年付提示只挂在两张 Pro 卡上，
                  // Studio 卡不重复渲染同一段文字。
                  const isPro = /^Pro/.test(it.title) || it.title.includes("专业版");
                  // 两张 Pro 卡同名（月付/年付），英文年付标题带
                  // 「billed yearly」；中文同名卡没有「年付」二字，年付卡的
                  // 正文以「按年一次支付」开头，按正文判别，避免两张卡各自
                  // 渲染同一条「支付即将开放」提示（页面上同一事实只说一次）。
                  const annual =
                    it.title.includes("年付") ||
                    it.title.includes("billed yearly") ||
                    it.body.includes("按年一次支付") ||
                    it.body.includes("paid once a year");
                  const { lead, sentence } = splitPriceSentence(it.body);
                  const [name, tag] = it.title.split(" · ");
                  return (
                    <li key={it.title} className={`plan-card${annual ? " plan-recommended" : ""}`}>
                      <h3 className="plan-name">{name}</h3>
                      {sentence ? (
                        <PriceLine sentence={sentence} intro={sentence.includes("首月") || sentence.includes("first month")} />
                      ) : (
                        <p className="plan-price-line"><span className="price-big">{(tag ?? "").trim()}</span></p>
                      )}
                      {lead ? <p className="plan-body"><Mdx text={lead} /></p> : null}
                      {paid ? (
                        isPro ? (
                          annual ? (
                            <p className="plan-note">{t.planNoteSwitch}</p>
                          ) : (
                            <p className="plan-note">{t.planNoteComing}</p>
                          )
                        ) : null
                      ) : (
                        <a className="btn btn-secondary plan-cta" href={config.language === "zh" ? "/zh/" : "/"}>{t.pricingFreeCta}</a>
                      )}
                    </li>
                  );
                })}
              </ul>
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
