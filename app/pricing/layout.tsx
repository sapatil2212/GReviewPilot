import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Pricing — Business Profile Management Plans",
  description:
    "Simple monthly pricing for Google Business Profile management: Free, Growth at ₹599/month and Scale at ₹1,499/month. Compare connections, response drafts, QR codes and team limits.",
  alternates: { canonical: "/pricing" },
  openGraph: {
    title: "GReviewPilot pricing",
    description:
      "Free, Growth and Scale plans for managing Google Business Profiles, customer feedback and performance.",
  },
};

export default function PricingLayout({ children }: { children: React.ReactNode }) {
  return children;
}
