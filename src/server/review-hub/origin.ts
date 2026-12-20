import { randomBytes } from "node:crypto";

/** ~144 bits of entropy, 24 base64url characters. */
export function newPublicToken(): string {
  return randomBytes(18).toString("base64url");
}

/**
 * The origin used inside QR codes. Never trusts a client-supplied origin:
 * NEXT_PUBLIC_SITE_URL, then APP_URL, then the request's own Host header.
 */
export function siteOrigin(req?: Request): string {
  const fromEnv = process.env.NEXT_PUBLIC_SITE_URL || process.env.APP_URL;
  if (fromEnv) {
    try {
      return new URL(fromEnv).origin;
    } catch {
      /* fall through */
    }
  }
  if (req) {
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    if (host && /^[A-Za-z0-9.:-]+$/.test(host)) {
      const proto = req.headers.get("x-forwarded-proto") === "http" ? "http" : host.startsWith("localhost") ? "http" : "https";
      return `${proto}://${host}`;
    }
  }
  return "http://localhost:3000";
}