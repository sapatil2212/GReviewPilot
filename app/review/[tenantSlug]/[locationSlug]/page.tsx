"use client";

/**
 * /review/[tenantSlug]/[locationSlug]
 *
 * PUBLIC review funnel for one of a tenant's own locations. All of the
 * behaviour lives in <ReviewFunnel />, which is shared with the QR funnel
 * for unconnected businesses (/qr/[code]).
 */

import { useParams } from "next/navigation";
import { ReviewFunnel } from "@/components/review/review-funnel";

export default function ReviewFunnelPage() {
  const params = useParams<{ tenantSlug: string; locationSlug: string }>();
  const endpoint = `/api/review/${encodeURIComponent(params.tenantSlug)}/${encodeURIComponent(params.locationSlug)}`;
  return <ReviewFunnel endpoint={endpoint} />;
}
