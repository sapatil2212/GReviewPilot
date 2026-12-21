import type { Metadata } from "next";
import { Geist, Inter } from "next/font/google";
import "./globals.css";
import { SessionProvider } from "@/providers/SessionProvider";
import { ToastProvider } from "@/providers/ToastProvider";

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-sans",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const SITE_URL = "https://greviewpilot.com";
const SITE_DESCRIPTION =
  "Manage Google Business Profiles, business information, customer feedback, content and performance from one intelligent workspace. GReviewPilot is an independent third-party platform, not a Google product.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "GReviewPilot — Google Business Profile Management Platform",
    template: "%s — GReviewPilot",
  },
  description: SITE_DESCRIPTION,
  applicationName: "GReviewPilot",
  keywords: [
    "Google Business Profile management software",
    "business profile management platform",
    "multi-location business management",
    "customer feedback management software",
    "Google Business Profile analytics",
    "AI customer response assistant",
  ],
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: "GReviewPilot",
    url: SITE_URL,
    title: "One Platform. Every Business Profile. Complete Control.",
    description: SITE_DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: "One Platform. Every Business Profile. Complete Control.",
    description: SITE_DESCRIPTION,
  },
  icons: {
    icon: [{ url: "/assets/images/logo/favicon-icon.png", type: "image/png" }],
    shortcut: "/assets/images/logo/favicon-icon.png",
    apple: "/assets/images/logo/favicon-icon.png",
  },
};

const STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: "GReviewPilot",
      legalName: "Brightwave Digital Products LLP",
      url: SITE_URL,
      logo: `${SITE_URL}/assets/logo/greviewpilot-logo.png`,
      email: "contact.greviewpilot@gmail.com",
      address: {
        "@type": "PostalAddress",
        addressLocality: "Pune",
        addressRegion: "Maharashtra",
        addressCountry: "IN",
      },
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: "GReviewPilot",
      url: SITE_URL,
      publisher: { "@id": `${SITE_URL}/#organization` },
      description: SITE_DESCRIPTION,
    },
  ],
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${geist.variable} ${inter.variable}`}>
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA) }}
        />
        <SessionProvider>
          {children}
          <ToastProvider />
        </SessionProvider>
      </body>
    </html>
  );
}
