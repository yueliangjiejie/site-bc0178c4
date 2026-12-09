import type { PageContent, Route, SiteConfig } from "../../lib/content";
import { LegalDoc } from "../site/LegalDoc";

export function CookiesPage({ content, config }: { content: PageContent; config: SiteConfig; route?: Route }) {
  return <LegalDoc content={content} config={config} />;
}
