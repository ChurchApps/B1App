// Same rules as B1Admin's MembershipStatusOptions and the Api's MembershipStatusHelper, for the church's
// public membershipStatuses setting: each church status behaves like one built-in "base" status.
export interface CustomMembershipStatus { name: string; base: string }
export interface MembershipStatusConfig { custom: CustomMembershipStatus[]; hidden: string[] }

export const BUILT_IN_STATUSES = ["Visitor", "Guest", "Regular Attendee", "Member", "Staff", "Inactive", "Deceased"];
export const BASE_STATUSES = ["Guest", "Visitor", "Regular Attendee", "Member", "Staff", "Inactive"];
const NEVER_HIDDEN = ["Guest", "Visitor"];
const MAX_NAME_LENGTH = 30;
const MAX_CUSTOM = 30;

const isBuiltIn = (name: string) => BUILT_IN_STATUSES.some((b) => b.toLowerCase() === name.trim().toLowerCase());

export function parseMembershipStatuses(raw: unknown): MembershipStatusConfig {
  const result: MembershipStatusConfig = { custom: [], hidden: [] };
  let data: unknown = raw;
  if (typeof raw === "string") {
    if (!raw.trim()) return result;
    try { data = JSON.parse(raw); } catch { return result; }
  }
  if (!data || typeof data !== "object") return result;
  const obj = data as { custom?: unknown; hidden?: unknown };
  if (Array.isArray(obj.custom)) {
    const seen = new Set<string>();
    obj.custom.forEach((entry) => {
      if (result.custom.length >= MAX_CUSTOM || !entry || typeof entry !== "object") return;
      const e = entry as Partial<CustomMembershipStatus>;
      const name = typeof e.name === "string" ? e.name.trim() : "";
      if (!name || name.length > MAX_NAME_LENGTH || isBuiltIn(name)) return;
      if (typeof e.base !== "string" || !BASE_STATUSES.includes(e.base)) return;
      if (seen.has(name.toLowerCase())) return;
      seen.add(name.toLowerCase());
      result.custom.push({ name, base: e.base });
    });
  }
  if (Array.isArray(obj.hidden)) {
    obj.hidden.forEach((h) => {
      if (typeof h !== "string" || !BUILT_IN_STATUSES.includes(h) || NEVER_HIDDEN.includes(h)) return;
      if (!result.hidden.includes(h)) result.hidden.push(h);
    });
  }
  return result;
}

// Built-in or unknown → unchanged (so an unknown status passes no member check); a church status → its base.
export function resolveBaseStatus(status: string | undefined | null, config?: MembershipStatusConfig): string {
  const value = status || "";
  if (!config?.custom.length) return value;
  const lower = value.trim().toLowerCase();
  return config.custom.find((c) => c.name.toLowerCase() === lower)?.base || value;
}
