/**
 * Review Hub LLM client: Anthropic Claude via the official SDK (Messages API).
 *
 * Server-only. This file is the only place in the Review module that talks to
 * an AI provider. Other app modules keep their own Gemini integration.
 *
 * Env:
 *   ANTHROPIC_API_KEY   required for AI drafting
 *   ANTHROPIC_MODEL     model id, default "claude-sonnet-5-5"
 *   REVIEW_AI_EFFORT    low | medium | high | none (omit the parameter). Default "low".
 *   REVIEW_AI_TIMEOUT_MS       timeout per HTTP attempt, default 20000
 *   REVIEW_AI_TOTAL_BUDGET_MS  wall-clock budget per customer action, all
 *                              attempts included, default 40000
 *
 * Every failure is normalised into an `LlmError` with a `kind`, so callers can
 * decide what to retry and what to tell the customer without parsing provider
 * messages. Provider messages are never shown to customers.
 */
import Anthropic, {
  APIConnectionError,
  APIConnectionTimeoutError,
  APIError,
  CredentialsError,
} from "@anthropic-ai/sdk";

export const DEFAULT_ANTHROPIC_MODEL = "claude-sonnet-5-5";

export interface LlmUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface LlmResult {
  text: string;
  usage: LlmUsage;
  model: string;
}

export interface LlmCallOptions {
  system: string;
  maxTokens: number;
  /** Timeout for this single HTTP attempt. Defaults to attemptTimeoutMs(). */
  timeoutMs?: number;
}

export type LlmFn = (prompt: string, opts: LlmCallOptions) => Promise<LlmResult>;

export type LlmErrorKind =
  | "not_configured"
  | "auth"
  | "credits"
  | "rate_limit"
  | "timeout"
  | "network"
  | "server"
  | "bad_request"
  | "empty"
  | "truncated"
  | "refusal";

/** Kinds worth one more try with the same request. */
const RETRYABLE: ReadonlySet<LlmErrorKind> = new Set(["rate_limit", "timeout", "network", "server", "empty", "truncated"]);

export class LlmError extends Error {
  readonly kind: LlmErrorKind;
  readonly status: number | null;
  /** Tokens billed before the failure (e.g. a truncated or empty answer). */
  readonly usage: LlmUsage;
  constructor(kind: LlmErrorKind, message: string, status: number | null = null, usage?: LlmUsage) {
    super(message);
    this.name = "LlmError";
    this.kind = kind;
    this.status = status;
    this.usage = usage ?? { inputTokens: 0, outputTokens: 0 };
  }
  get retryable(): boolean {
    return RETRYABLE.has(this.kind);
  }
}

/** Maps any thrown value from the SDK to an LlmError. */
export function classifyLlmError(err: unknown): LlmError {
  if (err instanceof LlmError) return err;
  if (err instanceof CredentialsError) return new LlmError("not_configured", "AI provider credentials are missing");
  if (err instanceof APIConnectionTimeoutError) return new LlmError("timeout", "AI request timed out");
  if (err instanceof APIConnectionError) return new LlmError("network", "Could not reach the AI provider");
  if (err instanceof APIError || (err && typeof err === "object" && "status" in err)) {
    const status = Number((err as { status?: unknown }).status) || null;
    const msg = String((err as { message?: unknown }).message ?? "");
    if (status === 401 || status === 403) return new LlmError("auth", "AI provider rejected the API key", status);
    if (status === 402 || (status === 400 && /credit balance|billing|insufficient/i.test(msg))) {
      return new LlmError("credits", "AI provider credits exhausted", status);
    }
    if (status === 429) return new LlmError("rate_limit", "AI provider rate limit", status);
    if (status === 408) return new LlmError("timeout", "AI request timed out", status);
    if (status !== null && status >= 500) return new LlmError("server", "AI provider error", status);
    return new LlmError("bad_request", "AI request was rejected", status);
  }
  return new LlmError("network", "AI request failed");
}

export function anthropicModel(): string {
  return (process.env.ANTHROPIC_MODEL || "").trim() || DEFAULT_ANTHROPIC_MODEL;
}

