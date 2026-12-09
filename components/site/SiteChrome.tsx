"use client";

// The site's own header and footer. Every word comes from lib/ui-strings.ts so
// the chrome and the pages say the same thing in the same voice.
//
// While the site sells nothing (publicSalesAllowed === false) the header
// carries no sign-in and no checkout: free use needs no account.

import { usePathname } from "next/navigation";
import type { SiteConfig } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";
import { Freshness } from "./Freshness";

function normalize(path: string): string {
  if (!path) return "/";
  const clean = path.split("#")[0].split("?")[0];
  if (clean === "" || clean === "/") return "/";
  return clean.endsWith("/") ? clean : `${clean}/`;
}

/** "2026-11-30" → "2026 年 11 月 30 日"; anything else passes through. */
function formatDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return `${m[1]} 年 ${Number(m[2])} 月 ${Number(m[3])} 日`;
}

export function SiteHeader({
  config,
  currentPath,
}: {
  config: SiteConfig;
  currentPath?: string;
}) {
  const u = uiStringsFor(config.language ?? "zh-CN");
  const livePath = usePathname();
  const pathname = normalize(currentPath ?? livePath ?? "/");
  const nav = config.nav;
  const brand = config.brandName;

  // The skip link sits before the header, outside it: inside, its hidden box put
  // the header's text 120px left of every other block's content edge.
  return (
    <>
      <a className="bd-skip" href="#main">
        {u["chrome.skip"]}
      </a>
      <header className="bd-header">
        <div className="bd-header-inner">
        <a className="bd-brand" href="/" aria-label={u["chrome.home"]}>
          {config.brandLogo ? (
            <img
              className="brand-logo"
              src={config.brandLogo}
              alt=""
              width={28}
              height={28}
            />
          ) : null}
          <span className="bd-brand-name">{brand}</span>
        </a>

        <nav className="bd-nav" aria-label={u["chrome.mainNav"]}>
          {config.nav.map((item) => {
            const current = normalize(item.href) === pathname;
            return (
              <a
                className="bd-nav-link"
                key={item.href}
                href={item.href}
                aria-current={current ? "page" : undefined}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        <div className="bd-header-actions">
          <a className="bd-cta" href="/#cost-tool">
            {u["chrome.cta"]}
          </a>

          <details className="bd-menu">
            <summary className="bd-menu-btn">{u["chrome.menuOpen"]}</summary>
            <div className="bd-menu-panel">
              <nav aria-label={u["chrome.mainNav"]}>
                {nav.map((item) => {
                  const current = normalize(item.href) === pathname;
                  return (
                    <a
                      className="bd-menu-link"
                      key={item.href}
                      href={item.href}
                      aria-current={current ? "page" : undefined}
                    >
                      {item.label}
                    </a>
                  );
                })}
              </nav>
              <a className="bd-menu-link bd-menu-cta" href="/#cost-tool">
                {u["chrome.cta"]}
              </a>
            </div>
          </details>
        </div>
        </div>
      </header>
    </>
  );
}

export function SiteFooter({
  config,
  currentPath,
}: {
  config: SiteConfig;
  currentPath?: string;
}) {
  const u = uiStringsFor(config.language ?? "zh-CN");
  const livePath = usePathname();
  const pathname = normalize(currentPath ?? livePath ?? "/");
  const route = config.routes.find(
    (entry) => normalize(entry.path) === pathname,
  ) as { path: string; lastModified?: string } | undefined;
  const lastModified = route?.lastModified;

  return (
    <footer className="bd-footer">
      <div className="bd-container">
        <div className="bd-footer-top">
          <div className="bd-footer-brand">
            <a className="bd-brand" href="/" aria-label={u["chrome.home"]}>
              {config.brandLogo ? (
                <img
                  className="brand-logo"
                  src={config.brandLogo}
                  alt=""
                  width={28}
                  height={28}
                />
              ) : null}
              <span className="bd-brand-name">{config.brandName}</span>
            </a>
            <p className="bd-footer-note">
              {config.footerNote ?? u["chrome.footerNote"]}
            </p>
          </div>

          <nav className="bd-footer-groups" aria-label={u["chrome.footerNav"]}>
            {(config.footerGroups ?? []).map((group) => (
              <div className="bd-footer-col" key={group.title}>
                <h2 className="bd-footer-title">{group.title}</h2>
                <ul className="bd-footer-list">
                  {group.links.map((link) => (
                    <li key={link.href}>
                      <a
                        href={link.href}
                        aria-current={
                          normalize(link.href) === pathname ? "page" : undefined
                        }
                      >
                        {link.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className="bd-footer-small">
          {lastModified ? (
            <p className="bd-footer-small-note">
              {u["chrome.updated"]}{" "}
              <time dateTime={lastModified}>{formatDate(lastModified)}</time>
            </p>
          ) : null}
          <p className="bd-footer-small-note">
            {u["chrome.footerNote"]} ·{" "}
            <a href="https://shipsite.ai" rel="nofollow">
              {u["chrome.builtWith"]}
            </a>
          </p>
        </div>
      </div>
    <Freshness />
      </footer>
  );
}
