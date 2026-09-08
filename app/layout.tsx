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

/**
 * The title and description here are the first thing an OAuth reviewer sees —
 * in the browser tab, in search results, and in any link preview — so they get
 * the same treatment as the homepage body copy.
 *
 * Previously: "Automate reviews with AI replies ... and local SEO". Three
 * problems in one sentence. "Automate reviews" reads as generating or
 * manipulating reviews, which is what Google's Maps content policy is aimed at.
 * Reply drafts are produced by a deterministic composer, not a model. And local
 * SEO rank tracking has no implementing code.
 */
export const metadata: Metadata = {
  title: {
    default: "GReviewPilot — Google review management for local businesses",
    template: "%s — GReviewPilot",
  },
  description:
    "Manage the reviews on your Google Business Profile from one place: read every review across your locations, draft and publish owner replies, invite customers to review you, and track how your profile performs on Search and Maps.",
  openGraph: {
    type: "website",
    siteName: "GReviewPilot",
    title: "GReviewPilot — Google review management for local businesses",
    description:
      "One inbox for your Google reviews. Draft and publish owner replies, see sentiment and recurring themes, and follow your profile's performance on Search and Maps.",
  },
  twitter: {
    card: "summary_large_image",
  },
  icons: {
    icon: [{ url: "/assets/images/logo/favicon-icon.png", type: "image/png" }],
    shortcut: "/assets/images/logo/favicon-icon.png",
    apple: "/assets/images/logo/favicon-icon.png",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${geist.variable} ${inter.variable}`}>
      <body>
        <SessionProvider>
          {children}
          <ToastProvider />
        </SessionProvider>
      </body>
    </html>
  );
}
