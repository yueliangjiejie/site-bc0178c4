import {artFor, studioCss, type StudioSpec} from "./collection";
import { poster } from "./poster";
// 筑页 —— 站点渲染器（纯函数，预览与导出共用）。
// renderSite(spec) 产出一个完整的、可脱离平台运行的 index.html：
// 内联 CSS（响应式）、内联 JS（手机菜单）、内联 SVG（自绘插图），
// 不引用任何外部资源，访客改完即可下载带走。
import type { HeroArtId, SiteSpec } from "./spec";
import { normalizeModules } from "./spec";

const esc = (s: string) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/** Colors are injected into CSS: accept hex (#rgb/#rrggbb) only, fall back otherwise. */
const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
function safeColor(value: string | undefined, fallback: string): string {
  const v = String(value ?? "").trim();
  return HEX_COLOR.test(v) ? v : fallback;
}

/** RFC 2606/6761 保留域名（example.com、*.example、*.test 等）只是演示占位，不算已接通渠道。 */
export function isDemoEmail(addr: string): boolean {
  const domain = (addr.split("@")[1] ?? "").toLowerCase();
  return (
    domain === "example.com" ||
    domain === "example.org" ||
    domain === "example.net" ||
    domain.endsWith(".example") ||
    domain === "test" ||
    domain.endsWith(".test") ||
    domain === "invalid" ||
    domain.endsWith(".invalid") ||
    domain === "localhost"
  );
}

/** Hrefs go into attributes visitors click: allow https and well-formed mailto only. */
function safeHref(value: string | undefined): string | null {
  const v = String(value ?? "").trim();
  if (!v) return null;
  if (/^https:\/\//i.test(v)) {
    try {
      const u = new URL(v);
      if (u.protocol === "https:") return v;
    } catch {
      return null;
    }
    return null;
  }
  if (/^mailto:/i.test(v)) {
    const rest = v.slice(7);
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rest) ? `mailto:${rest}` : null;
  }
  return null;
}

/** 生成站点的界面语言：默认英文（本站主语言），/zh/ 用中文。 */
export type RenderLang = "en" | "zh";

/** 生成站点自身的可见文案（页眉、导航、按钮、图注），按语言给出。 */
const CHROME: Record<RenderLang, {
  defaultBrand: string; navServices: string; navInquiry: string; navContact: string;
  contactPhone: string; contactEmail: string; contactWeChat: string; contactAddress: string;
  menuOpenAria: string; heroCta: string; servicesHeading: string; contactHeading: string;
  inquiryHeading: string; inquiryName: string; inquiryEmail: string; inquiryMessage: string;
  inquiryButton: string; inquiryNote: string;
  consultButton: string; consultEmailNote: string; consultBookingNote: string; consultNoneNote: string; consultHeading: string; faqHeading: string;
  navFaq: string; navConsult: string; audienceLabel: string; serviceAreaLabel: string;
  artWaves: string; artStudio: string; artCode: string; artMountains: string; htmlLang: string;
}> = {
  en: {
    defaultBrand: "My website",
    navServices: "Services",
    navContact: "Contact",
    contactPhone: "Phone",
    contactEmail: "Email",
    contactWeChat: "WeChat",
    contactAddress: "Address",
    menuOpenAria: "Open menu",
    heroCta: "Contact us",
    servicesHeading: "Our services",
    contactHeading: "Contact us",
    navInquiry: "Inquiry",
    inquiryHeading: "Send an inquiry",
    inquiryName: "Your name",
    inquiryEmail: "Your email",
    inquiryMessage: "Your message",
    inquiryButton: "Send inquiry",
    inquiryNote: "This exported site is a static HTML file without a form backend, so the button stays disabled. Connect your own form service or endpoint to start receiving inquiries.",
    consultButton: "Request a consultation",
    consultEmailNote: "Opens your email app with a message ready to send.",
    consultBookingNote: "Opens the booking page in a new tab.",
    consultNoneNote: "No consultation channel is connected yet. Add your booking link or email in the builder to start receiving requests.",
    consultHeading: "Request a consultation",
    navFaq: "FAQ",
    navConsult: "Consultation",
    audienceLabel: "Who we serve",
    serviceAreaLabel: "Service area",
    faqHeading: "Frequently asked questions",
    artWaves: "Hand-drawn illustration of waves and a sea route",
    artStudio: "Hand-drawn illustration of a studio composition",
    artCode: "Hand-drawn illustration of a code window",
    artMountains: "Hand-drawn illustration of layered mountains and fields",
    htmlLang: "en",
  },
  zh: {
    defaultBrand: "我的网站",
    navServices: "服务",
    navContact: "联系",
    contactPhone: "电话",
    contactEmail: "邮箱",
    contactWeChat: "微信",
    contactAddress: "地址",
    menuOpenAria: "打开菜单",
    heroCta: "联系我们",
    servicesHeading: "我们的服务",
    contactHeading: "联系我们",
    navInquiry: "询盘",
    inquiryHeading: "发送询盘",
    inquiryName: "您的称呼",
    inquiryEmail: "您的邮箱",
    inquiryMessage: "需求描述",
    inquiryButton: "发送询盘",
    inquiryNote: "导出的站点是静态 HTML 文件，未接表单后端，按钮保持禁用；接入您自己的表单服务后即可开始接收询盘。",
    consultButton: "预约咨询",
    consultEmailNote: "将打开您的邮件应用，内容已准备好发送。",
    consultBookingNote: "将在新标签页打开预约页面。",
    consultNoneNote: "尚未连接咨询渠道。在筑页工作台填入预约链接或邮箱后即可接收咨询。",
    consultHeading: "预约咨询",
    navFaq: "常见问题",
    navConsult: "咨询",
    audienceLabel: "服务对象",
    serviceAreaLabel: "服务区域",
    faqHeading: "常见问题",
    artWaves: "海浪与航路的自绘插图",
    artStudio: "画板构成的自绘插图",
    artCode: "代码窗口的自绘插图",
    artMountains: "层叠山景与田地的自绘插图",
    htmlLang: "zh-CN",
  },
};

