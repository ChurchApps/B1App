import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isCrawlerAgent, sentryDsnOptions } from "../../src/helpers/sentryDsn.ts";

describe("sentryDsnOptions", () => {
  it("enables Sentry only when a DSN is configured", () => {
    assert.deepEqual(sentryDsnOptions("https://key@o1.ingest.sentry.io/1"), { dsn: "https://key@o1.ingest.sentry.io/1", enabled: true });
  });

  it("disables Sentry when the DSN is missing or blank", () => {
    assert.deepEqual(sentryDsnOptions(undefined), { dsn: undefined, enabled: false });
    assert.deepEqual(sentryDsnOptions(""), { dsn: undefined, enabled: false });
    assert.deepEqual(sentryDsnOptions("   "), { dsn: undefined, enabled: false });
  });
});

describe("isCrawlerAgent", () => {
  it("recognizes crawlers, including the Play Store checker", () => {
    assert.equal(isCrawlerAgent("PlayStore-Google"), true);
    assert.equal(isCrawlerAgent("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"), true);
  });

  it("keeps real browsers and a missing agent", () => {
    assert.equal(isCrawlerAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1"), false);
    assert.equal(isCrawlerAgent(undefined), false);
  });
});
