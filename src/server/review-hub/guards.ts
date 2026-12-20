/**
 * Guards for the public (token-credentialed) endpoints.
 */
import { isValidToken } from "@/lib/review-hub/constants";
import { checkRateLimit, callerKey } from "@/server/middleware/rateLimit";
import { ForbiddenError, NotFoundError } from "@/server/utils/errors";
import { siteOrigin } from "./origin";

export function assertToken(token: string): void {
  if (!isValidToken(token)) throw new NotFoundError("Not found");
}

/** Per-IP sliding-window limit. Bucket is `name:ip`. */
export function publicRateLimit(req: Request, name: string, max: number, windowMs = 60_000): void {
  checkRateLimit({ key: `rvpub:${name}:${callerKey(req)}`, max, windowMs });
}

/** Same-origin check for POSTs: Origin must match this host or the configured site origin. */
export function assertSameOrigin(req: Request): void {
  const origin = req.headers.get("origin");
  if (origin) {
    let host: string;
    try {
      host = new URL(origin).host;
    } catch {
      throw new ForbiddenError("Cross-origin request blocked");
    }
    const reqHost = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    let siteHost = "";
    try {
      siteHost = new URL(siteOrigin()).host;
    } catch {
      /* ignore */
    }
    if (host !== reqHost && host !== siteHost) throw new ForbiddenError("Cross-origin request blocked");
    return;
  }
  const fetchSite = req.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    throw new ForbiddenError("Cross-origin request blocked");
  }
  if (!fetchSite) throw new ForbiddenError("Cross-origin request blocked");
}