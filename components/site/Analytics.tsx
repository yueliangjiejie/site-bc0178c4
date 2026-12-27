"use client";

import { useEffect } from "react";
import { siteConfig } from "@/lib/site-config";

type AnalyticsTags = {
  ga4?: string;
  clarity?: string;
  gtm?: string;
  cloudflare?: string;
  plausible?: { src?: string; domain?: string };
};

// The owner's analytics tags, production builds only, loaded after the page is
// interactive so nothing stands between the visitor and the tool. The tags
// themselves come from lib/site-config.json (key analyticsTags); this file
// hard-codes only the vendors' fixed bootstrap addresses.
function loadTags(tags: AnalyticsTags) {
  const w = window as unknown as {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
  };

  const appendScript = (id: string, src: string, attrs?: Record<string, string>) => {
    if (document.getElementById(id)) return;
    const script = document.createElement("script");
    script.id = id;
    script.async = true;
    script.src = src;
    for (const [key, value] of Object.entries(attrs ?? {})) {
      script.setAttribute(key, value);
    }
    document.head.appendChild(script);
  };

  // GA4 reads each dataLayer entry as the caller's arguments object; a
  // rest-parameter wrapper pushes one nested array and loses the event.
  if (tags.ga4) {
    w.dataLayer = w.dataLayer ?? [];
    w.gtag =
      w.gtag ??
      function () {
        w.dataLayer?.push(arguments);
      };
    w.gtag("js", new Date());
    w.gtag("config", tags.ga4);
    appendScript(
      `ga4-${tags.ga4}`,
      `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tags.ga4)}`,
    );
  }

  if (tags.clarity) {
    w.clarity =
      w.clarity ??
      function () {
        w.clarity?.q?.push(arguments);
      };
    w.clarity.q = w.clarity.q ?? [];
    appendScript(`clarity-${tags.clarity}`, `https://www.clarity.ms/tag/${encodeURIComponent(tags.clarity)}`);
  }

  if (tags.gtm) {
    w.dataLayer = w.dataLayer ?? [];
    w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
    appendScript(
      `gtm-${tags.gtm}`,
      `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(tags.gtm)}`,
    );
  }

  if (tags.cloudflare) {
    appendScript("cloudflare-insights", "https://static.cloudflareinsights.com/beacon.min.js", {
      "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }),
    });
  }

  // The Plausible address is owner-configured (a self-hosted proxy may serve
  // it), so it is read from the config, never written here.
  if (tags.plausible?.src && tags.plausible?.domain) {
    appendScript("plausible", tags.plausible.src, {
      "data-domain": tags.plausible.domain,
    });
  }
}

export default function Analytics() {
  const enabled = process.env.NEXT_PUBLIC_BUILD_ENV === "production";
  useEffect(() => {
    if (/^\/studio(?:\/|$)/.test(location.pathname)) return;
    if (!enabled) return;
    loadTags(((siteConfig as { analyticsTags?: AnalyticsTags }).analyticsTags ?? {}));
  }, [enabled]);
  return null;
}
