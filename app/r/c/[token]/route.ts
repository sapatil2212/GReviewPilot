/**
 * GET /r/c/[token]
 *
 * PUBLIC campaign click tracker. Records the click, drops a short-lived cookie
 * so the review funnel can attribute a conversion, and 302s to the funnel.
 */

import { NextResponse, type NextRequest } from "next/server";
import { campaignService } from "@/server/services/campaign.service";
import { env } from "@/server/utils/env";

export const runtime = "nodejs";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;

  let destination = env.APP_URL;
  try {
    await campaignService.markClicked(token);
    destination = await campaignService.resolveFunnelUrl(token);
  } catch {
    // Never let a tracking failure strand a customer — fall back to the app.
  }

  const res = NextResponse.redirect(destination, { status: 302 });
  // Read server-side by the funnel's REDIRECTED_TO_GOOGLE step to mark conversion.
  res.cookies.set("gp_campaign", token, {
    maxAge: 60 * 60,
    path: "/",
    httpOnly: true,
    sameSite: "lax",
  });
  return res;
}
