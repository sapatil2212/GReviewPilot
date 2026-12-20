"use client";

/**
 * /qr/[code]
 *
 * PUBLIC review funnel for a QR code pointed at a business that isn't
 * connected to the workspace — the "custom" target on a Google-review QR.
 *
 * Scans land on /q/[code] first (which logs the scan), then redirect here.
 * The funnel drafts the review and finally hands the customer off to that
 * business's own Google review page.
 */

import { useParams } from "next/navigation";
import { ReviewFunnel } from "@/components/review/review-funnel";

export default function QrReviewFunnelPage() {
  const params = useParams<{ code: string }>();
  return <ReviewFunnel endpoint={`/api/qr/review/${encodeURIComponent(params.code)}`} />;
}
