"use client";

import { useState } from "react";
import type { NativeRouteProps } from "./registry";
import { uiStringsFor } from "@/lib/ui-strings";
import { computeCost, usd, OBSERVED_AT } from "@/lib/cost-model";
import BuildCostTool from "./BuildCostTool";
import CloudProposal, { type CloudCalc } from "./CloudProposal";
import { Blocks, Faq, type SectionShape } from "@/components/site/prose";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import "./site-extra.css";

// 首页（批准稿首屏）：标题一行在最上，工具卡居中作首屏主角，
// 导语与入口链接按冻结稿排在工具下方；测算结果落到 #result，云端需求书接在其后。
export default function HomePage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const dateModified = (content as { dateModified?: string }).dateModified;
  const [calc, setCalc] = useState<CloudCalc | null>(null);

  type ResultInput = { bizType: string; market: string; aov: string; sku: string; orders: string };
  function handleResult(input: ResultInput) {
    const aov = Number(input.aov) || 0;
    const sku = Number(input.sku) || 0;
    const orders = Number(input.orders) || 0;
    const bizType = (["b2c", "b2b", "subscription"] as const).includes(input.bizType as "b2c")
      ? (input.bizType as "b2c" | "b2b" | "subscription")
      : "b2c";
    const market = (["us-ca", "eu", "sea"] as const).includes(input.market as "us-ca")
      ? (input.market as "us-ca" | "eu" | "sea")
      : "us-ca";
    const r = computeCost({ bizType, market, aov, sku, orders });
    const biz: Record<string, string> = { b2c: t.optB2c, b2b: t.optB2b, subscription: t.optSubscription };
    const mkt: Record<string, string> = { "us-ca": t.optUsCa, eu: t.optEu, sea: t.optSea };
    const lines = [
      `Scope: ${biz[bizType] ?? bizType}; target market: ${mkt[market] ?? market}`,
      `Average order US$${aov}; SKUs ${sku}; expected monthly orders ${orders}; approx. annual sales ${usd(r.gmv)}`,
      `Hosted SaaS route: first year ${usd(r.saasFirst)}, three years ${usd(r.saasThree)}`,
      `Self-hosted route: first year ${usd(r.selfFirst)}, three years ${usd(r.selfThree)}`,
      ...r.rows.map((row) => {
        const saas = row.saas == null ? "—" : usd(row.saas);
        const self = row.self == null ? "—" : usd(row.self);
        const src = row.source ? `, source: ${row.source.url}` : "";
        return `${row.label}: SaaS ${saas} / self-hosted ${self}${src}, retrieved ${OBSERVED_AT}`;
      }),
    ];
    setCalc({ biz: biz[bizType] ?? bizType, mkt: mkt[market] ?? market, aov, sku, mo: orders, lines });
  }

  const sections = (content.sections ?? []) as unknown as SectionShape[];
  return (
    <>
      <a className="skip-link" href="#main">{t.skipLink}</a>
      <SiteHeader config={config} />
      <main id="main">
        <div className="container home-top">
          <h1 className="home-title">{content.h1}</h1>
          {dateModified ? (
            <p className="last-updated">{t.lastUpdated}: <time dateTime={dateModified}>{dateModified}</time></p>
          ) : null}
          <div className="home-cta-row">
            <a className="btn btn-primary" href={config.language === "zh" ? "/zh/builder/#tool" : "/builder/#tool"}>{t.homeCtaBuild}</a>
            <a className="btn btn-secondary" href={config.language === "zh" ? "/zh/geo-workbench/" : "/geo-workbench/"}>{t.homeCtaGeo}</a>
          </div>
          <div className="home-tool" id="tool">
            <BuildCostTool t={t} onResult={handleResult} />
            <CloudProposal strings={t} calc={calc} calcReady={calc !== null} />
          </div>
          <p className="hero-intro">{renderCopy(content.heroText)}</p>
          <div className="hero-ctas">
            {content.ctas?.map((c) => (
              <a key={c.href} className="quiet" href={c.href}>{c.label}</a>
            ))}
          </div>
        </div>
        <div className="container sections">
          {sections.map((s) => (
            <section key={s.id} id={s.id} className="page-section">
              <h2>{s.title}</h2>
              <Blocks section={s} />
            </section>
          ))}
          <section id="faq" className="page-section">
            <h2>{t.faqHeading}</h2>
            <Faq items={content.faq ?? []} />
          </section>
          <section id="closing" className="page-section closing-cta">
            <p>{t.homeClosing}</p>
            <a className="quiet" href="#tool">{t.homeClosingCta}</a>
          </section>
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}


function renderCopy(value: string) {
  const text = String(value ?? "");
  const chunks = text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\))/g);
  return chunks.map((chunk, index) => {
    const bold = /^\*\*([^*]+)\*\*$/.exec(chunk);
    if (bold) return <strong key={index}>{bold[1]}</strong>;
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(chunk);
    if (!link) return chunk;
    const label = link[1];
    const href = link[2];
    if (href.startsWith("https://")) {
      return <a key={index} href={href} data-prose-link="" rel="nofollow noopener" target="_blank">{label}</a>;
    }
    return <a key={index} href={href} data-prose-link="">{label}</a>;
  });
}
