/**
 * Auth.js v5 configuration.
 *
 * Strategy: JWT session tokens (stateless client), but every request
 * still validates the accompanying `sid` against our UserSession table
 * (stateful server). This gives us server-side revocation with the
 * scale of a JWT.
 *
 * The Prisma adapter is used only to link OAuth `Account` rows. Users
 * are created by our own `authService.signup` so we can enforce tenant
 * creation + owner role atomically. For Google sign-in a new user is
 * created inside the `signIn` callback.
 */

import type { NextAuthConfig, User as AuthUser } from "next-auth";
import type { Adapter } from "next-auth/adapters";
import type { JWT } from "next-auth/jwt";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { UserRole, UserStatus, TenantStatus, TenantPlan, BillingStatus, AuditAction } from "@prisma/client";

import { prisma } from "@/server/db/prisma";
import { env, googleAuthEnabled } from "@/server/utils/env";
import { authService } from "@/server/services/auth.service";
import { sessionService } from "@/server/services/session.service";
import { tenantService } from "@/server/services/tenant.service";
import { userRepository } from "@/server/repositories/user.repository";
import { auditRepository } from "@/server/repositories/audit.repository";
import { loginSchema } from "@/server/validators/auth.schema";
import { AppError, UnauthorizedError } from "@/server/utils/errors";
import { logger } from "@/server/utils/logger";
import { trialEndsAtFrom, readTenantMeta } from "@/server/utils/trial";
import { AUTH_COOKIE } from "./cookies";
import {
  GOOGLE_SIGNIN_SCOPE,
  authErrorRedirect,
  decideExistingUser,
  validateGoogleClaims,
  type GoogleClaims,
} from "./googleSignInPolicy";
import type { Prisma } from "@prisma/client";

// The JWT shape is augmented in src/types/next-auth.d.ts, adding
// `tid`, `role`, `sid`, and `stk` on top of the standard fields.
// (NB: we use `stk` — session token key — instead of the standard
//  `jti` claim because Auth.js manages `jti` internally and overwrites
//  whatever we put there on every encode.)

/**
 * Auth.js only needs the Google identity link (provider + sub). Sign-in tokens
 * are never used afterwards, so they are not persisted. Business Profile
 * tokens are stored separately, encrypted, in `GoogleAccount`.
 */
function buildAdapter(): Adapter {
  const base = PrismaAdapter(prisma);
  return {
    ...base,
    linkAccount: (account) =>
      base.linkAccount!({
        ...account,
        access_token: undefined,
        refresh_token: undefined,
        id_token: undefined,
      }),
  };
}

