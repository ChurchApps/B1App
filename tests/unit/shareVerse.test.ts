import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { brandVerseImage } from "../../src/app/[sdSlug]/mobile/helpers/shareVerse.ts";

// ChurchAppsSupport#1782: the church name is drawn on shared Verse of the Day pictures, and a failure never breaks the share.
const original = Object.getOwnPropertyDescriptor(globalThis, "createImageBitmap");
const setBitmap = (fn: unknown) => Object.defineProperty(globalThis, "createImageBitmap", { value: fn, configurable: true, writable: true });
const file = () => new File([new Uint8Array([1, 2, 3])], "verse-of-the-day.jpg", { type: "image/jpeg" });

describe("brandVerseImage", () => {
  afterEach(() => {
    if (original) Object.defineProperty(globalThis, "createImageBitmap", original);
    else delete (globalThis as Record<string, unknown>).createImageBitmap;
  });

  it("returns the same file when there is no church name", async () => {
    setBitmap(() => { throw new Error("should not decode"); });
    const f = file();
    assert.equal(await brandVerseImage(f), f);
    assert.equal(await brandVerseImage(f, ""), f);
    assert.equal(await brandVerseImage(f, "   "), f);
  });

  it("returns the original file when the picture cannot be decoded", async () => {
    setBitmap(async () => { throw new Error("bad image"); });
    const f = file();
    assert.equal(await brandVerseImage(f, "Grace Community Church"), f);
  });

  it("returns the original file when createImageBitmap is missing", async () => {
    delete (globalThis as Record<string, unknown>).createImageBitmap;
    const f = file();
    assert.equal(await brandVerseImage(f, "Grace Community Church"), f);
  });
});
