/**
 * Two-factor authentication (TOTP).
 *
 * Enrolment is two-step: `setup` stores an encrypted secret (still disabled)
 * and returns the otpauth URL + QR; `confirm` verifies the first code, enables
 * 2FA, and issues one-time recovery codes. The TOTP secret is AES-GCM encrypted
 * at rest; recovery codes are stored only as SHA-256 hashes.
 */

import { AuditAction } from "@prisma/client";
import QRCode from "qrcode";
import { userRepository } from "@/server/repositories/user.repository";
import { auditRepository } from "@/server/repositories/audit.repository";
import { encrypt, decrypt } from "@/server/utils/crypto";
import { sha256 } from "@/server/utils/hash";
import {
  generateRecoveryCodes,
  generateTotpSecret,
  otpauthUrl,
  verifyTotp,
} from "@/server/utils/totp";
import { NotFoundError, ValidationError } from "@/server/utils/errors";
import type { AuthContext } from "@/server/auth/requireSession";

const ISSUER = "GReviewPilot";

function readHashes(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

export const twoFactorService = {
  async status(ctx: AuthContext) {
    const user = await userRepository.findById(ctx.userId);
    return {
      enabled: user?.twoFactorEnabled ?? false,
      verifiedAt: user?.twoFactorVerifiedAt?.toISOString() ?? null,
    };
  },

  /** Step 1: generate + store a pending secret, return provisioning data. */
  async setup(ctx: AuthContext) {
    const user = await userRepository.findById(ctx.userId);
    if (!user) throw new NotFoundError("User not found");
    if (user.twoFactorEnabled) {
      throw new ValidationError("Two-factor authentication is already enabled. Disable it first to re-enrol.");
    }
    const secret = generateTotpSecret();
    await userRepository.updateById(ctx.userId, {
      twoFactorSecret: encrypt(secret),
      twoFactorEnabled: false,
      twoFactorVerifiedAt: null,
    });
    const url = otpauthUrl(secret, ctx.email, ISSUER);
    const qr = await QRCode.toDataURL(url, { width: 240, margin: 1 });
    return { secret, otpauthUrl: url, qr };
  },

  /** Step 2: verify the first code, enable, and issue recovery codes. */
  async confirm(ctx: AuthContext, code: string): Promise<{ recoveryCodes: string[] }> {
    const user = await userRepository.findById(ctx.userId);
    if (!user?.twoFactorSecret) {
      throw new ValidationError("Start two-factor setup first.");
    }
    const secret = safeDecrypt(user.twoFactorSecret);
    if (!secret || !verifyTotp(code, secret)) {
      throw new ValidationError("That code isn't valid. Check your authenticator app and try again.");
    }
    const recoveryCodes = generateRecoveryCodes(10);
    await userRepository.updateById(ctx.userId, {
      twoFactorEnabled: true,
      twoFactorVerifiedAt: new Date(),
      twoFactorRecoveryCodes: recoveryCodes.map((c) => sha256(c)),
    });
    await auditRepository.record({
      action: AuditAction.TWO_FACTOR_ENABLED,
      tenantId: ctx.tenantId,
      userId: ctx.userId,
    });
    return { recoveryCodes };
  },

  async disable(ctx: AuthContext, code: string) {
    const user = await userRepository.findById(ctx.userId);
    if (!user?.twoFactorEnabled) throw new ValidationError("Two-factor is not enabled.");
    const ok = await verifyCodeAgainstUser(user.twoFactorSecret, user.twoFactorRecoveryCodes, code);
    if (!ok.valid) throw new ValidationError("Enter a valid authenticator or recovery code to disable 2FA.");
    await userRepository.updateById(ctx.userId, {
      twoFactorEnabled: false,
      twoFactorSecret: null,
      twoFactorRecoveryCodes: undefined,
      twoFactorVerifiedAt: null,
    });
    await auditRepository.record({
      action: AuditAction.TWO_FACTOR_DISABLED,
      tenantId: ctx.tenantId,
      userId: ctx.userId,
    });
    return { disabled: true };
  },

  async regenerateRecoveryCodes(ctx: AuthContext, code: string): Promise<{ recoveryCodes: string[] }> {
    const user = await userRepository.findById(ctx.userId);
    if (!user?.twoFactorEnabled || !user.twoFactorSecret) throw new ValidationError("Two-factor is not enabled.");
    const secret = safeDecrypt(user.twoFactorSecret);
    if (!secret || !verifyTotp(code, secret)) {
      throw new ValidationError("Enter a valid authenticator code to regenerate recovery codes.");
    }
    const recoveryCodes = generateRecoveryCodes(10);
    await userRepository.updateById(ctx.userId, {
      twoFactorRecoveryCodes: recoveryCodes.map((c) => sha256(c)),
    });
    return { recoveryCodes };
  },

  /**
   * Login-time verification. Tries TOTP first, then consumes a recovery code.
   * Returns whether the code was accepted. Used by /api/auth/login.
   */
  async verifyForLogin(userId: string, code: string): Promise<boolean> {
    const user = await userRepository.findById(userId);
    if (!user?.twoFactorEnabled) return true; // nothing to check
    const result = await verifyCodeAgainstUser(user.twoFactorSecret, user.twoFactorRecoveryCodes, code);
    if (result.valid && result.consumedRecovery) {
      // Persist the consumed recovery code so it can't be reused.
      await userRepository.updateById(userId, {
        twoFactorRecoveryCodes: result.remainingHashes,
      });
      await auditRepository.record({
        action: AuditAction.TWO_FACTOR_RECOVERY_USED,
        tenantId: user.tenantId,
        userId,
      });
    }
    if (!result.valid) {
      await auditRepository.record({
        action: AuditAction.TWO_FACTOR_CHALLENGE_FAILED,
        tenantId: user.tenantId,
        userId,
      });
    }
    return result.valid;
  },
};

function safeDecrypt(value: string | null): string | null {
  if (!value) return null;
  try {
    return decrypt(value);
  } catch {
    return null;
  }
}

/** Check a code against the user's TOTP secret, falling back to recovery codes. */
async function verifyCodeAgainstUser(
  encryptedSecret: string | null,
  recoveryCodesJson: unknown,
  code: string,
): Promise<{ valid: boolean; consumedRecovery: boolean; remainingHashes: string[] }> {
  const hashes = readHashes(recoveryCodesJson);
  const secret = safeDecrypt(encryptedSecret);

  if (secret && verifyTotp(code, secret)) {
    return { valid: true, consumedRecovery: false, remainingHashes: hashes };
  }

  // Recovery code path.
  const submittedHash = sha256(code.trim().toUpperCase());
  const idx = hashes.indexOf(submittedHash);
  if (idx !== -1) {
    const remaining = hashes.filter((_, i) => i !== idx);
    return { valid: true, consumedRecovery: true, remainingHashes: remaining };
  }
  return { valid: false, consumedRecovery: false, remainingHashes: hashes };
}
