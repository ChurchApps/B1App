import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { JSDOM } from "jsdom";
import { highlightBibleVerses, parseBibleLink } from "../../src/helpers/bibleLink.ts";

// ChurchAppsSupport#1807: a link to /bible or /mobile/bible can name the passage to open.
const parse = (query: string) => parseBibleLink(new URLSearchParams(query));

describe("parseBibleLink", () => {
  it("reads a full link", () => {
    assert.deepEqual(parse("book=REV&chapter=21&verse=5-7&version=59"), { book: "REV", chapter: "21", versionId: 59, verseStart: 5, verseEnd: 7 });
  });

  it("upper-cases the book and accepts numbered books", () => {
    assert.deepEqual(parse("book=rev&chapter=3"), { book: "REV", chapter: "3" });
    assert.deepEqual(parse("book=1co&chapter=13"), { book: "1CO", chapter: "13" });
  });

  it("opens chapter 1 when only the book is given", () => {
    assert.deepEqual(parse("book=PSA"), { book: "PSA", chapter: "1" });
  });

  it("takes a single verse or a range, and a reversed range as one verse", () => {
    assert.deepEqual(parse("book=JHN&chapter=3&verse=16"), { book: "JHN", chapter: "3", verseStart: 16, verseEnd: 16 });
    assert.deepEqual(parse("book=JHN&chapter=3&verse=16-18"), { book: "JHN", chapter: "3", verseStart: 16, verseEnd: 18 });
    assert.deepEqual(parse("book=JHN&chapter=3&verse=18-16"), { book: "JHN", chapter: "3", verseStart: 18, verseEnd: 18 });
  });

  it("ignores a verse without a book or chapter", () => {
    assert.deepEqual(parse("verse=5-7"), {});
    assert.deepEqual(parse("version=59&verse=5"), { versionId: 59 });
  });

  it("drops junk without throwing", () => {
    assert.deepEqual(parse("book=<script>&chapter=0&version=-1&verse=5-"), {});
    assert.deepEqual(parse("chapter=abc&verse=0"), {});
    assert.deepEqual(parse(""), {});
    assert.deepEqual(parseBibleLink({ get: () => null }), {});
  });
});

const reader = (verses: number[]) => {
  const dom = new JSDOM(`<div id="c">${verses.map((v) => `<span class="yv-v" v="${v}">v${v}</span>`).join("")}<span class="yv-v" v="6">split</span></div>`);
  const container = dom.window.document.getElementById("c") as unknown as HTMLElement;
  const scrolled: string[] = [];
  (dom.window.HTMLElement.prototype as unknown as { scrollIntoView: () => void }).scrollIntoView = function (this: HTMLElement) { scrolled.push(this.getAttribute("v") || ""); };
  return { dom, container, scrolled };
};
const tinted = (c: HTMLElement) => Array.from(c.querySelectorAll(".b1-verse-link")).map((e) => e.getAttribute("v"));

describe("highlightBibleVerses", () => {
  it("tints the range, including a verse split across wrappers, and scrolls to the first verse", () => {
    const { container, scrolled } = reader([3, 4, 5, 6, 7, 8]);
    const cleanup = highlightBibleVerses(container, 5, 7);
    assert.deepEqual(tinted(container), ["5", "6", "7", "6"]);
    assert.deepEqual(scrolled, ["5"]);
    cleanup();
    assert.deepEqual(tinted(container), []);
  });

  it("waits for the chapter to render", async () => {
    const { dom, container } = reader([]);
    const cleanup = highlightBibleVerses(container, 2, 2);
    assert.deepEqual(tinted(container), []);
    const span = dom.window.document.createElement("span");
    span.className = "yv-v";
    span.setAttribute("v", "2");
    container.appendChild(span);
    await new Promise((r) => setTimeout(r, 0));
    assert.deepEqual(tinted(container), ["2"]);
    cleanup();
  });

  it("leaves the markup alone when the verse is not there", () => {
    const { container, scrolled } = reader([1, 2, 3]);
    const before = container.innerHTML;
    const cleanup = highlightBibleVerses(container, 40, 41);
    assert.equal(container.innerHTML, before);
    assert.deepEqual(scrolled, []);
    cleanup();
    assert.equal(container.innerHTML, before);
  });
});
