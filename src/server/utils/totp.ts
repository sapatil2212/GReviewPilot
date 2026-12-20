/**
 * TOTP (RFC 6238) + base32, implemented on node:crypto so there is no runtime
 * dependency. Compatible with Google Authenticator, Authy, 1Password, etc.
 */

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/** Encode bytes to unpadded base32 (the form authenticator apps expect). */
export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(input: string): Buffer {
  const clean = input.replace(/=+$/, "").toUpperCase().replace(/\s/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of clean) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/** A fresh 20-byte (160-bit) secret, base32-encoded. */
export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

/** HMAC-based one-time password for a specific counter. */
function hotp(secret: Buffer, counter: number, digits = 6): string {
  const buf = Buffer.alloc(8);
  // 64-bit big-endian counter.
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac("sha1", secret).update(buf).digest();
  const offset = hmac[hmac.length - 1]! & 0xf;
  const code =
    ((hmac[offset]! & 0x7f) << 24) |
    ((hmac[offset + 1]! & 0xff) << 16) |
    ((hmac[offset + 2]! & 0xff) << 8) |
    (hmac[offset + 3]! & 0xff);
  return (code % 10 ** digits).toString().padStart(digits, "0");
}

/** Current TOTP for a base32 secret. */
export function totp(secretBase32: string, forTime = Date.now(), step = 30, digits = 6): string {
  const counter = Math.floor(forTime / 1000 / step);
  return hotp(base32Decode(secretBase32), counter, digits);
}

/**
 * Verify a submitted token against a secret, allowing +/- `window` steps of
 * clock drift. Constant-time comparison against each candidate.
 */
export function verifyTotp(
  token: string,
  secretBase32: string,
  opts: { window?: number; step?: number; digits?: number; forTime?: number } = {},
): boolean {
  const clean = token.replace(/\s/g, "");
  const digits = opts.digits ?? 6;
  if (!/^\d+$/.test(clean) || clean.length !== digits) return false;

  const step = opts.step ?? 30;
  const window = opts.window ?? 1;
  const secret = base32Decode(secretBase32);
  const counter = Math.floor((opts.forTime ?? Date.now()) / 1000 / step);
  const submitted = Buffer.from(clean);

  for (let error = -window; error <= window; error++) {
    const candidate = Buffer.from(hotp(secret, counter + error, digits));
    if (candidate.length === submitted.length && timingSafeEqual(candidate, submitted)) {
      return true;
    }
  }
  return false;
}

/** otpauth:// URL for provisioning (rendered as a QR by the enrolment UI). */
export function otpauthUrl(secretBase32: string, accountLabel: string, issuer: string): string {
  const label = encodeURIComponent(`${issuer}:${accountLabel}`);
  const params = new URLSearchParams({
    secret: secretBase32,
    issuer,
    algorithm: "SHA1",
    digits: "6",
    period: "30",
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

/** Human-friendly recovery codes, e.g. "K3F9-2XQAL". */
export function generateRecoveryCodes(count = 10): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const raw = base32Encode(randomBytes(6)).slice(0, 9);
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4)}`);
  }
  return codes;
}
