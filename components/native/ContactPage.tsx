"use client";

import { useState } from "react";
import type { NativeRouteProps } from "./registry";
import { Blocks, Mdx, type SectionShape } from "@/components/site/prose";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import "./site-extra.css";

// 联系页：留言表单（data-shipsite-contact）写到本站 Worker 的 /api/contact，
// 状态行写明留言是否已存。所有控件与状态文案经 uiStringsFor(config.language)：
// 英文路径出英文，/zh/ 出中文；表单不索要密码或支付资料。
export default function ContactPage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const sections = (content.sections ?? []) as unknown as SectionShape[];
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setStatus(t.sending);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, message }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean };
      if (res.ok && data.ok) {
        setStatus(t.contactOk);
        setMessage("");
      } else {
        setStatus(t.contactFail);
      }
    } catch {
      setStatus(t.contactFail);
    }
    setBusy(false);
  }

  // 直接写信提示行：模板里 {email} 渲染成 mailto 链接，前后文案按语言取。
  const [directPre, directPost] = t.ctDirect.split("{email}");

  return (
    <>
      <a className="skip-link" href="#main">{t.skipLink}</a>
      <SiteHeader config={config} />
      <main id="main">
        <div className="container doc-top">
          <h1>{content.h1}</h1>
          {content.dateModified ? (
            <p className="last-updated">{t.lastUpdated}: <time dateTime={String(content.dateModified)}>{String(content.dateModified)}</time></p>
          ) : null}
          <p className="lede"><Mdx text={content.heroText} /></p>
          <div className="home-ctas">
            {content.ctas?.map((c) => (
              <a key={c.href} className={c.primary ? "btn btn-primary" : "quiet"} href={c.href}>{c.label}</a>
            ))}
          </div>
          {config.contactEmail ? (
            <p className="contact-direct">
              {directPre}
              <a href={`mailto:${config.contactEmail}`}>{config.contactEmail}</a>
              {directPost}
            </p>
          ) : null}
        </div>
        <div className="container sections">
          <section id="write" className="page-section">
            <h2>{t.contactFormHeading}</h2>
            <form data-shipsite-contact="" className="contact-form" onSubmit={submit}>
              <label className="field">
                <span>{t.fEmail}</span>
                <input
                  type="email"
                  name="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </label>
              <label className="field">
                <span>{t.fMessage}</span>
                <textarea
                  name="message"
                  rows={6}
                  required
                  minLength={10}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={t.phMessage}
                />
              </label>
              <button type="submit" className="btn btn-primary" disabled={busy} aria-busy={busy}>
                {busy ? t.sending : t.btnSend}
              </button>
              <p data-shipsite-status="" role="status" aria-live="polite" className="contact-status">{status}</p>
            </form>
          </section>
          {sections.map((s) => (
            <section key={s.id} id={s.id} className="page-section">
              <h2>{s.title}</h2>
              <Blocks section={s} />
            </section>
          ))}
        </div>
      </main>
      <SiteFooter config={config} />

    </>
  );
}
