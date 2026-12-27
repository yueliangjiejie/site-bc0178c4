import type {SiteSpec} from "./spec";

export function openStudio(spec:SiteSpec) {
  try {
    sessionStorage.setItem("iwd.studio.import",JSON.stringify(spec));
    location.assign("/studio/#import");
  } catch {
    window.alert("Allow browser storage to continue with this draft. You can still export HTML.");
  }
}
