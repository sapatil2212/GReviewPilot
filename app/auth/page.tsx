"use client";

import Link from "next/link";
import Image from "next/image";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { toast } from "sonner";
import { evaluatePassword } from "@/lib/password";
import { apiFetch, ApiClientError } from "@/lib/fetcher";
import {
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  Check,
  ArrowRight,
  ArrowLeft,
  Loader2,
  Building2,
  Globe,
  Phone,
  Search,
  CreditCard,
  ChevronDown,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  MailCheck,
} from "lucide-react";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { SubscribePlanModal, type TrialEndedPayload } from "@/components/auth/subscribe-plan-modal";
import {
  RestoreAccountModal,
  type DeletedAccountPayload,
} from "@/components/auth/restore-account-modal";
import { z } from "zod";
import { SUBSCRIPTION_PLANS, type ActivatablePlan } from "@/lib/plans";

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address").max(255),
  password: z.string().min(1, "Password is required").max(128),
});

const signupFormSchema = z
  .object({
    firstName: z.string().trim().min(1, "First name is required"),
    lastName: z.string().trim().min(1, "Last name is required"),
    email: z.string().trim().email("Enter a valid email address").max(255),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(128)
      .regex(/[A-Z]/, "Password must contain an uppercase letter")
      .regex(/[a-z]/, "Password must contain a lowercase letter")
      .regex(/\d/, "Password must contain a number")
      .regex(/[^A-Za-z0-9]/, "Password must contain a special character"),
    confirmPassword: z.string().min(1, "Please confirm your password"),
    businessName: z.string().trim().min(1, "Business name is required"),
    businessWebsite: z.string().optional(),
    businessPhone: z.string().optional(),
    category: z.string().trim().min(1, "Please select or search your business category"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

/** Form validation for Google OAuth — identity already verified; no password. */
const googleSignupFormSchema = z.object({
  firstName: z.string().trim().min(1, "First name is required"),
  lastName: z.string().trim().min(1, "Last name is required"),
  businessName: z.string().trim().min(1, "Business name is required"),
  businessWebsite: z.string().optional(),
  businessPhone: z.string().optional(),
  category: z.string().trim().min(1, "Please select or search your business category"),
});

const CATEGORIES = [
  "Coffee Shop & Café",
  "Restaurant & Fine Dining",
  "Dental & Medical Clinic",
  "Retail & Boutique Store",
  "Salon, Spa & Beauty",
  "Auto Repair & Dealership",
  "Fitness Gym & Wellness",
  "Legal & Financial Services",
  "Real Estate & Property",
  "Education & Coaching Institute",
  "Hotel & Hospitality",
  "Home Services & Contracting",
  "Other Local Business",
];

type SignupPlan = ActivatablePlan;

/** `?plan=` from the pricing page; anything unknown falls back to Free. */
function parseSignupPlan(v: string | null): SignupPlan {
  const up = (v ?? "").toUpperCase();
  if (up === "GROWTH" || up === "SCALE" || up === "STARTER") return up;
  if (up === "FREE") return "STARTER";
  return "STARTER";
}

export default function AuthPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <AuthContent />
    </Suspense>
  );
}

function AuthContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const mode = searchParams.get("mode") === "signup" ? "signup" : "login";
  const googleReturn = searchParams.get("google") === "1";
  const authError = searchParams.get("error");

  const [tab, setTab] = useState<"login" | "signup">(mode);
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(googleReturn);
  const [googleProfile, setGoogleProfile] = useState<GoogleSignupProfile | null>(
    null,
  );
  const [showSubscribe, setShowSubscribe] = useState(false);
  const [trialPayload, setTrialPayload] = useState<TrialEndedPayload | null>(null);
  const [subscribeCredentials, setSubscribeCredentials] = useState<{
    email: string;
    password: string;
  } | null>(null);
  // Persisted across page loads so we can show "Last used" on the Google button.
  const [lastUsedGoogle, setLastUsedGoogle] = useState(false);
  // Shown when a Google-only user tries to log in with email+password.
  const [googleOnlyBanner, setGoogleOnlyBanner] = useState(false);

  useEffect(() => {
    try {
      setLastUsedGoogle(localStorage.getItem("grp_last_auth") === "google");
    } catch {
      /* localStorage unavailable in SSR or private mode */
    }
  }, []);

  useEffect(() => setTab(mode), [mode]);

  useEffect(() => {
    if (authError) {
      const message =
        authError === "OAuthAccountNotLinked"
          ? "This email is already registered with a password. Sign in with your email and password instead."
          : authError === "EmailNotVerified"
            ? "Google has not verified this email address, so we can't sign you in with it."
            : authError === "GoogleAccountMismatch"
              ? "A different Google account is already linked to this email. Sign in with that Google account."
              : authError === "AccessDenied"
            ? "Google sign-in was denied. Please try again."
            : authError === "TrialEnded"
              ? "Your free trial has ended. Subscribe to a plan to continue."
              : "Google sign-in failed. Please try again.";
      toast.error(message);
      if (authError === "TrialEnded") {
        setTrialPayload({
          email: searchParams.get("email") ?? undefined,
        });
        setShowSubscribe(true);
      }
      const url = new URL(window.location.href);
      url.searchParams.delete("error");
      url.searchParams.delete("email");
      window.history.replaceState({}, "", url.pathname + url.search);
    }
  }, [authError, searchParams]);

  // After Google OAuth (or when an incomplete Google signup revisits /auth),
  // hydrate the wizard from /api/auth/me.
  // Auth.js sets the session cookie during the OAuth callback redirect, but
  // there is a race: the cookie may not be readable on the very first render.
  // We retry a few times with a short delay before giving up.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const MAX_ATTEMPTS = googleReturn ? 4 : 1;
      const RETRY_DELAY_MS = 800;

      for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
        if (cancelled) return;
        // Wait before retrying (not before first attempt).
        if (attempt > 0) {
          await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
        }
        if (cancelled) return;

        try {
          const { data } = await apiFetch<MeResponse>("/api/auth/me");
          if (cancelled) return;

          if (data.signupIncomplete && data.user) {
            setGoogleProfile({
              firstName: data.user.firstName ?? "",
              lastName: data.user.lastName ?? "",
              email: data.user.email,
              avatar: data.user.avatar,
            });
            setTab("signup");
            // Drop the query flag once we've absorbed the session.
            if (googleReturn) {
              const url = new URL(window.location.href);
              url.searchParams.delete("google");
              url.searchParams.set("mode", "signup");
              window.history.replaceState({}, "", url.pathname + url.search);
            }
            if (!cancelled) setCheckingSession(false);
            return;
          } else if (googleReturn) {
            // Fully signed-in user — go to dashboard.
            router.replace("/dashboard");
            return;
          }
          // Not a google return and signup is complete — nothing to do.
          if (!cancelled) setCheckingSession(false);
          return;
        } catch {
          // 401 or network error — retry if we have attempts left.
          if (attempt === MAX_ATTEMPTS - 1) {
            // All retries exhausted.
            if (googleReturn && !cancelled) {
              toast.error("Google sign-in didn't complete. Please try again.");
            }
            if (!cancelled) setCheckingSession(false);
          }
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [googleReturn, router]);

  function startGoogleAuth() {
    setLoading(true);
    try { localStorage.setItem("grp_last_auth", "google"); } catch { /* ignore */ }
    setLastUsedGoogle(true);
    // Unified return URL: incomplete signups resume the wizard; existing
    // accounts continue to the dashboard via the hydrate effect above.
    void signIn("google", { callbackUrl: "/auth?google=1" });
  }

  if (checkingSession) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            {googleReturn ? "Finishing Google connection…" : "Loading…"}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-background">
      {/* Ambient mesh */}
      <div className="pointer-events-none absolute inset-0 opacity-80">
        <div className="absolute -top-32 -left-24 h-96 w-96 rounded-full bg-primary/20 blur-3xl animate-pulse-glow" />
        <div className="absolute top-40 -right-24 h-[28rem] w-[28rem] rounded-full bg-secondary/20 blur-3xl" />
        <div className="absolute bottom-0 left-1/3 h-96 w-96 rounded-full bg-accent/20 blur-3xl" />
      </div>

      {/* Top Page Header (Outside of form card) */}
      <header className="absolute inset-x-0 top-0 z-20 flex items-center justify-between px-5 py-4 sm:px-8">
        <Link
          href="/"
          className="group flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-1 text-primary" />
          <span>Back to home</span>
        </Link>

        <Link href="/" className="group flex items-center">
          <Image
            src="/assets/logo/greviewpilot-logo.png"
            alt="GReviewPilot Logo"
            width={180}
            height={40}
            className="h-8 w-auto object-contain transition-transform group-hover:scale-105"
            priority
          />
        </Link>
      </header>

      <div
        className={
          "relative z-10 mx-auto flex min-h-screen items-center justify-center px-4 pt-16 pb-10 transition-all duration-500 ease-out " +
          (tab === "signup" ? "max-w-lg" : "max-w-sm")
        }
      >
        <div className="w-full">
          <div className="glass shadow-elevated rounded-2xl border border-border/80 bg-background/90 p-5 sm:p-6 backdrop-blur-2xl">

            <div
              key={`header-${tab}`}
              className="mb-4 animate-in fade-in slide-in-from-top-3 duration-400 ease-out"
            >
              {tab === "login" ? (
                <>
                  <h2 className="text-lg font-semibold tracking-tight">
                    Welcome back
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Sign in to your GReviewPilot workspace.
                  </p>
                </>
              ) : googleProfile ? (
                <>
                  <h2 className="text-lg font-semibold tracking-tight">
                    Finish setting up your workspace
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Your Google account is connected. Tell us about your business to continue.
                  </p>
                </>
              ) : (
                <div className="flex flex-col items-center text-center">
                  <h2 className="text-lg font-semibold tracking-tight">
                    Create your free account
                  </h2>
                  <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
                    <span aria-hidden>🎉</span>
                    <span>Free plan available — no credit card needed</span>
                  </div>
                </div>
              )}
            </div>

            {/* Sliding Animated Tabs — hide while finishing Google signup */}
            {!googleProfile && (
              <div className="relative mb-4 grid grid-cols-2 gap-1 rounded-xl border border-border/60 bg-surface p-1">
                <div
                  className={
                    "absolute bottom-1 top-1 w-[calc(50%-4px)] rounded-lg bg-background shadow-sm transition-all duration-300 ease-out " +
                    (tab === "login" ? "left-1" : "left-[calc(50%+2px)]")
                  }
                />
                {(["login", "signup"] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => setTab(t)}
                    className={
                      "relative z-10 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors duration-200 " +
                      (tab === t
                        ? "text-foreground font-semibold"
                        : "text-muted-foreground hover:text-foreground")
                    }
                  >
                    {t === "login" ? "Log in" : "Sign up"}
                  </button>
                ))}
              </div>
            )}

            <div
              key={`view-${tab}-${googleProfile ? "g" : "e"}`}
              className="animate-in fade-in zoom-in-95 duration-300 ease-out"
            >
              {tab === "login" ? (
                <>
                  <button
                    type="button"
                    id="btn-continue-google"
                    disabled={loading}
                    onClick={startGoogleAuth}
                    className={
                      "group relative flex w-full items-center justify-center gap-2.5 rounded-lg border px-3.5 py-2 text-xs font-medium shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-soft disabled:opacity-60 " +
                      (googleOnlyBanner
                        ? "border-blue-500 bg-blue-50 text-blue-700 ring-2 ring-blue-400/40 dark:bg-blue-950/40 dark:text-blue-300"
                        : "border-border bg-background text-foreground hover:border-primary/40")
                    }
                  >
                    <GoogleIcon />
                    <span>Continue with Google</span>
                    {lastUsedGoogle && !googleOnlyBanner && (
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[9.5px] font-semibold text-emerald-700 dark:text-emerald-400">
                        Last used
                      </span>
                    )}
                    {googleOnlyBanner && (
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full bg-blue-500/15 border border-blue-400/30 px-2 py-0.5 text-[9.5px] font-semibold text-blue-600 dark:text-blue-300 animate-pulse">
                        Sign in here ↑
                      </span>
                    )}
                  </button>

                  {googleOnlyBanner && (
                    <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-blue-400/40 bg-blue-50/80 dark:bg-blue-950/30 px-3 py-2 text-xs text-blue-700 dark:text-blue-300 animate-in fade-in slide-in-from-top-2 duration-300">
                      <svg className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-500" viewBox="0 0 20 20" fill="currentColor" aria-hidden>
                        <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a.75.75 0 000 1.5h.253a.25.25 0 01.244.304l-.459 2.066A1.75 1.75 0 0010.747 15H11a.75.75 0 000-1.5h-.253a.25.25 0 01-.244-.304l.459-2.066A1.75 1.75 0 009.253 9H9z" clipRule="evenodd" />
                      </svg>
                      <span>
                        This account was created with Google. Use the <strong>Continue with Google</strong> button above to sign in.
                      </span>
                    </div>
                  )}

                  <div className="my-3.5 flex items-center gap-3">
                    <div className="h-px flex-1 bg-border" />
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                      or with email
                    </span>
                    <div className="h-px flex-1 bg-border" />
                  </div>

                  <LoginForm
                    loading={loading}
                    setLoading={setLoading}
                    onGoogleAccount={() => {
                      setGoogleOnlyBanner(true);
                      document.getElementById("btn-continue-google")?.scrollIntoView({ behavior: "smooth", block: "center" });
                    }}
                    onTrialEnded={(payload, credentials) => {
                      setTrialPayload(payload);
                      setSubscribeCredentials(credentials);
                      setShowSubscribe(true);
                    }}
                    onAccountDeleted={() => {
                      /* handled inside LoginForm via local modal */
                    }}
                  />
                </>
              ) : (
                <SignupWizard
                  loading={loading}
                  setLoading={setLoading}
                  googleProfile={googleProfile}
                  onStartGoogle={startGoogleAuth}
                />
              )}
            </div>

            {!googleProfile && tab === "login" && (
              <p className="mt-4 text-center text-[11px] text-muted-foreground">
                New to GReviewPilot?{" "}
                <button
                  type="button"
                  onClick={() => setTab("signup")}
                  className="font-medium text-foreground underline underline-offset-4"
                >
                  Create a free account
                </button>
              </p>
            )}

            {!googleProfile && tab === "signup" && (
              <p className="mt-4 text-center text-[11px] text-muted-foreground">
                Already have an account?{" "}
                <button
                  type="button"
                  onClick={() => setTab("login")}
                  className="font-medium text-foreground underline underline-offset-4"
                >
                  Sign in →
                </button>
              </p>
            )}

            <p className="mt-3 text-center text-[10.5px] leading-relaxed text-muted-foreground">
              By continuing you agree to our{" "}
              <a href="#" className="underline underline-offset-4">
                Terms
              </a>{" "}
              and{" "}
              <a href="#" className="underline underline-offset-4">
                Privacy Policy
              </a>
              .
            </p>
          </div>
        </div>
      </div>

      <SubscribePlanModal
        open={showSubscribe}
        payload={trialPayload}
        credentials={subscribeCredentials}
        blocking
        onActivated={() => {
          setShowSubscribe(false);
          toast.success("Plan activated — welcome back");
          router.push("/dashboard");
          router.refresh();
        }}
      />
    </div>
  );
}

