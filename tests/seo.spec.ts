import { test, expect, request as playwrightRequest, type APIRequestContext } from "@playwright/test";
import { DEMO_CHURCH, SEED_PLAYLISTS } from "./helpers/fixtures";
import { getApi, apiCall } from "./helpers/api";

const MAIN_API = process.env.API_BASE || "http://localhost:8084";

// What a crawler sees: the server HTML, before any JavaScript runs.
const metaContent = (html: string, name: string) => html.match(new RegExp(`<meta[^>]*name="${name}"[^>]*content="([^"]*)"`))?.[1];
const titleOf = (html: string) => html.match(/<title>([^<]*)<\/title>/)?.[1];
const h1Count = (html: string) => (html.match(/<h1[\s>]/g) || []).length;
const h1Text = (html: string) => html.match(/<h1[^>]*>([^<]*)</)?.[1];
const jsonLdBlocks = (html: string) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));

// Church sites send their canonical as a Link header from middleware, on whatever host the church is served from.
test.describe("SEO", () => {
  for (const path of ["/", "/about", "/sermons/SER00000007"]) {
    test(`${path} names itself as canonical`, async ({ request, baseURL }) => {
      const response = await request.get(path + "?utm_source=test");
      expect(response.status()).toBe(200);
      expect(response.headers()["link"]).toContain(`<${new URL(path, baseURL).href}>; rel="canonical"`);
    });
  }

  test("the member portal gets no canonical", async ({ request }) => {
    const response = await request.get("/login");
    expect(response.headers()["link"] || "").not.toContain("canonical");
  });

  test("the Bible page renders on the server", async ({ request }) => {
    const response = await request.get("/bible");
    expect(response.status()).toBe(200);
    expect(h1Count(await response.text())).toBe(1);
  });

  test("church pages never fall back to the B1.church product description", async ({ request }) => {
    for (const path of ["/groups", "/groups/small-group", "/blog"]) {
      const html = await (await request.get(path)).text();
      const description = metaContent(html, "description") || "";
      expect(description, path).not.toContain("B1.church");
      expect(description, path).not.toBe("");
    }
  });

  test("a group label page has its own title", async ({ request }) => {
    const home = titleOf(await (await request.get("/")).text());
    const label = titleOf(await (await request.get("/groups/small-group")).text());
    expect(label).toContain("Small Group");
    expect(label).not.toBe(home);
  });

  for (const path of ["/groups", "/volunteer"]) {
    test(`${path} has exactly one h1 in the server HTML`, async ({ request }) => {
      const response = await request.get(path);
      expect(response.status()).toBe(200);
      expect(h1Count(await response.text())).toBe(1);
    });
  }

  // Client components render before the browser loads its labels, so the server HTML used to carry the raw key.
  for (const [path, heading] of [["/groups", "Find a Group"], ["/volunteer", "Volunteer Opportunities"]]) {
    test(`${path} h1 is a real heading, not a locale key`, async ({ request }) => {
      expect(h1Text(await (await request.get(path)).text())).toBe(heading);
    });
  }

  test("an unknown registration event is a real 404", async ({ request }) => {
    const response = await request.get("/register/missing-" + Date.now());
    expect(response.status()).toBe(404);
  });

  test("the sitemap lists the built-in listing pages and sermon dates", async ({ request, baseURL }) => {
    const xml = await (await request.get("/sitemap.xml")).text();
    const entries = [...xml.matchAll(/<url><loc>([^<]*)<\/loc>(?:<lastmod>([^<]*)<\/lastmod>)?<\/url>/g)].map((m) => ({ loc: m[1], lastmod: m[2] }));
    const locs = entries.map((e) => e.loc);
    for (const path of ["/sermons", "/groups", "/volunteer"]) expect(locs, path).toContain(new URL(path, baseURL).href);
    const sermon = entries.find((e) => e.loc.includes("/sermons/SER"));
    expect(sermon?.lastmod).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  // Event pages are only linked from client-rendered calendar tiles, so the sitemap is how crawlers find them.
  test("the sitemap lists the event pages on the church's calendars", async ({ request, baseURL }) => {
    const xml = await (await request.get("/sitemap.xml")).text();
    const events = [...xml.matchAll(/<loc>([^<]*\/events\/[^<]+)<\/loc>/g)].map((m) => m[1]);
    for (const id of ["EVT00000001", "EVT00000016"]) expect(events, id).toContain(new URL("/events/" + id, baseURL).href);
    expect(new Set(events).size).toBe(events.length);
    for (const loc of events) expect((await request.get(new URL(loc).pathname)).status(), loc).toBe(200);
  });

  test("an event page describes itself as an Event", async ({ request }) => {
    const response = await request.get("/events/EVT00000001");
    expect(response.status()).toBe(200);
    const event = jsonLdBlocks(await response.text()).find((b) => b["@type"] === "Event");
    expect(event?.name).toBe("Sunday Morning Service");
    expect(event?.startDate).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(event?.location?.name).toBe("Grace Community Church");
  });

  test("an event with its own location names that place, not the church", async ({ request }) => {
    const api = await getApi("demo", "ContentApi");
    const start = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    const saved = await apiCall(api, "post", `${MAIN_API}/content/events`, [{ groupId: "GRP00000004", title: "Seo Park Picnic " + Date.now(), start, end, allDay: false, visibility: "public", location: "City Park, shelter 3" }]);
    expect(saved.ok()).toBeTruthy();
    const eventId = (await saved.json())[0].id as string;
    try {
      const response = await request.get("/events/" + eventId);
      expect(response.status()).toBe(200);
      const event = jsonLdBlocks(await response.text()).find((b) => b["@type"] === "Event");
      expect(event?.location).toEqual({ "@type": "Place", name: "City Park, shelter 3", address: "City Park, shelter 3" });
    } finally {
      await apiCall(api, "delete", `${MAIN_API}/content/events/${eventId}`);
    }
  });

  // A sermon with only an audio file has no video for a VideoObject to point at.
  test("an audio-only sermon describes itself as an AudioObject", async ({ request }) => {
    const api = await getApi("demo", "ContentApi");
    const title = "Seo audio sermon " + Date.now();
    const audioUrl = `https://example.com/${Date.now()}.mp3`;
    const publishDate = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const saved = await apiCall(api, "post", `${MAIN_API}/content/sermons`, [{ churchId: api.churchId, title, audioUrl, publishDate, playlistId: SEED_PLAYLISTS.SUNDAY_SERMONS.id }]);
    expect(saved.ok()).toBeTruthy();
    const sermonId = (await saved.json())[0].id as string;
    try {
      await request.post("/api/revalidate/" + DEMO_CHURCH.SUBDOMAIN);
      const response = await request.get("/sermons/" + sermonId);
      expect(response.status()).toBe(200);
      const blocks = jsonLdBlocks(await response.text());
      expect(blocks.find((b) => b["@type"] === "VideoObject")).toBeUndefined();
      const audio = blocks.find((b) => b["@type"] === "AudioObject");
      expect(audio?.name).toBe(title);
      expect(audio?.contentUrl).toBe(audioUrl);
    } finally {
      await apiCall(api, "delete", `${MAIN_API}/content/sermons/${sermonId}`);
      await request.post("/api/revalidate/" + DEMO_CHURCH.SUBDOMAIN);
    }
  });

  // The "Download audio" link relays the whole file through this server; a crawler following it on every sermon page
  // would pull every sermon's audio, so robots.txt keeps it off the download routes.
  test("robots.txt keeps crawlers off the sermon audio download link", async ({ request }) => {
    const api = await getApi("demo", "ContentApi");
    const title = "Seo download sermon " + Date.now();
    const publishDate = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const saved = await apiCall(api, "post", `${MAIN_API}/content/sermons`, [{ churchId: api.churchId, title, audioUrl: `https://example.com/${Date.now()}.mp3`, publishDate, playlistId: SEED_PLAYLISTS.SUNDAY_SERMONS.id }]);
    expect(saved.ok()).toBeTruthy();
    const sermonId = (await saved.json())[0].id as string;
    try {
      await request.post("/api/revalidate/" + DEMO_CHURCH.SUBDOMAIN);
      const html = await (await request.get("/sermons/" + sermonId)).text();
      const href = html.match(/data-testid="sermon-download"[^>]*href="([^"]+)"|href="([^"]+)"[^>]*data-testid="sermon-download"/)?.slice(1).find(Boolean);
      expect(href).toBeTruthy();
      const robots = await (await request.get("/robots.txt")).text();
      const disallowed = robots.split("\n").filter((l) => l.startsWith("Disallow:")).map((l) => l.slice(9).trim()).filter(Boolean);
      for (const path of [new URL(href!, "http://x").pathname, "/api/podcast/download"]) {
        expect(disallowed.some((d) => path.startsWith(d)), path).toBe(true);
      }
      expect(disallowed, "the rest of the site stays crawlable").not.toContain("/");
    } finally {
      await apiCall(api, "delete", `${MAIN_API}/content/sermons/${sermonId}`);
      await request.post("/api/revalidate/" + DEMO_CHURCH.SUBDOMAIN);
    }
  });

  test("a video sermon describes itself as a VideoObject", async ({ request }) => {
    const video = jsonLdBlocks(await (await request.get("/sermons/SER00000007")).text()).find((b) => b["@type"] === "VideoObject");
    expect(video?.embedUrl).toContain("youtube.com/embed/");
  });

  test("an unknown stream page is a real 404", async ({ request }) => {
    const response = await request.get("/stream/missing-" + Date.now());
    expect(response.status()).toBe(404);
  });

  // The page's own heading is the h1; a Find a Group element placed on it is a section.
  test("a website page with a Find a Group element has one h1", async ({ request }) => {
    const html = await (await request.get("/ministries")).text();
    expect(html).toContain("Find a Group");
    expect(h1Count(html)).toBe(1);
    expect(h1Text(html)).toBe("Ministries");
  });

  test.describe("a members-only website page", () => {
    const url = "/seo-members-" + Date.now();
    let api: APIRequestContext;
    let headers: Record<string, string>;
    let pageId: string;

    test.beforeAll(async () => {
      api = await playwrightRequest.newContext();
      const login = await (await api.post(`${MAIN_API}/membership/users/login`, { data: { email: "demo@b1.church", password: "password" } })).json();
      const church = login.userChurches.find((c: { church?: { id?: string } }) => c.church?.id === "CHU00000001");
      headers = { Authorization: `Bearer ${church.apis.find((a: { keyName: string }) => a.keyName === "ContentApi").jwt}`, "Content-Type": "application/json" };
      const pages = await (await api.post(`${MAIN_API}/content/pages`, { headers, data: [{ url, title: "Prayer Team Roster", layout: "headerFooter", visibility: "members" }] })).json();
      pageId = pages[0].id;
    });

    test.afterAll(async () => {
      if (pageId) await api.delete(`${MAIN_API}/content/pages/${pageId}`, { headers });
      await api.dispose();
    });

    // Visitors get the sign-in gate with a 200, which is the same thin page on every members-only URL.
    test("is noindex and not titled with the church name twice", async ({ request }) => {
      const response = await request.get(url);
      expect(response.status()).toBe(200);
      const html = await response.text();
      expect(metaContent(html, "robots")).toBe("noindex, follow");
      expect(titleOf(html)).toBe("Grace Community Church");
    });

    test("is not in the sitemap", async ({ request }) => {
      const xml = await (await request.get("/sitemap.xml", { headers: { "Cache-Control": "no-cache" } })).text();
      expect(xml).not.toContain(url + "</loc>");
    });
  });

  test("an unknown volunteer plan is a real 404", async ({ request }) => {
    const response = await request.get("/volunteer/missing-" + Date.now());
    expect(response.status()).toBe(404);
  });

  // Registration, guest and sign-up pages are client components whose titles were h4–h6.
  for (const [path, heading] of [["/register/EVT00000015", "Vacation Bible School"], ["/register/EVT00000001", "Registration is not available for this event."], ["/guest-register", "Guest registration is not enabled for this church."], ["/volunteer/PLA00000001", "Upcoming Worship Schedule"]]) {
    test(`${path} has one h1 in the server HTML`, async ({ request }) => {
      const html = await (await request.get(path)).text();
      expect(h1Count(html)).toBe(1);
      expect(h1Text(html)).toBe(heading);
    });
  }

  test("the guest sign-up page is noindex while sign-up is off", async ({ request }) => {
    expect(metaContent(await (await request.get("/guest-register")).text(), "robots")).toBe("noindex, follow");
  });

  test.describe("a blog post", () => {
    const slug = "seo-blog-post-" + Date.now();
    const publishDate = "2026-10-01T12:00:00.000Z";
    let api: APIRequestContext;
    let headers: Record<string, string>;
    let postId: string;

    test.beforeAll(async () => {
      api = await playwrightRequest.newContext();
      const login = await (await api.post(`${MAIN_API}/membership/users/login`, { data: { email: "demo@b1.church", password: "password" } })).json();
      const church = login.userChurches.find((c: { church?: { id?: string } }) => c.church?.id === "CHU00000001");
      headers = { Authorization: `Bearer ${church.apis.find((a: { keyName: string }) => a.keyName === "ContentApi").jwt}`, "Content-Type": "application/json" };
      const posts = await (await api.post(`${MAIN_API}/content/posts`, { headers, data: [{ title: "Seo Blog Post", slug, excerpt: "Why posts need dates.", content: "# A heading in the body\n\nThe body of the post.\n\n```\n# comment\n```", publishDate }] })).json();
      postId = posts[0].id;
    });

    test.afterAll(async () => {
      if (postId) await api.delete(`${MAIN_API}/content/posts/${postId}`, { headers });
      await api.dispose();
    });

    test("is in the sitemap with its publish date", async ({ request, baseURL }) => {
      // no-cache: the route's API fetches are cached for an hour and this post is seconds old.
      const xml = await (await request.get("/sitemap.xml", { headers: { "Cache-Control": "no-cache" } })).text();
      const lastmod = (path: string) => xml.match(new RegExp(`<loc>${new URL(path, baseURL).href}</loc><lastmod>([^<]*)</lastmod>`))?.[1];
      expect(lastmod("/blog/" + slug)).toBe("2026-10-01");
      expect(lastmod("/blog")).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    test("has one h1, even with a heading in the body", async ({ request }) => {
      const html = await (await request.get("/blog/" + slug)).text();
      expect(h1Count(html)).toBe(1);
      expect(h1Text(html)).toBe("Seo Blog Post");
    });

    test("leaves a # line inside a code block alone", async ({ request }) => {
      const html = await (await request.get("/blog/" + slug)).text();
      expect(html).toContain("# comment");
      expect(html).not.toContain("## comment");
    });
  });

  // A church without a website home page sends "/" to the app, so the sitemap must not list it.
  test("the sitemap leaves out a home page that redirects to the app", async ({ request, baseURL }) => {
    const accra = new URL(baseURL!);
    accra.hostname = accra.hostname.replace(/^grace\./, "accra.");
    const home = await request.get(accra.origin + "/", { maxRedirects: 0 });
    expect(home.status()).toBe(307);
    const xml = await (await request.get(accra.origin + "/sitemap.xml")).text();
    expect(xml).toContain("<urlset");
    expect(xml).not.toContain(`<loc>${accra.origin}/</loc>`);
  });
});
