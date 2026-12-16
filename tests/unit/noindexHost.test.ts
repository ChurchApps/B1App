import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isNoindexHost, isNoindexStage } from "../../src/helpers/noindexHost.ts";

describe("isNoindexHost", () => {
  it("matches staging and demosite tenant hosts", () => {
    assert.equal(isNoindexHost("grace.staging.b1.church"), true);
    assert.equal(isNoindexHost("grace.demosite.b1.church"), true);
  });

  it("does not match production church hosts", () => {
    assert.equal(isNoindexHost("grace.b1.church"), false);
    assert.equal(isNoindexHost("www.gracechurch.org"), false);
  });
});

describe("isNoindexStage", () => {
  it("noindexes every non-prod stage without reading the request", () => {
    assert.equal(isNoindexStage("staging"), true);
    assert.equal(isNoindexStage("dev"), true);
    assert.equal(isNoindexStage("demo"), true);
    assert.equal(isNoindexStage("prod"), false);
    assert.equal(isNoindexStage(""), false);
  });

  it("uses the configured stage only when one is not supplied", () => {
    const env = process.env;
    try {
      process.env = { ...env };
      delete process.env.NEXT_STAGE;
      delete process.env.NEXT_PUBLIC_STAGE;
      assert.equal(isNoindexStage(), false);
      process.env.NEXT_STAGE = "staging";
      assert.equal(isNoindexStage(), true);
      process.env.NEXT_PUBLIC_STAGE = "prod";
      assert.equal(isNoindexStage(), false);
    } finally {
      process.env = env;
    }
  });
});
