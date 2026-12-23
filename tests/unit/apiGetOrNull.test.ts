import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { ApiHelper } from "@churchapps/helpers";
import { apiGetOrNull } from "../../src/helpers/apiGetOrNull.ts";

ApiHelper.apiConfigs = [{ keyName: "DoingApi", url: "http://api.test", jwt: "J", permissions: [] }];
const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });
const answer = (body: string, status: number) => { globalThis.fetch = async () => new Response(body, { status }); };

describe("apiGetOrNull", () => {
  it("returns the record, or null when the Api says there is none for this person", async () => {
    answer('{"id":"P1"}', 200);
    assert.deepEqual(await apiGetOrNull("/plans/P1", "DoingApi"), { id: "P1" });
    answer("null", 200);
    assert.equal(await apiGetOrNull("/plans/P1", "DoingApi"), null);
    for (const status of [401, 403, 404]) {
      answer("{}", status);
      assert.equal(await apiGetOrNull("/plans/P1", "DoingApi"), null, String(status));
    }
  });

  it("throws when the Api could not answer, so a failure is never shown as 'not found'", async () => {
    for (const status of [429, 500, 503]) {
      answer("{}", status);
      await assert.rejects(apiGetOrNull("/plans/P1", "DoingApi"));
    }
    globalThis.fetch = async () => { throw new TypeError("Failed to fetch"); };
    await assert.rejects(apiGetOrNull("/plans/P1", "DoingApi"));
  });
});
