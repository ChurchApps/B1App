import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

// Issue 834: a locale sync wrote English text into nl.json, and later syncs only add missing keys, so
// Dutch members kept seeing English. A phrase of three or more words must not equal its English source.
// Missing keys are fine: en.json gains keys between syncs.
const TRANSLATED = ["nl"];
// Keys whose text really is the same in both languages.
const SAME_TEXT: string[] = [];

const root = join(import.meta.dirname, "..", "..");

const flatten = (obj: object, prefix = "", out: Record<string, string> = {}) => {
  for (const [key, value] of Object.entries(obj)) {
    if (value && typeof value === "object") flatten(value, prefix + key + ".", out);
    else out[prefix + key] = String(value);
  }
  return out;
};

const load = (lang: string) => flatten(JSON.parse(readFileSync(join(root, `public/locales/${lang}.json`), "utf8")));
const wordCount = (text: string) => text.replace(/\{+[^{}]*\}+/g, " ").split(/\s+/).filter((word) => /\p{L}{2}/u.test(word)).length;

describe("translated labels", () => {
  for (const lang of TRANSLATED) {
    it(`${lang}.json has no phrases left in English`, () => {
      const en = load("en");
      const translated = load(lang);
      const untranslated = Object.keys(en).filter((k) => translated[k] === en[k] && wordCount(en[k]) >= 3 && !SAME_TEXT.includes(k));
      assert.deepEqual(untranslated, []);
    });
  }
});
