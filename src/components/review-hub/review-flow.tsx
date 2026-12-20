"use client";
/**
 * Public review journey: hub -> rate -> describe -> choose -> google.
 *
 * Fairness: every rating from 1 to 5 sees the same steps and gets the same
 * Google link. The AI only rewrites what the customer said. The customer
 * posts the review themselves on Google; nothing is ever posted for them.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Copy,
  ExternalLink,
  Loader2,
  Mic,
  MicOff,
  Sparkles,
  Star,
} from "lucide-react";
import { apiFetch, ApiClientError } from "@/lib/fetcher";
import {
  isLanguageCode,
  LANGUAGES,
  speechLocaleFor,
  VISITOR_ID_RE,
  type EventType,
  type LanguageCode,
} from "@/lib/review-hub/constants";
import { PLATFORM, type SocialLink, type SocialPlatform } from "@/lib/review-hub/social-platforms";
import { BusinessMark, GoogleLogo, SocialLogo } from "./social-logo";
import { chipsText, phrasesFor } from "./review-phrases";
import { highlightsFor, type HighlightSets } from "@/lib/review-hub/business-profiles";

export interface ReviewFlowConfig {
  business: {
    name: string;
    category: string | null;
    description: string | null;
    logoUrl: string | null;
    defaultLanguage: string;
  };
  campaign: { name: string } | null;
  googleConfigured: boolean;
  socialLinks: SocialLink[];
  services: string[];
  /** Highlight chips for this kind of business (optional for older payloads). */
  highlights?: HighlightSets;
  maxChars: number;
}

type Step = "hub" | "rate" | "describe" | "choose" | "google";
const STEP_ORDER: Step[] = ["rate", "describe", "choose", "google"];
const RATING_WORDS = ["", "Poor", "Fair", "Okay", "Good", "Excellent"];

// ---------- visitor id ----------
const VISITOR_KEY = "rv_visitor";
function getVisitorId(): string {
  let id = "";
  try {
    id = window.localStorage.getItem(VISITOR_KEY) ?? "";
  } catch {
    /* storage blocked */
  }
  if (VISITOR_ID_RE.test(id)) return id;
  const bytes = new Uint8Array(16);
  window.crypto.getRandomValues(bytes);
  id = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  try {
    window.localStorage.setItem(VISITOR_KEY, id);
  } catch {
    /* ignore */
  }
  return id;
}

// ---------- speech ----------
type SpeechResultEvent = { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> };
interface SpeechRec {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechResultEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}
function speechCtor(): (new () => SpeechRec) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function errMessage(e: unknown): string {
  if (e instanceof ApiClientError) return e.message;
  return "Something went wrong. Please try again.";
}

