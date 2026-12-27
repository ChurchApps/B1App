import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hasTokenInUrl, scrubEvent } from "../../src/helpers/sentryPrivacy.ts";

describe("Sentry privacy", () => {
  it("removes sign-in tokens anywhere in an event and keeps the rest", () => {
    const event = scrubEvent({
      request: { url: "https://example.org/login?churchId=c1#jwt=aaa.bbb-c" },
      breadcrumbs: [{ data: { from: "/login?auth=inv.123&x=1", to: "/people?author=Sam" } }]
    });
    assert.equal(event.request.url, "https://example.org/login?churchId=c1#jwt=[removed]");
    assert.deepEqual(event.breadcrumbs[0].data, { from: "/login?auth=[removed]&x=1", to: "/people?author=Sam" });
  });

  it("survives an event that points at itself", () => {
    const event: Record<string, unknown> = { a: "#jwt=x" };
    event.self = event;
    assert.equal(scrubEvent(event).a, "#jwt=[removed]");
  });

  it("spots an address that carries a token", () => {
    assert.equal(hasTokenInUrl("https://example.org/login#jwt=abc"), true);
    assert.equal(hasTokenInUrl("https://example.org/login?returnUrl=/x"), false);
  });
});
