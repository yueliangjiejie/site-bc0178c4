import { Freshness } from "./Freshness";
import type { ReactNode } from "react";

// Approved copy renders from content.<page>.sections in the array's order: the
// owner reorders sections from the Studio and this file follows. Nothing here
// looks a section up by id.

export type Art = { src: string; alt: string; caption?: string };

type Item = { title?: string; body?: string } | string;

const str = (v: unknown): string =>
  typeof v === "string" ? v : typeof v === "number" ? String(v) : "";

// Inline markdown links ([label](/path/)) inside approved body copy become real
// anchors; everything else is printed as it is.
export function InlineText({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  const re = /\[([^\]]+)\]\(([^)]+)\)/g;
  let last = 0;
  let index = 0;
  let match: RegExpExecArray | null = re.exec(text);
  while (match) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    const href = match[2];
    const external = /^https?:/i.test(href);
    parts.push(
      <a
        key={`inline-${index++}`}
        className="bd-link"
        href={href}
        {...(external ? { rel: "noreferrer noopener", target: "_blank" } : {})}
      >
        {match[1]}
      </a>,
    );
    last = match.index + match[0].length;
    match = re.exec(text);
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

export function Paragraphs({ text, className }: { text: string; className?: string }) {
  const blocks = str(text)
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);
  if (!blocks.length) return null;
  return (
    <>
      {blocks.map((block, i) => (
        <p className={className} key={i}>
          <InlineText text={block} />
        </p>
      ))}
    </>
  );
}

type NormalTable = { columns: string[]; rows: string[][] };

function normalizeTable(table: unknown): NormalTable | null {
  if (!table || typeof table !== "object") return null;
  const raw = table as Record<string, unknown>;
  const columns = Array.isArray(raw.columns)
    ? raw.columns.map(str)
    : Array.isArray(raw.head)
      ? raw.head.map(str)
      : Array.isArray(raw.headers)
        ? raw.headers.map(str)
        : [];
  const rowsRaw = Array.isArray(raw.rows) ? raw.rows : [];
  const rows = rowsRaw.map((row): string[] => {
    if (Array.isArray(row)) return row.map(str);
    if (row && typeof row === "object") {
      const cells = (row as Record<string, unknown>).cells;
      if (Array.isArray(cells)) return cells.map(str);
      return columns.map((_, i) => str((row as Record<string, unknown>)[String(i)]));
    }
    return [];
  });
  if (!columns.length || !rows.length) return null;
  return { columns, rows };
}

export function DataTable({
  table,
  lastCheckedAt,
  caption,
}: {
  table: unknown;
  lastCheckedAt?: string | null;
  caption?: string;
}) {
  const data = normalizeTable(table);
  if (!data) return null;
  return (
    <div className="bd-tablewrap">
      <table className="bd-table">
        {caption ? <caption className="bd-table-caption">{caption}</caption> : null}
        <thead>
          <tr>
            {data.columns.map((column, i) => (
              <th key={i} scope="col"><InlineText text={column} /></th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.rows.map((row, ri) => (
            <tr key={ri}>
              {row.map((cell, ci) =>
                ci === 0 ? (
                  <th key={ci} scope="row" data-label={data.columns[ci] ?? ""}><InlineText text={cell} /></th>
                ) : (
                  <td key={ci} data-label={data.columns[ci] ?? ""}><InlineText text={cell} /></td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {lastCheckedAt ? (
        <p className="bd-table-checked">
          {caption ? "" : ""}
          数据核查日期 <time dateTime={lastCheckedAt}>{lastCheckedAt}</time>
        </p>
      ) : null}
    </div>
  );
}

function ItemCards({ items }: { items: Item[] }) {
  return (
    <ul className="bd-cards">
      {items.map((item, i) => {
        const title = typeof item === "string" ? "" : str(item.title);
        const body = typeof item === "string" ? item : str(item.body);
        return (
          <li className="bd-card" key={i}>
            {title ? <h3 className="bd-card-title">{title}</h3> : null}
            {body ? (
              <p className="bd-card-body">
                <InlineText text={body} />
              </p>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

function Steps({ steps }: { steps: Item[] }) {
  return (
    <ol className="bd-steps">
      {steps.map((step, i) => {
        const title = typeof step === "string" ? step : str(step.title);
        const body = typeof step === "string" ? "" : str(step.body);
        return (
          <li className="bd-step" key={i}>
            {body ? (
              <>
                <span className="bd-step-title">{title}</span>
                <span className="bd-step-body">
                  <InlineText text={body} />
                </span>
              </>
            ) : (
              <span className="bd-step-body">
                <InlineText text={title} />
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function Figure({ art }: { art: Art }) {
  return (
    <figure className="bd-figure">
      <img src={art.src} alt={art.alt} width={1200} height={800} loading="lazy" decoding="async" />
      {art.caption ? <figcaption className="bd-figcaption">{art.caption}</figcaption> : null}
    </figure>
  );
}

function SectionBlock({
  section,
  art,
  level = 2,
}: {
  section: Record<string, unknown>;
  art?: Art;
  level?: 2 | 3;
}) {
  const title = str(section.title);
  const body = str(section.body);
  const items = Array.isArray(section.items) ? (section.items as Item[]) : [];
  const steps = Array.isArray(section.steps) ? (section.steps as Item[]) : [];
  const table = section.table;
  const lastCheckedAt = str(section.lastCheckedAt) || null;
  const Heading = level === 2 ? "h2" : "h3";
  const id = str(section.id);

  const text = (
    <div className="bd-section-text">
      <div className="bd-section-head">
        {title ? (
          <Heading className="bd-h2" id={id ? `${id}-title` : undefined}>
            {title}
          </Heading>
        ) : null}
      </div>
      <div className="bd-section-body">
        <Paragraphs text={body} className="bd-prose" />
        {steps.length ? <Steps steps={steps} /> : null}
        {table ? <DataTable table={table} lastCheckedAt={lastCheckedAt} caption={title} /> : null}
        {items.length ? <ItemCards items={items} /> : null}
      </div>
    </div>
  );

  return (
    <div className={art ? "bd-split" : "bd-section"} id={id || undefined}>
      {art ? (
        <>
          {text}
          <Figure art={art} />
        </>
      ) : (
        text
      )}
    </div>
  );
}

// The pages import the block list as ContentBlocks; Sections is the same
// renderer under the name the platform's own renderer uses.
export function ContentBlocks({ sections }: { sections: unknown }) {
  return <Sections sections={sections} />;
}

export function Sections({
  sections,
  art,
}: {
  sections: unknown;
  art?: Record<number, Art>;
}) {
  const list = Array.isArray(sections) ? (sections as Record<string, unknown>[]) : [];
  if (!list.length) return null;
  return (
    <div className="bd-sections">
      <Freshness />
      {list.map((section, i) => (
        <SectionBlock key={str(section.id) || i} section={section} art={art?.[i]} />
      ))}
    </div>
  );
}
