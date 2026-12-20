/**
 * Pure decision logic for "Continue with Google" (Auth.js Google provider).
 *
 * Kept free of Prisma/Auth.js imports so it can be unit tested without a
 * database. `config.ts` loads the facts (existing user, linked Google
 * identity) and asks this module whether sign-in may proceed.
 *
 * This is the SIGN-IN integration only (scopes: openid, email, profile). The
 * Google Business Profile connection is a separate flow under
 * /api/google/callback and does not use any of this.
 */

/** Scopes requested for Google Sign-In. Business Profile scopes live in GOOGLE_BUSINESS_SCOPES. */
export const GOOGLE_SIGNIN_SCOPE = "openid email profile";

const GOOGLE_ISSUERS = new Set(["https://accounts.google.com", "accounts.google.com"]);

export type GoogleClaims = {
  iss?: unknown;
  aud?: unknown;
  exp?: unknown;
  sub?: unknown;
  email?: unknown;
  email_verified?: unknown;
};

export type GoogleClaimsResult =
  | { ok: true; sub: string; email: string }
  | { ok: false; error: "AccessDenied" | "EmailNotVerified" };

/**
 * Re-checks the ID token claims Auth.js has already validated against Google's
 * discovery document (issuer, audience, expiry), then enforces what Auth.js
 * does not: the email must be verified by Google.
 *
 * The redundant iss/aud/exp checks are deliberate defence in depth; they cost
 * nothing and fail closed if the provider configuration is ever changed.
 */
export function validateGoogleClaims(
  claims: GoogleClaims | null | undefined,
  opts: { clientId: string; nowSeconds?: number },
): GoogleClaimsResult {
  if (!claims || !opts.clientId) return { ok: false, error: "AccessDenied" };

  const now = opts.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (typeof claims.iss !== "string" || !GOOGLE_ISSUERS.has(claims.iss)) {
    return { ok: false, error: "AccessDenied" };
  }
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!aud.includes(opts.clientId)) return { ok: false, error: "AccessDenied" };
  if (typeof claims.exp !== "number" || claims.exp <= now) {
    return { ok: false, error: "AccessDenied" };
  }
  if (typeof claims.sub !== "string" || !claims.sub) {
    return { ok: false, error: "AccessDenied" };
  }
  if (typeof claims.email !== "string" || !claims.email.includes("@")) {
    return { ok: false, error: "AccessDenied" };
  }
  // Google emits a boolean; older tokens have been seen with the string "true".
  if (claims.email_verified !== true && claims.email_verified !== "true") {
    return { ok: false, error: "EmailNotVerified" };
  }
  return { ok: true, sub: claims.sub, email: claims.email.trim().toLowerCase() };
}

export type ExistingUserFacts = {
  userBlocked: boolean;
  /** False when the tenant row is missing or SUSPENDED. */
  tenantUsable: boolean;
  hasPasswordHash: boolean;
  /** providerAccountId of the Google identity already linked to this user, if any. */
  linkedGoogleSub: string | null;
  /** `sub` of the Google identity signing in now. */
  incomingGoogleSub: string;
};

export type ExistingUserDecision =
  | { allow: true }
  | { allow: false; error: "AccessDenied" | "OAuthAccountNotLinked" | "GoogleAccountMismatch" };

/**
 * Decides whether a Google identity may sign in as an already-registered user.
 *
 *  - Blocked users and suspended workspaces are refused.
 *  - A different Google identity than the one already linked is refused, even
 *    when the email matches. Otherwise a recycled or re-created mailbox would
 *    inherit the account.
 *  - An email/password account with no linked Google identity is refused.
 *    Matching by email alone would let anyone who controls that address at
 *    Google take over a password account; the owner has to sign in with the
 *    password instead.
 */
export function decideExistingUser(f: ExistingUserFacts): ExistingUserDecision {
  if (f.userBlocked || !f.tenantUsable) return { allow: false, error: "AccessDenied" };

  if (f.linkedGoogleSub !== null) {
    return f.linkedGoogleSub === f.incomingGoogleSub
      ? { allow: true }
      : { allow: false, error: "GoogleAccountMismatch" };
  }

  if (f.hasPasswordHash) return { allow: false, error: "OAuthAccountNotLinked" };
  return { allow: true };
}

/** Relative redirect Auth.js sends the browser to when the signIn callback rejects. */
export function authErrorRedirect(error: string): string {
  return `/auth?error=${encodeURIComponent(error)}`;
}
