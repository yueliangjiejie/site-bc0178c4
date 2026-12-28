"use client";

import { useState } from "react";
import type { NativeRouteProps } from "./registry";
import { uiStringsFor } from "@/lib/ui-strings";
import { computeCost, usd, OBSERVED_AT } from "@/lib/cost-model";
import BuildCostTool from "./BuildCostTool";
import CloudProposal, { type CloudCalc } from "./CloudProposal";
import { Blocks, Faq, Mdx, type SectionShape } from "@/components/site/prose";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import {
  HOME_BUILDER_HANDOFF_KEY,
  HOME_GEO_HANDOFF_KEY,
  pageUrlProblem,
  type PageUrlProblem,
} from "@/lib/home-handoff";
import "./site-extra.css";
import Journey from "./Journey";
import { initialPlan, type Plan } from "@/lib/builder/journey";

// 英文首页沿用 #tool 直达测算，详细电商费用表和需求书保留在 #full-cost。
// 中文首页（zh-home.json）没有新字段，走原版式，不受影响。

const BUILDER_PATH = "/builder/#tool";
const GEO_PATH = "/geo-workbench/#tool";

type WorkspaceShape = {
  title: string;
  desc: string;
  label: string;
  placeholder: string;
  action: string;
  hint: string;
  note: string;
  exampleAction?: string;
  example?: string;
  errorEmpty?: string;
  errorFormat?: string;
  errorCredentials?: string;
};

type HowShape = {
  title: string;
  geoIntro?: string;
  steps: { body: string; href: string; label: string }[];
  costLink: { label: string; href: string };
};

type HomeExtras = {
  h1Line1?: string;
  h1Line2?: string;
  workspaces?: { builder: WorkspaceShape; geo: WorkspaceShape };
  howItWorks?: HowShape;
  calcHeading?: string;
  directAnswer?: { title: string; body: string };
  closingText?: string;
  closingCta?: string;
  closingAlt?: string;
};

/** 网页编辑线图标。 */
function BuilderIcon() {
  return (
    <svg className="home-ws-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M13 5h7" />
      <path d="M13 9h7" />
      <path d="M4 4h6v6H4z" />
      <path d="M4 14h16" />
      <path d="M4 18h9" />
    </svg>
  );
}

/** 扫描定位线图标（四角取景框 + 圆点）。 */
function GeoIcon() {
  return (
    <svg className="home-ws-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M3 7V5a2 2 0 0 1 2-2h2" />
      <path d="M17 3h2a2 2 0 0 1 2 2v2" />
      <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
      <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
      <circle cx="12" cy="12" r="3.2" />
    </svg>
  );
}

function BuilderWorkspace({ ws }: { ws: WorkspaceShape }) {
  const [text, setText] = useState("");
  const example = ws.example;
  const start = () => {
    const sentence = text.trim();
    if (sentence) {
      try {
        window.sessionStorage.setItem(HOME_BUILDER_HANDOFF_KEY, sentence);
      } catch {
        // 浏览器禁止存储时仍进入工作台，访客可在工具内手动输入
      }
    }
    // 空点不再静默无反馈：直接打开 /builder/#tool，由访客在工作台内自行手填。
    window.location.assign(BUILDER_PATH);
  };
  return (
    <form
      className="home-ws"
      onSubmit={(e) => {
        e.preventDefault();
        start();
      }}
    >
      <div className="home-ws-head">
        <BuilderIcon />
        <h2>{ws.title}</h2>
      </div>
      <p className="home-ws-desc">{ws.desc}</p>
      <div className="home-ws-labelrow">
        <label className="home-ws-label" htmlFor="home-build-input">{ws.label}</label>
        {ws.exampleAction && example ? (
          <button type="button" className="quiet home-ws-example" onClick={() => setText(example)}>
            {ws.exampleAction}
          </button>
        ) : null}
      </div>
      <textarea
        id="home-build-input"
        className="home-ws-field"
        rows={3}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={ws.placeholder}
      />
      <p className="home-ws-hint">{ws.hint}</p>
      <p className="home-ws-note">{renderCopy(ws.note)}</p>
      <div className="home-ws-bottom">
        <button type="submit" className="btn btn-primary">{ws.action}</button>
      </div>
    </form>
  );
}

