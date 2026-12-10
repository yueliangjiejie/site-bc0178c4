import type { NativeRouteProps } from "./registry";
import { Blocks, Faq, Mdx, type SectionShape } from "@/components/site/prose";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import "./site-extra.css";

// 价格页：套餐卡片直达各自结账（月付 pro / 年付 pro-annual），对比表与其余区块按文案渲染。
type PlanItem = { title: string; body: string; checkout?: string };

// 上线初期未接支付（free_first_entry_points）：付费档只作预告，
// 页面上不放任何结账控件；接入支付后再在这里恢复结账按钮。

export default function PricingPage({ content, config }: NativeRouteProps) {
  const sections = (content.sections ?? []) as unknown as SectionShape[];
  const plansSection = sections.find((s) => s.id === "plans");
  const rest = sections.filter((s) => s.id !== "plans");
  return (
    <>
      <a className="skip-link" href="#main">跳到主内容</a>
      <SiteHeader config={config} />
      <main id="main">
        <div className="container doc-top">
          <h1>{content.h1}</h1>
          <p className="lede"><Mdx text={content.heroText} /></p>
          <div className="home-ctas">
            {content.ctas?.map((c) => (
              <a key={c.href} className={c.primary ? "btn btn-primary" : "quiet"} href={c.href}>{c.label}</a>
            ))}
          </div>
        </div>
        <div className="container sections">
          {plansSection ? (
            <section id={plansSection.id} className="page-section">
              <h2>{plansSection.title}</h2>
              {plansSection.body ? <p className="section-body"><Mdx text={plansSection.body} /></p> : null}
              <ul className="plan-list">
                {(plansSection.items ?? []).map((it) => {
                  const paid = it.title.includes("专业版");
                  return (
                    <li key={it.title} className={paid ? "plan-card plan-paid" : "plan-card"}>
                      <h3 className="point-title">{it.title}</h3>
                      <p><Mdx text={it.body} /></p>
                      {paid ? (
                        <p className="plan-note">专业版支付即将开放，届时在此开通。</p>
                      ) : (
                        <a className="quiet plan-cta" href="/">免费开始测算</a>
                      )}
                    </li>
                  );
                })}
              </ul>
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
              <h2>常见问题</h2>
              <Faq items={content.faq} />
            </section>
          ) : null}
        </div>
      </main>
      <SiteFooter config={config} />

    </>
  );
}
