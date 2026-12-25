import type { LoginResponseInterface } from "@churchapps/helpers";
import { APIRequestContext, request } from "@playwright/test";

const MAIN_API = process.env.API_BASE || "http://localhost:8084";
const LESSONS_API = process.env.LESSONS_API_BASE || "http://localhost:8090";

export type ApiHandle = {
  request: APIRequestContext;
  jwt: string;
  churchId: string;
  personId?: string;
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
  const { userChurches }: LoginResponseInterface = await res.json();
  const church = userChurches?.find(c => c.church?.id === churchId) || userChurches?.[0];
  const keyName = apiKeyName || (identity === "lessons-admin" ? "LessonsApi" : "DoingApi");
  const api = church?.apis?.find(a => a.keyName === keyName);
  if (!api?.jwt) throw new Error(`${keyName} JWT not present for ${identity}`);
  return { request: ctx, jwt: api.jwt, churchId, personId: church?.person?.id };
}

export async function apiCall(api: ApiHandle, method: "get" | "post" | "delete", url: string, body?: unknown) {
  const headers = { Authorization: `Bearer ${api.jwt}`, "Content-Type": "application/json" };
  return api.request[method](url, { headers, data: body });
}

export const lessonsUrl = (path: string) => `${LESSONS_API}${path}`;
export const doingUrl = (path: string) => `${MAIN_API}/doing${path}`;
export const contentUrl = (path: string) => `${MAIN_API}/content${path}`;
export const membershipUrl = (path: string) => `${MAIN_API}/membership${path}`;
export const messagingUrl = (path: string) => `${MAIN_API}/messaging${path}`;

// SQLite filters public signup plans by the UTC calendar.
// MySQL development runs use the local calendar.
export async function signupDate(ctx: APIRequestContext): Promise<string> {
  const health = await (await ctx.get(MAIN_API + "/health")).json();
  return health.disposableSQLite === true || health.environment === "selfhost" ? health.timestamp.slice(0, 10) : new Date().toLocaleDateString("en-CA");
}