function GeoWorkspace({ ws }: { ws: WorkspaceShape }) {
  const [url, setUrl] = useState("");
  const [problem, setProblem] = useState<PageUrlProblem | null>(null);
  const message =
    problem === "empty" ? ws.errorEmpty : problem === "credentials" ? ws.errorCredentials : ws.errorFormat;
  const open = () => {
    const p = pageUrlProblem(url);
    setProblem(p);
    if (p) return;
    try {
      window.sessionStorage.setItem(HOME_GEO_HANDOFF_KEY, url.trim());
    } catch {
      // 同上：禁止存储时仍进入工作台，访客可在工具内手动填写网址
    }
    window.location.assign(GEO_PATH);
  };
  return (
    <form
      className="home-ws"
      onSubmit={(e) => {
        e.preventDefault();
        open();
      }}
    >
      <div className="home-ws-head">
        <GeoIcon />
        <h2>{ws.title}</h2>
      </div>
      <p className="home-ws-desc">{ws.desc}</p>
      <label className="home-ws-label" htmlFor="home-geo-url">{ws.label}</label>
      <input
        id="home-geo-url"
        className="home-ws-field"
        type="text"
        inputMode="url"
        autoComplete="off"
        spellCheck={false}
        placeholder={ws.placeholder}
        value={url}
        onChange={(e) => {
          setUrl(e.target.value);
          if (problem) setProblem(null);
        }}
        aria-invalid={problem ? true : undefined}
        aria-describedby={problem && message ? "home-geo-error" : undefined}
      />
      {problem && message ? (
        <p className="home-ws-error" id="home-geo-error" role="alert">{message}</p>
      ) : null}
      <p className="home-ws-hint">{ws.hint}</p>
      <p className="home-ws-note">{renderCopy(ws.note)}</p>
      <div className="home-ws-bottom">
        <button type="submit" className="btn btn-primary">{ws.action}</button>
      </div>
    </form>
  );
}

export default function HomePage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const c = content as typeof content & HomeExtras;
  const dateModified = (content as { dateModified?: string }).dateModified;
  const [calc, setCalc] = useState<CloudCalc | null>(null);

  const [storePlan, setStorePlan] = useState<Plan>();
  const [transfer, setTransfer] = useState<Plan>();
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
    if (c.workspaces) setStorePlan({ ...initialPlan, biz: bizType, market, aov, sku, orders });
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
  const workspaces = c.workspaces;

  // 中文首页（zh-home.json）：没有改版字段，保持原版式原样。
  if (!workspaces) {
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
              <CloudProposal pricingHref={config.language === "zh" ? "/zh/pricing/" : "/pricing/"} strings={t} calc={calc} calcReady={calc !== null} />
            </div>
            <p className="hero-intro">{renderCopy(content.heroText)}</p>
            <div className="hero-ctas">
              {content.ctas?.map((cta) => (
                <a key={cta.href} className="quiet" href={cta.href}>{cta.label}</a>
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

  return (
    <>
      <a className="skip-link" href="#main">{t.skipLink}</a>
      <main id="main">
        <Journey embedded transfer={transfer} brandLogo={config.brandLogo} />
        <div className="container sections">
          <section id="full-cost" className="page-section home-calc">
            <h2>{c.calcHeading ?? "Cost calculator"}</h2>
            {dateModified ? (
              <p className="last-updated">{t.lastUpdated}: <time dateTime={dateModified}>{dateModified}</time></p>
            ) : null}
            <div className="home-tool">
              <BuildCostTool t={t} onResult={handleResult} />
              {storePlan && <button className="btn btn-primary" onClick={() => setTransfer({...storePlan})}>Use these numbers in my site plan ↑</button>}
              <CloudProposal pricingHref={config.language === "zh" ? "/zh/pricing/" : "/pricing/"} strings={t} calc={calc} calcReady={calc !== null} />
            </div>
          </section>
          <details className="iwDetails">
            <summary>More tools, cost guides & frequently asked questions</summary>
            <div className="home-workspaces">
              <BuilderWorkspace ws={workspaces.builder} />
              <GeoWorkspace ws={workspaces.geo} />
            </div>
          {c.howItWorks ? (
            <section className="page-section home-how">
              <h2>{c.howItWorks.title}</h2>
              {c.howItWorks.geoIntro ? (
                <p className="home-how-geo">{c.howItWorks.geoIntro}</p>
              ) : null}
              <ul className="home-how-list">
                {c.howItWorks.steps.map((s) => (
                  <li key={s.href}>
                    <p>{s.body}</p>
                    <a className="quiet" href={s.href}>{s.label}</a>
                  </li>
                ))}
              </ul>
              <p className="home-how-cost">
                <a className="quiet" href={c.howItWorks.costLink.href}>{c.howItWorks.costLink.label}</a>
              </p>
            </section>
          ) : null}
          {c.directAnswer ? (
            <section id="cost-answer" className="page-section">
              <h2>{c.directAnswer.title}</h2>
              <p className="section-body"><Mdx text={c.directAnswer.body} /></p>
            </section>
          ) : null}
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
          </details>
          <section id="closing" className="page-section closing-cta">
            {c.closingText ? <p>{c.closingText}</p> : <p>{t.homeClosing}</p>}
            <div className="home-cta-row">
              <a className="btn btn-primary" href="#build">{c.closingCta ?? t.homeClosingCta}</a>
              <a className="btn btn-secondary" href="#geo">{c.closingAlt ?? t.homeCtaGeo}</a>
            </div>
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