type GoogleSignupProfile = {
  firstName: string;
  lastName: string;
  email: string;
  avatar: string | null;
};

type MeResponse = {
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    avatar: string | null;
    phone: string | null;
    role: string;
    emailVerified: boolean;
  };
  tenant: {
    id: string;
    name: string;
    signupIncomplete: boolean;
  } | null;
  signupIncomplete: boolean;
};

function GoogleIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 48 48" aria-hidden>
      <path
        fill="#EA4335"
        d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.7 2.4 30.2 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.5 13 17.8 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.5 24.6c0-1.6-.1-3.2-.4-4.7H24v9h12.7c-.6 3-2.3 5.5-4.9 7.2l7.7 6c4.5-4.2 7-10.4 7-17.5z"
      />
      <path
        fill="#FBBC05"
        d="M10.5 28.7c-.5-1.5-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C1 16.7 0 20.2 0 24s1 7.3 2.6 10.8l7.9-6.1z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.5 0 11.9-2.2 15.9-5.9l-7.7-6c-2.2 1.5-5 2.4-8.2 2.4-6.2 0-11.5-3.5-13.5-9.3l-7.9 6.1C6.5 42.6 14.6 48 24 48z"
      />
    </svg>
  );
}

function FieldError({ msg }: { msg?: string }) {
  if (!msg) return null;
  return (
    <p className="mt-1 flex items-center gap-1 text-[10.5px] font-medium text-red-500 animate-in fade-in slide-in-from-top-1 duration-200">
      <AlertCircle className="h-3 w-3 shrink-0" />
      <span>{msg}</span>
    </p>
  );
}

