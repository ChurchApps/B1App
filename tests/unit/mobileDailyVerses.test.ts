import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import calendar from "../../src/app/[sdSlug]/mobile/helpers/dailyReferences.json" with { type: "json" };
import { verseShareText } from "../../src/app/[sdSlug]/mobile/helpers/shareVerse.ts";
import { dailyReference, getDayOfYear, loadDailyVerse } from "../../src/app/[sdSlug]/mobile/helpers/dailyVerses.ts";

describe("getDayOfYear", () => {
  it("counts calendar days regardless of time of day or DST", () => {
    assert.equal(getDayOfYear(new Date(2026, 0, 1, 0, 30)), 1);
    assert.equal(getDayOfYear(new Date(2026, 2, 9, 0, 30)), 68);
    assert.equal(getDayOfYear(new Date(2026, 11, 31, 23, 59)), 365);
  });
});

describe("daily verse lookup", () => {
  it("ships only references for all 366 calendar days, including both ranges", () => {
    const assets = new URL("../../public/votd/", import.meta.url);
    if (existsSync(assets)) {
      const files = readdirSync(assets, { recursive: true });
      assert.deepEqual(files.filter(file => file.endsWith(".json")), []);
    }
    const source = readFileSync(new URL("../../src/app/[sdSlug]/mobile/helpers/dailyVerses.ts", import.meta.url), "utf8");
    assert.doesNotMatch(source, /\bFALLBACK\b|verses\.json|\btext:\s*["'`][^"'`]+["'`]/);
    assert.equal(calendar.length, 366);
    assert.equal(calendar.filter(row => row.length === 3).length, 2);
    calendar.forEach(([reference, start, end, ...extra], i) => {
      const date = new Date(2028, 0, i + 1);
      assert.deepEqual(dailyReference(date), { reference, text: "" });
      assert.match(reference, /^(?:[123] )?[A-Za-z]+ \d+:\d+(?:-\d+)?$/);
      assert.match(start, /^[A-Z1-3]{3}\.\d+\.\d+$/);
      if (end) {
        const [book, chapter, verse] = start.split(".");
        assert.equal(end, `${book}.${chapter}.${Number(verse) + 1}`);
      }
      assert.equal(extra.length, 0);
    });
  });

  it("looks up a single hosted passage with no cookies, referrer, or caching", async (t) => {
    const previous = process.env.NEXT_PUBLIC_STAGE;
    t.after(() => {
      if (previous === undefined) delete process.env.NEXT_PUBLIC_STAGE;
      else process.env.NEXT_PUBLIC_STAGE = previous;
    });
    const calls: [string, RequestInit | undefined][] = [];
    t.mock.method(globalThis, "fetch", async (url: string, options?: RequestInit) => {
      calls.push([url, options]);
      return Response.json([{ verseKey: "MAT.5.6", content: "  served remotely  " }]);
    });
    for (const stage of ["prod", "selfhost"]) {
      process.env.NEXT_PUBLIC_STAGE = stage;
      assert.deepEqual(await loadDailyVerse(new Date(2026, 0, 1)), { text: "served remotely", reference: "Matthew 5:6 (WEB)" });
    }
    assert.equal(calls.length, 2);
    const path = "/content/bibles/9879dbb7cfe39e4d-01/verses/MAT.5.6-MAT.5.6";
    assert.deepEqual(calls.map(([url]) => url), ["https://api.churchapps.org" + path, "/api" + path]);
    for (const [, options] of calls) {
      assert.equal(options?.credentials, "omit");
      assert.equal(options?.cache, "no-store");
      assert.equal(options?.referrerPolicy, "no-referrer");
      assert.equal(options?.redirect, "error");
      assert.equal(options?.headers, undefined);
    }
  });

  it("requests a complete range and restores verse order", async (t) => {
    const request = t.mock.method(globalThis, "fetch", async () => Response.json([
      { verseKey: "1JN.2.16", content: "second" },
      { verseKey: "1JN.2.15", content: "first" }
    ]));
    const result = await loadDailyVerse(new Date(2026, 0, 6));
    assert.deepEqual(result, { text: "first second", reference: "1 John 2:15-16 (WEB)" });
    assert.match(String(request.mock.calls[0].arguments[0]), /\/verses\/1JN\.2\.15-1JN\.2\.16$/);
  });

  it("shows the intended reference on outages, mismatches and partial responses", async (t) => {
    const responses = [
      new Response(null, { status: 503 }),
      Response.json([{ verseKey: "1JN.2.15", content: "incomplete" }]),
      Response.json([{ verseKey: "other", content: "wrong" }, { verseKey: "1JN.2.16", content: "second" }]),
      Response.json([{ verseKey: "1JN.2.15", content: 3 }, { verseKey: "1JN.2.16", content: "second" }])
    ];
    t.mock.method(globalThis, "fetch", async () => {
      if (!responses.length) throw Error("offline");
      return responses.shift();
    });
    for (let i = 0; i < 5; i++) {
      const result = await loadDailyVerse(new Date(2026, 0, 6));
      assert.deepEqual(result, { reference: "1 John 2:15-16", text: "" });
      assert.equal(verseShareText(result), result.reference);
    }
  });
});