export function ReviewFlow({ token, config }: { token: string; config: ReviewFlowConfig }) {
  const { business, socialLinks, services, maxChars } = config;
  const hasHub = socialLinks.length > 0;

  const [step, setStep] = useState<Step>(hasHub ? "hub" : "rate");
  const [visitorId, setVisitorId] = useState("");
  const [rating, setRating] = useState(0);
  const [language, setLanguage] = useState<LanguageCode>(
    isLanguageCode(business.defaultLanguage) ? business.defaultLanguage : "en",
  );
  const [pickedServices, setPickedServices] = useState<string[]>([]);
  const [pickedPhrases, setPickedPhrases] = useState<string[]>([]);
  const [typed, setTyped] = useState("");
  const [drafts, setDrafts] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [aiText, setAiText] = useState("");
  const [confirmed, setConfirmed] = useState(true);
  const [busy, setBusy] = useState<null | "generate" | "translate" | "shorten" | "expand" | "approve">(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [googleUrl, setGoogleUrl] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [listening, setListening] = useState(false);
  const recRef = useRef<SpeechRec | null>(null);
  const [speechOk, setSpeechOk] = useState(false);

  const base = `/api/public/rv/${token}`;

  useEffect(() => {
    setVisitorId(getVisitorId());
    setSpeechOk(speechCtor() !== null);
  }, []);

  const track = useCallback(
    (eventType: EventType, extra: { rating?: number; language?: LanguageCode; platform?: SocialPlatform } = {}) => {
      if (!visitorId) return;
      // Fire and forget: analytics must never block or break the journey.
      apiFetch(`${base}/events`, { method: "POST", body: JSON.stringify({ visitorId, eventType, ...extra }) }).catch(() => undefined);
    },
    [base, visitorId],
  );

  useEffect(() => {
    if (visitorId) track("page_view");
  }, [visitorId, track]);

  useEffect(() => () => recRef.current?.stop(), []);

  const feedback = useMemo(
    () => [chipsText(pickedServices, pickedPhrases), typed.trim()].filter(Boolean).join(" ").slice(0, 1500),
    [pickedServices, pickedPhrases, typed],
  );
  const edited = text !== aiText;
  const stepIndex = STEP_ORDER.indexOf(step);

  function go(next: Step) {
    setError(null);
    setStep(next);
    if (typeof window !== "undefined") window.scrollTo({ top: 0 });
  }

  function toggle(list: string[], setList: (v: string[]) => void, value: string) {
    setList(list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
  }

  function toggleVoice() {
    if (listening) {
      recRef.current?.stop();
      return;
    }
    const Ctor = speechCtor();
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = speechLocaleFor(language);
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (e) => {
      let spoken = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i]!;
        if (r.isFinal) spoken += r[0]?.transcript ?? "";
      }
      if (spoken.trim()) setTyped((t) => (t ? t.trimEnd() + " " : "") + spoken.trim());
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recRef.current = rec;
    try {
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  }

  async function generate() {
    setBusy("generate");
    setError(null);
    try {
      const { data } = await apiFetch<{ drafts: string[] }>(`${base}/feedback`, {
        method: "POST",
        body: JSON.stringify({ mode: "generate", visitorId, rating, language, feedback }),
      });
      setDrafts(data.drafts);
      setText(data.drafts[0] ?? "");
      setAiText(data.drafts[0] ?? "");
      setConfirmed(true);
      go("choose");
    } catch (e) {
      setError(errMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function transform(mode: "translate" | "shorten" | "expand") {
    setBusy(mode);
    setError(null);
    try {
      const { data } = await apiFetch<{ drafts: string[] }>(`${base}/feedback`, {
        method: "POST",
        body: JSON.stringify({ mode, visitorId, rating, language, text }),
      });
      const next = data.drafts[0];
      if (next) {
        setText(next);
        setAiText(next);
      }
    } catch (e) {
      setError(errMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function copyText(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      track("review_copied", { rating, language });
    } catch {
      setError("Could not copy. Select the text and copy it manually.");
    }
  }

  async function approve() {
    setBusy("approve");
    setError(null);
    try {
      const { data } = await apiFetch<{ jobId: string | null; googleUrl: string }>(`${base}/approve`, {
        method: "POST",
        body: JSON.stringify({ visitorId, rating, language, feedback, finalText: text.trim(), edited, confirmed: true }),
      });
      setGoogleUrl(data.googleUrl);
      go("google");
    } catch (e) {
      setError(errMessage(e));
    } finally {
      setBusy(null);
    }
  }

  const header = (
    <header className="flex items-center gap-3">
      <BusinessMark name={business.name} logoUrl={business.logoUrl} size={36} />
      <div className="min-w-0">
        <h1 className="truncate text-sm font-bold text-slate-900">{business.name}</h1>
        {business.category && <p className="truncate text-xs text-slate-500">{business.category}</p>}
      </div>
    </header>
  );

  const errorBox = error && (
    <div role="alert" aria-live="assertive" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
      {error}
    </div>
  );

  const backLink = hasHub && step !== "hub" && !done && (
    <button onClick={() => go("hub")} className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800">
      <ArrowLeft className="h-3.5 w-3.5" /> All links
    </button>
  );

  const progress = stepIndex >= 0 && !done && (
    <div className="mt-4">
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>
          Step {stepIndex + 1} of {STEP_ORDER.length}
        </span>
      </div>
      <div
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={STEP_ORDER.length}
        aria-valuenow={stepIndex + 1}
        className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-200"
      >
        <div className="h-full rounded-full bg-blue-600 transition-all" style={{ width: `${((stepIndex + 1) / STEP_ORDER.length) * 100}%` }} />
      </div>
    </div>
  );

  const primary =
    "flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white active:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300";
  const secondary =
    "inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 active:bg-slate-50 disabled:opacity-50";

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="mx-auto w-full max-w-md px-4 py-6">
        {header}
        {backLink && <div className="mt-4">{backLink}</div>}
        {progress}

        {/* ---------------- HUB ---------------- */}
        {step === "hub" && (
          <section className="mt-5 space-y-3" aria-label="Links">
            <button
              onClick={() => go("rate")}
              className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left active:bg-slate-50"
            >
              <GoogleLogo size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-slate-900">Leave a Google review</span>
                <span className="block text-xs text-slate-500">Tell us honestly how your visit went</span>
              </span>
              <ChevronRight className="h-4 w-4 text-slate-400" />
            </button>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <h2 className="text-sm font-semibold text-slate-900">Follow us</h2>
              <ul className="mt-3 grid grid-cols-3 gap-3">
                {socialLinks.map((l) => (
                  <li key={l.platform}>
                    <a
                      href={l.url}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      onClick={() => track("social_opened", { platform: l.platform })}
                      className="flex flex-col items-center gap-1.5 rounded-xl p-1 text-center active:bg-slate-50"
                    >
                      <SocialLogo platform={l.platform} size="md" />
                      <span className="text-xs font-medium text-slate-700">{PLATFORM[l.platform].label}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {/* ---------------- RATE ---------------- */}
        {step === "rate" && (
          <section className="mt-5" aria-labelledby="rate-h">
            <h2 id="rate-h" className="text-lg font-bold text-slate-900">
              How was your experience?
            </h2>
            <p className="mt-1 text-xs text-slate-500">Tap a star. We will help you put it into words.</p>

            <div role="radiogroup" aria-label="Rating" className="mt-5 flex justify-between">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  role="radio"
                  aria-checked={rating === n}
                  aria-label={`${n} star${n > 1 ? "s" : ""}, ${RATING_WORDS[n]}`}
                  onClick={() => setRating(n)}
                  className="rounded-xl p-1.5 active:scale-95"
                >
                  <Star className={"h-9 w-9 " + (n <= rating ? "fill-amber-400 text-amber-400" : "text-slate-300")} />
                </button>
              ))}
            </div>
            <p className="mt-2 h-5 text-center text-xs font-medium text-slate-700" aria-live="polite">
              {rating ? RATING_WORDS[rating] : ""}
            </p>

            <fieldset className="mt-5">
              <legend className="text-xs font-medium text-slate-700">Language for your review</legend>
              <div className="mt-2 grid grid-cols-4 gap-2">
                {LANGUAGES.map((l) => (
                  <button
                    key={l.code}
                    aria-pressed={language === l.code}
                    onClick={() => setLanguage(l.code)}
                    className={
                      "rounded-lg border px-2 py-1.5 text-xs font-medium " +
                      (language === l.code ? "border-blue-600 bg-blue-50 text-blue-700" : "border-slate-200 bg-white text-slate-700")
                    }
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </fieldset>

            {!config.googleConfigured && (
              <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                This business has not finished setting up its Google review link yet. Please check back soon.
              </p>
            )}
            <button
              className={primary + " mt-6"}
              disabled={!rating || !config.googleConfigured}
              onClick={() => {
                track("rating_selected", { rating, language });
                go("describe");
              }}
            >
              Continue
            </button>
          </section>
        )}

        {/* ---------------- DESCRIBE ---------------- */}
        {step === "describe" && (
          <section className="mt-5" aria-labelledby="desc-h">
            <h2 id="desc-h" className="text-lg font-bold text-slate-900">
              What stood out?
            </h2>
            <p className="mt-1 text-xs text-slate-500">Tap highlights, type, or speak. You can also skip this.</p>

            {services.length > 0 && (
              <div className="mt-4">
                <p className="text-xs font-medium text-slate-700">What did you come for?</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {services.map((s) => (
                    <button
                      key={s}
                      aria-pressed={pickedServices.includes(s)}
                      onClick={() => toggle(pickedServices, setPickedServices, s)}
                      className={
                        "rounded-full border px-2.5 py-1 text-xs " +
                        (pickedServices.includes(s) ? "border-blue-600 bg-blue-50 text-blue-700" : "border-slate-200 bg-white text-slate-700")
                      }
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-4">
              <p className="text-xs font-medium text-slate-700">Highlights</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {(config.highlights ? highlightsFor(config.highlights, rating) : phrasesFor(rating)).map((p) => (
                  <button
                    key={p}
                    aria-pressed={pickedPhrases.includes(p)}
                    onClick={() => toggle(pickedPhrases, setPickedPhrases, p)}
                    className={
                      "rounded-full border px-2.5 py-1 text-xs " +
                      (pickedPhrases.includes(p) ? "border-blue-600 bg-blue-50 text-blue-700" : "border-slate-200 bg-white text-slate-700")
                    }
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4">
              <label htmlFor="rv-typed" className="text-xs font-medium text-slate-700">
                In your own words
              </label>
              <textarea
                id="rv-typed"
                rows={3}
                maxLength={1200}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder="Optional. Say what happened, in any language."
                className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base outline-none sm:text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
              />
              {speechOk && (
                <button type="button" onClick={toggleVoice} aria-pressed={listening} className={secondary + " mt-2"}>
                  {listening ? <MicOff className="h-4 w-4 text-red-600" /> : <Mic className="h-4 w-4" />}
                  {listening ? "Stop listening" : "Speak instead"}
                </button>
              )}
            </div>

            {errorBox}
            <button className={primary + " mt-6"} onClick={() => void generate()} disabled={busy === "generate"}>
              {busy === "generate" ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" /> Writing drafts…
                </>
              ) : (
                <>
                  <Sparkles className="h-5 w-5" /> Write my review
                </>
              )}
            </button>
            <p className="mt-2 text-center text-xs text-slate-500">
              The drafts only use what you tell us here. Nothing is added.
            </p>
          </section>
        )}

        {/* ---------------- CHOOSE ---------------- */}
        {step === "choose" && (
          <section className="mt-5" aria-labelledby="choose-h">
            <h2 id="choose-h" className="text-lg font-bold text-slate-900">
              Pick and edit your review
            </h2>
            <p className="mt-1 text-xs text-slate-500">Choose a draft, then change anything so it sounds like you.</p>

            {drafts.length > 1 && (
              <div role="radiogroup" aria-label="Drafts" className="mt-4 space-y-2">
                {drafts.map((d, i) => (
                  <button
                    key={i}
                    role="radio"
                    aria-checked={aiText === d || text === d}
                    onClick={() => {
                      setText(d);
                      setAiText(d);
                    }}
                    className={
                      "w-full rounded-lg border p-2.5 text-left text-[13px] leading-relaxed " +
                      (text === d ? "border-blue-600 bg-blue-50" : "border-slate-200 bg-white")
                    }
                  >
                    <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-400">Draft {i + 1}</span>
                    {d}
                  </button>
                ))}
              </div>
            )}

            <div className="mt-4">
              <label htmlFor="rv-final" className="text-xs font-medium text-slate-700">
                Your review
              </label>
              <textarea
                id="rv-final"
                rows={5}
                maxLength={maxChars}
                value={text}
                onChange={(e) => setText(e.target.value)}
                className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base leading-relaxed outline-none sm:text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
              />
              <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
                <span>{edited ? "Edited by you" : "As drafted"}</span>
                <span aria-live="polite">
                  {text.length}/{maxChars}
                </span>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <button className={secondary} disabled={!!busy || text.trim().length < 8} onClick={() => void transform("translate")}>
                {busy === "translate" && <Loader2 className="h-4 w-4 animate-spin" />}
                Translate to
              </button>
              <select
                aria-label="Translate to language"
                value={language}
                onChange={(e) => isLanguageCode(e.target.value) && setLanguage(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-base sm:text-xs"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
              <button className={secondary} disabled={!!busy || text.trim().length < 8} onClick={() => void transform("shorten")}>
                {busy === "shorten" && <Loader2 className="h-4 w-4 animate-spin" />}
                Shorter
              </button>
              <button className={secondary} disabled={!!busy || text.trim().length < 8} onClick={() => void transform("expand")}>
                {busy === "expand" && <Loader2 className="h-4 w-4 animate-spin" />}
                Longer
              </button>
              <button className={secondary} disabled={!!busy} onClick={() => void generate()}>
                {busy === "generate" && <Loader2 className="h-4 w-4 animate-spin" />}
                New drafts
              </button>
            </div>

            <label className="mt-5 flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300"
              />
              <span>This is my own review. It reflects my honest experience.</span>
            </label>

            {errorBox}
            <button
              className={primary + " mt-4"}
              disabled={!confirmed || text.trim().length < 8 || !!busy}
              onClick={() => void approve()}
            >
              {busy === "approve" ? <Loader2 className="h-5 w-5 animate-spin" /> : null}
              Continue to Google
            </button>
          </section>
        )}

        {/* ---------------- GOOGLE ---------------- */}
        {step === "google" && !done && (
          <section className="mt-5" aria-labelledby="google-h">
            <h2 id="google-h" className="text-lg font-bold text-slate-900">
              Post it on Google
            </h2>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs text-slate-600">
              <li>Copy your review.</li>
              <li>Open Google, paste it and choose your stars.</li>
              <li>Press Publish yourself.</li>
            </ol>

            <div className="mt-4 whitespace-pre-wrap rounded-lg border border-slate-200 bg-white p-2.5 text-[13px] leading-relaxed text-slate-800">{text}</div>

            <button className={secondary + " mt-3 w-full"} onClick={() => void copyText(text)}>
              {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
              {copied ? "Copied" : "Copy review"}
            </button>

            {googleUrl && (
              <a
                href={googleUrl}
                target="_blank"
                rel="noopener noreferrer nofollow"
                onClick={() => track("google_opened", { rating, language })}
                className={primary + " mt-3"}
              >
                <ExternalLink className="h-5 w-5" /> Open Google
              </a>
            )}

            <button
              className={secondary + " mt-3 w-full"}
              onClick={() => {
                track("customer_reported_done", { rating, language });
                setDone(true);
              }}
            >
              I have posted my review
            </button>
            {errorBox}
          </section>
        )}

        {done && (
          <section className="mt-10 text-center" aria-live="polite">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <Check className="h-7 w-7" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-slate-900">Thank you</h2>
            <p className="mt-1 text-xs text-slate-500">Your feedback helps other people and helps {business.name} improve.</p>
            {hasHub && (
              <button
                className={secondary + " mt-5"}
                onClick={() => {
                  setDone(false);
                  go("hub");
                }}
              >
                See our other links
              </button>
            )}
          </section>
        )}

        <footer className="mt-10 text-center text-xs text-slate-400">Powered by GReviewPilot</footer>
      </div>
    </div>
  );
}