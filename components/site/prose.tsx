import Link from "next/link";
import type { ReactNode } from "react";
import "../native/site-extra.css";

// 本站唯一的内联文案渲染器（各页共用这一个助手）：[文字](链接) 渲染为链接
// （站内走 Link，外链 nofollow 新开页），**加粗** 渲染为 <strong>；其余原样输出。
export function Mdx({ text }: { text: string }): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\))/g);
  return (
    <>
      {parts.map((p, i) => {
        const bold = p.match(/^\*\*([^*]+)\*\*$/);
        if (bold) return <strong key={i}>{bold[1]}</strong>;
        const m = p.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
        if (!m) return <span key={i}>{p}</span>;
        if (/^https?:\/\//.test(m[2])) {
          return (
            <a key={i} href={m[2]} className="body-link" target="_blank" rel="nofollow noopener">{m[1]}</a>
          );
        }
        return <Link key={i} href={m[2]} className="body-link">{m[1]}</Link>;
      })}
    </>
  );
}

export type TableRow = { cells: string[]; sourceUrl?: string; observedAt?: string };
export type SectionImage = {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  caption?: string;
  credit?: string;
  sourceUrl?: string;
  fit?: "43" | "45" | "11";
  tone?: "muted" | "soft" | "bright95";
};
export type SectionShape = {
  id: string;
  title: string;
  body?: string;
  items?: { title: string; body: string }[];
  steps?: { title: string; body: string }[];
  table?: {
    caption?: string;
    columns: string[];
    rows: TableRow[];
    lastCheckedAt?: string;
  };
  image?: SectionImage;
};

function tableCaptionBase(cap: string): string {
  return cap
    .replace(/[，,]?\s*取数日期\s*\d{4}-\d{2}-\d{2}/g, "")
    .replace(/（\s*）/g, "")
    .replace(/\(\s*\)/g, "")
    .trim();
}

export function Blocks({ section }: { section: SectionShape }): ReactNode {
  const tbl = section.table;
  const cap = tbl ? tableCaptionBase(tbl.caption ?? "") : "";
  const inner = (
    <>
      {section.body ? <p className="section-body"><Mdx text={section.body} /></p> : null}
      {section.items?.length ? (
        <ul className="point-list">
          {section.items.map((it) => (
            <li key={it.title}>
              <h3 className="point-title">{it.title}</h3>
              <p><Mdx text={it.body} /></p>
            </li>
          ))}
        </ul>
      ) : null}
      {section.steps?.length ? (
        <ol className="step-list">
          {section.steps.map((st) => (
            <li key={st.title}>
              <h3 className="point-title">{st.title}</h3>
              <p><Mdx text={st.body} /></p>
            </li>
          ))}
        </ol>
      ) : null}
      {tbl ? (
        <figure className="table-wrap">
          {tbl.lastCheckedAt ? (
            <figcaption className="fnote">
              {cap}
              {cap ? " " : null}
              <time dateTime={tbl.lastCheckedAt}>取数日期 {tbl.lastCheckedAt}</time>
            </figcaption>
          ) : cap ? (
            <figcaption className="fnote">{cap}</figcaption>
          ) : null}
          <table className="ledger">
            <thead>
              <tr>{tbl.columns.map((c, i) => <th key={i} scope="col">{c}</th>)}</tr>
            </thead>
            <tbody>
              {tbl.rows.map((r, i) => (
                <tr key={i}>
                  {r.cells.map((c, j) =>
                    r.sourceUrl && j === r.cells.length - 1 ? (
                      <td key={j}>
                        <a href={r.sourceUrl} className="body-link" rel="noopener">{c}</a>
                      </td>
                    ) : (
                      <td key={j}>{c}</td>
                    )
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </figure>
      ) : null}
    </>
  );
  if (!section.image) return inner;
  const img = section.image;
  return (
    <div className={img.fit === "45" ? "section-grid wide-media" : "section-grid"}>
      <div className="section-grid-text">{inner}</div>
      <figure className={`section-figure${img.tone ? ` tone-${img.tone}` : ""}`}>
        <img src={img.src} alt={img.alt} loading="lazy" decoding="async" />
        {img.caption ? <figcaption>{img.caption}</figcaption> : null}
        {img.credit ? (
          <p className="figure-credit">
            {img.credit}
            {img.sourceUrl ? (
              <> · <a href={img.sourceUrl} target="_blank" rel="noopener noreferrer">来源页</a></>
            ) : null}
          </p>
        ) : null}
      </figure>
    </div>
  );
}

export function Faq({ items }: { items: { question: string; answer: string }[] }): ReactNode {
  return (
    <dl className="faq-list">
      {items.map((f) => (
        <div key={f.question} className="faq-item">
          <dt>{f.question}</dt>
          <dd><Mdx text={f.answer} /></dd>
        </div>
      ))}
    </dl>
  );
}
