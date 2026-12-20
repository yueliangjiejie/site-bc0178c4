"use client";

import { Fragment } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { languageSwitcherLinks, type SiteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";
import "./site-chrome.css";

// 本站的页眉与页脚。每个页面渲染它们；aria-current 跟随当前路径。
// 账号区：登录已接通（/api/auth/config 报 sign_in_ready），桌面顶栏与手机菜单
// 渲染 AccountArea（未登录显示 Sign in with Google，已登录显示昵称与退出）。
// 仍不渲染任何收款控件；免费工具不需登录。文案全部走 ui-strings。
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
  // 英文首页改版：主导航优先两个工作台入口，Cost calculator 从 / 锚到 /#tool；
  // 中文导航保持 site-config 投影不变（zh 走 localeNav，不经过这里）。
  const rawNav = config.nav ?? [];
  const links = en
    ? [
        { labelEn: "Website builder", href: "/builder/" },
        { labelEn: "GEO workbench", href: "/geo-workbench/" },
        ...rawNav.map((l) => (l.href === "/" ? { ...l, href: "/#tool" } : l)),
      ]
    : rawNav;
  const groups = config.navGroups ?? [];
  const t = uiStringsFor(config.language);
  const home = en ? "/" : "/zh/";
  const withContact = [...links, { label: t.navContact, href: home + "contact/" }];
  const cur = (href: string) => (pathname === href || (href !== home && pathname.startsWith(href)) ? "page" : undefined);
  return (
    <header className="site-header">
      <div className="container header-row">
        <Link href={home} className="brand" aria-label={name}>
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
        {/* 英文页眉不再放第二个通往工具的主按钮（导航里已有三个工具入口） */}
        {!en && <Link href={home + "#tool"} className="btn btn-secondary nav-cta">{t.navBackToTool}</Link>}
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
            {!en && <Link href={home + "#tool"}>{t.navBackToTool}</Link>}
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
  const languages = languageSwitcherLinks(usePathname() ?? "/");
  const t = uiStringsFor(config.language);
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div>
          <p className="footer-brand">{name}</p>
          {languages.filter((l) => !l.current).map((l) => (
            <Link key={l.code} href={l.href} lang={l.code} hrefLang={l.code}>{l.label}</Link>
          ))}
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
                  {/* 英文页脚的 Cost calculator 与顶部导航一致锚到 /#tool，其余链接不动 */}
                  <Link href={en && l.href === "/" && l.labelEn === "Cost calculator" ? "/#tool" : l.href}>{labelOf(l, en)}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="container footer-note">
        <p>{en ? config.footerNoteEn ?? config.footerNote : "本站独立运营，与 Shopify、Shoplazza、SHOPLINE、WordPress 等建站平台无隶属关系。测算结果仅供参考，正式报价以服务商为准。"}</p>
      </div>
    </footer>
  );
}
