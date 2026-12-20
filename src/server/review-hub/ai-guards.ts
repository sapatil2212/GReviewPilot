/**
 * Pure guards for AI-drafted reviews: content rules, sentiment guard,
 * similarity, tolerant JSON extraction. No framework imports.
 */
import { MAX_REVIEW_CHARS } from "@/lib/review-hub/constants";

/** URLs, emails, phone numbers, hashtags and emoji are never allowed in a draft. */
export const BAD_CONTENT =
  /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|in|net|org|co|io|app|page)\b|[\w.+-]+@[\w-]+\.[\w.-]+|(?:\+?\d[\s-]?){8,}|#\w|\p{Extended_Pictographic})/iu;

/** Praise that has no place in a 1 or 2 star review (English, Hinglish, Devanagari). */
const POSITIVE_LATIN =
  /\b(great|excellent|amazing|awesome|wonderful|fantastic|perfect|best|love[ds]?|recommend\w*|thank\w*|happy|satisf\w+|friendly|professional|superb|outstanding|delight\w*|pleasant|brilliant|impressive|impressed|good service|bahut accha|bahut acchi|badhiya|shandar|zabardast|dhanyavaad|dhanyawad|shukriya|mast)\b/i;
const POSITIVE_DEVANAGARI =
  /(बहुत अच्छ|शानदार|धन्यवाद|बढ़िया|उत्तम|शुक्रिया|सुंदर|आभार|छान|उत्कृष्ट|उत्तम|मस्त|झकास|आवडल|समाधान)/;

export function hasPositiveWords(text: string): boolean {
  return POSITIVE_LATIN.test(text) || POSITIVE_DEVANAGARI.test(text);
}

function words(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}\p{M}]+/u)
    .filter(Boolean);
}

function grams(text: string): Set<string> {
  const w = words(text);
  if (w.length < 2) return new Set(w);
  const out = new Set<string>();
  for (let i = 0; i < w.length - 1; i++) out.add(`${w[i]} ${w[i + 1]}`);
  return out;
}

/** Word-bigram Jaccard overlap, 0..1. */
export function draftSimilarity(a: string, b: string): number {
  const A = grams(a);
  const B = grams(b);
  if (A.size === 0 || B.size === 0) return 0;
  let inter = 0;
  for (const g of A) if (B.has(g)) inter++;
  return inter / (A.size + B.size - inter);
}

export const SIMILARITY_LIMIT = 0.45;
export const MIN_DRAFT_CHARS = 40;

export function isValidDraft(
  text: string,
  rating: number | null | undefined,
  minChars = MIN_DRAFT_CHARS,
): boolean {
  const t = text.trim();
  if (t.length < minChars || t.length > MAX_REVIEW_CHARS) return false;
  if (BAD_CONTENT.test(t)) return false;
  if (rating != null && rating <= 2 && hasPositiveWords(t)) return false;
  return true;
}

/** Keeps valid, mutually distinct drafts that also differ from recent history. */
export function selectDrafts(
  candidates: string[],
  rating: number,
  history: string[],
  max = 3,
): string[] {
  const chosen: string[] = [];
  for (const raw of candidates) {
    const c = raw.trim();
    if (!isValidDraft(c, rating)) continue;
    if (chosen.some((d) => draftSimilarity(d, c) > SIMILARITY_LIMIT)) continue;
    if (history.some((d) => draftSimilarity(d, c) > SIMILARITY_LIMIT)) continue;
    chosen.push(c);
    if (chosen.length >= max) break;
  }
  return chosen;
}

/** Tolerant JSON extraction: fences, leading prose, trailing commas. */
export function extractJson<T = unknown>(raw: string): T | null {
  if (!raw) return null;
  const s = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
  const tries: string[] = [s];
  const o = s.indexOf("{");
  const oe = s.lastIndexOf("}");
  if (o >= 0 && oe > o) tries.push(s.slice(o, oe + 1));
  const a = s.indexOf("[");
  const ae = s.lastIndexOf("]");
  if (a >= 0 && ae > a) tries.push(s.slice(a, ae + 1));
  for (const t of tries) {
    for (const candidate of [t, t.replace(/,\s*([}\]])/g, "$1")]) {
      try {
        return JSON.parse(candidate) as T;
      } catch {
        /* try next */
      }
    }
  }
  return null;
}

export function draftsFromModelOutput(raw: string): string[] {
  const parsed = extractJson<{ drafts?: unknown } | unknown[]>(raw);
  const list = Array.isArray(parsed) ? parsed : (parsed as { drafts?: unknown } | null)?.drafts;
  if (!Array.isArray(list)) return [];
  return list
    .map((d) => (typeof d === "string" ? d : typeof d === "object" && d && "text" in d ? String((d as { text: unknown }).text) : ""))
    .map((d) => d.trim())
    .filter(Boolean);
}