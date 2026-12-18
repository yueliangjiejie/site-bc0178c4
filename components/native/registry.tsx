import type { ComponentType } from "react";

import { localePublicPath, normalizeRoutePath, siteConfig } from "../../lib/site-config";
import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import ArticlePage from "./ArticlePage";
import BuilderPage from "./BuilderPage";
import ContactPage from "./ContactPage";
import CookiesPage from "./CookiesPage";
import GeoWorkbenchPage from "./GeoWorkbenchPage";
import PaymentFeesPage from "./PaymentFeesPage";
import PricingPage from "./PricingPage";
import PrivacyPage from "./PrivacyPage";
import RefundPage from "./RefundPage";
import TermsPage from "./TermsPage";

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/about/": ArticlePage,
  "/builder/": BuilderPage,
  "/contact/": ContactPage,
  "/cookies/": CookiesPage,
  "/cost-guide/": ArticlePage,
  "/updates/": ArticlePage,
  "/geo-workbench/": GeoWorkbenchPage,
  "/launch-checklist/": ArticlePage,
  "/methodology/": ArticlePage,
  "/payment-fees/": PaymentFeesPage,
  "/pricing/": PricingPage,
  "/saas-vs-wordpress/": ArticlePage,
  "/privacy/": PrivacyPage,
  "/refund/": RefundPage,
  "/terms/": TermsPage,
};

// Locale routes (e.g. /zh/pricing/) render the same native page as the primary
// route they translate; the localized content/<code>-*.json copy drives the text.
// The map's literal keys carry trailing slashes ("/pricing/"), so look the
// source route up with its raw path first, then the normalized one.
for (const locale of siteConfig.locales ?? []) {
  for (const route of locale.routes) {
    const source = route.translates || route.path;
    const component = nativeRoutes[source] ?? nativeRoutes[normalizeRoutePath(source)];
    if (component) nativeRoutes[normalizeRoutePath(localePublicPath(locale.code, route.path))] = component;
  }
}

