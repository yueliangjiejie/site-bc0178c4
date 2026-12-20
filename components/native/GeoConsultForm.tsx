"use client";

// 咨询表单（#consultation）：原生响应式表单，复用 POST /api/contact。
// 校验 http(s) 网址、邮箱、必填与长度；失败保留输入；只有 HTTP 成功且
// ok:true 才提示已存，不做虚假发信承诺；提交中与成功后防重复提交。

import { useState } from "react";

type Status = "idle" | "sending" | "ok" | "error";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function toAbsoluteUrl(raw: string): string {
  return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
}

function validWebsite(raw: string): boolean {
  try {
    const u = new URL(toAbsoluteUrl(raw.trim()));
    return (u.protocol === "https:" || u.protocol === "http:") && u.hostname.includes(".");
  } catch {
    return false;
  }
}

export default function GeoConsultForm({ zh }: { zh: boolean }) {
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [market, setMarket] = useState("");
  const [improve, setImprove] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<Status>("idle");
  const [failNote, setFailNote] = useState("");

  function validate(): Record<string, string> {
    const errs: Record<string, string> = {};
    const em = email.trim();
    if (!em) errs.email = "Enter your work email.";
    else if (em.length > 200) errs.email = "Work email is too long (200 characters max).";
    else if (!EMAIL_RE.test(em)) errs.email = "Enter a valid email address, e.g. name@company.com.";
    const ws = website.trim();
    if (!ws) errs.website = "Enter your website URL.";
    else if (ws.length > 300) errs.website = "Website URL is too long (300 characters max).";
    else if (!validWebsite(ws)) errs.website = "Enter a valid http(s) URL, e.g. https://example.com.";
    const mk = market.trim();
    if (!mk) errs.market = "Enter your target market.";
    else if (mk.length > 200) errs.market = "Target market is too long (200 characters max).";
    const im = improve.trim();
    if (!im) errs.improve = "Tell us what you want to improve.";
    else if (im.length < 10) errs.improve = "A little more detail, please (at least 10 characters).";
    else if (im.length > 2000) errs.improve = "Please shorten it (2000 characters max).";
    return errs;
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (status === "sending" || status === "ok") return;
    setFailNote("");
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;
    setStatus("sending");
    const ws = website.trim();
    const message = [
      "GEO consultation request",
      "",
      `Website: ${toAbsoluteUrl(ws)}`,
      `Target market: ${market.trim()}`,
      "What to improve:",
      improve.trim(),
    ].join("\n");
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          message,
          page: "/geo-workbench/",
          website: toAbsoluteUrl(ws),
          market: market.trim(),
        }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean } | null;
      if (res.ok && data?.ok) {
        setStatus("ok");
        return;
      }
      setStatus("error");
      setFailNote(
        res.status === 503
          ? "The message could not be stored right now. Everything you typed is kept below — please try again shortly."
          : "The request failed. Everything you typed is kept below — please try again.",
      );
    } catch {
      setStatus("error");
      setFailNote("The request could not be sent. Everything you typed is kept below — please try again.");
    }
  }

  return (
    <form className="geo-form" onSubmit={onSubmit} noValidate data-state={status} aria-label={zh ? "GEO 咨询" : "GEO consultation request"}>
      <div className="geo-field">
        <label htmlFor="geo-c-email">{zh ? "工作邮箱" : "Work email"}</label>
        <input
          id="geo-c-email"
          name="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={errors.email ? "geo-c-email-err" : undefined}
          placeholder="name@company.com"
        />
        {errors.email && (
          <p className="geo-err" id="geo-c-email-err">
            {errors.email}
          </p>
        )}
      </div>

      <div className="geo-field">
        <label htmlFor="geo-c-website">{zh ? "网站地址" : "Website URL"}</label>
        <input
          id="geo-c-website"
          name="website"
          type="url"
          inputMode="url"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
          aria-invalid={errors.website ? true : undefined}
          aria-describedby={errors.website ? "geo-c-website-err" : undefined}
          placeholder="https://example.com"
        />
        {errors.website && (
          <p className="geo-err" id="geo-c-website-err">
            {errors.website}
          </p>
        )}
      </div>

      <div className="geo-field">
        <label htmlFor="geo-c-market">{zh ? "目标市场" : "Target market"}</label>
        <input
          id="geo-c-market"
          name="market"
          type="text"
          value={market}
          onChange={(e) => setMarket(e.target.value)}
          aria-invalid={errors.market ? true : undefined}
          aria-describedby={errors.market ? "geo-c-market-err" : undefined}
          placeholder={zh ? "例如，美国英语市场" : "e.g. United States — English"}
        />
        {errors.market && (
          <p className="geo-err" id="geo-c-market-err">
            {errors.market}
          </p>
        )}
      </div>

      <div className="geo-field">
        <label htmlFor="geo-c-improve">{zh ? "想改善哪些问题？" : "What do you want to improve?"}</label>
        <textarea
          id="geo-c-improve"
          name="improve"
          value={improve}
          onChange={(e) => setImprove(e.target.value)}
          aria-invalid={errors.improve ? true : undefined}
          aria-describedby={errors.improve ? "geo-c-improve-err" : undefined}
          placeholder={zh ? "例如，买家对比同类产品时，我希望了解哪些页面被引用。" : "Which pages or answers matter most to you \u2014 e.g. being quoted for comparison questions about your product category."}
        />
        {errors.improve && (
          <p className="geo-err" id="geo-c-improve-err">
            {errors.improve}
          </p>
        )}
      </div>

      {status === "ok" ? (
        <p className="geo-ok" role="status">
          Thank you — your request is stored, and the reply goes to {email.trim()}. The message includes your website,
          target market and what you want to improve, so we can start from the fixed question baseline.
        </p>
      ) : (
        <>
          {failNote && (
            <p className="geo-err" role="alert">
              {failNote}
            </p>
          )}
          <div className="geo-btn-row">
            <button className="btn btn-primary" type="submit" disabled={status === "sending"}>
              {status === "sending" ? (zh ? "发送中…" : "Sending…") : (zh ? "发送咨询" : "Send the request")}
            </button>
            <span className="geo-note-small">{zh ? "我们会保存留言并通过邮件回复。不会发送订阅邮件，也不承诺排名。" : "We store your message and answer by email. No newsletter, no ranking promises."}</span>
          </div>
        </>
      )}
    </form>
  );
}
