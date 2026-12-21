import * as Sentry from "@sentry/nextjs";
import { dropCrawlerEvents, sentryDsnOptions } from "./helpers/sentryDsn";

Sentry.init({
  ...sentryDsnOptions(process.env.NEXT_PUBLIC_SENTRY_DSN),

  integrations: [Sentry.replayIntegration()],

  tracesSampleRate: 1,
  enableLogs: true,

  replaysSessionSampleRate: 0.1,

  replaysOnErrorSampleRate: 1.0,

  sendDefaultPii: true,

  beforeSend: dropCrawlerEvents
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
