"use client";

// The site's own header and footer. Every word comes from lib/ui-strings.ts so
// the chrome and the tools say the same thing in the same voice.

import { usePathname } from "next/navigation";
import { uiStringsFor } from "../../lib/ui-strings";

type NavItem = { label?: string; title?: string; href?: string; path?: string; url?: string };
type FooterGroup = { title?: string; label?: string; links?: NavItem[]; items?: NavItem[] };
type ChromeConfig = {
  brandName?: string;
  brandLogo?: string | null;
  nav?: NavItem[];
  footerGroups?: FooterGroup[];
  footerNote?: string | null;
};

const hrefOf = (item: NavItem): string => item.href ?? item.path ?? item.url ?? "/";
const labelOf = (item: NavItem): string => item.label ?? item.title ?? "";

function normalize(path: string): string {
  if (!path) return "/";
  const clean = path.split("#")[0].split("?")[0];
  if (clean === "" || clean === "/") return "/";
  return clean.endsWith("/") ? clean : `${clean}/`;
}

function navItems(config?: ChromeConfig | null): NavItem[] {
  return Array.isArray(config?.nav) ? (config?.nav as NavItem[]) : [];
}

function groupLinks(group: FooterGroup): NavItem[] {
  if (Array.isArray(group.links)) return group.links;
  if (Array.isArray(group.items)) return group.items;
  return [];
}

export function SiteHeader({ config }: { config?: ChromeConfig | null }) {
  const u = uiStringsFor();
  const pathname = normalize(usePathname() ?? "/");
  const nav = navItems(config);
  const brand = config?.brandName ?? "独立站网页开发";
  const logo = config?.brandLogo ?? "/brand/logo.svg";

  return (
    <>
      <a className="bd-skip" href="#main">
        {u["chrome.skip"]}
      </a>
      <header className="bd-header">
        <div className="container bd-header-inner">
          <a className="bd-brand" href="/" aria-label={u["chrome.home"]}>
            <img className="bd-brand-mark" src={logo} alt="" width={30} height={30} />
            <span className="bd-brand-name">{brand}</span>
          </a>

          <nav className="bd-nav" aria-label={u["chrome.mainNav"]}>
            {nav.map((item, i) => {
              const href = hrefOf(item);
              const current = normalize(href) === pathname;
              return (
                <a
                  className="bd-nav-link"
                  key={`${href}-${i}`}
                  href={href}
                  aria-current={current ? "page" : undefined}
                >
                  {labelOf(item)}
                </a>
              );
            })}
          </nav>

          <div className="bd-header-actions">
            <a className="bd-signin" href="/api/auth/google/start" data-shipsite-google-login>
              {u["chrome.signIn"]}
            </a>
            <a className="bd-btn bd-btn-primary bd-btn-sm" href="/#cost-tool">
              {u["chrome.cta"]}
            </a>
          </div>

          <details className="bd-menu">
            <summary className="bd-menu-toggle">
              <span className="bd-menu-bars" aria-hidden="true" />
              <span className="bd-menu-text">{u["chrome.menuOpen"]}</span>
            </summary>
            <div className="bd-menu-panel">
              <nav aria-label={u["chrome.mainNav"]}>
                {nav.map((item, i) => {
                  const href = hrefOf(item);
                  const current = normalize(href) === pathname;
                  return (
                    <a
                      className="bd-menu-link"
                      key={`m-${href}-${i}`}
                      href={href}
                      aria-current={current ? "page" : undefined}
                    >
                      {labelOf(item)}
                    </a>
                  );
                })}
              </nav>
              <a className="bd-menu-signin" href="/api/auth/google/start">
                {u["chrome.signIn"]}
              </a>
              <a className="bd-btn bd-btn-primary bd-menu-cta" href="/#cost-tool">
                {u["chrome.cta"]}
              </a>
            </div>
          </details>
        </div>
      </header>
    </>
  );
}

export function SiteFooter({ config }: { config?: ChromeConfig | null }) {
  const u = uiStringsFor();
  const pathname = normalize(usePathname() ?? "/");
  const groups = Array.isArray(config?.footerGroups)
    ? (config?.footerGroups as FooterGroup[])
    : [];
  const brand = config?.brandName ?? "独立站网页开发";
  const logo = config?.brandLogo ?? "/brand/logo.svg";

  return (
    <footer className="bd-footer">
      <div className="container bd-footer-top">
        <div className="bd-footer-brand">
          <a className="bd-brand" href="/">
            <img className="bd-brand-mark" src={logo} alt="" width={30} height={30} />
            <span className="bd-brand-name">{brand}</span>
          </a>
          <p className="bd-footer-note">{config?.footerNote ?? u["chrome.footerNote"]}</p>
        </div>

        <div className="bd-footer-groups">
          {groups.map((group, gi) => (
            <div className="bd-footer-group" key={`${group.title ?? group.label ?? "group"}-${gi}`}>
              <h2 className="bd-footer-title">{group.title ?? group.label ?? ""}</h2>
              <ul className="bd-footer-list">
                {groupLinks(group).map((link, li) => (
                  <li key={`${hrefOf(link)}-${li}`}>
                    <a
                      href={hrefOf(link)}
                      aria-current={normalize(hrefOf(link)) === pathname ? "page" : undefined}
                    >
                      {labelOf(link)}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      <div className="container bd-footer-small">
        <p className="bd-footer-small-note">{u["chrome.footerNote"]}</p>
        <p>
          <a href="https://shipsite.ai" rel="noreferrer noopener" target="_blank">
            {u["chrome.builtWith"]}
          </a>
        </p>
      </div>
    </footer>
  );
}
