/**
 * /rv/<token>: public review journey. The token is the only credential.
 * Server component: resolves the token (404 if unknown/inactive/deleted) and
 * hands a minimal public config to the client flow.
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReviewFlow } from "@/components/review-hub/review-flow";
import { publicConfig, resolvePublicTarget } from "@/server/review-hub/public.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Share your experience",
  robots: { index: false, follow: false, nocache: true },
};

export default async function ReviewPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const target = await resolvePublicTarget(token);
  if (!target) notFound();
  return <ReviewFlow token={token} config={publicConfig(target)} />;
}