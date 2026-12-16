import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { describe, it } from "node:test";
import { NextRequest } from "next/server.js";

// Load the actual middleware with its production cache enabled. Node's TS runner
// needs the same helper aliases that Next normally supplies.
async function productionMiddleware() {
  const env = process.env;
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier.startsWith("@/helpers/")) return next(new URL("../../src/" + specifier.slice(2) + ".ts", import.meta.url).href, context);
      return next(specifier === "next/server" ? "next/server.js" : specifier, context);
    }
  });
  try {
    process.env = { ...env, NODE_ENV: "production", PW_NO_ISR: "" };
    return (await import("../../src/middleware.ts")).middleware;
  } finally {
    hooks.deregister();
    process.env = env;
  }
}

const middleware = await productionMiddleware();
const visit = (host: string) => middleware(new NextRequest("https://" + host + "/", { headers: { host } }));

describe("production site cache", () => {
  for (const endpoint of ["domains", "churches", "settings"]) {
    it("retries malformed " + endpoint + " JSON and caches the recovered result", async (t) => {
      const host = endpoint === "domains" ? "church.example.org" : endpoint + ".b1.church";
      let calls = 0;
      t.mock.method(globalThis, "fetch", async (url: string) => {
        if (url.includes("/" + endpoint + "/") && ++calls === 1) return new Response("{");
        if (url.includes("/domains/")) return Response.json({ subDomain: endpoint });
        if (url.includes("/churches/")) return Response.json({ id: endpoint });
        return Response.json({ hidePublicSite: "true" });
      });
      assert.equal((await visit(host)).status, 200);
      assert.equal((await visit(host)).status, 307);
      assert.equal((await visit(host)).status, 307);
      assert.equal(calls, 2);
    });
  }

  it("continues to cache a confirmed unknown church", async (t) => {
    const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({}));
    assert.equal((await visit("unknown.b1.church")).status, 200);
    assert.equal((await visit("unknown.b1.church")).status, 200);
    assert.equal(fetch.mock.callCount(), 1);
  });
});
