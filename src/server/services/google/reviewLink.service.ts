/**
 * Google review-link resolver.
 *
 * Turns whatever a user pastes for a business that ISN'T connected to this
 * workspace into a usable "write a review" destination. Powers the custom
 * target on Google-review QR codes: an agency (or a walk-in) can print a
 * code for XYZ Business without first onboarding it as a Location.
 *
 * Accepted inputs:
 *   - A raw Place ID ("ChIJ...")
 *   - A Google Maps URL / share link (long or short)
 *   - A Google review link (search.google.com/local/writereview, g.page/r/…/review)
 *
 * Two outcomes, both usable:
 *
 *   1. We extract a Place ID → we build the canonical writereview URL and,
 *      when GOOGLE_MAPS_API_KEY is configured, enrich it with the business
 *      name, category and city straight from Google. That enrichment is what
 *      lets the AI funnel write reviews that sound specific rather than generic.
 *
 *   2. No Place ID is extractable (common with maps.app.goo.gl and g.page
 *      short links) → the pasted Google URL *is* the destination. We keep it
 *      as-is and rely on the user-supplied business name for AI context.
 *
 * We never invent a Place ID, and we never accept a non-Google host — a QR
 * that silently pointed somewhere else would be printed before anyone noticed.
 */

import {
  expandShortUrl,
  extractPlaceId,
  verifyPlaceId,
} from "@/server/services/google/placeId.service";
import { buildGoogleReviewUrl } from "@/server/services/reviewGenerator.service";
import { ValidationError } from "@/server/utils/errors";

export interface ResolvedReviewTarget {
  /** Where the customer is finally sent to leave the review. */
  reviewUrl: string;
  /** Present only when a Place ID could be extracted from the input. */
  placeId: string | null;
  /** True when the Place ID was confirmed against the Places API. */
  verified: boolean;
  /** Enrichment from Google — null when unavailable. */
  name: string | null;
  category: string | null;
  city: string | null;
}

/**
 * Google's own short-link and profile domains. Matched on the suffix so
 * subdomains count too — `maps.app.goo.gl` is the one Maps share links use.
 */
const GOOGLE_HOST_SUFFIXES = ["goo.gl", "g.page", "g.co"];

function isGoogleHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  // Any google.<tld> / google.<cc>.<tld> — google.de, google.co.in,
  // google.com.au — on the apex or any subdomain (maps., search., www.).
  if (/(^|\.)google\.[a-z]{2,3}(\.[a-z]{2,3})?$/.test(host)) return true;
  return GOOGLE_HOST_SUFFIXES.some(
    (suffix) => host === suffix || host.endsWith(`.${suffix}`),
  );
}

function parseUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

const HELP =
  "Open the business on Google Maps, tap Share, and paste that link — or paste its Place ID (find it with Google's Place ID Finder: https://developers.google.com/maps/documentation/places/web-service/place-id).";

function reject(message: string, field?: string): never {
  throw new ValidationError(
    message,
    field ? { fields: { [field]: message } } : undefined,
  );
}

/**
 * Resolve a pasted Google link (or Place ID) into a review destination.
 *
 * @param input  Raw user input.
 * @param field  Payload field name to attach the error to, so the client
 *               can render it inline instead of only as a toast.
 */
export async function resolveGoogleReviewTarget(
  input: string,
  field?: string,
): Promise<ResolvedReviewTarget> {
  const raw = input.trim();
  if (!raw) {
    reject("Paste the business's Google review or Maps link.", field);
  }

  // Short links carry no Place ID until they're followed. Best-effort:
  // a network failure here just means we fall through to the URL branch.
  const expanded = await expandShortUrl(raw);
  const placeId = extractPlaceId(expanded) ?? extractPlaceId(raw);

  if (placeId) {
    const place = await verifyPlaceId(placeId);
    return {
      reviewUrl: buildGoogleReviewUrl(placeId),
      placeId,
      verified: place.verified,
      name: place.name ?? null,
      // primaryTypeDisplayName is human-readable ("Dental Clinic"); the raw
      // `types` array is snake_case, so only fall back to it after cleaning.
      category:
        place.primaryType ??
        (place.types?.[0] ? place.types[0].replace(/_/g, " ") : null),
      city: place.city ?? null,
    };
  }

  const url = parseUrl(expanded) ?? parseUrl(raw);
  if (!url) {
    reject(`That doesn't look like a link or a Place ID. ${HELP}`, field);
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    reject("Only http(s) links are supported.", field);
  }
  if (!isGoogleHost(url.hostname)) {
    reject(
      `That link isn't a Google URL, so we can't be sure it opens a review form. ${HELP}`,
      field,
    );
  }

  // Upgrade to https so the customer never gets a mixed-content warning.
  url.protocol = "https:";
  return {
    reviewUrl: url.toString(),
    placeId: null,
    verified: false,
    name: null,
    category: null,
    city: null,
  };
}
