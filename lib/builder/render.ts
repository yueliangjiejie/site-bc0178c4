// Builder — site renderer (pure function, shared by preview and export).
// renderSite(spec) produces a complete, self-contained index.html:
// inline CSS (responsive), inline JS (mobile menu), inline SVG (drawn
// illustrations). It references no external resource, so the visitor can edit
// and download it as-is.

import type { SiteSpec } from "./spec";

const esc = (s: string) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/** Hand-drawn SVG hero art: four styles, all hand-written paths, no external images. */
export function heroArtSvg(kind: SiteSpec["heroArt"], accent: string): string {
  if (kind === "waves") {
    return `<svg viewBox="0 0 800 420" role="img" aria-label="Illustration of sea route waves, drawn in code" xmlns="http://www.w3.org/2000/svg">
<rect width="800" height="420" fill="${esc(accent)}" opacity="0.12"/>
<circle cx="620" cy="96" r="52" fill="${esc(accent)}" opacity="0.35"/>
<path d="M0 300 C 120 250, 220 340, 360 300 S 600 240, 800 290 L 800 420 L 0 420 Z" fill="${esc(accent)}" opacity="0.45"/>
<path d="M0 340 C 150 300, 260 380, 420 340 S 660 300, 800 345 L 800 420 L 0 420 Z" fill="${esc(accent)}" opacity="0.7"/>
<path d="M110 258 L 110 178 L 236 210 Z" fill="${esc(accent)}"/>
<path d="M118 262 C 150 300, 210 316, 268 306" stroke="#fff" stroke-width="4" fill="none" opacity="0.75" stroke-dasharray="12 10"/>
</svg>`;
  }
  if (kind === "studio") {
    return `<svg viewBox="0 0 800 420" role="img" aria-label="Illustration of studio shapes, drawn in code" xmlns="http://www.w3.org/2000/svg">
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
    return `<svg viewBox="0 0 800 420" role="img" aria-label="Illustration of a code window, drawn in code" xmlns="http://www.w3.org/2000/svg">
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
  // mountains: the layered mountain scene
  return `<svg viewBox="0 0 800 420" role="img" aria-label="Illustration of layered mountains and fields, drawn in code" xmlns="http://www.w3.org/2000/svg">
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
body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;color:var(--fg);background:var(--bg);line-height:1.7}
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
.inquiry-form{max-width:520px;display:grid;gap:14px}
.inquiry-form label{display:grid;gap:4px;font-size:.95rem;font-weight:600}
.inquiry-form input,.inquiry-form textarea{padding:10px 12px;border:1px solid rgba(0,0,0,.18);border-radius:8px;font:inherit;background:#fff;color:var(--fg);width:100%}
.inquiry-form .form-note{font-size:.85rem;opacity:.75;font-weight:400}
.inquiry-form button{justify-self:start;background:var(--accent);color:#fff;border:0;padding:12px 22px;border-radius:10px;font-weight:600;font-size:1rem;cursor:pointer}
.inquiry-form button:disabled{opacity:.55;cursor:not-allowed}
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

/** The inquiry form, honestly: the exported file is a static page with no
 *  backend. With a receiving endpoint the form really posts there; without
 *  one, the submit button stays disabled and says so — it never fakes a
 *  successful submission. */
function inquirySection(spec: SiteSpec): string {
  const endpoint = (spec.formEndpoint || "").trim();
  const fields = `
    <label>Name<input type="text" name="name" required></label>
    <label>Email<input type="email" name="email" required></label>
    <label>Message<textarea name="message" rows="5" required></textarea></label>`;
  if (endpoint) {
    return `<section class="block" id="inquiry">
  <h2>Request a quote</h2>
  <form class="inquiry-form" action="${esc(endpoint)}" method="POST">${fields}
    <button type="submit">Send inquiry</button>
    <p class="form-note">Your message is sent to this site's configured receiving endpoint.</p>
  </form>
</section>`;
  }
  return `<section class="block" id="inquiry">
  <h2>Request a quote</h2>
  <div class="inquiry-form">${fields}
    <button type="button" disabled>Send inquiry</button>
    <p class="form-note">This exported file is a static page with no backend, so this form is not connected yet. Before publishing, add a receiving endpoint for form submissions in the site builder (or edit this file to point the form at your form service) — or reach us by email. The form never pretends a message was sent.</p>
  </div>
</section>`;
}

/** Render the complete standalone site HTML — shared by the live preview
 *  (iframe srcdoc) and the export (download). Only the modules selected in the
 *  site plan are rendered; the nav and the hero CTA point only at sections
 *  that exist, so a deselected module leaves no empty anchor. */
export function renderSite(spec: SiteSpec): string {
  const brand = esc(spec.brand || "My Website");
  const modules = spec.modules ?? { services: true, contact: true, inquiry: true };
  const nav = [
    ...(modules.services ? [{ href: "#services", label: "Services" }] : []),
    ...(modules.contact ? [{ href: "#contact", label: "Contact" }] : []),
    ...(modules.inquiry ? [{ href: "#inquiry", label: "Get a quote" }] : []),
  ];
  const heroCta = modules.inquiry
    ? { href: "#inquiry", label: "Request a quote" }
    : modules.contact
      ? { href: "#contact", label: "Contact us" }
      : modules.services
        ? { href: "#services", label: "Our services" }
        : null;
  const contactRows = ([
    ["Phone", spec.contact.phone],
    ["Email", spec.contact.email],
    ["WeChat", spec.contact.wechat],
    ["Address", spec.contact.address],
  ] as const).filter(([, v]) => v && v.trim());
  const showServices = modules.services && spec.services.length > 0;
  const showContact = modules.contact && contactRows.length > 0;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(spec.tagline ? `${spec.brand} — ${spec.tagline}` : spec.brand)}</title>
<meta name="description" content="${esc(spec.description)}">
<style>${PAGE_CSS(spec.colors)}</style>
</head>
<body>
<header class="top">
  <a class="brand" href="#">${brand}</a>
  <button class="menu-btn" id="menu-btn" aria-label="Open menu" aria-expanded="false">☰</button>
  <nav id="site-nav" data-open="false">${nav.map((n) => `<a href="${n.href}">${esc(n.label)}</a>`).join("")}</nav>
</header>
<section class="hero">
  <div>
    <h1>${esc(spec.tagline || spec.brand)}</h1>
    <p class="tagline">${brand}</p>
    <p class="lead">${esc(spec.description)}</p>
    ${heroCta ? `<a class="btn" href="${heroCta.href}">${esc(heroCta.label)}</a>` : ""}
  </div>
  <div class="art">${heroArtSvg(spec.heroArt, spec.colors.accent)}</div>
</section>
${
  showServices
    ? `<section class="block" id="services">
  <h2>Our services</h2>
  <div class="cards">
    ${spec.services
      .map((s) => `<div class="card"><h3>${esc(s.name)}</h3><p>${esc(s.body)}</p></div>`)
      .join("\n    ")}
  </div>
</section>
`
    : ""
}${modules.inquiry ? "" : ""}${showContact
    ? `<section class="block" id="contact">
  <h2>Contact us</h2>
  <ul class="contact-list">
    ${contactRows.map(([k, v]) => `<li><b>${k}</b>${esc(v)}</li>`).join("\n    ")}
  </ul>
</section>
`
    : ""
}${modules.inquiry ? inquirySection(spec) : ""}<footer>© ${new Date().getFullYear()} ${brand}</footer>
<script>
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
</script>
</body>
</html>`;
}
