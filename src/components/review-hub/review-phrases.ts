/**
 * Tap-to-select highlights. They are the customer's own selections, composed
 * into plain text for the AI to rewrite. Phrase sets follow the rating the
 * customer chose; every rating gets the same flow and the same Google link.
 */
export const PHRASES_NEGATIVE = [
  "Long waiting time",
  "Staff was not helpful",
  "Service was slow",
  "Poor communication",
  "Not as expected",
  "Felt expensive",
  "Place was not clean",
];
export const PHRASES_MIXED = [
  "Service was okay",
  "Some things were good",
  "Waiting time was average",
  "Could be better",
  "Staff was polite",
  "Fair pricing",
];
export const PHRASES_POSITIVE = [
  "Friendly staff",
  "Clean and hygienic",
  "Quick service",
  "Fair pricing",
  "Explained everything well",
  "Would come again",
  "Comfortable place",
];

export function phrasesFor(rating: number): string[] {
  if (rating <= 2) return PHRASES_NEGATIVE;
  if (rating === 3) return PHRASES_MIXED;
  return PHRASES_POSITIVE;
}

/** Builds the feedback string from tapped chips. */
export function chipsText(services: string[], phrases: string[]): string {
  const parts: string[] = [];
  if (services.length) parts.push(`I came for: ${services.join(", ")}.`);
  if (phrases.length) parts.push(`${phrases.join(". ")}.`);
  return parts.join(" ");
}