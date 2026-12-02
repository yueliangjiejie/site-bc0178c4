"use client";

import { useState, type FormEvent } from "react";

type Status = "idle" | "sending" | "ok" | "error";

export function ContactForm({ strings }: { strings: Record<string, string> }) {
  const t = (key: string) => strings[key] ?? "";
  const [status, setStatus] = useState<Status>("idle");
  const [note, setNote] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email") ?? "").trim();
    const message = String(data.get("message") ?? "").trim();

    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      setStatus("error");
      setNote(t("contact.invalidEmail"));
      return;
    }
    if (message.length < 4) {
      setStatus("error");
      setNote(t("contact.missingMessage"));
      return;
    }

    setStatus("sending");
    setNote("");
    try {
      const response = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email,
          message,
          page: window.location.pathname,
        }),
      });
      if (!response.ok) throw new Error(String(response.status));
      setStatus("ok");
      setNote(t("contact.ok"));
      form.reset();
    } catch {
      setStatus("error");
      setNote(t("contact.error"));
    }
  }

  return (
    <form
      className="bd-form bd-contact-form"
      onSubmit={handleSubmit}
      data-shipsite-contact
      data-state={status}
      noValidate
    >
      <h2 className="bd-form-title">{t("contact.formTitle")}</h2>
      <div className="bd-field">
        <label htmlFor="contact-email">{t("contact.field.email")}</label>
        <input
          className="bd-input"
          id="contact-email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder={t("contact.ph.email")}
          required
        />
      </div>
      <div className="bd-field">
        <label htmlFor="contact-message">{t("contact.field.message")}</label>
        <textarea
          className="bd-input bd-textarea"
          id="contact-message"
          name="message"
          rows={5}
          placeholder={t("contact.ph.message")}
          required
        />
      </div>
      <p className="bd-field-hint">{t("contact.privacy")}</p>
      <button
        className="bd-btn"
        type="submit"
        disabled={status === "sending"}
        aria-disabled={status === "sending"}
      >
        {status === "sending" ? t("contact.sending") : t("contact.submit")}
      </button>
      <p
        className="bd-status"
        data-shipsite-status
        role="status"
        aria-live="polite"
      >
        {note}
      </p>
    </form>
  );
}
