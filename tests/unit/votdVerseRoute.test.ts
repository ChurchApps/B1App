import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { GET } from "../../src/app/[sdSlug]/mobile/votd-verse/[day]/[language]/route.ts";
import { loadDailyVerse } from "../../src/app/[sdSlug]/mobile/helpers/dailyVerses.ts";

const get = (day: string, language: string) => GET(new Request("http://localhost"), { params: Promise.resolve({ sdSlug: "grace", day, language }) });

describe("translated daily verse", () => {
  it("returns one day's verse from the language's Bible", async (t) => {
    const request = t.mock.method(globalThis, "fetch", async () => Response.json({ verses: { 350: { reference: "Isaías 9:6", text: "Porque nos nacerá un niño", html: "<b>x</b>" } } }));
    const res = await get("350", "es");
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { reference: "Isaías 9:6", text: "Porque nos nacerá un niño" });
    assert.equal(request.mock.calls[0].arguments[0], "https://churchapps.github.io/VotdContent/v2/verses/es/vbl.json");
  });

  it("rejects bad days and languages without calling VotdContent", async (t) => {
    const request = t.mock.method(globalThis, "fetch", async () => Response.json({}));
    for (const [day, language] of [["0", "es"], ["367", "es"], ["1x", "es"], ["1", "en"], ["1", "toString"]]) assert.equal((await get(day, language)).status, 404);
    assert.equal(request.mock.callCount(), 0);
  });

  it("reports an outage or a missing day as unavailable", async (t) => {
    const replies = [() => new Response(null, { status: 404 }), () => Response.json({ verses: {} }), () => { throw Error("offline"); }];
    t.mock.method(globalThis, "fetch", async () => replies.shift()!());
    for (let i = 0; i < 3; i++) assert.equal((await get("350", "es")).status, 502);
  });

  it("asks for the member's language and uses English when there is none", async (t) => {
    const calls: string[] = [];
    t.mock.method(globalThis, "fetch", async (url: string) => {
      calls.push(url);
      if (url === "/mobile/votd-verse/1/zh") return Response.json({ text: "translated", reference: "ref" });
      return url.startsWith("/mobile/") ? new Response(null, { status: 404 }) : Response.json([{ verseKey: "MAT.5.6", content: "english" }]);
    });
    const day = new Date(2026, 0, 1);
    assert.deepEqual(await loadDailyVerse(day, "zh-TW"), { text: "translated", reference: "ref" });
    assert.equal((await loadDailyVerse(day, "pl")).text, "english");
    await loadDailyVerse(day, "nb-NO");
    assert.ok(calls.includes("/mobile/votd-verse/1/no"));
    calls.length = 0;
    assert.equal((await loadDailyVerse(day, "en")).text, "english");
    assert.equal(calls.length, 1);
  });
});
