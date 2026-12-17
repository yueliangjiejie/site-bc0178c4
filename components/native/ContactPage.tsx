"use client";

import { useState } from "react";
import type { NativeRouteProps } from "./registry";
import { Blocks, Mdx, type SectionShape } from "@/components/site/prose";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import "./site-extra.css";

// 联系页：留言表单（data-shipsite-contact）写到本站 Worker 的 /api/contact，
// 状态行写明留言是否已存。
export default function ContactPage({ content, config }: NativeRouteProps) {
  const sections = (content.sections ?? []) as unknown as SectionShape[];
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setStatus("正在发送…");
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, message }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean };
      if (res.ok && data.ok) {
        setStatus("留言已存，站长会回复你。");
        setMessage("");
      } else {
        setStatus("发送失败，请稍后再试一次。");
      }
    } catch {
      setStatus("发送失败，请稍后再试一次。");
    }
    setBusy(false);
  }

  return (
    <>
      <a className="skip-link" href="#main">跳到主内容</a>
      <SiteHeader config={config} />
      <main id="main">
        <div className="container doc-top">
          <h1>{content.h1}</h1>
          <p className="lede"><Mdx text={content.heroText} /></p>
          <div className="home-ctas">
            {content.ctas?.map((c) => (
              <a key={c.href} className={c.primary ? "btn btn-primary" : "quiet"} href={c.href}>{c.label}</a>
            ))}
          </div>
          {config.contactEmail ? (
            <p className="contact-direct">也可以直接写信到 <a href={`mailto:${config.contactEmail}`}>{config.contactEmail}</a>，站长会回复。</p>
          ) : null}
        </div>
        <div className="container sections">
          <section id="write" className="page-section">
            <h2>留言表单</h2>
            <form data-shipsite-contact="" className="contact-form" onSubmit={submit}>
              <label className="field">
                <span>你的邮箱（用于回复）</span>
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
                <span>留言内容</span>
                <textarea
                  name="message"
                  rows={6}
                  required
                  minLength={10}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="说明你的业务类型、遇到的问题或建议，越具体越快得到回复。"
                />
              </label>
              <button type="submit" className="btn btn-primary" disabled={busy} aria-busy={busy}>
                {busy ? "正在发送…" : "发送留言"}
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
