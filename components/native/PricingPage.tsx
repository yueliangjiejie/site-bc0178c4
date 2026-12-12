"use client";

import { useState } from "react";
import type { NativeRouteProps } from "./registry";
import { Blocks, Faq, Mdx, type SectionShape } from "@/components/site/prose";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import ResultsProof from "./ResultsProof";
import "./site-extra.css";

// 价格页（approved comp + 定价合同, 2026-12-12）：三张白卡并排（免费 /
// 专业 / 工作室），专业版以杉绿描边突出；次卡自成一条。每张付费卡同时
// 排出月付与年付两段价格（都常驻页面；切换只把选中周期的段落垫上石板
// 底色，不做显隐——价格的确定性读取不能漏掉年付）。大字价格是买家今天
// 实付的价：专业版月付大字「新客户首月 $5.49（¥39）」、划线原价 ¥79、
// 常规价 $11.05 每月写在其上；年付大字折合月价，旁边按年一次付清的价
// 写小字。价格句原样排版，只调字号与划线，不改字。
// 上线初期未接支付（site-config publicSalesAllowed=false，销售暂停）：
// 页面上不放任何结账控件，各付费档标「即将推出」；接入支付后在这里恢复
// 成 data-shipsite-checkout 直达各档结账。

type PlanItem = { title: string; body: string };

const AMOUNT_SPLIT = /((?:US)?\$[\d,.]+|¥[\d,.]+)/g;

// 正文里的金额按语境分级：跟在「首月」后的做大字，跟在「原价」后的划线；
// 有首月优惠的句子里其余金额是常规价（小字）；没有优惠时第一个金额是
// 大字（今天实付/折合月价），其余（按年一次付清）写小字。
function classify(text: string, amount: string, intro: boolean, firstAmount: boolean): string {
  const idx = text.indexOf(amount);
  const before = text.slice(Math.max(0, idx - 6), idx).trim();
  if (/首月$/.test(before)) return "price-big";
  if (/原价$/.test(before)) return "price-strike";
  if (intro) return "price-after";
  return firstAmount ? "price-big" : "price-after";
}

function Amounted({ text, intro, first }: { text: string; intro: boolean; first: boolean }) {
  const parts = text.split(AMOUNT_SPLIT).filter((p) => p !== "");
  let seen = 0;
  return (
    <>
      {parts.map((p, i) => {
        if (!/^(?:US)?\$|^¥/.test(p)) return <span key={i}>{p}</span>;
        seen += 1;
        const cls = classify(text, p, intro, first && seen === 1);
        return (
          <span key={i} className={cls}>{p}</span>
        );
      })}
    </>
  );
}

function splitPlanBody(body: string): { lead: string; intro: string; rest: string } {
  const sentences = body.split(/(?<=。)/);
  const introIdx = sentences.findIndex((s) => s.includes("首月"));
  if (introIdx > 0) {
    return {
      lead: sentences.slice(0, introIdx).join(""),
      intro: sentences[introIdx],
      rest: sentences.slice(introIdx + 1).join(""),
    };
  }
  return { lead: sentences[0] ?? "", intro: "", rest: sentences.slice(1).join("") };
}

function PriceBody({ body }: { body: string }) {
  const { lead, intro, rest } = splitPlanBody(body);
  return (
    <>
      {lead ? (
        <p className="plan-price-line"><Amounted text={lead} intro={Boolean(intro)} first /></p>
      ) : null}
      {intro ? (
        <p className="plan-price-line plan-intro"><Amounted text={intro} intro first={false} /></p>
      ) : null}
      {rest ? <p className="plan-feat"><Mdx text={rest} /></p> : null}
    </>
  );
}

export default function PricingPage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const [billing, setBilling] = useState<"monthly" | "annual">("monthly");
  const sections = (content.sections ?? []) as unknown as SectionShape[];
  const plansSection = sections.find((s) => s.id === "plans");
  const rest = sections.filter((s) => s.id !== "plans");
  const items = (plansSection?.items ?? []) as PlanItem[];

  const free = items.find((i) => i.title === "免费版");
  const pack = items.find((i) => i.title.includes("次卡"));
  const pairs = new Map<string, { monthly?: PlanItem; annual?: PlanItem }>();
  for (const it of items) {
    const m = /^(.+?)（(月付|年付)）$/.exec(it.title);
    if (!m) continue;
    const entry = pairs.get(m[1]) ?? {};
    if (m[2] === "月付") entry.monthly = it;
    else entry.annual = it;
    pairs.set(m[1], entry);
  }
  const tiers = [...pairs.entries()];

  return (
    <>
      <a className="skip-link" href="#main">{t.skipToMain}</a>
      <SiteHeader config={config} />
      <main id="main">
        <div className="container doc-top">
          <h1>{content.h1}</h1>
        </div>
        <div className="container sections">
          {plansSection ? (
            <section id={plansSection.id} className="page-section plans-section">
              {plansSection.title ? <h2>{plansSection.title}</h2> : null}
              {plansSection.body ? <p className="section-body"><Mdx text={plansSection.body} /></p> : null}

              <div className="bill-toggle" role="group" aria-label={t.billToggleAria}>
                <button
                  type="button"
                  className={billing === "monthly" ? "on" : ""}
                  aria-pressed={billing === "monthly"}
                  onClick={() => setBilling("monthly")}
                >
                  {t.billMonthly}
                </button>
                <button
                  type="button"
                  className={billing === "annual" ? "on" : ""}
                  aria-pressed={billing === "annual"}
                  onClick={() => setBilling("annual")}
                >
                  {t.billAnnual}
                </button>
              </div>

              <div className="plan-cards" data-billing={billing}>
                {free ? (
                  <article className="plan-card">
                    <h3 className="plan-name">{free.title}</h3>
                    <PriceBody body={free.body} />
                    <a className="btn btn-secondary plan-cta" href="/">{t.freePlanCta}</a>
                  </article>
                ) : null}
                {tiers.map(([name, pair], idx) => (
                  <article key={name} className={`plan-card${idx === 0 ? " plan-featured" : ""}`}>
                    <h3 className="plan-name">
                      {name}
                      <span className="soon-pill">{t.comingSoonBadge}</span>
                    </h3>
                    {pair.monthly ? (
                      <div className="billing billing-monthly">
                        <PriceBody body={pair.monthly.body} />
                      </div>
                    ) : null}
                    {pair.annual ? (
                      <div className="billing billing-annual">
                        <PriceBody body={pair.annual.body} />
                      </div>
                    ) : null}
                    <p className="plan-note">{t.comingSoonNote}</p>
                  </article>
                ))}
              </div>

              {pack ? (
                <article className="plan-card pack-card">
                  <h3 className="plan-name">
                    {pack.title}
                    <span className="soon-pill">{t.comingSoonBadge}</span>
                  </h3>
                  <PriceBody body={pack.body} />
                  <p className="plan-note">{t.comingSoonNote}</p>
                </article>
              ) : null}

              {content.heroText ? <p className="lede pricing-lede"><Mdx text={content.heroText} /></p> : null}

              {/* 报价旁的退款与取消说明（转化检查「信任」）：措辞与 /refund/
                  政策一致，完整条款链到政策页。 */}
              <p className="plan-trust">
                {t.refundTrustBefore}
                <a href="/refund/">{t.refundTrustLink}</a>。
              </p>
              <ResultsProof />
            </section>
          ) : null}
          {rest.map((s) => (
            <section
              key={s.id}
              id={s.id}
              className={s.id === "billing" ? "page-section page-section-alt" : "page-section"}
            >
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
