import * as Sentry from "@sentry/nextjs";
import { dropCrawlerEvents, sentryDsnOptions } from "./helpers/sentryDsn";
import { hasTokenInUrl, REPLAY_BLOCK, scrubEvent } from "./helpers/sentryPrivacy";

// A page opened with a token in its address is not recorded; replay stores the address it started on.
const recordReplay = !hasTokenInUrl(window.location.href);

Sentry.init({
  ...sentryDsnOptions(process.env.NEXT_PUBLIC_SENTRY_DSN),

  integrations: recordReplay ? [Sentry.replayIntegration({ block: REPLAY_BLOCK })] : [],

  tracesSampleRate: 1,
  enableLogs: true,

  replaysSessionSampleRate: 0.1,

  replaysOnErrorSampleRate: 1.0,

  sendDefaultPii: true,

  beforeSend: dropCrawlerEvents
});

Sentry.addEventProcessor(scrubEvent);

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
