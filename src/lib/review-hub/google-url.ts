/**
 * Google review link validation. Pure and dependency-free: the API, the
 * public page and tests all use it. The URL is NEVER fetched server-side.
 */

export type GoogleUrlKind = "short" | "writereview" | "maps" | "search";

export interface GoogleUrlResult {
  valid: boolean;
  kind: GoogleUrlKind | null;
  normalized: string | null;
  reason: string | null;
}

const SHORT_HOSTS = new Set(["g.page", "g.co", "maps.app.goo.gl", "goo.gl"]);
const GOOGLE_DOMAINS = ["google.com", "google.co.in", "google.in"];

function isGoogleHost(host: string): boolean {
  return GOOGLE_DOMAINS.some((d) => host === d || host.endsWith("." + d));
}

function bad(reason: string): GoogleUrlResult {
  return { valid: false, kind: null, normalized: null, reason };
}

export function validateGoogleReviewUrl(input: unknown): GoogleUrlResult {
  if (typeof input !== "string" || !input.trim()) return bad("Enter a Google review link.");
  const raw = input.trim();
  if (raw.length > 2000) return bad("This link is too long.");

  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return bad("This is not a valid link.");
  }
  if (u.protocol !== "https:") return bad("The link must start with https://");
  if (u.username || u.password) return bad("The link must not contain credentials.");
  if (u.port && u.port !== "443") return bad("The link must not use a custom port.");

  const host = u.hostname.toLowerCase();
  const path = u.pathname;

  if (SHORT_HOSTS.has(host)) {
    if (host === "g.page") {
      if (!/^\/r\/[A-Za-z0-9_-]+\/review\/?$/.test(path)) {
        return bad("A g.page link must look like g.page/r/<id>/review.");
      }
    } else if (path === "/" || path === "") {
      return bad("This short link has no destination.");
    }
    return { valid: true, kind: "short", normalized: u.href, reason: null };
  }

  if (isGoogleHost(host)) {
    if (path.startsWith("/local/writereview")) {
      if (!u.searchParams.get("placeid")) return bad("The link is missing the placeid.");
      return { valid: true, kind: "writereview", normalized: u.href, reason: null };
    }
    if (path.startsWith("/maps/") || path === "/maps") {
      return { valid: true, kind: "maps", normalized: u.href, reason: null };
    }
    if (path === "/search" || path.startsWith("/search/")) {
      if (u.searchParams.get("q") || u.hash.includes("lrd=")) {
        return { valid: true, kind: "search", normalized: u.href, reason: null };
      }
      return bad("The search link has no query.");
    }
    return bad("This Google link is not a review or Maps link.");
  }

  return bad("This link is not a Google review link.");
}