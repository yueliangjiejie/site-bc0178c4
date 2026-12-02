import type { ReactNode } from "react";
import { InlineText } from "./ContentBlocks";

export type FaqItem = { question: string; answer: string };

// One question style for the whole site: a plain disclosure row that opens in
// place. Used by the tool pages and the pricing page alike. Answers carry the
// approved copy's inline links, so they go through the site's copy renderer.
export function Faq({
  items,
  title,
  lead,
  id = "faq",
}: {
  items: FaqItem[];
  title: ReactNode;
  lead?: ReactNode;
  id?: string;
}) {
  if (!items.length) return null;
  return (
    <section className="section" aria-labelledby={`${id}-title`}>
      <div className="container section-inner">
        <h2 className="section-title" id={`${id}-title`}>
          {title}
        </h2>
        {lead ? <p className="bd-faq-lead">{lead}</p> : null}
        <div className="bd-faq">
          {items.map((item) => (
            <details className="bd-faq-item" key={item.question}>
              <summary className="bd-faq-q">{item.question}</summary>
              <p className="bd-faq-a">
                <InlineText text={item.answer} />
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
