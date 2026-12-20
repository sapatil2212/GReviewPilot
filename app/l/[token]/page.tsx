/**
 * /l/<token>: public all-in-one landing page (Review + Follow us; Book is
 * reserved until the app has a public booking page).
 * The token is the only credential. Server component, noindex, never cached.
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HubView } from "@/components/review-hub/hub-view";
import { publicAllInOne } from "@/server/review-hub/allInOne.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Connect with us",
  robots: { index: false, follow: false, nocache: true },
};

export default async function AllInOnePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const data = await publicAllInOne(token);
  if (!data) notFound();
  return <HubView data={data} />;
}