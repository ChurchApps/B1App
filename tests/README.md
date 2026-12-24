# Tests

The mixed-currency giving browser specs use a fixed exchange rate by default. With outbound access to Frankfurter from the local Api, set `LIVE_EXCHANGE_RATES=1` when running `mobile-donate.spec.ts` to exercise the real exchange-rate endpoint.

Three tiers, picked by when they run:

| Tier | When | Command |
|---|---|---|
| Smoke | After every Vercel demo deployment (`.github/workflows/smoke.yml`) | `SMOKE_BASE_URL=https://grace.demosite.b1.church SMOKE_EMAIL=demo@b1.church SMOKE_PASSWORD=password yarn test:smoke` |
| Affected | Before pushing a PR branch | `yarn test:affected` |
| Full | Weekly or shared changes | `yarn test` |

**Smoke** (`tests/smoke/`, `playwright.smoke.config.ts`) runs against the demo church site and only reads. The church comes from the subdomain, so `SMOKE_BASE_URL` must be a church host such as `https://grace.demosite.b1.church`, never the `*.vercel.app` deployment URL. The public checks load the home page, the login form and the built-in Sermons, Donate and Groups pages, each waiting for the API request that loads the church's data. Checks stay church-neutral (no names or service times), so the suite works on any subdomain. With `SMOKE_EMAIL`/`SMOKE_PASSWORD` it also signs in and opens the main member-app screens (`/mobile/dashboard`, groups, community, messages, me); the account needs directory access for the community check. Every check fails on an uncaught page error or a 5xx from our API or the site. Without credentials only the public checks run; set `SMOKE_REQUIRE_AUTH=1` to make that an error. `smoke.yml` runs when Vercel reports a successful `demo` deployment of main (or by hand from the Actions tab) and signs in as the demo user. Smoke never runs against production: `playwright.smoke.config.ts` refuses any host that is not a demo or local host.

**Affected** runs the specs for the areas your branch changed, from `tests/areas.json`, plus any spec you edited. Empty selections skip Playwright. A changed source file in no area is treated as shared code and runs the default suite. Files under `.pr-screenshots/` and image files are ignored. `public/locales/en.json` never runs the default suite: each changed top-level namespace runs the area of the same name, or the one `locales.namespaces` in `tests/areas.json` maps it to (unmapped namespaces add nothing); the other translations are ignored. `yarn test:affected --list` shows the selection; anything after `--` goes to Playwright (`yarn test:affected -- --workers=1`). It needs the local demo stack like `yarn test`.

**Naming.** Name specs after the area and behavior (`mobile-groups-attendance-leaders-only.spec.ts`), not the issue number, and add new files to an area in `tests/areas.json`. `yarn test:areas` (also a PR check) fails if a spec is in no area.

For local browser tests the Next server simulates an available gateway for Grace only. This lets wallet mocks render without a payment secret. The no-gateway church still uses the real configuration response.

Live gateway checks are manual. Only for donation work, use a dedicated test gateway and a separately started sandbox Api, then run `PW_LIVE_PAYMENTS=1 yarn playwright test tests/mobile-donate-kf.spec.ts --workers=1`. This can send provider emails and change stored cards. Select the specific Stripe, Paystack or registration spec for those integrations. Never enable this flag in automation.
