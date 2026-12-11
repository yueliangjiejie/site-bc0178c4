"use client";

import { useEffect } from "react";

// The owner's GA4 tag, production builds only, loaded after the page is
// interactive so it never stands between the visitor and the tool.
export default function Analytics({ ga4Id, enabled }: { ga4Id: string | null; enabled: boolean }) {
  useEffect(() => {
    if (!enabled || !ga4Id) return;
    const w = window as unknown as { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void };
    w.dataLayer = w.dataLayer ?? [];
    // GA4 reads each dataLayer entry as the caller's arguments object; a
    // rest-parameter wrapper pushes one nested array and loses the event.
    w.gtag =
      w.gtag ??
      function () {
        w.dataLayer?.push(arguments);
      };
    w.gtag("js", new Date());
    w.gtag("config", ga4Id);
    const id = `ga4-${ga4Id}`;
    if (document.getElementById(id)) return;
    const script = document.createElement("script");
    script.id = id;
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4Id)}`;
    document.head.appendChild(script);
  }, [enabled, ga4Id]);
  return null;
}
