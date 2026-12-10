import Link from "next/link";
import type { ReactNode } from "react";
import "../native/site-extra.css";

// 内联文案里的 [文字](链接) 渲染为站内链接；其余文字原样输出。
export function Mdx({ text }: { text: string }): ReactNode {
  const parts = text.split(/(\[[^\]]+\]\([^)]+\))/g);
  return (
    <>
      {parts.map((p, i) => {
        const m = p.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
        return m ? (
          <Link key={i} href={m[2]} className="body-link">{m[1]}</Link>
        ) : (
          <span key={i}>{p}</span>
        );
      })}
    </>
  );
}

export type TableRow = { cells: string[]; sourceUrl?: string; observedAt?: string };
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
};

export function Blocks({ section }: { section: SectionShape }): ReactNode {
  return (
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
      {section.table ? (
        <figure className="table-wrap">
          {section.table.lastCheckedAt ? (
            <figcaption className="fnote">
              {section.table.caption ?? ""}
              {" "}
              <time dateTime={section.table.lastCheckedAt}>取数日期 {section.table.lastCheckedAt}</time>
            </figcaption>
          ) : section.table.caption ? (
            <figcaption className="fnote">{section.table.caption}</figcaption>
          ) : null}
          <table className="ledger">
            <thead>
              <tr>{section.table.columns.map((c, i) => <th key={i} scope="col">{c}</th>)}</tr>
            </thead>
            <tbody>
              {section.table.rows.map((r, i) => (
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
