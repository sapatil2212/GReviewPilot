import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Contact — Business Profile Management Support",
  description:
    "Talk to GReviewPilot about managing Google Business Profiles, customer feedback, business content and performance reporting for one location or many.",
  alternates: { canonical: "/contact" },
  openGraph: {
    title: "Contact GReviewPilot",
    description:
      "Tell us how many locations you manage and what you want to run from one workspace.",
  },
};

export default function ContactLayout({ children }: { children: React.ReactNode }) {
  return children;
}
