import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { LABEL_LANGUAGES, labelLanguage, viewerDateLocale } from "../../src/helpers/language.ts";

it("knows every language in apphelper's Locale", () => {
  const source = readFileSync(new URL("../../node_modules/@churchapps/apphelper/dist/helpers/Locale.js", import.meta.url), "utf8");
  const list = source.match(/supportedLanguages = \[([^\]]*)\]/)![1];
  for (const [, code] of list.matchAll(/"([^"]+)"/g)) assert.ok(LABEL_LANGUAGES.includes(code), code);
});

it("picks the language the labels will be in", () => {
  for (const [browser, expected] of [["en-US", "en"], ["es-MX", "es"], ["nb-NO", "no"], ["zh-HK", "zh-TW"], ["zh-CN", "zh"], ["sw-KE", "en"], ["", "en"]]) assert.equal(labelLanguage(browser), expected, browser);
});

it("formats dates in the language of the labels", () => {
  for (const [church, browser, expected] of [["en-US", "nl-NL", "nl-NL"], ["nl-BE", "nl-NL", "nl-BE"], ["en-GB", "en-US", "en-GB"], ["nl-NL", "en-US", "nl-NL"], ["en-GB", "sw-KE", "en-GB"], ["en-US", undefined, "en-US"]]) assert.equal(viewerDateLocale(church!, browser), expected, `${church} ${browser}`);
});
