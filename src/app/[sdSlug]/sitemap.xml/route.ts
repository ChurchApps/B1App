import { NextRequest } from "next/server";
import { ApiHelper } from "@churchapps/apphelper";
import { loadPublicSiteInfo } from "@/helpers/publicSiteServer";
import { pageTreePath } from "@/helpers/pageTreePath";
import { buildOccurrences, eventPageId } from "@/helpers/EventOccurrences";
import { collectCuratedCalendarIds } from "@/components/seo/pageElements";
import { EventHelper } from "@churchapps/helpers";
import type { EventInterface } from "@churchapps/helpers";
import type { PageInterface } from "@/helpers/interfaces";

interface SitemapPage { url?: string; title?: string; }
interface SitemapPost { slug?: string; publishDate?: string; }
interface SitemapSermon { id?: string; publishDate?: string; }
interface SitemapRedirect { fromPath?: string; }

// Same window the pages' Event JSON-LD uses; an event with no date in it is not on any calendar a visitor sees.
const EVENT_WINDOW_DAYS = 180;
const MAX_TREE_PAGES = 50;

const escapeXml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

const getBaseUrl = (request: NextRequest, sdSlug: string) => {
  const host = request.headers.get("x-public-host") || request.headers.get("x-forwarded-host") || request.headers.get("host") || sdSlug + ".b1.church";
  const proto = request.headers.get("x-forwarded-proto") || "https";
  return proto + "://" + host;
};

export async function GET(request: NextRequest, context: { params: Promise<{ sdSlug: string }> }) {
  const { sdSlug } = await context.params;
  const base = getBaseUrl(request, sdSlug);
  const { church, hidden } = await loadPublicSiteInfo(sdSlug);
  if (hidden) {
    return new Response("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n</urlset>", { headers: { "Content-Type": "application/xml", "X-Robots-Tag": "noindex, nofollow" } });
  }
  // path -> lastmod (YYYY-MM-DD) when we know when it last changed
  const urls = new Map<string, string | undefined>([["/", undefined]]);
  const getJson = async (url: string) => {
    const response = await fetch(url, { next: { revalidate: 3600, tags: [sdSlug] } } as RequestInit);
    return response.ok ? response.json() : null;
  };
  const toDate = (value?: string) => {
    const date = value ? new Date(value) : null;
    return date && !isNaN(date.getTime()) ? date.toISOString().substring(0, 10) : undefined;
  };

  try {
    const membershipApi = ApiHelper.getConfig("MembershipApi")?.url;
    const contentApi = ApiHelper.getConfig("ContentApi")?.url;
    const doingApi = ApiHelper.getConfig("DoingApi")?.url;
    if (church?.id) {
      const siteId = church.siteId || "";
      // Independent optional feeds. One unavailable module should not remove other pages.
      const [pagesResult, posts, redirects, sermons, groups, signupPlans] = await Promise.all([
        getJson(contentApi + "/pages/public/" + church.id + (siteId ? "?siteId=" + siteId : "")).catch(() => null),
        siteId ? null : getJson(contentApi + "/posts/public/" + church.id + "?pageSize=50").catch(() => null),
        getJson(contentApi + "/redirects/public/" + church.id).catch(() => null),
        getJson(contentApi + "/sermons/public/" + church.id).catch(() => null),
        getJson(membershipApi + "/groups/public/" + church.id + "/list").catch(() => null),
        getJson(doingApi + "/plans/public/signup/" + church.id).catch(() => null)
      ]);
      const pages: SitemapPage[] = Array.isArray(pagesResult) ? pagesResult : [];
      if (Array.isArray(pagesResult)) {
        // Without a home page "/" redirects to /mobile (see (public)/page.tsx), which robots.txt disallows.
        if (!pages.some((p) => p.url === "/")) urls.delete("/");
        pages.forEach((p) => { if (p.url?.startsWith("/")) urls.set(p.url, undefined); });
      }
      if (Array.isArray(posts) && posts.length > 0) {
        const dates = posts.map((p: SitemapPost) => toDate(p.publishDate)).filter(Boolean) as string[];
        urls.set("/blog", dates.sort().pop());
        posts.forEach((p: SitemapPost) => { if (p.slug) urls.set("/blog/" + p.slug, toDate(p.publishDate)); });
      }
      // A saved redirect replaces a built-in page (see [pageSlug]/page.tsx), so the old path stays out.
      const redirected = new Set((Array.isArray(redirects) ? redirects : []).map((r: SitemapRedirect) => (r.fromPath || "").toLowerCase()));
      const addBuiltIn = (path: string, lastmod?: string) => { if (!urls.has(path) && !redirected.has(path)) urls.set(path, lastmod); };

      // Event pages are only linked from the calendar tiles, which render in the browser.
      const trees = await Promise.all(pages.filter((p) => p.url?.startsWith("/")).slice(0, MAX_TREE_PAGES)
        .map((p) => getJson(contentApi + pageTreePath(church.id, p.url as string, siteId)).catch(() => null) as Promise<PageInterface | null>));
      const calendarIds = Array.from(new Set(trees.flatMap((t) => collectCuratedCalendarIds(t?.sections))));
      if (calendarIds.length > 0) {
        const calendars = await Promise.all(calendarIds.map((id) => getJson(contentApi + "/curatedEvents/public/calendar/" + church.id + "/" + id).catch(() => null)));
        const events = calendars.flatMap((c) => (Array.isArray(c) ? c as EventInterface[] : []));
        await EventHelper.ensureInitialized();
        const now = new Date();
        const occurrences = buildOccurrences(events, now, new Date(now.getTime() + EVENT_WINDOW_DAYS * 24 * 60 * 60 * 1000), 1);
        occurrences.forEach((o) => { const id = eventPageId(o.event); if (id) urls.set("/events/" + encodeURIComponent(id), undefined); });
      }

      if (Array.isArray(sermons)) {
        const recent = (sermons as SitemapSermon[])
          .filter((s) => s.id)
          .sort((a, b) => new Date(b.publishDate || 0).getTime() - new Date(a.publishDate || 0).getTime())
          .slice(0, 50);
        if (recent.length > 0) addBuiltIn("/sermons", toDate(recent[0].publishDate));
        recent.forEach((s) => urls.set("/sermons/" + s.id, toDate(s.publishDate)));
      }

      // The built-in groups and volunteer pages are only worth listing when they have something on them.
      if (Array.isArray(groups) && groups.length > 0) addBuiltIn("/groups");
      if (Array.isArray(signupPlans) && signupPlans.length > 0) addBuiltIn("/volunteer");
    }
  } catch { /* fall back to home page only */ }

  const body = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n"
    + "<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n"
    + Array.from(urls).map(([u, lastmod]) => "  <url><loc>" + escapeXml(base + u) + "</loc>" + (lastmod ? "<lastmod>" + lastmod + "</lastmod>" : "") + "</url>").join("\n")
    + "\n</urlset>";
  return new Response(body, { headers: { "Content-Type": "application/xml" } });
}
