import assert from "node:assert/strict";
import { it } from "node:test";
import { allowRevalidate } from "../../src/helpers/revalidateLimit.ts";

it("allows ordinary saving and stops a loop, per caller and site", () => {
  const now = 1_000_000;
  for (let i = 0; i < 30; i++) assert.equal(allowRevalidate("1.1.1.1|grace", now + i), true);
  assert.equal(allowRevalidate("1.1.1.1|grace", now + 31), false);
  assert.equal(allowRevalidate("2.2.2.2|grace", now + 31), true, "another caller");
  assert.equal(allowRevalidate("1.1.1.1|hope", now + 31), true, "another site");
  assert.equal(allowRevalidate("1.1.1.1|grace", now + 60_000), true, "next minute");
});
