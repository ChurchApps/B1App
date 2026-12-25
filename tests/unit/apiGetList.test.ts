import assert from "node:assert/strict";
import { it } from "node:test";
import { ApiHelper } from "@churchapps/helpers";
import { apiGetList } from "../../src/helpers/apiGetList.ts";

it("loads a list from the requested API without changing its items or order", async (t) => {
  const rows = [{ id: "two" }, { id: "one" }];
  const get = t.mock.method(ApiHelper, "get", async () => rows);
  assert.equal(await apiGetList("/groups/my", "MembershipApi"), rows);
  assert.deepEqual(get.mock.calls[0].arguments, ["/groups/my", "MembershipApi"]);
});

it("treats an empty or non-list response as an empty list", async (t) => {
  const get = t.mock.method(ApiHelper, "get");
  for (const response of [null, undefined, {}, "empty", []]) {
    get.mock.mockImplementationOnce(async () => response);
    assert.deepEqual(await apiGetList("/groups/my", "MembershipApi"), []);
  }
});

it("preserves request failures so the caller can retry", async (t) => {
  const error = new Error("unavailable");
  t.mock.method(ApiHelper, "get", async () => { throw error; });
  await assert.rejects(apiGetList("/groups/my", "MembershipApi"), error);
});