/** 自绘 SVG 主图：四种风格，全部手写路径，无外部图片。 */
export function heroArtSvg(kind: HeroArtId, accent: string, lang: RenderLang = "en"): string {
  const c = CHROME[lang];
  if (kind === "waves") {
    return `<svg viewBox="0 0 800 420" role="img" aria-label="${esc(c.artWaves)}" xmlns="http://www.w3.org/2000/svg">
<rect width="800" height="420" fill="${esc(accent)}" opacity="0.12"/>
<circle cx="620" cy="96" r="52" fill="${esc(accent)}" opacity="0.35"/>
<path d="M0 300 C 120 250, 220 340, 360 300 S 600 240, 800 290 L 800 420 L 0 420 Z" fill="${esc(accent)}" opacity="0.45"/>
<path d="M0 340 C 150 300, 260 380, 420 340 S 660 300, 800 345 L 800 420 L 0 420 Z" fill="${esc(accent)}" opacity="0.7"/>
<path d="M110 258 L 110 178 L 236 210 Z" fill="${esc(accent)}"/>
<path d="M118 262 C 150 300, 210 316, 268 306" stroke="#fff" stroke-width="4" fill="none" opacity="0.75" stroke-dasharray="12 10"/>
</svg>`;
  }
  if (kind === "studio") {
    return `<svg viewBox="0 0 800 420" role="img" aria-label="${esc(c.artStudio)}" xmlns="http://www.w3.org/2000/svg">
<rect width="800" height="420" fill="${esc(accent)}" opacity="0.1"/>
<rect x="120" y="70" width="360" height="280" rx="14" fill="#fff" stroke="${esc(accent)}" stroke-width="6"/>
<circle cx="260" cy="180" r="56" fill="${esc(accent)}" opacity="0.8"/>
<rect x="330" y="130" width="110" height="110" rx="10" fill="${esc(accent)}" opacity="0.35"/>
<path d="M150 300 L 450 300" stroke="${esc(accent)}" stroke-width="6" stroke-linecap="round"/>
<path d="M520 300 L 690 150" stroke="${esc(accent)}" stroke-width="10" stroke-linecap="round"/>
<path d="M505 320 L 675 170" stroke="${esc(accent)}" stroke-width="10" stroke-linecap="round" opacity="0.4"/>
<circle cx="640" cy="300" r="26" fill="${esc(accent)}" opacity="0.55"/>
</svg>`;
  }
  if (kind === "code") {
    return `<svg viewBox="0 0 800 420" role="img" aria-label="${esc(c.artCode)}" xmlns="http://www.w3.org/2000/svg">
<rect width="800" height="420" fill="${esc(accent)}" opacity="0.08"/>
<rect x="110" y="70" width="580" height="300" rx="14" fill="#1e293b"/>
<circle cx="146" cy="102" r="9" fill="#f87171"/><circle cx="174" cy="102" r="9" fill="#fbbf24"/><circle cx="202" cy="102" r="9" fill="#34d399"/>
<text x="150" y="170" fill="#93c5fd" font-family="monospace" font-size="28">const site =</text>
<text x="150" y="210" fill="#e2e8f0" font-family="monospace" font-size="28">  build(you);</text>
<text x="150" y="250" fill="#6ee7b7" font-family="monospace" font-size="28">site.export();</text>
<path d="M560 300 l 60 60" stroke="${esc(accent)}" stroke-width="10" stroke-linecap="round"/>
<circle cx="640" cy="330" r="30" fill="${esc(accent)}" opacity="0.6"/>
</svg>`;
  }
  // mountains：素野庭院首屏的自绘山景
  return `<svg viewBox="0 0 800 420" role="img" aria-label="${esc(c.artMountains)}" xmlns="http://www.w3.org/2000/svg">
<rect width="800" height="420" fill="${esc(accent)}" opacity="0.1"/>
<circle cx="610" cy="110" r="46" fill="${esc(accent)}" opacity="0.4"/>
<path d="M-20 320 L 180 130 L 400 320 Z" fill="${esc(accent)}" opacity="0.35"/>
<path d="M240 320 L 430 90 L 660 320 Z" fill="${esc(accent)}" opacity="0.55"/>
<path d="M430 90 L 380 140 L 430 165 L 480 135 Z" fill="#fff" opacity="0.85"/>
<path d="M470 320 L 640 170 L 830 320 Z" fill="${esc(accent)}" opacity="0.75"/>
<path d="M0 320 L 800 320 L 800 420 L 0 420 Z" fill="${esc(accent)}" opacity="0.9"/>
<path d="M60 350 h 120 M 220 372 h 160 M 470 356 h 130" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity="0.55"/>
</svg>`;
}

