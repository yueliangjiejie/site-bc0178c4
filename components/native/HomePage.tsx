"use client";

import { useState } from "react";
import type { NativeRouteProps } from "./registry";
import { uiStringsFor } from "@/lib/ui-strings";
import { computeCost, usd } from "@/lib/cost-model";
import BuildCostTool from "./BuildCostTool";
import CloudProposal from "./CloudProposal";
import { Mdx, Blocks, Faq, type SectionShape } from "@/components/site/prose";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import "./site-extra.css";

// 首页：对账单首屏 —— 左标题右工具；测算结果落到 #result，云端需求书接在其后。
export default function HomePage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const [summary, setSummary] = useState<string | null>(null);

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
      `站点范围：${biz[input.bizType] ?? input.bizType}，目标市场：${mkt[input.market] ?? input.market}`,
      `客单价 US$${aov}；SKU 数量 ${sku}；预计月订单 ${orders}；年销售额约 ${usd(r.gmv)}`,
      `SaaS 建站路线：首年 ${usd(r.saasFirst)}，三年 ${usd(r.saasThree)}`,
      `自建路线：首年 ${usd(r.selfFirst)}，三年 ${usd(r.selfThree)}`,
    ];
    setSummary(lines.join("\n"));
  }

  const sections = (content.sections ?? []) as unknown as SectionShape[];
  return (
    <>
      <a className="skip-link" href="#main">跳到主内容</a>
      <SiteHeader config={config} />
      <main id="main">
        <div className="container home-top">
          <div className="home-hero">
            <h1>{content.h1}</h1>
            <p className="lede">{renderCopy(content.heroText)}</p>
            <p className="home-meta">测算只在你自己的浏览器里算、不上传；只有点「生成需求书」时，这次测算摘要才会发到本站服务器。</p>
            <div className="home-ctas">
              <a className="btn btn-secondary" href="/builder/">开始建站</a>
              {content.ctas?.map((c) =>
                c.primary ? (
                  <a key={c.href} className="btn btn-primary" href={c.href}>{c.label}</a>
                ) : (
                  <a key={c.href} className="quiet" href={c.href}>{c.label}</a>
                )
              )}
            </div>
          </div>
          <div className="home-tool" id="tool">
            <BuildCostTool t={t} onResult={handleResult} />
            <CloudProposal strings={t} summary={summary} summaryReady={summary !== null} />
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
            <h2>常见问题</h2>
            <Faq items={content.faq ?? []} />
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
