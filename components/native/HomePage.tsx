"use client";

import { useState } from "react";
import type { NativeRouteProps } from "./registry";
import { uiStringsFor } from "@/lib/ui-strings";
import { usd, type CostInput, type CostResult } from "@/lib/cost-model";
import BuildCostTool from "./BuildCostTool";
import CloudProposal from "./CloudProposal";
import ResultsProof from "./ResultsProof";
import { Blocks, Faq, Mdx, type SectionShape } from "@/components/site/prose";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import "./site-extra.css";

// 首页（approved comp, 2026-12）：h1 是工具卡上方唯一的一行文案，首屏就是
// 测算器本体；heroText 是工具的引言，放在工具下面。测算结果落到工具卡里，
// 需求书工具接在其后；页面结尾用测算自己的动词回到工具。

export default function HomePage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const [summary, setSummary] = useState<string | null>(null);

  // BuildCostTool 的 onResult 把这次真实输入与结果原样交回来；摘要行只用
  // 这一份数据，不再自己算一遍（口径全站只有一处）。
  function handleResult(input: CostInput, result: CostResult) {
    const biz: Record<string, string> = {
      physical: t.optPhysical,
      custom: t.optCustom,
      electronics: t.optElectronics,
    };
    const mkt: Record<string, string> = {
      single: t.optSingle,
      multi: t.optMulti,
      global: t.optGlobal,
    };
    const lines = [
      `站点范围：${biz[input.bizType] ?? input.bizType}，目标市场：${mkt[input.market] ?? input.market}`,
      `客单价 US$${input.aov}；SKU 数量 ${input.sku}；预计月订单 ${input.orders}；年销售额约 ${usd(result.gmv)}`,
      `SaaS 建站路线：首年 ${usd(result.saasFirst)}，三年 ${usd(result.saasThree)}`,
      `自建路线：首年 ${usd(result.selfFirst)}，三年 ${usd(result.selfThree)}`,
    ];
    setSummary(lines.join("\n"));
  }

  const sections = (content.sections ?? []) as unknown as SectionShape[];
  // 页面节奏（design rhythm）：example 段落是全页唯一的异色带，其余段落同底色。
  const altBands = new Set(["default-example"]);
  return (
    <>
      <a className="skip-link" href="#main">{t.skipToMain}</a>
      <SiteHeader config={config} />
      <main id="main">
        <div className="container home-top">
          <h1 className="home-title">{content.h1}</h1>
          <div className="home-tool" id="tool">
            <BuildCostTool t={t} onResult={handleResult} />
            <CloudProposal strings={t} summary={summary} summaryReady={summary !== null} />
          </div>
          <div className="home-under">
            <p className="lede home-lede"><Mdx text={content.heroText ?? ""} /></p>
            <p className="home-strip">免费测算，无需登录。</p>
            <ResultsProof />
          </div>
        </div>
        <div className="container sections">
          {sections.map((s) => (
            <section
              key={s.id}
              id={s.id}
              className={altBands.has(s.id) ? "page-section page-section-alt" : "page-section"}
            >
              <h2>{s.title}</h2>
              <Blocks section={s} />
            </section>
          ))}
          <section id="faq" className="page-section">
            <h2>常见问题</h2>
            <Faq items={content.faq ?? []} />
          </section>
          {content.ctas?.length ? (
            <div className="home-ctas page-end">
              {content.ctas.map((c) => (
                <a key={c.href} className={c.primary ? "btn btn-primary" : "quiet"} href={c.href}>{c.label}</a>
              ))}
            </div>
          ) : null}
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