function LoginForm({
  loading,
  setLoading,
  onGoogleAccount,
  onTrialEnded,
}: {
  loading: boolean;
  setLoading: (v: boolean) => void;
  onGoogleAccount: () => void;
  onTrialEnded: (
    payload: TrialEndedPayload,
    credentials: { email: string; password: string },
  ) => void;
  onAccountDeleted?: () => void;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>(
    {},
  );
  const [deletedPayload, setDeletedPayload] =
    useState<DeletedAccountPayload | null>(null);
  const [twoFactorRequired, setTwoFactorRequired] = useState(false);
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [twoFactorError, setTwoFactorError] = useState<string | undefined>();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      const fe: typeof errors = {};
      parsed.error.issues.forEach((i) => {
        fe[i.path[0] as "email" | "password"] = i.message;
      });
      setErrors(fe);
      return;
    }
    setErrors({});
    setTwoFactorError(undefined);
    setLoading(true);
    try {
      await apiFetch("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({
          ...parsed.data,
          ...(twoFactorRequired && twoFactorCode.trim()
            ? { twoFactorCode: twoFactorCode.trim() }
            : {}),
        }),
      });
      toast.success("Signed in");
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.code === "TWO_FACTOR_REQUIRED") {
          setTwoFactorRequired(true);
          setTwoFactorError(undefined);
          return;
        }
        if (err.code === "TWO_FACTOR_INVALID") {
          setTwoFactorRequired(true);
          setTwoFactorError(err.message);
          return;
        }
        if (err.code === "TRIAL_ENDED") {
          toast.error(err.message);
          onTrialEnded(
            (err.data as TrialEndedPayload) ?? { email: parsed.data.email },
            { email: parsed.data.email, password: parsed.data.password },
          );
          return;
        }
        if (err.code === "ACCOUNT_DELETED") {
          toast.error(err.message);
          const data = (err.data as DeletedAccountPayload | undefined) ?? {
            email: parsed.data.email,
          };
          setDeletedPayload({
            ...data,
            email: data.email || parsed.data.email,
          });
          return;
        }
        if (err.code === "GOOGLE_ACCOUNT") {
          // Google-only account — show the banner and highlight the Google button.
          onGoogleAccount();
          return;
        }
        toast.error(err.message);
        setErrors({ password: err.message });
        return;
      }
      toast.error("Something went wrong. Please try again.");
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
    <form onSubmit={submit} noValidate className="space-y-3">
      <div>
        <label className="mb-1 block text-[11px] font-medium text-foreground">
          Email
        </label>
        <div className="relative">
          <Mail className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
            }}
            placeholder="you@company.com"
            className={
              "w-full rounded-lg border bg-background pl-8 pr-3 py-1.5 text-xs outline-none transition focus:ring-4 " +
              (errors.email
                ? "border-red-500/80 focus:border-red-500 focus:ring-red-500/20"
                : "border-border focus:border-primary focus:ring-primary/15")
            }
          />
        </div>
        <FieldError msg={errors.email} />
      </div>

      <div>
        <div className="mb-1 flex items-center justify-between">
          <label className="text-[11px] font-medium text-foreground">Password</label>
          <Link
            href="/auth/forgot-password"
            className="text-[11px] text-muted-foreground hover:text-foreground"
          >
            Forgot password?
          </Link>
        </div>
        <div className="relative">
          <Lock className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type={show ? "text" : "password"}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
            }}
            placeholder="••••••••"
            className={
              "w-full rounded-lg border bg-background pl-8 pr-8 py-1.5 text-xs outline-none transition focus:ring-4 " +
              (errors.password
                ? "border-red-500/80 focus:border-red-500 focus:ring-red-500/20"
                : "border-border focus:border-primary focus:ring-primary/15")
            }
          />
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:bg-surface"
            aria-label={show ? "Hide password" : "Show password"}
          >
            {show ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          </button>
        </div>
        <FieldError msg={errors.password} />
      </div>

      {twoFactorRequired && (
        <div>
          <label className="mb-1 block text-[11px] font-medium text-foreground">
            Two-factor code
          </label>
          <input
            inputMode="numeric"
            autoFocus
            value={twoFactorCode}
            onChange={(e) => {
              setTwoFactorCode(e.target.value);
              if (twoFactorError) setTwoFactorError(undefined);
            }}
            placeholder="6-digit code or recovery code"
            className={
              "w-full rounded-lg border bg-background px-3 py-1.5 text-xs outline-none transition focus:ring-4 " +
              (twoFactorError
                ? "border-red-500/80 focus:border-red-500 focus:ring-red-500/20"
                : "border-border focus:border-primary focus:ring-primary/15")
            }
          />
          <FieldError msg={twoFactorError} />
          <p className="mt-1 text-[10.5px] text-muted-foreground">
            Enter the code from your authenticator app, or one of your recovery codes.
          </p>
        </div>
      )}

      <button
        type="submit"
        disabled={loading}
        className="group relative flex w-full items-center justify-center gap-1.5 overflow-hidden rounded-lg bg-foreground px-3.5 py-2 text-xs font-semibold text-background transition-all hover:-translate-y-0.5 disabled:opacity-60"
      >
        {loading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <>
            {twoFactorRequired ? "Verify & sign in" : "Sign in"}
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </>
        )}
        <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
      </button>
    </form>

    {deletedPayload && (
      <RestoreAccountModal
        open
        payload={deletedPayload}
        password={password}
        onClose={() => setDeletedPayload(null)}
        onRestored={() => {
          setDeletedPayload(null);
          toast.success("Account restored");
          router.push("/dashboard");
          router.refresh();
        }}
        onTrialEnded={(data) => {
          setDeletedPayload(null);
          onTrialEnded(
            (data as TrialEndedPayload) ?? { email },
            { email, password },
          );
        }}
      />
    )}
    </>
  );
}

