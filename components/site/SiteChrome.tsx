"use client";

import { Fragment } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { SiteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";
import "./site-chrome.css";

// 本站的页眉与页脚。每个页面渲染它们；aria-current 跟随当前路径。
// 本站上线期免费先行，页眉右侧没有账号区。
const FALLBACK_NAME = "独立站网页开发";

function BrandMark() {
  return <span className="brand-mark" aria-hidden="true">账</span>;
}

export function SiteHeader({ config, currentPath }: { config: SiteConfig; currentPath?: string }) {
  const pathname = usePathname() ?? currentPath;
  const name = config.brandName ?? FALLBACK_NAME;
  const links = config.nav ?? [];
  const groups = config.navGroups ?? [];
  const t = uiStringsFor(config.language);
  const withContact = [...links, { label: t.navContact, href: "/contact/" }];
  const cur = (href: string) => (pathname === href || (href !== "/" && pathname.startsWith(href)) ? "page" : undefined);
  return (
    <header className="site-header">
      <div className="container header-row">
        <Link href="/" className="brand" aria-label={name}>
          {config.brandLogo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={config.brandLogo} alt="" width={26} height={26} />
          ) : (
            <BrandMark />
          )}
          <span>{name}</span>
        </Link>
        <nav className="nav-links" aria-label={t.navAria}>
          {withContact.map((l) => (
            <Link key={l.href} href={l.href} aria-current={cur(l.href)}>
              {l.label}
            </Link>
          ))}
          {groups.map((g) => (
            <details key={g.label} className="nav-group">
              <summary>{g.label}</summary>
              <div className="menu-panel">
                {g.items.map((l) => (
                  <Link key={l.href} href={l.href} aria-current={cur(l.href)}>
                    {l.label}
                  </Link>
                ))}
              </div>
            </details>
          ))}
        </nav>
        <Link href="/#tool" className="btn btn-secondary nav-cta">{t.navBackToTool}</Link>
        <details className="nav-menu">
          <summary aria-label={t.menuOpenAria}>{t.menuOpen}</summary>
          <div className="menu-panel">
            {withContact.map((l) => (
              <Link key={l.href} href={l.href} aria-current={cur(l.href)}>
                {l.label}
              </Link>
            ))}
            {groups.map((g) => (
              <Fragment key={g.label}>
                <span className="menu-group-label">{g.label}</span>
                {g.items.map((l) => (
                  <Link key={l.href} href={l.href} aria-current={cur(l.href)}>
                    {l.label}
                  </Link>
                ))}
              </Fragment>
            ))}
            <Link href="/#tool">{t.navBackToTool}</Link>
          </div>
        </details>
      </div>
    </header>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  const name = config.brandName ?? FALLBACK_NAME;
  const groups = config.footerGroups ?? [];
  const t = uiStringsFor(config.language);
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div>
          <p className="footer-brand">{name}</p>
          <p className="footer-note footer-note-inline">{t.footerInlineNote}</p>
        </div>
        {groups.map((g) => (
          <div key={g.title}>
            <h3>{g.title}</h3>
            <ul>
              {g.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href}>{l.label}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="container footer-note">
        <p>{config.footerNote}</p>
      </div>
    </footer>
  );
}
