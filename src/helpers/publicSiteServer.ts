import { ApiHelper } from "@churchapps/apphelper";
import { EnvironmentHelper } from "./EnvironmentHelper";
import { isPublicSiteHidden } from "./publicSite";

// Route handlers (robots.txt, sitemap.xml) that don't load the full ConfigHelper config. Tagged by subdomain so the admin toggle's revalidate busts it.
interface PublicSiteInfo {
  church: { id: string; siteId?: string } | null;
  hidden: boolean;
}

export const loadPublicSiteInfo = async (sdSlug: string): Promise<PublicSiteInfo> => {
  let church: PublicSiteInfo["church"] = null;
  EnvironmentHelper.init();
  try {
    // Dev Playwright flips hidePublicSite on and off. A 3600s cache would keep serving an empty sitemap after the flag is cleared.
    const opts = (process.env.NODE_ENV === "production"
      ? { next: { revalidate: 3600, tags: [sdSlug] } }
      : { cache: "no-store" }) as RequestInit;
    const churchResponse = await fetch(ApiHelper.getConfig("MembershipApi")?.url + "/churches/lookup/?subDomain=" + sdSlug, opts);
    church = churchResponse.ok ? await churchResponse.json() : null;
    if (!church?.id) return { church: null, hidden: false };
    const settingsResponse = await fetch(ApiHelper.getConfig("ContentApi")?.url + "/settings/public/" + church.id, opts);
    return { church, hidden: settingsResponse.ok && isPublicSiteHidden(await settingsResponse.json()) };
  } catch {
    return { church, hidden: false };
  }
};

export const loadPublicSiteHidden = async (sdSlug: string) => (await loadPublicSiteInfo(sdSlug)).hidden;
