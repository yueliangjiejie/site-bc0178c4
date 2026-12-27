"use client";

import { useEffect } from "react";
import { installFunnel, trackPageView, reportLeave } from "@/lib/site-events";

// 每页一次：装上漏斗委托（读工具与付费卡上的 data-shipsite-* 标记），
// 记 page_view，并在离开页面时补发 leave。
export default function SiteEvents() {
  useEffect(() => {
    if (/^\/studio(?:\/|$)/.test(location.pathname)) return;
    installFunnel();
    trackPageView();
    const hidden = () => {
      if (document.visibilityState === "hidden") reportLeave();
    };
    window.addEventListener("pagehide", reportLeave);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("pagehide", reportLeave);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, []);
  return null;
}