function effort(): "low" | "medium" | "high" | null {
  const v = (process.env.REVIEW_AI_EFFORT || "low").trim().toLowerCase();
  return v === "low" || v === "medium" || v === "high" ? v : null;
}

/** Timeout for one HTTP attempt (REVIEW_AI_TIMEOUT_MS, default 20 s). */
export function attemptTimeoutMs(): number {
  const n = Number(process.env.REVIEW_AI_TIMEOUT_MS);
  return Number.isFinite(n) && n >= 1000 ? Math.min(n, 120_000) : 20_000;
}

/**
 * Wall-clock budget for one customer action, all attempts included
 * (REVIEW_AI_TOTAL_BUDGET_MS, default 40 s). Keeps the request well under
 * typical proxy limits (nginx proxy_read_timeout defaults to 60 s), so the
 * customer always gets the friendly fallback instead of a gateway error.
 */
export function totalBudgetMs(): number {
  const n = Number(process.env.REVIEW_AI_TOTAL_BUDGET_MS);
  return Number.isFinite(n) && n >= 1000 ? Math.min(n, 120_000) : 40_000;
}

/** The subset of the SDK client we use; lets tests pass a fake. */
export interface MessagesClient {
  messages: {
    create(body: Record<string, unknown>, options?: Record<string, unknown>): Promise<unknown>;
  };
}

interface MessageLike {
  content?: Array<{ type?: string; text?: string }>;
  stop_reason?: string | null;
  model?: string;
  usage?: {
    input_tokens?: number | null;
    output_tokens?: number | null;
    cache_creation_input_tokens?: number | null;
    cache_read_input_tokens?: number | null;
  };
}

export function usageOf(msg: MessageLike): LlmUsage {
  const u = msg.usage ?? {};
  return {
    // Total input = uncached + cache writes + cache reads (all billed).
    inputTokens: (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0),
    outputTokens: u.output_tokens ?? 0,
  };
}

let cachedClient: MessagesClient | null = null;
function defaultClient(): MessagesClient {
  const apiKey = (process.env.ANTHROPIC_API_KEY || "").trim();
  if (!apiKey) throw new LlmError("not_configured", "ANTHROPIC_API_KEY is not set");
  if (!cachedClient) {
    // maxRetries 0: the Review module owns retries (see withDeadline in
    // ai.service). SDK retries on top of ours multiplied the attempts (4 for
    // one tap) and could hold a customer for ~100 s.
    cachedClient = new Anthropic({ apiKey, maxRetries: 0, timeout: attemptTimeoutMs() }) as unknown as MessagesClient;
  }
  return cachedClient;
}

/** Builds an LlmFn backed by Claude. Pass `client` in tests. */
export function createClaudeLlm(client?: MessagesClient): LlmFn {
  return async (prompt, opts) => {
    const c = client ?? defaultClient();
    const model = anthropicModel();
    const e = effort();
    let msg: MessageLike;
    try {
      // No temperature: current Claude models reject sampling parameters.
      msg = (await c.messages.create(
        {
          model,
          max_tokens: opts.maxTokens,
          system: opts.system,
          messages: [{ role: "user", content: prompt }],
          ...(e ? { output_config: { effort: e } } : {}),
        },
        { timeout: Math.max(1000, opts.timeoutMs ?? attemptTimeoutMs()), maxRetries: 0 },
      )) as MessageLike;
    } catch (err) {
      throw classifyLlmError(err);
    }
    const usage = usageOf(msg);
    const text = (msg.content ?? [])
      .filter((b) => b && b.type === "text" && typeof b.text === "string")
      .map((b) => b.text as string)
      .join("")
      .trim();
    if (msg.stop_reason === "refusal") throw new LlmError("refusal", "AI declined the request", null, usage);
    if (!text) {
      throw new LlmError(msg.stop_reason === "max_tokens" ? "truncated" : "empty", "AI returned no text", null, usage);
    }
    if (msg.stop_reason === "max_tokens") throw new LlmError("truncated", "AI answer was cut off", null, usage);
    return { text, usage, model: msg.model || model };
  };
}

/** Test hook: forget the cached SDK client (e.g. after changing env). */
export function resetClaudeClient(): void {
  cachedClient = null;
}