export const authConfig: NextAuthConfig = {
  adapter: buildAdapter(),
  session: { strategy: "jwt", maxAge: 7 * 24 * 60 * 60, updateAge: 15 * 60 },
  secret: env.AUTH_SECRET,
  trustHost: true,
  pages: {
    signIn: "/auth",
    error: "/auth",
    verifyRequest: "/auth/verify-email",
  },
  cookies: {
    sessionToken: {
      name: AUTH_COOKIE.sessionToken,
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: env.NODE_ENV === "production" && env.AUTH_URL.startsWith("https://"),
      },
    },
  },
  providers: [
    Credentials({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        rememberMe: { label: "Remember me", type: "text" },
      },
      async authorize(raw, req) {
        // Impersonation path — a super admin signs in AS a tenant user with a
        // short-lived signed token instead of a password. The token is minted
        // only by the guarded /api/super-admin/impersonate route.
        const impersonationToken = (raw as Record<string, unknown> | undefined)?.impersonationToken;
        if (typeof impersonationToken === "string" && impersonationToken) {
          const { resolveImpersonationUser } = await import("./impersonation");
          const target = await resolveImpersonationUser(impersonationToken);
          return {
            id: target.id,
            email: target.email,
            name: `${target.firstName} ${target.lastName}`.trim(),
            tenantId: target.tenantId,
            role: target.role as UserRole,
            firstName: target.firstName,
          } satisfies AuthUser & { tenantId: string; role: UserRole; firstName: string };
        }

        // Validate + normalize input via the same Zod schema as the API.
        const parsed = loginSchema.safeParse({
          email: raw?.email,
          password: raw?.password,
          rememberMe: raw?.rememberMe === "true" || raw?.rememberMe === true,
        });
        if (!parsed.success) {
          throw new UnauthorizedError("INVALID_CREDENTIALS", "Invalid email or password");
        }
        const user = await authService.verifyCredentials(parsed.data, req as Request);
        // Return only what the JWT callback needs to build our token.
        return {
          id: user.id,
          email: user.email,
          name: `${user.firstName} ${user.lastName}`.trim(),
          tenantId: user.tenantId,
          role: user.role,
          firstName: user.firstName,
        } satisfies AuthUser & {
          tenantId: string;
          role: UserRole;
          firstName: string;
        };
      },
    }),
    ...(googleAuthEnabled
      ? [
          Google({
            clientId: env.GOOGLE_CLIENT_ID,
            clientSecret: env.GOOGLE_CLIENT_SECRET,
            // Sign-in only: identity + email. Business Profile access is a
            // separate consent flow (/api/google/callback, GOOGLE_BUSINESS_SCOPES).
            // Pinned here so a change to GOOGLE_BUSINESS_SCOPES can never widen it.
            authorization: {
              params: { scope: GOOGLE_SIGNIN_SCOPE, prompt: "select_account" },
            },
            // PKCE + state (CSRF on the OAuth round-trip) + nonce (binds the
            // ID token to this browser session, blocks token replay).
            checks: ["pkce", "state", "nonce"],
            // We handle account linking ourselves in the signIn callback.
            // Setting this to true lets the PrismaAdapter link an OAuth
            // account to an existing User row without throwing
            // OAuthAccountNotLinked. Our signIn callback gates the merge
            // (decideExistingUser): it only lets through a user who already has
            // this exact Google identity linked, or who has no password to take
            // over. The adapter just writes the row.
            allowDangerousEmailAccountLinking: true,
          }),
        ]
      : []),
  ],
  callbacks: {
    /**
     * Runs on every sign-in attempt (including OAuth callbacks).
     * For Google: create tenant + user on first sign-in.
     * For Credentials: verification already happened in `authorize`.
     */
    async signIn({ user, account, profile }) {
      // Credentials path — `authorize` handled everything.
      if (account?.provider === "credentials") return true;

      if (account?.provider === "google") {
        // Identity checks first: issuer, audience, expiry, and — the one Auth.js
        // does not do — Google must have verified the email address.
        const identity = validateGoogleClaims(profile as GoogleClaims | undefined, {
          clientId: env.GOOGLE_CLIENT_ID,
        });
        if (!identity.ok) {
          logger.warn("Google sign-in rejected", { reason: identity.error });
          return authErrorRedirect(identity.error);
        }
        if (account.providerAccountId !== identity.sub) return false;

        const email = identity.email;

        const existing = await userRepository.findByEmail(email);
        if (existing) {
          let tenant = await prisma.tenant.findUnique({ where: { id: existing.tenantId } });

          const [linkedGoogleAccount, userWithPassword] = await Promise.all([
            prisma.account.findFirst({
              where: { userId: existing.id, provider: "google" },
              select: { providerAccountId: true },
            }),
            prisma.user.findUnique({
              where: { id: existing.id },
              select: { passwordHash: true },
            }),
          ]);
          const decision = decideExistingUser({
            userBlocked: existing.status === UserStatus.BLOCKED,
            tenantUsable: Boolean(tenant) && tenant!.status !== TenantStatus.SUSPENDED,
            hasPasswordHash: Boolean(userWithPassword?.passwordHash),
            linkedGoogleSub: linkedGoogleAccount?.providerAccountId ?? null,
            incomingGoogleSub: identity.sub,
          });
          if (!decision.allow) {
            logger.warn("Google sign-in refused for existing user", {
              userId: existing.id,
              reason: decision.error,
            });
            return decision.error === "AccessDenied"
              ? false
              : authErrorRedirect(decision.error);
          }
          // decideExistingUser only allows when the tenant row exists.
          tenant = tenant!;

          // Soft-deleted workspace — Google identity proves ownership, restore it.
          if (
            existing.status === UserStatus.DELETED ||
            tenant.status === TenantStatus.DELETED
          ) {
            const meta = readTenantMeta(tenant.metadata);
            const prevStatus =
              (meta.previousStatus as TenantStatus | undefined) ?? TenantStatus.TRIAL;
            const prevPlan =
              (meta.previousPlan as TenantPlan | undefined) ?? TenantPlan.TRIAL;
            const prevBilling =
              (meta.previousBillingStatus as BillingStatus | undefined) ??
              BillingStatus.TRIALING;
            delete meta.deletedAt;
            delete meta.deletedByUserId;
            delete meta.previousStatus;
            delete meta.previousPlan;
            delete meta.previousBillingStatus;

            await prisma.$transaction(async (tx) => {
              await tx.user.updateMany({
                where: { tenantId: tenant!.id },
                data: { status: UserStatus.ACTIVE },
              });
              tenant = await tx.tenant.update({
                where: { id: tenant!.id },
                data: {
                  status:
                    prevStatus === TenantStatus.DELETED ? TenantStatus.TRIAL : prevStatus,
                  plan: prevPlan,
                  billingStatus: prevBilling,
                  reactivatedAt: new Date(),
                  metadata: meta as Prisma.InputJsonValue,
                },
              });
            });
            await auditRepository.record({
              action: AuditAction.WORKSPACE_REACTIVATED,
              userId: existing.id,
              tenantId: existing.tenantId,
              metadata: { reason: "google_login_restore" },
            });
          }

          // Auto-mark email verified when Google confirms it.
          if (!existing.emailVerified) {
            await userRepository.updateById(existing.id, {
              emailVerified: new Date(),
              status: UserStatus.ACTIVE,
            });
          }
          // Hydrate the auth `user` object for the jwt callback.
          (user as AuthUser & { id?: string }).id = existing.id;
          (user as unknown as { tenantId: string }).tenantId = existing.tenantId;
          (user as unknown as { role: UserRole }).role = existing.role;
          (user as unknown as { firstName: string }).firstName = existing.firstName;
          await auditRepository.record({
            action: AuditAction.GOOGLE_LOGIN,
            userId: existing.id,
            tenantId: existing.tenantId,
          });
          return true;
        }

        // New Google user — create a provisional tenant + user, then send
        // them through the remaining signup wizard (business details +
        // onboarding). Personal identity comes from Google; business
        // fields are collected on /auth?mode=signup&google=1.
        const displayName = (profile?.name as string | undefined) ?? email.split("@")[0]!;
        const parts = displayName.split(/\s+/);
        const firstName = parts[0] ?? "Owner";
        const lastName = parts.slice(1).join(" ") || "";
        const provisionalName = `${firstName}'s workspace`;

        try {
          const created = await prisma.$transaction(async (tx) => {
            const now = new Date();
            const slug = await tenantService.generateUniqueSlug(provisionalName);
            const tenant = await tx.tenant.create({
              data: {
                name: provisionalName,
                slug,
                plan: TenantPlan.TRIAL,
                status: TenantStatus.TRIAL,
                billingStatus: BillingStatus.TRIALING,
                trialStartAt: now,
                trialEndsAt: trialEndsAtFrom(now),
                metadata: {
                  signupIncomplete: true,
                  signupProvider: "google",
                },
              },
            });
            const created = await tx.user.create({
              data: {
                tenantId: tenant.id,
                firstName,
                lastName,
                email,
                avatar: (profile?.picture as string | undefined) ?? null,
                role: UserRole.TENANT_OWNER,
                status: UserStatus.ACTIVE,
                emailVerified: new Date(),
              },
            });
            return { tenant, user: created };
          });
          (user as AuthUser & { id?: string }).id = created.user.id;
          (user as unknown as { tenantId: string }).tenantId = created.tenant.id;
          (user as unknown as { role: UserRole }).role = created.user.role;
          (user as unknown as { firstName: string }).firstName = created.user.firstName;

          await auditRepository.record({
            action: AuditAction.SIGNUP,
            userId: created.user.id,
            tenantId: created.tenant.id,
            metadata: { provider: "google" },
          });
          await auditRepository.record({
            action: AuditAction.GOOGLE_LINKED,
            userId: created.user.id,
            tenantId: created.tenant.id,
          });
          return true;
        } catch (err) {
          logger.error("Google signup failed", {
            err: err instanceof Error ? err.message : String(err),
          });
          return false;
        }
      }

      return true;
    },

    /**
     * Runs on every session read AND every sign-in. We use this to
     *   - stamp our tenantId/role/sid onto the token on first sign-in
     *   - look up the DB UserSession on subsequent reads and revoke
     *     the token if anything looks off (user blocked, session
     *     revoked, tenant suspended, etc.).
     */
    async jwt({ token, user }): Promise<JWT> {
      const t = token as JWT & {
        tid?: string;
        role?: UserRole;
        sid?: string;
        stk?: string;
        exp?: number;
      };

      // Initial sign-in — `user` is set. Create UserSession row.
      if (user && (user as AuthUser & { tenantId?: string }).tenantId) {
        const u = user as AuthUser & {
          id: string;
          tenantId: string;
          role: UserRole;
          firstName?: string;
          email?: string;
        };
        try {
          const created = await sessionService.create({
            userId: u.id,
            tenantId: u.tenantId,
            notifyNewDeviceEmail: u.email ?? undefined,
            notifyNewDeviceFirstName: u.firstName,
          });
          t.sub = u.id;
          t.tid = u.tenantId;
          t.role = u.role;
          t.sid = created.session.id;
          t.stk = created.jti;
          t.exp = Math.floor(created.expiresAt.getTime() / 1000);
        } catch (err) {
          logger.error("Session create failed on JWT init", {
            err: err instanceof Error ? err.message : String(err),
          });
          // Force sign-out on failure by returning an empty token.
          return {} as JWT;
        }
        return t;
      }

      // Subsequent reads — validate against DB.
      if (!t.stk || !t.sid) return t;
      try {
        const session = await sessionService.validateByJti(t.stk);
        if (!session || session.id !== t.sid) return {} as JWT;
        if (session.userId !== t.sub) return {} as JWT;

        // Re-check user + tenant status on every read.
        const dbUser = await userRepository.findByIdSafe(session.userId);
        if (!dbUser || dbUser.status !== UserStatus.ACTIVE) return {} as JWT;
        if (dbUser.tenantId !== t.tid) return {} as JWT;

        // Role may have changed mid-session.
        if (dbUser.role !== t.role) t.role = dbUser.role;

        // Idle timeout is enforced inside validateByJti; touch activity.
        await sessionService.touch(session);

        // Rotate near expiry.
        const rotated = await sessionService.maybeRotate(session);
        if (rotated) {
          t.stk = rotated.jti;
          t.exp = Math.floor(rotated.expiresAt.getTime() / 1000);
        }

        return t;
      } catch (err) {
        logger.error("JWT callback failed", {
          err: err instanceof Error ? err.message : String(err),
        });
        return {} as JWT;
      }
    },

    /**
     * Shapes the object returned by `auth()` and `useSession()`.
     * NEVER include email or PII fields the client shouldn't cache.
     */
    async session({ session, token }) {
      const t = token as JWT & {
        tid?: string;
        role?: UserRole;
        sid?: string;
      };
      if (!t?.sub || !t?.tid || !t?.role || !t?.sid) {
        // Return an invalid session; UI will treat as signed-out.
        return { ...session, user: { ...session.user, id: "" } };
      }
      return {
        ...session,
        user: {
          ...session.user,
          id: t.sub,
        },
        tenantId: t.tid,
        role: t.role,
        sessionId: t.sid,
      };
    },
  },
  events: {
    async signOut(message) {
      // Auth.js v5 passes either { token } or { session } depending on strategy.
      const t =
        "token" in message
          ? (message.token as (JWT & { tid?: string; sid?: string }) | null)
          : null;
      if (t?.sid) {
        try {
          await sessionService.revoke(t.sid, "USER_LOGOUT");
          await auditRepository.record({
            action: AuditAction.LOGOUT,
            userId: t.sub,
            tenantId: t.tid,
          });
        } catch (err) {
          logger.warn("signOut event failed", {
            err: err instanceof Error ? err.message : String(err),
          });
        }
      }
    },
  },
};

// Re-export the AppError type as a convenience so callers can catch
// AuthServiceErrors coming through Auth.js.
export type { AppError };
