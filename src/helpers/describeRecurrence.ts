import { Locale } from "@churchapps/apphelper";

export const describeRecurrence = (rule?: string) => {
  if (!rule) return "";
  const parts = rule.split(";").reduce<Record<string, string>>((acc, p) => {
    const [k, v] = p.split("=");
    if (k) acc[k.toUpperCase()] = v || "";
    return acc;
  }, {});
  const freq = parts.FREQ;
  const interval = parts.INTERVAL ? parseInt(parts.INTERVAL, 10) : 1;
  if (!freq) return Locale.label("mobile.group.repeats");
  const map: Record<string, string> = {
    DAILY: interval === 1 ? Locale.label("mobile.group.daily") : Locale.label("mobile.group.everyNDays").replace("{}", String(interval)),
    WEEKLY: interval === 1 ? Locale.label("mobile.group.weekly") : Locale.label("mobile.group.everyNWeeks").replace("{}", String(interval)),
    MONTHLY: interval === 1 ? Locale.label("mobile.group.monthly") : Locale.label("mobile.group.everyNMonths").replace("{}", String(interval)),
    YEARLY: interval === 1 ? Locale.label("mobile.group.yearly") : Locale.label("mobile.group.everyNYears").replace("{}", String(interval))
  };
  return map[freq] || Locale.label("mobile.group.repeats");
};
