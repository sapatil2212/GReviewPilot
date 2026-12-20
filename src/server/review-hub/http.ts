/**
 * Thin helpers shared by the Review Hub route handlers.
 */
import type { NextRequest } from "next/server";
import { requireSession, type AuthContext } from "@/server/auth/requireSession";
import { requirePermission } from "@/server/permissions/permissions";
import { checkRateLimit } from "@/server/middleware/rateLimit";
import { handleError } from "@/server/utils/response";
import { qrPng, qrSvg, isAllowedQrLogo } from "./qr";

export type Perm = "qr:read" | "qr:manage";

/** Dashboard handler: session + permission; tenant always comes from the session. */
export async function dashboard<T>(
  perm: Perm,
  run: (ctx: AuthContext) => Promise<T>,
): Promise<Response> {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, perm);
    const result = await run(ctx);
    return result as unknown as Response;
  } catch (err) {
    return handleError(err);
  }
}

export function createLimit(ctx: AuthContext): void {
  checkRateLimit({ key: `rvcreate:${ctx.tenantId}`, max: 30, windowMs: 60_000 });
}

export async function readJson(req: NextRequest | Request): Promise<unknown> {
  return req.json().catch(() => null);
}

export function safeFilename(label: string): string {
  const cleaned = label.replace(/[^\w-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
  return cleaned || "qr-code";
}

export async function qrImageResponse(
  req: Request,
  args: { url: string; label: string; fgColor: string; bgColor: string; includeLogo: boolean; logoUrl: string | null },
): Promise<Response> {
  const sp = new URL(req.url).searchParams;
  const format = sp.get("format") === "svg" ? "svg" : "png";
  const download = sp.get("download") === "1";
  const headers: Record<string, string> = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };
  if (download) headers["Content-Disposition"] = `attachment; filename="${safeFilename(args.label)}.${format}"`;

  if (format === "svg") {
    const logoUrl = args.includeLogo && isAllowedQrLogo(args.logoUrl) ? args.logoUrl : null;
    const svg = await qrSvg(args.url, { fg: args.fgColor, bg: args.bgColor, logoUrl });
    return new Response(svg, { headers: { ...headers, "Content-Type": "image/svg+xml; charset=utf-8" } });
  }
  const png = await qrPng(args.url, { fg: args.fgColor, bg: args.bgColor });
  return new Response(new Uint8Array(png), { headers: { ...headers, "Content-Type": "image/png" } });
}