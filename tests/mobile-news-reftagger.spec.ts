import { test, expect, request, type APIRequestContext } from "@playwright/test";
import { DEMO_CHURCH } from "./helpers/fixtures";

// The app runs the church's Custom JavaScript once, in the mobile layout, before any post is
// fetched. RefTagger scans the page only when it loads, so a post opened afterwards must ask it
// to tag again (the app side of the public blog fix in public-blog.spec.ts).
// RefTagger.js is stubbed so the spec doesn't depend on the third-party CDN.

const API = process.env.API_BASE || "http://localhost:8084";
const BASE_URL = process.env.BASE_URL || "http://grace.localtest.me:3301";
const SLUG = `meaning-of-baptism-${Date.now().toString(36)}`;

const REFTAGGER_SNIPPET = `<script>
var refTagger = { settings: { bibleVersion: 'NKJV' } };
(function(d, t) {
  var g = d.createElement(t), s = d.getElementsByTagName(t)[0];
  g.src = 'https://api.reftagger.com/v2/RefTagger.js';
  s.parentNode.insertBefore(g, s);
}(document, 'script'));
</script>`;

const REFTAGGER_STUB = `!function(e,t){e.refTaggerCallback||(e.refTagger=t())}(this,function(){
  window.refTaggerCallback = function(){};
  var lib = {
    settings: (window.refTagger && window.refTagger.settings) || {},
    tag: function(){
      document.querySelectorAll("p").forEach(function(p){
        if (p.querySelector("a.rtBibleRef")) return;
        p.innerHTML = p.innerHTML.replace(/Matthew 28:19-20/g, '<a class="rtBibleRef" href="#">$&</a>');
      });
    }
  };
  setTimeout(function(){ lib.tag(); }, 0);
  return lib;
});`;

test.describe.serial("Mobile news — RefTagger", () => {
  let ctx: APIRequestContext;
  let headers: Record<string, string>;
  let styleBackup: Record<string, unknown>;
  let postId: string | undefined;

  test.beforeAll(async () => {
    ctx = await request.newContext();
    const login = await (await ctx.post(`${API}/membership/users/login`, { data: { email: "demo@b1.church", password: "password" } })).json();
    const uc = (login.userChurches as { church?: { id?: string }; jwt: string; apis: { keyName: string; jwt: string }[] }[]).find((c) => c.church?.id === DEMO_CHURCH.ID)!;
    const jwt = uc.apis.find((a) => a.keyName === "ContentApi")?.jwt || uc.jwt;
    headers = { Authorization: `Bearer ${jwt}`, "Content-Type": "application/json" };
    styleBackup = await (await ctx.get(`${API}/content/globalStyles`, { headers })).json();
    await ctx.post(`${API}/content/globalStyles`, { headers, data: [{ ...styleBackup, customJS: REFTAGGER_SNIPPET }] });
    const posts = await (await ctx.post(`${API}/content/posts`, {
      headers,
      data: [{ title: "The Meaning of Baptism", slug: SLUG, excerpt: "Why we baptize.", content: "Jesus sent his disciples out in Matthew 28:19-20 to baptize the nations.", publishDate: new Date(Date.now() - 60000).toISOString() }]
    })).json();
    postId = posts?.[0]?.id;
    await ctx.post(`${BASE_URL}/api/revalidate/${DEMO_CHURCH.SUBDOMAIN}`);
  });

  test.afterAll(async () => {
    await ctx.post(`${API}/content/globalStyles`, { headers, data: [styleBackup] });
    if (postId) await ctx.delete(`${API}/content/posts/${postId}`, { headers });
    await ctx.post(`${BASE_URL}/api/revalidate/${DEMO_CHURCH.SUBDOMAIN}`);
    await ctx.dispose();
  });

  test("tags verses in a post opened from News", async ({ page }) => {
    await page.route("https://api.reftagger.com/**", (route) => route.fulfill({ contentType: "application/javascript", body: REFTAGGER_STUB }));
    await page.goto("/mobile/news");
    const row = page.getByTestId("news-row").filter({ hasText: "The Meaning of Baptism" });
    await expect(row).toBeVisible({ timeout: 20000 });
    // The library loaded on the list screen, before the post was opened.
    await expect.poll(() => page.evaluate(() => typeof (window as Window & { refTagger?: { tag?: () => void } }).refTagger?.tag)).toBe("function");

    await row.click();
    await expect(page).toHaveURL(new RegExp(`/mobile/news/${SLUG}$`), { timeout: 15000 });
    await expect(page.getByText("to baptize the nations")).toBeVisible({ timeout: 20000 });
    await expect(page.locator("a.rtBibleRef", { hasText: "Matthew 28:19-20" })).toBeVisible();
  });
});
