import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { describe, it } from "node:test";
import { NextRequest } from "next/server.js";
import { churchLookupTtl } from "../../src/helpers/publicSite.ts";

// Load the actual middleware with its production cache enabled. Node's TS runner
// needs the same helper aliases that Next normally supplies.
async function productionMiddleware(stage = "prod") {
  const env = process.env;
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier.startsWith("@/helpers/")) return next(new URL("../../src/" + specifier.slice(2) + ".ts", import.meta.url).href, context);
      return next(specifier === "next/server" ? "next/server.js" : specifier, context);
    }
  });
  try {
    process.env = { ...env, NODE_ENV: "production", PW_NO_ISR: "", NEXT_PUBLIC_STAGE: stage };
    return (await import("../../src/middleware.ts?stage=" + stage)).middleware;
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

it("self-host church lookups never retain a pre-signup 200 with an empty body object", () => {
  const stage = process.env.NEXT_PUBLIC_STAGE;
  try {
    process.env.NEXT_PUBLIC_STAGE = "selfhost";
    for (const ttl of [0, 300, 3600]) assert.equal(churchLookupTtl(ttl), 0);
    for (const hostedStage of ["demo", "prod"]) {
      process.env.NEXT_PUBLIC_STAGE = hostedStage;
      for (const ttl of [0, 300, 3600]) assert.equal(churchLookupTtl(ttl), ttl);
    }
  } finally {
    if (stage === undefined) delete process.env.NEXT_PUBLIC_STAGE;
    else process.env.NEXT_PUBLIC_STAGE = stage;
  }
});

it("self-host middleware retries an empty pre-signup lookup and caches the new church settings", async (t) => {
  const selfhost = await productionMiddleware("selfhost");
  const host = "church.b1.church";
  const request = () => selfhost(new NextRequest("https://" + host + "/", { headers: { host } }));
  let lookups = 0;
  t.mock.method(globalThis, "fetch", async (url: string) => {
    if (url.includes("/churches/")) return Response.json(++lookups === 1 ? {} : { id: "church" });
    return Response.json({ hidePublicSite: "true" });
  });
  assert.equal((await request()).status, 200);
  assert.equal((await request()).status, 307);
  assert.equal((await request()).status, 307);
  assert.equal(lookups, 2);
});

it("reserves GET and HEAD /install only on the verified ChurchApps domain", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: string) => url.includes("/domains/") ? Response.json({ subDomain: "churchapps" }) : Response.json({}));
  const request = (host: string, method = "GET") => new NextRequest("https://" + host + "/install?ignored=1", {
    method, headers: { host, "x-church-host": "churchapps.org" }
  });
  for (const host of ["churchapps.org", "churchapps.b1.church"]) {
    for (const method of ["GET", "HEAD"]) {
      const response = await middleware(request(host, method));
      assert.equal(response.status, 307);
      assert.equal(response.headers.get("location"), "https://raw.githubusercontent.com/ChurchApps/B1Admin/main/deploy/install.sh");
    }
  }
  assert.equal((await middleware(request("other.b1.church"))).status, 200);
  assert.equal((await middleware(request("churchapps.org", "POST"))).status, 200);
  const selfhost = await productionMiddleware("selfhost");
  assert.equal((await selfhost(request("churchapps.org"))).status, 200);
});
