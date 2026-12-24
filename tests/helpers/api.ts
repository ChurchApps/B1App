import { APIRequestContext, request } from "@playwright/test";

const MAIN_API = process.env.API_BASE || "http://localhost:8084";
const LESSONS_API = process.env.LESSONS_API_BASE || "http://localhost:8090";

export type ApiHandle = {
  request: APIRequestContext;
  jwt: string;
  churchId: string;
};

export async function getApi(identity: "demo" | "lessons-admin", apiKeyName?: string): Promise<ApiHandle> {
  const ctx = await request.newContext();
  const email = identity === "lessons-admin" ? (process.env.TEST_LESSONS_ADMIN_EMAIL || "lessons-admin@demo.churchapps.org") : "demo@b1.church";
  const password = identity === "lessons-admin" ? (process.env.TEST_LESSONS_ADMIN_PASSWORD || "password") : "password";
  const churchId = identity === "lessons-admin" ? "CHU00000099" : "CHU00000001";

  const res = await ctx.post(`${MAIN_API}/membership/users/login`, {
    data: { email, password },
    headers: { "Content-Type": "application/json" }
  });
  if (!res.ok()) throw new Error(`login ${identity} failed: ${res.status()}`);
  const body = await res.json();
  const uc = (body.userChurches || []).find((c: any) => c.church?.id === churchId) || body.userChurches?.[0];
  const keyName = apiKeyName || (identity === "lessons-admin" ? "LessonsApi" : "DoingApi");
  const api = uc?.apis?.find((a: any) => a.keyName === keyName);
  if (!api?.jwt) throw new Error(`${keyName} JWT not present for ${identity}`);
  return { request: ctx, jwt: api.jwt, churchId };
}

export async function apiCall(api: ApiHandle, method: "get" | "post" | "delete", url: string, body?: any) {
  const opts: any = { headers: { Authorization: `Bearer ${api.jwt}`, "Content-Type": "application/json" } };
  if (body !== undefined) opts.data = body;
  return api.request[method](url, opts);
}

export const lessonsUrl = (path: string) => `${LESSONS_API}${path}`;
export const doingUrl = (path: string) => `${MAIN_API}/doing${path}`;
export const membershipUrl = (path: string) => `${MAIN_API}/membership${path}`;
export const messagingUrl = (path: string) => `${MAIN_API}/messaging${path}`;

// The SQLite fixture uses UTC for both visits and volunteer signup eligibility.
// MySQL development runs use the local calendar.
export async function fixtureDate(ctx: APIRequestContext): Promise<string> {
  const health = await (await ctx.get(MAIN_API + "/health")).json();
  return health.disposableSQLite === true || health.environment === "selfhost" ? health.timestamp.slice(0, 10) : new Date().toLocaleDateString("en-CA");
}
