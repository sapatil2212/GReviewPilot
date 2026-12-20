/**
 * Presentational all-in-one landing page. Used by the public /l/<token> page
 * and by the live preview in the dashboard create dialog.
 */
import { CalendarCheck, ChevronRight } from "lucide-react";
import { PLATFORM, type SocialLink } from "@/lib/review-hub/social-platforms";
import { BusinessMark, GoogleLogo, SocialLogo } from "./social-logo";

export interface HubViewData {
  business: { name: string; category: string | null; description?: string | null; logoUrl: string | null };
  bookingUrl: string | null;
  reviewUrl: string | null;
  socialLinks: SocialLink[];
}

export function HubView({ data, preview = false }: { data: HubViewData; preview?: boolean }) {
  const { business, bookingUrl, reviewUrl, socialLinks } = data;
  const empty = !bookingUrl && !reviewUrl && socialLinks.length === 0;
  // In the dashboard preview links must not navigate away.
  const linkProps = preview ? { onClick: (e: React.MouseEvent) => e.preventDefault() } : {};

  return (
    <div className="min-h-full bg-slate-50">
      <div className="mx-auto flex min-h-full w-full max-w-md flex-col px-4 py-8">
        <header className="flex flex-col items-center text-center">
          <BusinessMark name={business.name} logoUrl={business.logoUrl} size={72} />
          <h1 className="mt-3 text-xl font-bold text-slate-900">{business.name}</h1>
          {business.category && <p className="mt-0.5 text-sm text-slate-500">{business.category}</p>}
        </header>

        <main className="mt-6 flex-1 space-y-3">
          {bookingUrl && (
            <a
              href={bookingUrl}
              {...linkProps}
              className="flex w-full items-center gap-3 rounded-2xl bg-emerald-600 p-4 text-white shadow-sm active:bg-emerald-700"
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/20">
                <CalendarCheck className="h-6 w-6" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold">Book an appointment</span>
                <span className="block text-sm text-emerald-50">Pick a time that suits you</span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0" />
            </a>
          )}

          {reviewUrl && (
            <a
              href={reviewUrl}
              {...linkProps}
              className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm active:bg-slate-50"
            >
              <GoogleLogo size="md" />
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold text-slate-900">Leave a Google review</span>
                <span className="block text-sm text-slate-500">Tell us honestly how your visit went</span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />
            </a>
          )}

          {socialLinks.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" aria-labelledby="follow-heading">
              <h2 id="follow-heading" className="text-base font-semibold text-slate-900">
                Follow us
              </h2>
              <ul className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-4">
                {socialLinks.map((l) => (
                  <li key={l.platform}>
                    <a
                      href={l.url}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      {...linkProps}
                      className="flex flex-col items-center gap-1.5 rounded-xl p-1 text-center active:bg-slate-50"
                    >
                      <SocialLogo platform={l.platform} size="lg" />
                      <span className="text-xs font-medium text-slate-700">{PLATFORM[l.platform].label}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {empty && (
            <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
              This page is being set up. Please check back soon.
            </p>
          )}
        </main>

        <footer className="mt-8 text-center text-xs text-slate-400">Powered by GReviewPilot</footer>
      </div>
    </div>
  );
}