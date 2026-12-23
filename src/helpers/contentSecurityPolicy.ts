// Content-Security-Policy for church-facing B1App responses.
//
// script-src carries a per-request nonce issued by middleware instead of
// 'unsafe-inline'. Next injects that nonce into its own bootstrap/streaming
// scripts and into <Script> tags. 'strict-dynamic' extends trust to scripts
// those create via createElement — that is the deliberate path church customJS
// and the rawHTML element's javascript field use (Theme/RawHTMLElement recreate
// script nodes). Parser-inserted markup without a nonce (stored XSS via
// dangerouslySetInnerHTML, injected <script> tags) still never executes.
//
// style-src keeps 'unsafe-inline'. A nonce cannot authorize a style *attribute*,
// and React/MUI set element style props all over the app, so dropping it would
// break rendering rather than harden it. customCss is sanitized in Theme before
// it reaches the page; @import is limited to STYLE_SRC_HOSTS.
//
// frame-ancestors lists the Lessons/B1 embedders instead of X-Frame-Options:
// DENY because church sites are legitimately framed by Lessons and B1.
// frame-src stays broad (https:) because WebsiteUrlPage, stream interaction
// tabs, and sermon videoUrl embed church-chosen URLs.
//
// The /embed/* routes add the church's own website domains to frame-ancestors
// (the frameAncestors option; see src/helpers/embed.ts). No other route does.

// Kingdom Funding Collect.js (white-label NMI host): script, styles.css, and /token/api XHR.
const NMI_HOST = "https://lotusconsulting.transactiongateway.com";

export const SCRIPT_SRC_HOSTS = [
  "https://www.googletagmanager.com",
  "https://www.google-analytics.com",
  "https://js.stripe.com",
  "https://www.google.com",
  "https://www.gstatic.com",
  NMI_HOST
] as const;

// cdnjs/use.fontawesome: legacy church content embeds Font Awesome via rawHTML.
export const STYLE_SRC_HOSTS = ["https://fonts.googleapis.com", "https://cdnjs.cloudflare.com", "https://use.fontawesome.com", NMI_HOST] as const;

// Font Awesome CSS loads its webfonts from the same CDN origins.
export const FONT_SRC_HOSTS = ["https://fonts.gstatic.com", "https://storage.googleapis.com", "https://cdnjs.cloudflare.com", "https://use.fontawesome.com"] as const;

// Church customJS may run any third-party widget (giving launchers, chat), and those
// call home over fetch/XHR; a host allowlist just breaks them one vendor at a time.
export const CONNECT_SRC_HOSTS = ["https:", "wss:"] as const;

export const FRAME_ANCESTORS = [
  "'self'",
  "https://*.b1.church",
  "https://b1.church",
  "https://*.churchapps.org",
  "https://churchapps.org",
  "https://lessons.church",
  "https://*.lessons.church"
] as const;

export const FORM_ACTION = ["'self'", "https://*.churchapps.org", "https://*.stripe.com"] as const;

// next dev compiles with eval-based source maps and talks to the local API /
// websocket stack on other ports. Those relaxations never ship to production.
const DEV_SCRIPT_SRC = ["'unsafe-eval'"];
const DEV_CONNECT_SRC = ["http://localhost:*", "http://127.0.0.1:*", "http://*.localtest.me:*", "ws://localhost:*", "ws://127.0.0.1:*", "ws://*.localtest.me:*"];

export interface CspOptions {
  nonce?: string;
  dev?: boolean;
  /** Origins of the app's own API stack; the http:/ws: ones (a local Api) join connect-src and img-src, https:/wss: are already covered. */
  apiOrigins?: string[];
  /** Extra frame-ancestors for an embed route: the output of embedFrameAncestors(), nothing else. */
  frameAncestors?: string[];
}

// Last gate before the header: an extra frame ancestor is an https host source, optionally with a "*." prefix.
// Anything that could end the directive, add a source or widen it is dropped even if a caller passes it.
const FRAME_ANCESTOR_SOURCE = /^https:\/\/(?:\*\.)?[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/;

// The browser-facing API URLs (NEXT_PUBLIC_API_BASE, the Lessons API, the messaging socket) as origins, keeping
// only the ones the production connect-src does not already admit: a production build pointed at a local
// http://localhost:8084 stack, as the Playwright suite runs it, must name that origin or every API call is refused.
export const insecureApiOrigins = (urls: Array<string | undefined>): string[] => {
  const origins = new Set<string>();
  for (const raw of urls) {
    if (!raw) continue;
    try {
      const url = new URL(raw);
      if (url.protocol === "http:" || url.protocol === "ws:") origins.add(url.origin);
    } catch {
      // not a URL; nothing to allow
    }
  }
  return [...origins];
};

export const buildContentSecurityPolicy = (options: CspOptions = {}): string => {
  const { nonce, dev = false, apiOrigins = [], frameAncestors = [] } = options;

  const scriptSrc = ["'self'", ...(nonce ? [`'nonce-${nonce}'`, "'strict-dynamic'"] : []), ...SCRIPT_SRC_HOSTS, ...(dev ? DEV_SCRIPT_SRC : [])];
  const connectSrc = ["'self'", ...CONNECT_SRC_HOSTS, ...(dev ? DEV_CONNECT_SRC : []), ...apiOrigins.filter((o) => !CONNECT_SRC_HOSTS.some((h) => o.startsWith(h)))];
  const imgSrc = ["'self'", "data:", "blob:", "https:", ...apiOrigins.filter((o) => o.startsWith("http:"))];

  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "img-src " + imgSrc.join(" "),
    "font-src 'self' data: " + FONT_SRC_HOSTS.join(" "),
    "style-src 'self' 'unsafe-inline' " + STYLE_SRC_HOSTS.join(" "),
    "script-src " + scriptSrc.join(" "),
    "connect-src " + connectSrc.join(" "),
    "frame-src 'self' https:",
    "frame-ancestors " + [...FRAME_ANCESTORS, ...frameAncestors.filter((source) => FRAME_ANCESTOR_SOURCE.test(source))].join(" "),
    "worker-src 'self' blob:",
    "media-src 'self' blob: https:",
    "form-action " + FORM_ACTION.join(" ")
  ].join("; ");
};

// base64 per the CSP nonce-source grammar; 128 bits of entropy per response.
export const generateNonce = (): string => {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
};
