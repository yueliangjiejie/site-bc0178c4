import type { ReactNode } from "react";

export type FaqItem = { question: string; answer: string };

// One question style for the whole site: a plain disclosure row that opens in
// place. Used by the tool pages and the pricing page alike.
export function Faq({ items, title }: { items: FaqItem[]; title: ReactNode }) {
  if (!items.length) return null;
  return (
    <section className="section" aria-labelledby="faq-title">
      <div className="container section-inner">
        <h2 className="section-title" id="faq-title">
          {title}
        </h2>
        <div className="bd-faq">
          {items.map((item) => (
            <details className="bd-faq-item" key={item.question}>
              <summary className="bd-faq-q">{item.question}</summary>
              <p className="bd-faq-a">{item.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
