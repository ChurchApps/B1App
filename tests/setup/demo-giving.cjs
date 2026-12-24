// Next reads gateway availability during server rendering, before page.route can
// stub the wallet. Grace's synthetic Stripe row has no secret. Only simulate
// availability for that tenant, leaving the no-gateway church and charges alone.
const api = process.env.NEXT_PUBLIC_API_BASE;
if (/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(api) && process.env.PW_LIVE_PAYMENTS !== "1") {
  const original = globalThis.fetch;
  globalThis.fetch = function (input, init) {
    const url = input instanceof Request ? input.url : String(input);
    if (url === api + "/giving/gateways/configured/CHU00000001" && (init?.method ?? input.method ?? "GET") === "GET") {
      return Promise.resolve(Response.json({ configured: true }));
    }
    return original(input, init);
  };
}
