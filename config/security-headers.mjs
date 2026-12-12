/**
 * Shared OWASP HTTP security headers for webGG Vite dev/preview and static hosts.
 * - Permissions-Policy restricts WebHID exclusively to self origin.
 * - CSP enables `worker-src 'self' blob:` for Web Workers / PWA workers.
 * - COOP uses `same-origin-allow-popups` so future optional OAuth popups remain unblocked.
 */
export function buildSecurityHeaders({ isDev = false } = {}) {
  const scriptSrc = isDev
    ? "'self' 'unsafe-inline' 'wasm-unsafe-eval' https://accounts.google.com/gsi/client"
    : "'self' 'wasm-unsafe-eval' https://accounts.google.com/gsi/client";
  const styleSrc = "'self' 'unsafe-inline'";
  const connectSrc = isDev
    ? "'self' ws: wss: https://accounts.google.com https://www.googleapis.com"
    : "'self' https://accounts.google.com https://www.googleapis.com";

  const csp = [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    `style-src ${styleSrc}`,
    "img-src 'self' data: blob:",
    "media-src 'self' blob: data:",
    "font-src 'self'",
    `connect-src ${connectSrc}`,
    "frame-src https://accounts.google.com",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");

  return {
    "Content-Security-Policy": csp,
    ...(!isDev
      ? { "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload" }
      : {}),
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy":
      "hid=(self), usb=(), camera=(), microphone=(self), geolocation=(), speaker-selection=(self), display-capture=(self)",
    "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
  };
}