function SignupWizard({
  loading,
  setLoading,
  googleProfile,
  onStartGoogle,
}: {
  loading: boolean;
  setLoading: (v: boolean) => void;
  googleProfile: GoogleSignupProfile | null;
  onStartGoogle: () => void;
}) {
  const router = useRouter();
  const isGoogle = Boolean(googleProfile);
  const [step, setStep] = useState<"form" | "otp">("form");

  // OTP state — email signup only
  const [otp, setOtp] = useState("");
  const [otpError, setOtpError] = useState<string | undefined>();
  const [resending, setResending] = useState(false);
  const [otpResentAt, setOtpResentAt] = useState<number | null>(null);

  // Form Data
  const [firstName, setFirstName] = useState(googleProfile?.firstName ?? "");
  const [lastName, setLastName] = useState(googleProfile?.lastName ?? "");
  const [email, setEmail] = useState(googleProfile?.email ?? "");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [businessWebsite, setBusinessWebsite] = useState("");
  const [businessPhone, setBusinessPhone] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [errors, setErrors] = useState<Record<string, string>>({});

  // Business Category & Plan
  const [category, setCategory] = useState("");
  const [categoryQuery, setCategoryQuery] = useState("");
  const [isCategoryOpen, setIsCategoryOpen] = useState(false);
  const categoryDropdownRef = useRef<HTMLDivElement>(null);
  const searchParams = useSearchParams();
  const [plan, setPlan] = useState<SignupPlan>(() => parseSignupPlan(searchParams.get("plan")));

  const strength = useMemo(() => evaluatePassword(password), [password]);

  const filteredCategories = useMemo(() => {
    if (!categoryQuery.trim()) return CATEGORIES;
    return CATEGORIES.filter((c) =>
      c.toLowerCase().includes(categoryQuery.toLowerCase()),
    );
  }, [categoryQuery]);

  useEffect(() => {
    if (!googleProfile) return;
    setFirstName(googleProfile.firstName);
    setLastName(googleProfile.lastName);
    setEmail(googleProfile.email);
  }, [googleProfile]);

  useEffect(() => {
    if (!isCategoryOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (
        categoryDropdownRef.current &&
        !categoryDropdownRef.current.contains(e.target as Node)
      ) {
        setIsCategoryOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsCategoryOpen(false);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isCategoryOpen]);

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isGoogle) {
      const result = googleSignupFormSchema.safeParse({
        firstName,
        lastName,
        businessName,
        businessWebsite,
        businessPhone,
        category,
      });
      if (!result.success) {
        const errMap: Record<string, string> = {};
        result.error.issues.forEach((issue) => {
          if (issue.path[0]) errMap[issue.path[0].toString()] = issue.message;
        });
        setErrors(errMap);
        return;
      }
      setErrors({});
      setLoading(true);
      try {
        try {
          sessionStorage.setItem(
            "gp_onboarding",
            JSON.stringify({ category, plan }),
          );
        } catch {
          /* ignore quota errors */
        }
        await apiFetch("/api/auth/signup/google/complete", {
          method: "POST",
          body: JSON.stringify({
            firstName,
            lastName,
            businessName,
            businessWebsite: businessWebsite || undefined,
            businessPhone: businessPhone || undefined,
            category,
            plan,
            acceptTerms: true,
          }),
        });
        toast.success("Welcome to GReviewPilot");
        router.push("/dashboard");
        router.refresh();
      } catch (err) {
        if (err instanceof ApiClientError) {
          if (err.fields) {
            setErrors(err.fields);
            toast.error("Please review the highlighted fields.");
          } else {
            toast.error(err.message);
          }
        } else {
          toast.error("Couldn't finish signup. Please try again.");
        }
      } finally {
        setLoading(false);
      }
      return;
    }

    const result = signupFormSchema.safeParse({
      firstName,
      lastName,
      email,
      password,
      confirmPassword,
      businessName,
      businessWebsite,
      businessPhone,
      category,
    });

    if (!result.success) {
      const errMap: Record<string, string> = {};
      result.error.issues.forEach((issue) => {
        if (issue.path[0]) errMap[issue.path[0].toString()] = issue.message;
      });
      setErrors(errMap);
      return;
    }

    setErrors({});
    setLoading(true);
    try {
      await apiFetch<{ sent: boolean }>(
        "/api/auth/signup/otp/request",
        {
          method: "POST",
          body: JSON.stringify({ email }),
        },
      );
      try {
        sessionStorage.setItem(
          "gp_onboarding",
          JSON.stringify({ category, plan }),
        );
      } catch {
        /* ignore quota errors */
      }
      setOtp("");
      setOtpError(undefined);
      setStep("otp");
      toast.success(`We sent a 6-digit code to ${email}`);
    } catch (err) {
      if (err instanceof ApiClientError) {
        toast.error(err.message);
      } else {
        toast.error("Couldn't send the verification code. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  }

  /**
   * Verify OTP, create the account, auto sign in.
   */
  async function handleOtpSubmit(e: React.FormEvent) {
    e.preventDefault();
    const clean = otp.replace(/\D/g, "");
    if (clean.length !== 6) {
      setOtpError("Enter the 6-digit code from your email");
      return;
    }
    setOtpError(undefined);
    setLoading(true);
    try {
      await apiFetch<{ userId: string; email: string; tenantId: string }>(
        "/api/auth/signup",
        {
          method: "POST",
          body: JSON.stringify({
            firstName,
            lastName,
            email,
            password,
            businessName,
            businessWebsite: businessWebsite || undefined,
            businessPhone: businessPhone || undefined,
            acceptTerms: true,
            otp: clean,
            plan,
          }),
        },
      );
      toast.success("Welcome to GReviewPilot");
      // Auto sign-in with the same credentials — no email link needed.
      const result = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });
      if (result?.error) {
        // Extremely rare — sign-in of a just-created account failed.
        router.push("/auth");
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.code === "TOKEN_INVALID" || err.code === "TOKEN_EXPIRED") {
          setOtpError(err.message);
        } else if (err.code === "EMAIL_ALREADY_EXISTS") {
          toast.error(err.message);
          setStep("form");
        } else if (err.fields) {
          setErrors(err.fields);
          setStep("form");
          toast.error("Please review the highlighted fields.");
        } else {
          toast.error(err.message);
        }
      } else {
        toast.error("Couldn't finish signup. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleResendOtp() {
    // Simple client-side throttle so the button can't be spammed.
    if (otpResentAt && Date.now() - otpResentAt < 30_000) {
      toast.info("Please wait a few seconds before requesting another code.");
      return;
    }
    setResending(true);
    try {
      await apiFetch("/api/auth/signup/otp/request", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      setOtpResentAt(Date.now());
      setOtp("");
      setOtpError(undefined);
      toast.success("A new code is on its way.");
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Try again in a moment.");
    } finally {
      setResending(false);
    }
  }


  const clearErr = (field: string) => {
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  return (
    <div>
      {step === "form" ? (
        <form
          key="signup-form"
          onSubmit={handleFormSubmit}
          noValidate
          className="space-y-3.5 animate-in fade-in slide-in-from-right-4 duration-300"
        >
          {!isGoogle && (
            <>
              <button
                type="button"
                disabled={loading}
                onClick={onStartGoogle}
                className="group flex w-full items-center justify-center gap-2.5 rounded-lg border border-border bg-background px-3.5 py-2 text-xs font-medium text-foreground shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-soft disabled:opacity-60"
              >
                <GoogleIcon />
                Sign up with Google
              </button>
              <div className="flex items-center gap-3">
                <div className="h-px flex-1 bg-border" />
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  or with email
                </span>
                <div className="h-px flex-1 bg-border" />
              </div>
            </>
          )}

          {isGoogle && googleProfile && (
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3">
              <div className="flex items-start gap-2.5">
                <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-full border border-border bg-surface">
                  {googleProfile.avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={googleProfile.avatar}
                      alt=""
                      className="h-full w-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <User className="h-4 w-4 text-muted-foreground" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate text-xs font-semibold text-foreground">
                      {firstName} {lastName}
                    </p>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-emerald-700">
                      <CheckCircle2 className="h-2.5 w-2.5" />
                      Google connected
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                    {email}
                  </p>
                  <p className="mt-1 text-[10.5px] leading-relaxed text-muted-foreground">
                    Email verified by Google — no password or verification code needed.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* 1. Personal Information */}
          <div>
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <User className="h-3 w-3 text-primary" /> Personal Information
            </h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-foreground">
                  First Name *
                </label>
                <div className="relative">
                  <User className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="text"
                    value={firstName}
                    onChange={(e) => {
                      setFirstName(e.target.value);
                      clearErr("firstName");
                    }}
                    placeholder="Ada"
                    className={
                      "w-full rounded-lg border bg-background pl-8 pr-3 py-1.5 text-xs outline-none transition focus:ring-4 " +
                      (errors.firstName
                        ? "border-red-500/80 focus:border-red-500 focus:ring-red-500/20"
                        : "border-border focus:border-primary focus:ring-primary/15")
                    }
                  />
                </div>
                <FieldError msg={errors.firstName} />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-foreground">
                  Last Name *
                </label>
                <div className="relative">
                  <User className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="text"
                    value={lastName}
                    onChange={(e) => {
                      setLastName(e.target.value);
                      clearErr("lastName");
                    }}
                    placeholder="Lovelace"
                    className={
                      "w-full rounded-lg border bg-background pl-8 pr-3 py-1.5 text-xs outline-none transition focus:ring-4 " +
                      (errors.lastName
                        ? "border-red-500/80 focus:border-red-500 focus:ring-red-500/20"
                        : "border-border focus:border-primary focus:ring-primary/15")
                    }
                  />
                </div>
                <FieldError msg={errors.lastName} />
              </div>

              {!isGoogle && (
                <>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-medium text-foreground">
                      Email *
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          clearErr("email");
                        }}
                        placeholder="you@company.com"
                        className={
                          "w-full rounded-lg border bg-background pl-8 pr-3 py-1.5 text-xs outline-none transition focus:ring-4 " +
                          (errors.email
                            ? "border-red-500/80 focus:border-red-500 focus:ring-red-500/20"
                            : "border-border focus:border-primary focus:ring-primary/15")
                        }
                      />
                    </div>
                    <FieldError msg={errors.email} />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-foreground">
                      Password *
                    </label>
                    <div className="relative">
                      <Lock className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                      <input
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          clearErr("password");
                        }}
                        placeholder="At least 8 characters"
                        className={
                          "w-full rounded-lg border bg-background pl-8 pr-8 py-1.5 text-xs outline-none transition focus:ring-4 " +
                          (errors.password
                            ? "border-red-500/80 focus:border-red-500 focus:ring-red-500/20"
                            : "border-border focus:border-primary focus:ring-primary/15")
                        }
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:bg-surface"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                    <FieldError msg={errors.password} />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-foreground">
                      Confirm Password *
                    </label>
                    <div className="relative">
                      <Lock className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                      <input
                        type={showConfirmPassword ? "text" : "password"}
                        value={confirmPassword}
                        onChange={(e) => {
                          setConfirmPassword(e.target.value);
                          clearErr("confirmPassword");
                        }}
                        placeholder="Re-enter password"
                        className={
                          "w-full rounded-lg border bg-background pl-8 pr-12 py-1.5 text-xs outline-none transition focus:ring-4 " +
                          (confirmPassword.length > 0 && password === confirmPassword && password.length > 0
                            ? "border-emerald-500/80 focus:border-emerald-500 focus:ring-emerald-500/20"
                            : confirmPassword.length > 0 && password !== confirmPassword
                            ? "border-red-500/80 focus:border-red-500 focus:ring-red-500/20"
                            : errors.confirmPassword
                            ? "border-red-500/80 focus:border-red-500 focus:ring-red-500/20"
                            : "border-border focus:border-primary focus:ring-primary/15")
                        }
                      />
                      <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                        {confirmPassword.length > 0 && password === confirmPassword && password.length > 0 && (
                          <span className="animate-in zoom-in-50 fade-in duration-200">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 fill-emerald-100" />
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((v) => !v)}
                          className="rounded-md p-1 text-muted-foreground hover:bg-surface"
                          aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                        >
                          {showConfirmPassword ? (
                            <EyeOff className="h-3.5 w-3.5" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                    <FieldError msg={errors.confirmPassword} />
                  </div>
                </>
              )}
            </div>

            {/* Password strength */}
            {!isGoogle && password && (
              <div className="mt-2 space-y-1">
                <div className="flex items-center gap-1">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className={
                        "h-1 flex-1 rounded-full transition-all " +
                        (i <= strength.score ? strength.color : "bg-border")
                      }
                    />
                  ))}
                </div>
                <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                  <span>{strength.label}</span>
                  <span>{strength.checks.filter((c) => c.ok).length}/5 passed</span>
                </div>
              </div>
            )}
          </div>

          {/* 2. Business Information */}
          <div className="border-t border-border/60 pt-3">
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Building2 className="h-3 w-3 text-primary" /> Business Information
            </h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-foreground">
                  Business Name *
                </label>
                <div className="relative">
                  <Building2 className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="text"
                    value={businessName}
                    onChange={(e) => {
                      setBusinessName(e.target.value);
                      clearErr("businessName");
                    }}
                    placeholder="Acme Coffee Roasters"
                    className={
                      "w-full rounded-lg border bg-background pl-8 pr-3 py-1.5 text-xs outline-none transition focus:ring-4 " +
                      (errors.businessName
                        ? "border-red-500/80 focus:border-red-500 focus:ring-red-500/20"
                        : "border-border focus:border-primary focus:ring-primary/15")
                    }
                  />
                </div>
                <FieldError msg={errors.businessName} />
              </div>

              {/* Business Category Search Dropdown */}
              <div ref={categoryDropdownRef} className="relative">
                <label className="mb-1 block text-[11px] font-medium text-foreground">
                  Category *
                </label>
                <button
                  type="button"
                  onClick={() => setIsCategoryOpen((v) => !v)}
                  className={
                    "flex w-full items-center justify-between rounded-lg border bg-background px-2.5 py-1.5 text-xs transition focus:ring-4 " +
                    (errors.category
                      ? "border-red-500/80 focus:border-red-500 focus:ring-red-500/20"
                      : "border-border focus:border-primary focus:ring-primary/15")
                  }
                >
                  <span className={"truncate " + (category ? "text-foreground font-medium" : "text-muted-foreground")}>
                    {category || "Select category..."}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                </button>
                <FieldError msg={errors.category} />

                {isCategoryOpen && (
                  <div className="absolute z-20 mt-1 w-full rounded-lg border border-border bg-background p-1.5 shadow-elevated">
                    <div className="relative mb-1.5">
                      <Search className="absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
                      <input
                        type="text"
                        autoFocus
                        value={categoryQuery}
                        onChange={(e) => setCategoryQuery(e.target.value)}
                        placeholder="Search category..."
                        className="w-full rounded-md border border-border bg-surface pl-7 pr-2 py-1 text-[11px] outline-none focus:border-primary"
                      />
                    </div>
                    <div className="max-h-40 overflow-y-auto space-y-0.5">
                      {filteredCategories.length > 0 ? (
                        filteredCategories.map((c) => (
                          <button
                            type="button"
                            key={c}
                            onClick={() => {
                              setCategory(c);
                              clearErr("category");
                              setIsCategoryOpen(false);
                            }}
                            className={
                              "flex w-full items-center justify-between rounded-md px-2 py-1 text-[11px] text-left transition " +
                              (category === c
                                ? "bg-primary/10 font-semibold text-primary"
                                : "hover:bg-surface text-foreground")
                            }
                          >
                            <span>{c}</span>
                            {category === c && <Check className="h-3 w-3 text-primary" />}
                          </button>
                        ))
                      ) : (
                        <div className="p-2 text-center text-[11px] text-muted-foreground">
                          No category found
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-foreground">
                  Website <span className="text-muted-foreground font-normal">(Optional)</span>
                </label>
                <div className="relative">
                  <Globe className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="text"
                    value={businessWebsite}
                    onChange={(e) => setBusinessWebsite(e.target.value)}
                    placeholder="acmecoffee.com"
                    className="w-full rounded-lg border border-border bg-background pl-8 pr-3 py-1.5 text-xs outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/15"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-foreground">
                  Business Phone <span className="text-muted-foreground font-normal">(Optional)</span>
                </label>
                <div className="relative">
                  <Phone className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="tel"
                    value={businessPhone}
                    onChange={(e) => setBusinessPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full rounded-lg border border-border bg-background pl-8 pr-3 py-1.5 text-xs outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/15"
                  />
                </div>
              </div>

              <div className="sm:col-span-2 pt-0.5">
                <PlanPicker value={plan} onChange={setPlan} />
              </div>
            </div>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={loading}
            className="group relative flex w-full items-center justify-center gap-1.5 overflow-hidden rounded-lg bg-foreground px-3.5 py-2 text-xs font-semibold text-background transition-all hover:-translate-y-0.5 disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <>
                {isGoogle ? "Create workspace" : "Create account"}
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </>
            )}
            <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
          </button>
        </form>
      ) : (
        /* Email OTP Verification */
        <form
          key="signup-otp"
          onSubmit={handleOtpSubmit}
          noValidate
          className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-300"
        >
          <div className="flex flex-col items-center text-center">
            <div className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
              <MailCheck className="h-5 w-5 text-primary" />
            </div>
            <h3 className="text-base font-semibold tracking-tight">
              Check your email
            </h3>
            <p className="mt-1 text-xs text-muted-foreground max-w-xs">
              We sent a 6-digit verification code to{" "}
              <span className="font-medium text-foreground break-all">
                {email}
              </span>
            </p>
          </div>

          <div className="flex flex-col items-center gap-1.5">
            <InputOTP
              maxLength={6}
              value={otp}
              onChange={(v) => {
                setOtp(v);
                if (otpError) setOtpError(undefined);
              }}
              autoFocus
              disabled={loading}
              inputMode="numeric"
              pattern="[0-9]*"
            >
              <InputOTPGroup className="gap-1.5">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <InputOTPSlot
                    key={i}
                    index={i}
                    className={
                      "h-10 w-10 rounded-lg border text-base font-semibold transition " +
                      (otpError
                        ? "border-red-500/80"
                        : "border-border focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/15")
                    }
                  />
                ))}
              </InputOTPGroup>
            </InputOTP>
            {otpError && (
              <p className="flex items-center gap-1 text-[10.5px] font-medium text-red-500">
                <AlertCircle className="h-3 w-3 shrink-0" />
                <span>{otpError}</span>
              </p>
            )}
          </div>

          <div className="flex items-center justify-center text-[11px] text-muted-foreground">
            Didn&rsquo;t get the code?{" "}
            <button
              type="button"
              onClick={handleResendOtp}
              disabled={resending || loading}
              className="ml-1 inline-flex items-center gap-1 font-medium text-foreground underline-offset-4 hover:underline disabled:opacity-60 disabled:no-underline"
            >
              {resending ? (
                <>
                  <Loader2 className="h-3 w-3 animate-spin" /> Resending
                </>
              ) : (
                <>
                  <RefreshCw className="h-3 w-3" /> Resend
                </>
              )}
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setStep("form")}
              disabled={loading}
              className="rounded-lg border border-border bg-background px-3.5 py-2 text-xs font-medium text-muted-foreground transition hover:bg-surface hover:text-foreground disabled:opacity-60"
            >
              ← Back
            </button>
            <button
              type="submit"
              disabled={loading || otp.length < 6}
              className="group relative flex flex-1 items-center justify-center gap-1.5 overflow-hidden rounded-lg bg-foreground px-3.5 py-2 text-xs font-semibold text-background transition-all hover:-translate-y-0.5 disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <>
                  Verify & create account
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </>
              )}
              <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

/**
 * Compact plan selection on signup. The workspace is created directly on
 * the chosen plan, and the dashboard enforces that plan's limits.
 */
/** "Free" is also the plan name, so show it as a price on the card. */
function priceText(label: string): string {
  return label === "Free" ? "₹0/mo" : label;
}

function PlanPicker({
  value,
  onChange,
}: {
  value: SignupPlan;
  onChange: (plan: SignupPlan) => void;
}) {
  return (
    <div>
      <label className="mb-1.5 flex items-center gap-1 text-[11px] font-medium text-foreground">
        <CreditCard className="h-3 w-3 text-primary" /> Plan
      </label>

      <div role="radiogroup" aria-label="Pricing plan" className="grid grid-cols-3 gap-2">
        {SUBSCRIPTION_PLANS.map((p) => {
          const active = p.id === value;
          return (
            <button
              type="button"
              role="radio"
              aria-checked={active}
              key={p.id}
              onClick={() => onChange(p.id)}
              className={
                "relative flex flex-col rounded-lg border px-2.5 py-2 text-left transition-all " +
                (active
                  ? "border-primary bg-primary/5 shadow-sm ring-2 ring-primary/20"
                  : "border-border bg-background hover:border-foreground/30")
              }
            >
              {p.popular && (
                <span className="absolute -top-2 right-1.5 rounded-full bg-primary px-1.5 py-0.5 text-[8.5px] font-semibold uppercase tracking-wide text-white">
                  Popular
                </span>
              )}
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-xs font-semibold text-foreground">{p.name}</span>
                <span
                  className={
                    "flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border " +
                    (active ? "border-primary bg-primary text-white" : "border-border")
                  }
                >
                  {active && <Check className="h-2 w-2" strokeWidth={3} />}
                </span>
              </div>
              <div className="mt-0.5 text-xs font-bold tracking-tight text-foreground">
                {priceText(p.priceLabel)}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
