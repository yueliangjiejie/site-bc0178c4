"use client";

import { Fragment } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { SiteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";
import { AccountArea } from "@/components/AccountArea";
import "./site-chrome.css";

// 本站的页眉与页脚。每个页面渲染它们；aria-current 跟随当前路径。
// 页眉右侧与手机菜单带账号区（AccountArea）：未登录显示 Sign in（按 /api/auth/config 的
// sign_in_ready 决定可点或「登录即将开放」），登录后显示头像与账户菜单。文案全部走 ui-strings。
const FALLBACK_NAME = "独立站网页开发";

// Chrome 文案的英文开关：route.language === "en" 时（GEO 工作台页），
// 导航、页脚、品牌名取 config 里的 *En 字段，品牌图形换成 "G"。
function chromeName(config: SiteConfig): string {
  if (config.language === "en") return config.brandNameEn ?? config.brandName ?? FALLBACK_NAME;
  return config.brandName ?? FALLBACK_NAME;
}
function labelOf(l: { label?: string; labelEn?: string; title?: string; titleEn?: string }, en: boolean): string {
  if (en) return l.labelEn ?? l.titleEn ?? l.label ?? l.title ?? "";
  return l.label ?? l.title ?? "";
}

function BrandMark({ glyph }: { glyph: string }) {
  return <span className="brand-mark" aria-hidden="true">{glyph}</span>;
}

export function SiteHeader({ config, currentPath }: { config: SiteConfig; currentPath?: string }) {
  const en = config.language === "en";
  const pathname = usePathname() ?? currentPath;
  const name = chromeName(config);
  const links = config.nav ?? [];
  const groups = config.navGroups ?? [];
  const t = uiStringsFor(config.language);
  const withContact = [...links, { label: t.navContact, href: "/contact/" }];
  const accountLabels = {
    signIn: t.accSignIn, comingSoon: t.accComingSoon, signOut: t.accSignOut,
    manage: t.accManage, upgrade: t.accUpgrade, account: t.accLabel,
    plan: (name: string) => name,
  };
  const planNameOf = (id: string) => (t.planNames as Record<string, string>)[id] ?? id;
  const cur = (href: string) => (pathname === href || (href !== "/" && pathname.startsWith(href)) ? "page" : undefined);
  return (
    <header className="site-header">
      <div className="container header-row">
        <Link href="/" className="brand" aria-label={name}>
          {config.brandLogo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={config.brandLogo} alt="" width={26} height={26} />
          ) : (
            <BrandMark glyph={en ? "G" : "账"} />
          )}
          <span>{name}</span>
        </Link>
        <nav className="nav-links" aria-label={t.navAria}>
          {withContact.map((l) => (
            <Link key={l.href} href={l.href} aria-current={cur(l.href)}>
              {labelOf(l, en)}
            </Link>
          ))}
          {groups.map((g) => (
            <details key={g.label} className="nav-group">
              <summary>{labelOf(g, en)}</summary>
              <div className="menu-panel">
                {g.items.map((l) => (
                  <Link key={l.href} href={l.href} aria-current={cur(l.href)}>
                    {labelOf(l, en)}
                  </Link>
                ))}
              </div>
            </details>
          ))}
        </nav>
        <Link href="/#tool" className="btn btn-secondary nav-cta">{t.navBackToTool}</Link>
        <AccountArea labels={accountLabels} planName={planNameOf} />
        <details className="nav-menu">
          <summary aria-label={t.menuOpenAria}>{t.menuOpen}</summary>
          <div className="menu-panel">
            {withContact.map((l) => (
              <Link key={l.href} href={l.href} aria-current={cur(l.href)}>
                {labelOf(l, en)}
              </Link>
            ))}
            {groups.map((g) => (
              <Fragment key={g.label}>
                <span className="menu-group-label">{labelOf(g, en)}</span>
                {g.items.map((l) => (
                  <Link key={l.href} href={l.href} aria-current={cur(l.href)}>
                    {labelOf(l, en)}
                  </Link>
                ))}
              </Fragment>
            ))}
            <AccountArea layout="list" labels={accountLabels} planName={planNameOf} />
            <Link href="/#tool">{t.navBackToTool}</Link>
          </div>
        </details>
      </div>
    </header>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  const en = config.language === "en";
  const name = chromeName(config);
  const groups = config.footerGroups ?? [];
  const t = uiStringsFor(config.language);
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div>
          <p className="footer-brand">{name}</p>
          {config.contactEmail ? (
            <p className="footer-contact">
              <a href={`mailto:${config.contactEmail}`}>{config.contactEmail}</a>
            </p>
          ) : null}
          <p className="footer-note footer-note-inline">{t.footerInlineNote}</p>
        </div>
        {groups.map((g) => (
          <div key={g.title}>
            <h3>{labelOf(g, en)}</h3>
            <ul>
              {g.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href}>{labelOf(l, en)}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="container footer-note">
        <p>{en && config.footerNoteEn ? config.footerNoteEn : config.footerNote}</p>
      </div>
    </footer>
  );
}
