// The last band of a tool page: a visitor convinced by the copy below the tool
// starts the tool from where they are, with the tool's own verb.
export function ToolClose({
  line,
  action,
  href,
}: {
  line: string;
  action: string;
  href: string;
}) {
  return (
    <section className="bd-close" aria-labelledby="bd-close-line">
      <div className="bd-container bd-close-inner">
        <h2 className="bd-close-line" id="bd-close-line">
          {line}
        </h2>
        <a className="bd-btn bd-btn-primary bd-close-action" href={href}>
          {action}
        </a>
      </div>
    </section>
  );
}
