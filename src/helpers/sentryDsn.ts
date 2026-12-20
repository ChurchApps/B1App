/**
 * Sentry options that depend on the DSN. The DSN comes from the environment only: a hard-coded fallback
 * meant every self-hosted copy of this repo reported its errors to our project (Sentry B1-APP-5W, -DN,
 * -64, -DP, -D5, -EQ: 7,661 events in a fortnight from hosts that are not ours). No DSN, no reporting.
 */
export function sentryDsnOptions(dsn: string | undefined): { dsn: string | undefined; enabled: boolean } {
  const value = dsn?.trim() || undefined;
  return { dsn: value, enabled: Boolean(value) };
}

/**
 * Crawlers run pages in partial browsers and raise errors no person sees, such as the Play Store
 * checker running a stylesheet as a script on /delete-account ("SyntaxError: Invalid or unexpected
 * token" in /_next/static/css/*.css). Drop their browser errors.
 */
const crawlerAgents = /PlayStore-Google|Googlebot|Google-InspectionTool|AdsBot-Google|Mediapartners-Google|bingbot|YandexBot|Baiduspider|DuckDuckBot|facebookexternalhit|HeadlessChrome|Lighthouse/i;

export function isCrawlerAgent(userAgent: string | undefined): boolean {
  return !!userAgent && crawlerAgents.test(userAgent);
}

export function dropCrawlerEvents<T>(event: T): T | null {
  return typeof navigator !== "undefined" && isCrawlerAgent(navigator.userAgent) ? null : event;
}
