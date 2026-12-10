import type { NativeRouteProps } from "./registry";
import { Blocks, Faq, Mdx, type SectionShape } from "@/components/site/prose";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import "./site-extra.css";

// 法务与说明页（privacy / terms / refund / cookies）的共同骨架：
// 标题导语在前，正文按文案顺序渲染，结尾回到工具。每页仍是自己的组件文件。
export default function LegalPage({ content, config }: NativeRouteProps) {
  const sections = (content.sections ?? []) as unknown as SectionShape[];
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
          {sections.map((s) => (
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
          <section className="page-section back-to-tool">
            <p><a className="btn btn-primary" href="/">回到成本测算器</a></p>
          </section>
        </div>
      </main>
      <SiteFooter config={config} />

    </>
  );
}
