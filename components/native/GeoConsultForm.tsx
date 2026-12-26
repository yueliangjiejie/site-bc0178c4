"use client";

// 咨询表单（#consultation）：原生响应式表单，复用 POST /api/contact。
// 校验 http(s) 网址、邮箱、必填与长度；失败保留输入；只有 HTTP 成功且
// ok:true 才提示已存，不做虚假发信承诺；提交中与成功后防重复提交。

import { useId, useRef, useState } from "react";
import { track } from "@/lib/site-events";

const preview = process.env.NEXT_PUBLIC_REVIEW_MODE === "1";

type Status = "idle" | "sending" | "ok" | "error";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function toAbsoluteUrl(raw: string): string {
  return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
}

function validWebsite(raw: string): boolean {
  try {
    const u = new URL(toAbsoluteUrl(raw.trim()));
    if (/^[a-z][\w+.-]*:/i.test(raw) && !/^https?:\/\//i.test(raw)) return false;
    return !u.username && !u.password && !/\s/.test(raw) && (u.protocol === "https:" || u.protocol === "http:") && u.hostname.includes(".");
  } catch {
    return false;
  }
}

export default function GeoConsultForm({ zh, source = "workbench", launch = false, auditedUrl, issues = [] }: {
  zh: boolean; source?: string; launch?: boolean; auditedUrl?: string; issues?: string[];
}) {
  const uid = useId();
  const [newSite, setNewSite] = useState(launch);
  const started = useRef(false);
  const retry = useRef({ body: "", id: "" });
  const tags = { source, service: newSite ? "launch" : "geo" };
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
    if (!ws && !newSite) errs.website = "Enter your website URL.";
    else if (ws.length > 300) errs.website = "Website URL is too long (300 characters max).";
    else if (ws && !validWebsite(ws)) errs.website = "Enter a valid http(s) URL, e.g. https://example.com.";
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
    e.stopPropagation();
    if (status === "sending" || status === "ok") return;
    setFailNote("");
    const errs = validate();
    setErrors(errs);
    const first = Object.keys(errs)[0];
    if (first) {
      track("consult_invalid", { ...tags, field: first });
      e.currentTarget.querySelector<HTMLElement>('[name="' + first + '"]')?.focus();
      return;
    }
    if (preview) {
      track("consult_preview", tags);
      setStatus("ok");
      return;
    }
    track("consult_submit", tags);
    setStatus("sending");
    const ws = website.trim();
    const message = [
      newSite ? "Website launch request" : "GEO consultation request",
      "",
      ws ? "Website: " + toAbsoluteUrl(ws) : "Not published yet",
      `Target market: ${market.trim()}`,
      "What to improve:",
      improve.trim(),
    ].join("\n");
    try {
      const fields = { email: email.trim(), message, page: location.pathname,
        website: ws ? toAbsoluteUrl(ws) : "", market: market.trim(), ...tags };
      const body = JSON.stringify(fields);
      if (retry.current.body !== body) retry.current = { body, id: crypto.randomUUID() };
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...fields, submissionId: retry.current.id }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean } | null;
      if (res.ok && data?.ok) {
        track("consult_received", tags);
        setStatus("ok");
        return;
      }
      track("consult_error", tags);
      setStatus("error");
      setFailNote(
        res.status === 503
          ? "The message could not be stored right now. Everything you typed is kept below — please try again shortly."
          : "The request failed. Everything you typed is kept below — please try again.",
      );
    } catch {
      track("consult_error", tags);
      setStatus("error");
      setFailNote("The request could not be sent. Everything you typed is kept below — please try again.");
    }
  }

  return (
    <form className="geo-form" onChange={() => {
      if (!started.current) { started.current = true; track("consult_start", tags); }
    }} onSubmit={onSubmit} noValidate data-state={status} aria-label={zh ? "GEO 咨询" : newSite ? "Launch help request" : "GEO consultation request"}>
      {preview && <p className="reviewNote">Preview only · Use sample details. Nothing will be sent or saved.</p>}
      <fieldset disabled={status === "sending" || status === "ok"} className="helpFields">
      {!zh && <div className="helpModes">
        {[false,true].map(mode => <button key={String(mode)} type="button" aria-pressed={newSite === mode}
          onClick={() => {setNewSite(mode);setErrors({});setFailNote("");}}>
          {mode ? "Help me launch" : "Improve my site"}
        </button>)}
      </div>}
      {!zh && <p>{newSite ? "Tell us what’s missing before you go live. You don’t need a domain or a finished draft." : "Share one page and the customers you want to reach. We’ll discuss the fixes with you by email."}</p>}
      <div className="geo-field">
        <label htmlFor={uid + "-email"}>{zh ? "工作邮箱" : "Work email"}</label>
        <input
          id={uid + "-email"}
          name="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={errors.email ? uid + "-email-err" : undefined}
          placeholder="name@company.com"
        />
        {errors.email && (
          <p className="geo-err" id={uid + "-email-err"}>
            {errors.email}
          </p>
        )}
      </div>

      <div className="geo-field">
        <label htmlFor={uid + "-website"}>{zh ? "网站地址" : newSite ? "Website URL (optional)" : "Website URL"}</label>
        {auditedUrl && !website && <button type="button" className="helpLink" onClick={() => {
          const url = new URL(auditedUrl);
          setWebsite(url.origin + url.pathname);
        }}>Use the audited URL without query parameters</button>}
        <input
          id={uid + "-website"}
          name="website"
          type="url"
          inputMode="url"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
          aria-invalid={errors.website ? true : undefined}
          aria-describedby={errors.website ? uid + "-website-err" : undefined}
          placeholder="https://example.com"
        />
        {errors.website && (
          <p className="geo-err" id={uid + "-website-err"}>
            {errors.website}
          </p>
        )}
      </div>

      <div className="geo-field">
        <label htmlFor={uid + "-market"}>{zh ? "目标市场" : "Target market"}</label>
        <input
          id={uid + "-market"}
          name="market"
          type="text"
          value={market}
          onChange={(e) => setMarket(e.target.value)}
          aria-invalid={errors.market ? true : undefined}
          aria-describedby={errors.market ? uid + "-market-err" : undefined}
          placeholder={zh ? "例如，美国英语市场" : "e.g. United States — English"}
        />
        {errors.market && (
          <p className="geo-err" id={uid + "-market-err"}>
            {errors.market}
          </p>
        )}
      </div>

      <div className="geo-field">
        <label htmlFor={uid + "-improve"}>{zh ? "想改善哪些问题？" : newSite ? "What would you like help launching?" : "What do you want to improve?"}</label>
        {issues.length > 0 && <select aria-label="Add a finding" value="" onChange={e => {
          if (e.target.value) setImprove(prev => (prev + "\nPlease help me fix: " + e.target.value).trim());
        }}>
          <option value="">Add a finding from my audit (optional)</option>
          {[...new Set(issues)].map(issue => <option key={issue}>{issue}</option>)}
        </select>}
        <textarea
          id={uid + "-improve"}
          name="improve"
          value={improve}
          onChange={(e) => setImprove(e.target.value)}
          aria-invalid={errors.improve ? true : undefined}
          aria-describedby={errors.improve ? uid + "-improve-err" : undefined}
          placeholder={zh ? "例如，买家对比同类产品时，我希望了解哪些页面被引用。" : newSite ? "I have a draft and need help connecting my domain." : "I want local customers to find my service page."}
        />
        {errors.improve && (
          <p className="geo-err" id={uid + "-improve-err"}>
            {errors.improve}
          </p>
        )}
      </div>

      </fieldset>
      {status === "ok" ? (
        <div className="geo-ok" role="status">
          {preview ? <>Preview complete. Your request passed validation. Nothing was sent. <button type="button" className="helpLink" onClick={() => setStatus("idle")}>Edit sample</button></> :
            <>Request received. We’ll reply to {email.trim()} to discuss scope and next steps.</>}
        </div>
      ) : (
        <>
          {failNote && (
            <p className="geo-err" role="alert">
              {failNote}
            </p>
          )}
          <div className="geo-btn-row">
            <button className="btn btn-primary" type="submit" disabled={status === "sending"}>
              {status === "sending" ? (zh ? "发送中…" : "Sending…") : (zh ? "发送咨询" : preview ? "Test request" : "Request a review")}
            </button>
            {!preview && <span className="geo-note-small">{zh ? "我们会保存留言并通过邮件回复。不会发送订阅邮件，也不承诺排名。" : "We store your message and answer by email. No newsletter, no ranking promises."}</span>}
          </div>
        </>
      )}
    </form>
  );
}