const PAGE_CSS = (c: SiteSpec["colors"]) => `
:root{--bg:${c.background};--fg:${c.text};--accent:${c.accent}}
*{box-sizing:border-box;margin:0;padding:0}
html{scroll-behavior:smooth}
body{font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,-apple-system,sans-serif;color:var(--fg);background:var(--bg);line-height:1.7}
a{color:var(--accent)}
.top{max-width:1000px;margin:0 auto;padding:16px 24px;display:flex;align-items:center;justify-content:space-between;gap:16px}
.top .brand{font-weight:700;font-size:1.2rem;color:var(--fg);text-decoration:none}
.top nav{display:flex;gap:20px}
.top nav a{color:var(--fg);text-decoration:none;font-size:.95rem}
.top nav a:hover{color:var(--accent)}
.menu-btn{display:none;border:0;background:none;font-size:1.5rem;line-height:1;color:var(--fg);cursor:pointer;padding:4px 8px}
.hero{max-width:1000px;margin:0 auto;padding:44px 24px 56px;display:grid;grid-template-columns:1.05fr .95fr;gap:36px;align-items:center}
.hero h1{font-size:clamp(1.8rem,4vw,2.7rem);line-height:1.25}
.hero .tagline{margin-top:12px;font-size:1.05rem;font-weight:600;color:var(--accent)}
.hero .lead{margin-top:12px;font-size:1rem;opacity:.85;max-width:44ch}
.hero .art{border-radius:16px;overflow:hidden;box-shadow:0 12px 32px rgba(0,0,0,.08)}
.hero .art svg{display:block;width:100%;height:auto}
.btn{display:inline-block;margin-top:22px;background:var(--accent);color:#fff;padding:12px 24px;border-radius:10px;text-decoration:none;font-weight:600;font-size:1rem}
.btn:hover{filter:brightness(1.08)}
section.block{max-width:1000px;margin:0 auto;padding:48px 24px}
section.block>h2{font-size:1.6rem;margin-bottom:24px}
.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:20px}
.card{background:#fff;border-radius:14px;padding:22px;box-shadow:0 6px 18px rgba(0,0,0,.06)}
.card h3{font-size:1.1rem;margin-bottom:8px}
.card p{font-size:.95rem;opacity:.85}
.contact-list{list-style:none;display:grid;gap:10px;font-size:1rem}
.contact-list b{margin-right:8px}
.inquiry form{display:grid;gap:14px;max-width:520px}
.inquiry .frow{display:grid;gap:6px}
.inquiry label{font-size:.9rem;font-weight:600}
.inquiry input,.inquiry textarea{width:100%;padding:10px 12px;border:1px solid rgba(0,0,0,.18);border-radius:8px;font:inherit;background:#fff;color:var(--fg)}
.inquiry button{justify-self:start;background:var(--accent);color:#fff;border:0;padding:12px 24px;border-radius:10px;font-weight:600;font-size:1rem;opacity:.55;cursor:not-allowed}
.form-note{font-size:.9rem;opacity:.75;max-width:56ch}
.meta-lines{margin-top:14px;font-size:.95rem;opacity:.8}
.meta-lines b{font-weight:600;margin-right:6px}
.faq .qa{max-width:68ch;padding:14px 0;border-bottom:1px solid rgba(0,0,0,.08)}
.faq .qa:last-child{border-bottom:0}
.faq .qa h3{font-size:1.05rem;margin-bottom:6px}
.faq .qa p{font-size:.95rem;opacity:.85;white-space:pre-line}
.consult .btn{margin-top:0}
.consult .note{font-size:.9rem;opacity:.75;margin-top:10px;max-width:56ch}
footer{border-top:1px solid rgba(0,0,0,.08);padding:28px 24px;text-align:center;font-size:.9rem;opacity:.7}
@media (max-width:760px){
  .hero{grid-template-columns:1fr;padding:28px 20px 40px}
  .cards{grid-template-columns:1fr}
  .top{padding:12px 20px}
  .top nav{display:none;position:absolute;top:56px;left:0;right:0;background:var(--bg);flex-direction:column;gap:0;padding:8px 20px 16px;box-shadow:0 10px 20px rgba(0,0,0,.1)}
  .top nav[data-open="true"]{display:flex}
  .top nav a{padding:10px 0;border-bottom:1px solid rgba(0,0,0,.06)}
  .top{position:relative}
  .menu-btn{display:block}
}
`;

/** 生成完整独立站点 HTML —— 预览（iframe srcDoc）与导出（下载）共用。 */
export function renderSite(spec: SiteSpec, lang: RenderLang = "en", studio?:{theme:number; id?:string; token?:string; plus?:boolean; shared?:boolean;qa?:boolean}): string {
  const c = CHROME[lang];
  const m = normalizeModules(spec);
  const hosted = studio?.id && studio.token;
  const cssColors = {background:safeColor(spec.colors.background,"#fffdf7"),text:safeColor(spec.colors.text,"#173e32"),accent:safeColor(spec.colors.accent,"#21573b")};
  const brand = esc(spec.brand || c.defaultBrand);
  const faqs = (spec.faqs ?? []).filter((f) => f.q.trim() && f.a.trim());
  const bookingUrl = safeHref(spec.booking?.url);
  const bookingEmail = String(spec.booking?.email ?? "").trim();
  const contactEmail = String(spec.contact.email ?? "").trim();
  // 咨询渠道解析与编辑区 receiveStatus 同一条链：https 预约链接 → 预约邮箱 → 联系邮箱；
  // .example 之类的演示邮箱不算已接通，不渲染获客 mailto 按钮。
  const consultHref =
    bookingUrl ??
    safeHref(bookingEmail && !isDemoEmail(bookingEmail) ? `mailto:${bookingEmail}` : undefined) ??
    safeHref(contactEmail && !isDemoEmail(contactEmail) ? `mailto:${contactEmail}` : undefined);
  const consultNote = bookingUrl ? c.consultBookingNote : consultHref ? c.consultEmailNote : c.consultNoneNote;
  // 结构化数据（Organization/Service）仅在用户确认品牌与服务事实后输出（Apply fix 打开）。
  const org: Record<string, unknown> = { "@type": "Organization", name: spec.brand || c.defaultBrand };
  if (spec.description?.trim()) org.description = spec.description.trim();
  if (spec.serviceArea?.trim()) org.areaServed = [{ "@type": "AdministrativeArea", name: spec.serviceArea.trim() }];
  const ldEmail = bookingEmail || String(spec.contact.email ?? "").trim();
  if (ldEmail)
    org.contactPoint = [
      {
        "@type": "ContactPoint",
        contactType: "customer service",
        email: ldEmail,
        ...(spec.contact.phone?.trim() ? { telephone: spec.contact.phone.trim() } : {}),
      },
    ];
  if (m.services) {
    const offers = spec.services
      .filter((s) => s.name.trim())
      .map((s) => ({ "@type": "Offer", itemOffered: { "@type": "Service", name: s.name.trim() } }));
    if (offers.length) org.makesOffer = offers;
  }
  const ldGraph: unknown[] = [];
  if (spec.structured) ldGraph.push(org);
  if (faqs.length)
    ldGraph.push({
      "@type": "FAQPage",
      mainEntity: faqs.map((f) => ({
        "@type": "Question",
        name: f.q.trim(),
        acceptedAnswer: { "@type": "Answer", text: f.a.trim() },
      })),
    });
  const ld = ldGraph.length
    ? `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@graph": ldGraph }).replace(/</g, "\\u003c")}</script>`
    : "";
  const nav = [
    ...(m.services ? [{ href: "#services", label: c.navServices }] : []),
    ...(m.inquiry ? [{ href: "#inquiry", label: c.navInquiry }] : []),
    ...(faqs.length ? [{ href: "#faq", label: c.navFaq }] : []),
    ...(m.contact ? [{ href: "#contact", label: c.navContact }] : []),
    ...(spec.action && !consultHref ? [] : [{ href: "#consult", label: spec.action || c.navConsult }]),
  ];
  const cta = m.contact ? "#contact" : m.inquiry ? "#inquiry" : null;
  const contactRows = ([
    [c.contactPhone, spec.contact.phone],
    [c.contactEmail, spec.contact.email],
    [c.contactWeChat, spec.contact.wechat],
    [c.contactAddress, spec.contact.address],
  ] as const).filter(([, v]) => v && v.trim());
  return `<!DOCTYPE html>
<html lang="${c.htmlLang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(spec.seoTitle?.trim() || (spec.tagline ? `${spec.brand} — ${spec.tagline}` : spec.brand))}</title>
<meta name="description" content="${esc(spec.seoDescription?.trim() || spec.description)}">
<style>${PAGE_CSS(cssColors)}${spec.action ? `
body{overflow-wrap:anywhere}
.hero h1{font:500 clamp(2.2rem,5.6vw,4.2rem)/1.04 Georgia,serif;letter-spacing:-.045em;text-wrap:balance}
.hero .tagline{display:none}
.hero .art{box-shadow:none}
.hero .meta-lines{margin-top:12px}
.hero .meta-lines b{margin-right:6px}
.cards:has(.card:only-child){grid-template-columns:1fr}
.card:only-child{background:#ffffff8c;box-shadow:none}
section.block{padding-top:22px}
.top nav{flex-wrap:wrap}
` : ""}${studio?studioCss(studio.theme):""}</style>
${ld}
</head>
<body>
<header class="top">
  <a class="brand" href="#">${brand}</a>
  <button class="menu-btn" id="menu-btn" aria-label="${esc(c.menuOpenAria)}" aria-expanded="false">☰</button>
  <nav id="site-nav" data-open="false">${nav.map((n) => `<a href="${n.href}">${esc(n.label)}</a>`).join("")}</nav>
</header>
<section class="hero">
  <div>
    <h1>${esc(spec.tagline || spec.brand)}</h1>
    <p class="tagline">${brand}</p>
    <p class="lead">${esc(spec.description)}</p>
    ${spec.serviceArea?.trim() || spec.audience?.trim() ? `<p class="meta-lines">${[
      spec.serviceArea?.trim() ? `<b>${esc(c.serviceAreaLabel)}</b>${esc(spec.serviceArea)}` : "",
      spec.audience?.trim() ? `<b>${esc(c.audienceLabel)}</b>${esc(spec.audience)}` : "",
    ].filter(Boolean).join("<br>")}</p>` : ""}
    ${spec.action && consultHref ? `<a class="btn" href="${esc(consultHref)}">${esc(spec.action)}</a>` : cta ? `<a class="btn" href="${cta}">${esc(studio && spec.action || c.heroCta)}</a>` : ""}
  </div>
  <div class="art">${studio ? artFor(studio.theme) : (spec.action && poster(spec.services[0]?.name ?? "")) || heroArtSvg(spec.heroArt, spec.colors.accent, lang)}</div>
</section>
${m.services ? `<section class="block" id="services">
  <h2>${esc(c.servicesHeading)}</h2>
  <div class="cards">
    ${spec.services
      .map((s) => `<div class="card"><h3>${esc(s.name)}</h3>${s.body.trim() ? `<p>${esc(s.body)}</p>` : ""}</div>`)
      .join("\n    ")}
  </div>
</section>` : ""}
${m.inquiry ? `<section class="block inquiry" id="inquiry">
  <h2>${esc(c.inquiryHeading)}</h2>
  <form ${hosted?`method="post" action="/s/${esc(studio!.id!)}"`:'onsubmit="return false"'}>
    ${hosted?`<input type="hidden" name="submission" value="${esc(hosted)}"><input hidden name="company_url" tabindex="-1" autocomplete="off"><p>${studio?.qa?"Preview · Use fictional details and an example.com address. ":""}Your message goes to the owner of this site. Do not include sensitive information.</p>`:""}
    <div class="frow"><label for="iq-name">${esc(c.inquiryName)}</label><input id="iq-name" name="name" ${hosted?'required maxlength="80"':""} type="text" autocomplete="name"></div>
    <div class="frow"><label for="iq-email">${esc(c.inquiryEmail)}</label><input id="iq-email" name="email" ${hosted?'required maxlength="200" placeholder="name@example.com"':""} type="email" autocomplete="email"></div>
    <div class="frow"><label for="iq-msg">${esc(c.inquiryMessage)}</label><textarea id="iq-msg" name="message" ${hosted?'required maxlength="1800"':""} rows="4"></textarea></div>
    ${hosted?`<label><input style="width:auto" type="checkbox" required name="consent" value="yes"> I agree to share my name, email and message with this site owner for a response.</label>`:""}
    <button type="submit" ${hosted?"":'disabled aria-disabled="true"'}>${esc(c.inquiryButton)}</button>
    <p class="form-note">${hosted?"The owner receives a notification without your details. Messages are available for 90 days.":studio?"Publish through Indie Web Dev to activate this form.":esc(c.inquiryNote)}</p>
  </form>
</section>` : ""}
${m.contact ? `<section class="block" id="contact">
  <h2>${esc(c.contactHeading)}</h2>
  <ul class="contact-list">
    ${contactRows.map(([k, v]) => `<li><b>${k}</b>${esc(v)}</li>`).join("\n    ")}
  </ul>
</section>` : ""}
${faqs.length ? `<section class="block faq" id="faq">
  <h2>${esc(c.faqHeading)}</h2>
  ${faqs.map((f) => `<div class="qa"><h3>${esc(f.q)}</h3><p>${esc(f.a)}</p></div>`).join("\n  ")}
</section>` : ""}
${spec.action && !consultHref ? "" : `<section class="block consult" id="consult">
  <h2>${esc(c.consultHeading)}</h2>
  ${consultHref ? `<a class="btn" href="${esc(consultHref)}"${bookingUrl ? ' target="_blank" rel="noopener noreferrer"' : ""}>${esc(spec.action || c.consultButton)}</a>` : ""}
  ${spec.action ? "" : `<p class="note">${esc(consultNote)}</p>`}
</section>`}
<footer>© ${new Date().getFullYear()} ${brand}${hosted && !studio?.plus?' · <a href="/studio/">Built with Indie Web Dev</a>':""}${hosted && studio?.shared?` · <a href="/studio/#remix=${esc(studio.id!)}">Use this template</a>`:""}</footer>
${studio?"":`<script>
(function(){
  var b=document.getElementById('menu-btn'),n=document.getElementById('site-nav');
  if(!b||!n)return;
  b.addEventListener('click',function(){
    var open=n.getAttribute('data-open')==='true';
    n.setAttribute('data-open',String(!open));
    b.setAttribute('aria-expanded',String(!open));
  });
  n.addEventListener('click',function(e){
    if(e.target.tagName==='A'){n.setAttribute('data-open','false');b.setAttribute('aria-expanded','false');}
  });
})();
</script>`}
</body>
</html>`;
}

export function renderHosted(spec:StudioSpec,id:string,plus:boolean,shared:boolean,token:string,qa=false){
  return renderSite(spec,"en",{theme:spec.theme,id,plus,shared,token,qa});
}
