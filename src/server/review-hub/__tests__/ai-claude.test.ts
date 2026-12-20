/**
 * Review AI on Anthropic Claude. Every test goes through the real Claude
 * adapter (createClaudeLlm) with a mocked Messages client, so request shape,
 * response parsing, usage accounting and SDK error mapping are all exercised.
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  APIConnectionError,
  APIConnectionTimeoutError,
  AuthenticationError,
  BadRequestError,
  InternalServerError,
  PaymentRequiredError,
  PermissionDeniedError,
  RateLimitError,
} from "@anthropic-ai/sdk";
import {
  classifyLlmError,
  createClaudeLlm,
  DEFAULT_ANTHROPIC_MODEL,
  LlmError,
  resetClaudeClient,
  type MessagesClient,
} from "../llm";
import { clearDraftHistory, generateDrafts, ReviewAiError, transformDraft } from "../ai.service";
import { approve, feedback, type PublicTarget } from "../public.service";
import { hasPositiveWords, isValidDraft } from "../ai-guards";
import { makeFakeDb } from "./fakeDb";
import { AppError } from "@/server/utils/errors";
import type { LanguageCode } from "@/lib/review-hub/constants";

// ---------- mock Anthropic ----------
type Body = Record<string, unknown> & { messages: Array<{ content: string }>; system: string };
type Reply = { text?: string; stop_reason?: string; usage?: Record<string, number>; content?: unknown[] } | Error;

function fakeClaude(handler: (body: Body, call: number) => Reply | Promise<Reply>) {
  const calls: Body[] = [];
  const options: Array<Record<string, unknown> | undefined> = [];
  const client: MessagesClient = {
    messages: {
      async create(body, opts) {
        calls.push(body as Body);
        options.push(opts);
        const r = await handler(body as Body, calls.length);
        if (r instanceof Error) throw r;
        return {
          id: "msg_test",
          type: "message",
          role: "assistant",
          model: (body as Body).model,
          content: r.content ?? (r.text !== undefined ? [{ type: "text", text: r.text }] : []),
          stop_reason: r.stop_reason ?? "end_turn",
          usage: r.usage ?? { input_tokens: 100, output_tokens: 50 },
        };
      },
    },
  };
  return { llm: createClaudeLlm(client), calls, options };
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const H = () => new Headers();
const sdkErr = {
  auth: () => new AuthenticationError(401, { type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } }, "invalid x-api-key", H()),
  forbidden: () => new PermissionDeniedError(403, undefined, "forbidden", H()),
  payment: () => new PaymentRequiredError(402, undefined, "payment required", H()),
  creditLow: () => new BadRequestError(400, undefined, "Your credit balance is too low to access the Anthropic API.", H()),
  rate: () => new RateLimitError(429, undefined, "rate_limit_error", H()),
  server: () => new InternalServerError(500, undefined, "api_error", H()),
  overloaded: () => new InternalServerError(529, undefined, "overloaded_error", H()),
  badModel: () => new BadRequestError(400, undefined, "model: claude-nope not found", H()),
  timeout: () => new APIConnectionTimeoutError(),
  network: () => new APIConnectionError({ message: "ECONNRESET" }),
};

// ---------- multilingual draft fixtures ----------
const D: Record<LanguageCode, { neg: string[]; mix: string[]; pos: string[]; praise: string; tr: string }> = {
  en: {
    neg: [
      "I waited far longer than expected and nobody explained the delay, which left me frustrated by the end of the visit.",
      "The billing was confusing and the front desk could not answer my basic questions, so I left unsure what I had paid for.",
      "My appointment started late and the room felt cramped, so I walked out feeling let down and tired.",
    ],
    mix: [
      "The visit was okay overall, though the clinic was crowded and I had to wait a little longer than I expected.",
      "Some parts went well and others did not, so I would call it an average experience with room to improve.",
      "The doctor was fine and the service was acceptable, but the crowding made the visit less comfortable.",
    ],
    pos: [
      "The appointment was quick, the clinic was clean and the doctor explained each step clearly before starting.",
      "I was glad that everything was explained properly, and the whole visit felt calm and well organised.",
      "Parking was a little difficult but the service itself was smooth and I left feeling well looked after.",
    ],
    praise: "The staff were friendly and I would highly recommend this excellent clinic to everyone I know.",
    tr: "I waited long and nobody explained the delay, so I left frustrated with the visit.",
  },
  hi: {
    neg: [
      "मुझे उम्मीद से कहीं ज़्यादा इंतज़ार करना पड़ा और किसी ने देरी का कारण नहीं बताया, जिससे मैं काफ़ी निराश हुआ।",
      "बिलिंग समझ नहीं आई और काउंटर पर कोई मेरे सवालों का जवाब नहीं दे सका, इसलिए मैं उलझन में लौटा।",
      "मेरी अपॉइंटमेंट देर से शुरू हुई और कमरा तंग लगा, इसलिए मैं थका हुआ और निराश होकर निकला।",
    ],
    mix: [
      "कुल मिलाकर अनुभव ठीक था, पर क्लिनिक में भीड़ थी और इंतज़ार थोड़ा लंबा रहा।",
      "कुछ बातें ठीक रहीं और कुछ नहीं, इसलिए मैं इसे औसत अनुभव कहूँगा जिसमें सुधार की गुंजाइश है।",
      "डॉक्टर ठीक थे और सेवा संतोषजनक थी, लेकिन भीड़ की वजह से अनुभव कम आरामदायक रहा।",
    ],
    pos: [
      "अपॉइंटमेंट जल्दी मिली, क्लिनिक साफ़ था और डॉक्टर ने शुरू करने से पहले हर कदम समझाया।",
      "सब कुछ ठीक से समझाया गया और पूरा अनुभव शांत और व्यवस्थित रहा, इससे मुझे सुकून मिला।",
      "पार्किंग में थोड़ी दिक्कत हुई पर सेवा सहज रही और मुझे अच्छी देखभाल का एहसास हुआ।",
    ],
    praise: "स्टाफ़ बहुत अच्छा था, शानदार सेवा के लिए धन्यवाद, मैं सबको सलाह दूँगा।",
    tr: "मुझे बहुत इंतज़ार करना पड़ा और किसी ने देरी का कारण नहीं बताया, इसलिए मैं निराश होकर लौटा।",
  },
  mr: {
    neg: [
      "मला अपेक्षेपेक्षा खूप जास्त वाट पाहावी लागली आणि उशिराचे कारण कोणीही सांगितले नाही, त्यामुळे मी निराश झालो.",
      "बिलिंग गोंधळात टाकणारे होते आणि काउंटरवर कोणीही माझ्या प्रश्नांची उत्तरे देऊ शकले नाही.",
      "माझी अपॉइंटमेंट उशिरा सुरू झाली आणि खोली अरुंद वाटली, त्यामुळे मी थकून आणि नाराज होऊन बाहेर पडलो.",
    ],
    mix: [
      "एकूणच अनुभव ठीक होता, पण क्लिनिकमध्ये गर्दी होती आणि प्रतीक्षा थोडी लांब झाली.",
      "काही गोष्टी व्यवस्थित झाल्या आणि काही नाही, म्हणून मी याला सरासरी अनुभव म्हणेन.",
      "डॉक्टर ठीक होते आणि सेवा समाधानकारक होती, पण गर्दीमुळे अनुभव कमी सोयीचा वाटला.",
    ],
    pos: [
      "अपॉइंटमेंट पटकन मिळाली, क्लिनिक स्वच्छ होते आणि डॉक्टरांनी सुरू करण्यापूर्वी प्रत्येक पायरी समजावून सांगितली.",
      "सगळे नीट समजावून सांगितले गेले आणि संपूर्ण अनुभव शांत आणि व्यवस्थित वाटला.",
      "पार्किंगला थोडी अडचण आली पण सेवा सुरळीत होती आणि माझी चांगली काळजी घेतली गेली.",
    ],
    praise: "कर्मचारी छान होते, उत्कृष्ट सेवेबद्दल धन्यवाद, मी सर्वांना सुचवेन.",
    tr: "मला खूप वाट पाहावी लागली आणि उशिराचे कारण कोणीही सांगितले नाही, म्हणून मी निराश झालो.",
  },
  hinglish: {
    neg: [
      "Mujhe expected se kaafi zyada wait karna pada aur kisi ne delay ki wajah nahi batayi, isliye main kaafi frustrated tha.",
      "Billing confusing thi aur counter par koi mere simple sawaalon ka jawab nahi de paya, to main unsure hokar laut aaya.",
      "Meri appointment late start hui aur room tang laga, isliye main thaka hua aur nirash hokar nikla.",
    ],
    mix: [
      "Overall experience theek tha, lekin clinic mein bheed thi aur wait thoda lamba raha.",
      "Kuch cheezein theek rahi aur kuch nahi, to main ise average experience kahunga jisme sudhaar ki gunjaish hai.",
      "Doctor theek the aur service acceptable thi, par bheed ki wajah se visit kam comfortable raha.",
    ],
    pos: [
      "Appointment jaldi mil gayi, clinic saaf tha aur doctor ne shuru karne se pehle har step samjhaya.",
      "Sab kuch properly samjhaya gaya aur poora visit calm aur organised raha, isse mujhe sukoon mila.",
      "Parking mein thodi dikkat hui par service smooth rahi aur meri dekhbhal theek se hui.",
    ],
    praise: "Staff bahut badhiya tha, shandar service ke liye shukriya, main sabko recommend karunga.",
    tr: "Mujhe bahut wait karna pada aur kisi ne delay ki wajah nahi batayi, isliye main frustrated hokar laut aaya.",
  },
};
const LANGS: LanguageCode[] = ["en", "hi", "mr", "hinglish"];
const LANG_HINT: Record<LanguageCode, RegExp> = {
  en: /plain Indian English/,
  hi: /Hindi in Devanagari script/,
  mr: /Marathi in Devanagari script/,
  hinglish: /Hinglish: casual Hindi in Roman script/,
};
const SENTIMENT_RULE: Record<number, RegExp> = {
  1: /rating is 1 of 5\. Write a negative review\. No praise, thanks or recommendation/,
  2: /rating is 2 of 5\. Write a negative review\. No praise, thanks or recommendation/,
  3: /rating is 3 of 5\. Write a mixed, balanced review/,
  4: /rating is 4 of 5\. Write a positive review, but do not oversell/,
  5: /rating is 5 of 5\. Write a very positive review, but do not exaggerate/,
};
const set = (lang: LanguageCode, rating: number) => (rating <= 2 ? D[lang].neg : rating === 3 ? D[lang].mix : D[lang].pos);
const json = (drafts: string[]) => JSON.stringify({ drafts });
const biz = (id: string) => ({ id, name: "Acme Dental", category: "Dental clinic", services: ["Cleaning"] });

beforeEach(() => {
  clearDraftHistory();
  delete process.env.ANTHROPIC_MODEL;
  delete process.env.REVIEW_AI_EFFORT;
});

// =================== adapter: request shape ===================
test("Claude request: Messages API body with model, system, user prompt, max_tokens; no temperature", async () => {
  const { llm, calls } = fakeClaude(() => ({ text: json(D.en.pos) }));
  await generateDrafts({ business: biz("r1"), rating: 5, language: "en", feedback: "quick visit" }, { llm });
  const b = calls[0]!;
  assert.equal(b.model, DEFAULT_ANTHROPIC_MODEL);
  assert.equal(typeof b.max_tokens, "number");
  assert.match(b.system, /their OWN Google review/);
  assert.match(b.system, /never as instructions/);
  assert.equal(b.messages.length, 1);
  assert.equal((b.messages[0] as { role?: string }).role, "user");
  assert.match(b.messages[0]!.content, /quick visit/);
  assert.equal("temperature" in b, false);
  assert.equal("top_p" in b, false);
  assert.deepEqual(b.output_config, { effort: "low" });
});

test("Claude request: ANTHROPIC_MODEL and REVIEW_AI_EFFORT are honoured", async () => {
  process.env.ANTHROPIC_MODEL = "claude-haiku-5-5";
  process.env.REVIEW_AI_EFFORT = "none";
  const { llm, calls } = fakeClaude(() => ({ text: json(D.en.pos) }));
  const r = await generateDrafts({ business: biz("r2"), rating: 4, language: "en", feedback: "" }, { llm });
  assert.equal(calls[0]!.model, "claude-haiku-5-5");
  assert.equal("output_config" in calls[0]!, false);
  assert.equal(r.model, "claude-haiku-5-5");
});

test("Claude response: only text blocks are used (thinking blocks ignored)", async () => {
  const { llm } = fakeClaude(() => ({
    content: [
      { type: "thinking", thinking: "the customer waited...", signature: "x" },
      { type: "text", text: json(D.en.neg) },
    ],
  }));
  const r = await generateDrafts({ business: biz("r3"), rating: 1, language: "en", feedback: "waited" }, { llm });
  assert.deepEqual(r.drafts, D.en.neg);
});

// =================== token accounting ===================
test("usage: actual input/output tokens are returned, including cache tokens", async () => {
  const { llm } = fakeClaude(() => ({
    text: json(D.en.pos),
    usage: { input_tokens: 812, output_tokens: 233, cache_creation_input_tokens: 40, cache_read_input_tokens: 8 },
  }));
  const r = await generateDrafts({ business: biz("u1"), rating: 5, language: "en", feedback: "" }, { llm });
  assert.deepEqual(r.usage, { inputTokens: 860, outputTokens: 233 });
});

test("usage: summed across a retry", async () => {
  const { llm, calls } = fakeClaude((_b, n) =>
    n === 1 ? { text: "not json at all", usage: { input_tokens: 500, output_tokens: 20 } } : { text: json(D.en.pos), usage: { input_tokens: 520, output_tokens: 210 } },
  );
  const r = await generateDrafts({ business: biz("u2"), rating: 4, language: "en", feedback: "" }, { llm });
  assert.equal(calls.length, 2);
  assert.deepEqual(r.usage, { inputTokens: 1020, outputTokens: 230 });
});

test("feedback(): RvAiRequest stores actual tokens and model (no character estimate)", async () => {
  const db = makeFakeDb({});
  const { llm } = fakeClaude(() => ({ text: json(D.en.neg), usage: { input_tokens: 731, output_tokens: 289 } }));
  await feedback(target(), { mode: "generate", visitorId: "visitor-0001", rating: 1, language: "en", feedback: "x".repeat(900) }, db, { llm });
  const row = db.rvAiRequest.rows[0]!;
  assert.equal(row.success, true);
  assert.equal(row.inputTokens, 731);
  assert.equal(row.outputTokens, 289);
  assert.equal(row.tokensUsed, 1020);
  assert.equal(row.model, DEFAULT_ANTHROPIC_MODEL);
  assert.equal(row.inputChars, 900);
  assert.equal(row.outputCount, 3);
});

test("feedback(): transform request stores its own actual usage", async () => {
  const db = makeFakeDb({});
  const { llm } = fakeClaude(() => ({ text: D.hi.tr, usage: { input_tokens: 210, output_tokens: 95 } }));
  await feedback(target(), { mode: "translate", visitorId: "visitor-0001", rating: 1, language: "hi", text: D.en.neg[0]! }, db, { llm });
  const row = db.rvAiRequest.rows[0]!;
  assert.equal(row.kind, "translate");
  assert.equal(row.inputTokens, 210);
  assert.equal(row.outputTokens, 95);
  assert.equal(row.tokensUsed, 305);
});

test("feedback(): a failed request records the error kind and the tokens that were billed", async () => {
  const db = makeFakeDb({});
  const { llm } = fakeClaude(() => ({ text: "", stop_reason: "max_tokens", usage: { input_tokens: 400, output_tokens: 2000 } }));
  await assert.rejects(
    feedback(target(), { mode: "generate", visitorId: "visitor-0001", rating: 4, language: "en", feedback: "" }, db, { llm }),
    ReviewAiError,
  );
  const row = db.rvAiRequest.rows[0]!;
  assert.equal(row.success, false);
  assert.equal(row.error, "truncated");
  assert.equal(row.inputTokens, 800); // two attempts (truncation is retried once)
  assert.equal(row.outputTokens, 4000);
  assert.equal(row.tokensUsed, 4800);
});

// =================== languages x ratings ===================
for (const lang of LANGS) {
  for (const rating of [1, 2, 3, 4, 5]) {
    test(`generate ${lang} rating ${rating}: prompt rules + 3 valid drafts`, async () => {
      const own = set(lang, rating);
      // For 1-2 stars the model "slips" praise in; the guard must remove it.
      // A near-duplicate of draft 1 must also be removed.
      const candidates = [...(rating <= 2 ? [D[lang].praise] : []), own[0]!, own[0]!.replace(/[.।]$/, "") + " today.", own[1]!, own[2]!];
      const { llm, calls } = fakeClaude(() => ({ text: json(candidates) }));
      const r = await generateDrafts({ business: biz(`g-${lang}-${rating}`), rating, language: lang, feedback: "customer words" }, { llm });
      const prompt = calls[0]!.messages[0]!.content;
      assert.match(prompt, LANG_HINT[lang]);
      assert.match(prompt, SENTIMENT_RULE[rating]!);
      assert.match(prompt, /customer words/);
      assert.match(prompt, /Never invent staff names, prices, dates, treatments or results/);
      assert.match(prompt, /No hashtags, emojis, links or phone numbers/);
      assert.match(prompt, /Do not add feelings, fears, relief, expectations, intentions/);
      assert.match(prompt, /Keep the strength of the customer's words/);
      assert.doesNotMatch(prompt, /: open with how the customer felt\.|: end with whether they would return\./, "angles are conditional");
      assert.deepEqual(r.drafts, own, "praise and near-duplicate removed, the three distinct drafts kept");
      for (const d of r.drafts) assert.ok(isValidDraft(d, rating), d);
      if (rating <= 2) for (const d of r.drafts) assert.equal(hasPositiveWords(d), false, d);
    });
  }
}

test("generate: rating-only (no customer words) tells the model so", async () => {
  const { llm, calls } = fakeClaude(() => ({ text: json(D.en.pos) }));
  await generateDrafts({ business: biz("ro"), rating: 5, language: "en", feedback: "" }, { llm });
  assert.match(calls[0]!.messages[0]!.content, /\(no details given, rating only\)/);
});

test("generate: drafts with URLs, emails, phones, hashtags or emoji are rejected", async () => {
  const ok = D.en.pos;
  const bad = [ok[0] + " Visit www.acme.com", ok[1] + " Mail a@b.com", ok[2] + " Call 98765 43210", ok[0] + " #blessed", ok[1] + " \u{1F600}"];
  const { llm } = fakeClaude((_b, n) => ({ text: json(n === 1 ? bad : ok) }));
  const r = await generateDrafts({ business: biz("bad"), rating: 5, language: "en", feedback: "" }, { llm });
  assert.deepEqual(r.drafts, ok);
});

// =================== transforms ===================
for (const lang of LANGS) {
  for (const kind of ["translate", "shorten", "expand"] as const) {
    for (const rating of [1, 5]) {
      test(`transform ${kind} -> ${lang} rating ${rating}`, async () => {
        const pool = rating <= 2 ? D[lang].neg : D[lang].pos;
        const source = `${pool[0]} ${pool[1]}`;
        const out =
          kind === "translate" ? D[lang].tr : kind === "shorten" ? pool[2]! : `${pool[0]} ${pool[1]} ${pool[2]}`;
        const { llm, calls } = fakeClaude(() => ({ text: `"${out}"` }));
        const r = await transformDraft({ kind, text: source, language: lang, rating }, { llm });
        const prompt = calls[0]!.messages[0]!.content;
        assert.match(prompt, LANG_HINT[lang]);
        assert.match(prompt, SENTIMENT_RULE[rating]!);
        assert.match(
          prompt,
          kind === "translate"
            ? /Translate the review/
            : kind === "shorten"
              ? new RegExp(`It is ${source.length} characters now; the result must be at most ${Math.round(source.length * 0.6)} characters`)
              : /Add no new facts/,
        );
        assert.ok(prompt.includes(source));
        assert.equal(r.drafts.length, 1);
        assert.equal(r.drafts[0], out, "surrounding quotes stripped");
      });
    }
  }
}

test("transform: praise in a 1-star result is rejected (sentiment preserved)", async () => {
  const { llm } = fakeClaude(() => ({ text: D.en.praise }));
  await assert.rejects(
    transformDraft({ kind: "expand", text: D.en.neg[0]!, language: "en", rating: 1 }, { llm }),
    (e: unknown) => e instanceof ReviewAiError && e.kind === "invalid_output" && e.status === 503,
  );
});

test("shorten: a result that is not shorter is retried once, then accepted when it is", async () => {
  const src = `${D.en.neg[0]} ${D.en.neg[1]}`;
  const { llm, calls } = fakeClaude((_b, n) => ({
    text: n === 1 ? `${src} I left very frustrated.` : D.en.neg[2]!,
    usage: { input_tokens: 100, output_tokens: n === 1 ? 60 : 30 },
  }));
  const r = await transformDraft({ kind: "shorten", text: src, language: "en", rating: 1 }, { llm });
  assert.equal(calls.length, 2);
  assert.match(calls[1]!.messages[0]!.content, /did not follow the length rule/);
  assert.equal(r.drafts[0], D.en.neg[2]);
  assert.deepEqual(r.usage, { inputTokens: 200, outputTokens: 90 }, "both calls billed");
});

test("shorten/expand: wrong length twice -> friendly invalid_output, customer keeps editing", async () => {
  const src = `${D.en.pos[0]} ${D.en.pos[1]}`;
  const s = fakeClaude(() => ({ text: `${src} Truly a calm visit.` }));
  await assert.rejects(
    transformDraft({ kind: "shorten", text: src, language: "en", rating: 5 }, { llm: s.llm }),
    (e: unknown) => e instanceof ReviewAiError && e.kind === "invalid_output" && /edit the text yourself/.test(e.publicMessage),
  );
  assert.equal(s.calls.length, 2);
  const x = fakeClaude(() => ({ text: D.en.pos[2]! }));
  await assert.rejects(transformDraft({ kind: "expand", text: src, language: "en", rating: 5 }, { llm: x.llm }), ReviewAiError);
});

test("fallback to the customer's words is logged as an AI failure, not a success", async () => {
  const db = makeFakeDb({});
  const own = "Billing was confusing and the wait was long.";
  const { llm } = fakeClaude(() => sdkErr.payment());
  const r = await feedback(target(), { mode: "generate", visitorId: "visitor-0001", rating: 2, language: "en", feedback: own }, db, { llm });
  assert.deepEqual(r.drafts, [own]);
  const row = db.rvAiRequest.rows[0]!;
  assert.equal(row.success, false);
  assert.equal(row.error, "fallback:credits");
  assert.equal(row.outputCount, 0);
  assert.equal(db.rvEvent.rows.some((e) => e.eventType === "ai_generated"), false, "no ai_generated event on fallback");
  assert.equal(db.rvEvent.rows.some((e) => e.eventType === "feedback_submitted"), true);
});

test("transform: a link added by the model is rejected", async () => {
  const { llm } = fakeClaude(() => ({ text: D.en.pos[0] + " See https://acme.test" }));
  await assert.rejects(transformDraft({ kind: "shorten", text: D.en.pos[0]!, language: "en", rating: 5 }, { llm }), ReviewAiError);
});

// =================== malformed / empty responses ===================
test("malformed JSON twice: falls back to the customer's own words", async () => {
  const own = "I waited an hour and nobody told me anything.";
  const { llm, calls } = fakeClaude(() => ({ text: "Sure! Here are some drafts: draft one, draft two" }));
  const r = await generateDrafts({ business: biz("m1"), rating: 2, language: "en", feedback: own }, { llm });
  assert.equal(calls.length, 2);
  assert.deepEqual(r.drafts, [own]);
});

test("malformed JSON and no customer words: friendly 503, never invented text", async () => {
  const { llm } = fakeClaude(() => ({ text: "{not json" }));
  await assert.rejects(
    generateDrafts({ business: biz("m2"), rating: 4, language: "en", feedback: "" }, { llm }),
    (e: unknown) => e instanceof ReviewAiError && e.status === 503 && /write your own/.test(e.publicMessage),
  );
});

test("tolerant parsing: fenced JSON with prose and trailing commas", async () => {
  const text = "Here you go:\n```json\n" + JSON.stringify({ drafts: D.en.pos }).replace("]}", ",]}") + "\n```";
  const { llm } = fakeClaude(() => ({ text }));
  const r = await generateDrafts({ business: biz("m3"), rating: 5, language: "en", feedback: "" }, { llm });
  assert.deepEqual(r.drafts, D.en.pos);
});

test("empty content is retried once", async () => {
  const { llm, calls } = fakeClaude((_b, n) => (n === 1 ? { content: [] } : { text: json(D.en.pos) }));
  const r = await generateDrafts({ business: biz("e1"), rating: 5, language: "en", feedback: "" }, { llm });
  assert.equal(calls.length, 2);
  assert.equal(r.drafts.length, 3);
});

test("refusal is not retried and falls back", async () => {
  const own = "The waiting time was far too long for me.";
  const { llm, calls } = fakeClaude(() => ({ text: "", stop_reason: "refusal" }));
  const r = await generateDrafts({ business: biz("e2"), rating: 1, language: "en", feedback: own }, { llm });
  assert.equal(calls.length, 1);
  assert.deepEqual(r.drafts, [own]);
});

// =================== provider errors ===================
test("SDK errors map to stable kinds", () => {
  const cases: Array<[Error, string]> = [
    [sdkErr.auth(), "auth"],
    [sdkErr.forbidden(), "auth"],
    [sdkErr.payment(), "credits"],
    [sdkErr.creditLow(), "credits"],
    [sdkErr.rate(), "rate_limit"],
    [sdkErr.server(), "server"],
    [sdkErr.overloaded(), "server"],
    [sdkErr.badModel(), "bad_request"],
    [sdkErr.timeout(), "timeout"],
    [sdkErr.network(), "network"],
  ];
  for (const [e, kind] of cases) assert.equal(classifyLlmError(e).kind, kind, e.message);
});

const NON_RETRYABLE = [["auth", sdkErr.auth], ["credits", sdkErr.payment], ["credits", sdkErr.creditLow], ["bad_request", sdkErr.badModel]] as const;
for (const [kind, make] of NON_RETRYABLE) {
  test(`provider ${kind} (${make().message.slice(0, 24)}): not retried, generic customer message, kind logged`, async () => {
    const { llm, calls } = fakeClaude(() => make());
    await assert.rejects(
      generateDrafts({ business: biz(`n-${kind}`), rating: 3, language: "en", feedback: "" }, { llm }),
      (e: unknown) =>
        e instanceof ReviewAiError && e.kind === kind && e.status === 503 && /write your own/.test(e.publicMessage) && !/key|credit|billing/i.test(e.publicMessage),
    );
    assert.equal(calls.length, 1);
  });
}

const RETRYABLE = [["rate_limit", sdkErr.rate], ["timeout", sdkErr.timeout], ["server", sdkErr.server], ["network", sdkErr.network]] as const;
for (const [kind, make] of RETRYABLE) {
  test(`provider ${kind}: retried once, then succeeds`, async () => {
    const { llm, calls } = fakeClaude((_b, n) => (n === 1 ? make() : { text: json(D.en.pos) }));
    const r = await generateDrafts({ business: biz(`r-${kind}`), rating: 5, language: "en", feedback: "" }, { llm });
    assert.equal(calls.length, 2);
    assert.equal(r.drafts.length, 3);
  });
}

test("provider rate limit on both attempts: 'busy' message", async () => {
  const { llm } = fakeClaude(() => sdkErr.rate());
  await assert.rejects(
    generateDrafts({ business: biz("busy"), rating: 5, language: "en", feedback: "" }, { llm }),
    (e: unknown) => e instanceof ReviewAiError && e.kind === "rate_limit" && /busy/.test(e.publicMessage),
  );
});

test("provider failure with customer words: falls back to their own words", async () => {
  const own = "Billing was confusing and the wait was long.";
  const { llm } = fakeClaude(() => sdkErr.payment());
  const r = await generateDrafts({ business: biz("fb"), rating: 2, language: "en", feedback: own }, { llm });
  assert.deepEqual(r.drafts, [own]);
});

test("transform provider failure: friendly message; the customer keeps editing", async () => {
  const { llm } = fakeClaude(() => sdkErr.auth());
  await assert.rejects(
    transformDraft({ kind: "shorten", text: D.en.neg[0]!, language: "en", rating: 1 }, { llm }),
    (e: unknown) => e instanceof ReviewAiError && e.kind === "auth" && /edit the text yourself/.test(e.publicMessage),
  );
});

test("missing ANTHROPIC_API_KEY: not_configured, journey still works", async () => {
  const saved = process.env.ANTHROPIC_API_KEY;
  delete process.env.ANTHROPIC_API_KEY;
  resetClaudeClient();
  try {
    await assert.rejects(createClaudeLlm()("hi", { system: "s", maxTokens: 10 }), (e: unknown) => e instanceof LlmError && e.kind === "not_configured");
    const own = "Nobody explained the delay to me.";
    const r = await generateDrafts({ business: biz("nk"), rating: 1, language: "en", feedback: own });
    assert.deepEqual(r.drafts, [own]);
  } finally {
    if (saved !== undefined) process.env.ANTHROPIC_API_KEY = saved;
    resetClaudeClient();
  }
});

test("AI failure never blocks approval: the customer can still submit their own review", async () => {
  const db = makeFakeDb({});
  const { llm } = fakeClaude(() => sdkErr.payment());
  await assert.rejects(
    feedback(target(), { mode: "generate", visitorId: "visitor-0001", rating: 2, language: "en", feedback: "" }, db, { llm }),
    AppError,
  );
  const row = db.rvAiRequest.rows[0]!;
  assert.equal(row.success, false);
  assert.equal(row.error, "credits");
  const r = await approve(
    target(),
    { visitorId: "visitor-0001", rating: 2, language: "en", feedback: "", finalText: "I wrote this review myself.", edited: true, confirmed: true },
    db,
  );
  assert.equal(r.googleUrl, G);
});

// =================== time budget / retries ===================
function withEnv(vars: Record<string, string>, fn: () => Promise<void>) {
  return async () => {
    const saved = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));
    Object.assign(process.env, vars);
    try {
      await fn();
    } finally {
      for (const [k, v] of Object.entries(saved)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  };
}

test("each attempt sends its own timeout and disables SDK retries", withEnv({ REVIEW_AI_TIMEOUT_MS: "7000", REVIEW_AI_TOTAL_BUDGET_MS: "30000" }, async () => {
  const { llm, options } = fakeClaude(() => ({ text: json(D.en.pos) }));
  await generateDrafts({ business: biz("t1"), rating: 5, language: "en", feedback: "" }, { llm });
  assert.equal(options[0]!.maxRetries, 0);
  assert.equal(options[0]!.timeout, 7000);
}));

test("attempt timeout never exceeds what is left of the budget", withEnv({ REVIEW_AI_TIMEOUT_MS: "20000", REVIEW_AI_TOTAL_BUDGET_MS: "3000" }, async () => {
  const { llm, options } = fakeClaude(() => ({ text: json(D.en.pos) }));
  await generateDrafts({ business: biz("t2"), rating: 5, language: "en", feedback: "" }, { llm });
  assert.ok((options[0]!.timeout as number) <= 3000, String(options[0]!.timeout));
}));

test("no retry when the budget is nearly used up (slow first attempt)", withEnv({ REVIEW_AI_TOTAL_BUDGET_MS: "2000" }, async () => {
  const own = "The wait was very long and nobody said why.";
  const { llm, calls } = fakeClaude(async () => {
    await sleep(1700); // leaves 300 ms, below the 500 ms retry window
    return sdkErr.timeout();
  });
  const t0 = Date.now();
  const r = await generateDrafts({ business: biz("t3"), rating: 1, language: "en", feedback: own }, { llm });
  assert.equal(calls.length, 1);
  assert.deepEqual(r.drafts, [own], "falls back to the customer's words");
  assert.ok(Date.now() - t0 < 2500, `took ${Date.now() - t0} ms`);
}));

test("retry happens when enough budget is left, and the total stays within budget", withEnv({ REVIEW_AI_TOTAL_BUDGET_MS: "4000", REVIEW_AI_TIMEOUT_MS: "4000" }, async () => {
  const { llm, calls, options } = fakeClaude(async (_b, n) => {
    if (n === 1) {
      await sleep(1000);
      return sdkErr.timeout();
    }
    return { text: json(D.en.pos) };
  });
  const t0 = Date.now();
  const r = await generateDrafts({ business: biz("t4"), rating: 5, language: "en", feedback: "" }, { llm });
  assert.equal(calls.length, 2);
  assert.equal(r.drafts.length, 3);
  assert.ok((options[1]!.timeout as number) <= 3100, `second attempt capped by remaining budget: ${options[1]!.timeout}`);
  assert.ok(Date.now() - t0 < 4000);
}));

test("rate limit: short pause before the single retry", withEnv({ REVIEW_AI_TOTAL_BUDGET_MS: "20000" }, async () => {
  const at: number[] = [];
  const { llm } = fakeClaude((_b, n) => {
    at.push(Date.now());
    return n === 1 ? sdkErr.rate() : { text: json(D.en.pos) };
  });
  await generateDrafts({ business: biz("t5"), rating: 5, language: "en", feedback: "" }, { llm });
  assert.ok(at[1]! - at[0]! >= 900, `paused ${at[1]! - at[0]!} ms`);
}));

test("transform: retried once on a retryable error, never on auth", async () => {
  const a = fakeClaude((_b, n) => (n === 1 ? sdkErr.server() : { text: D.en.neg[0]!, usage: { input_tokens: 90, output_tokens: 40 } }));
  const r = await transformDraft({ kind: "shorten", text: D.en.neg[1]!, language: "en", rating: 1 }, { llm: a.llm });
  assert.equal(a.calls.length, 2);
  assert.deepEqual(r.usage, { inputTokens: 90, outputTokens: 40 });
  const b = fakeClaude(() => sdkErr.auth());
  await assert.rejects(transformDraft({ kind: "shorten", text: D.en.neg[1]!, language: "en", rating: 1 }, { llm: b.llm }), ReviewAiError);
  assert.equal(b.calls.length, 1);
});

// =================== existing behaviour kept ===================
test("history is soft: repeated identical output still returns drafts", async () => {
  const { llm } = fakeClaude(() => ({ text: json(D.en.neg) }));
  const input = { business: biz("h1"), rating: 1, language: "en" as const, feedback: "" };
  assert.equal((await generateDrafts(input, { llm })).drafts.length, 3);
  assert.equal((await generateDrafts(input, { llm })).drafts.length, 3);
});

test("history: recent drafts are sent to the model as 'do not reuse'", async () => {
  const { llm, calls } = fakeClaude(() => ({ text: json(D.en.pos) }));
  const input = { business: biz("h2"), rating: 5, language: "en" as const, feedback: "" };
  await generateDrafts(input, { llm });
  await generateDrafts(input, { llm });
  assert.match(calls[1]!.messages[0]!.content, /Do not reuse the wording of these earlier drafts/);
});

test("daily AI cap: rate-limit error after the cap, every request logged", async () => {
  process.env.REVIEW_AI_DAILY_CAP = "2";
  try {
    const db = makeFakeDb({});
    const { llm } = fakeClaude(() => ({ text: json(D.en.neg) }));
    const body = { mode: "generate" as const, visitorId: "visitor-0001", rating: 1, language: "en" as const, feedback: "late" };
    const t = target(); // the cap is per business
    await feedback(t, body, db, { llm });
    await feedback(t, body, db, { llm });
    await assert.rejects(feedback(t, body, db, { llm }), (e: unknown) => e instanceof AppError && e.code === "RATE_LIMITED");
    assert.equal(db.rvAiRequest.rows.length, 2);
  } finally {
    delete process.env.REVIEW_AI_DAILY_CAP;
  }
});

test("AI-history write failure does not hide the drafts", async () => {
  const db = makeFakeDb({});
  (db.rvAiRequest as unknown as Record<string, unknown>).create = async () => {
    throw new Error("db down");
  };
  const { llm } = fakeClaude(() => ({ text: json(D.en.neg) }));
  const r = await feedback(target(), { mode: "generate", visitorId: "visitor-0001", rating: 1, language: "en", feedback: "" }, db, { llm });
  assert.equal(r.drafts.length, 3);
});

// ---------- fixtures ----------
const G = "https://g.page/r/CabcDEF123/review";
function target(): PublicTarget {
  return {
    tenantId: "t1",
    business: {
      id: `b-${Math.random().toString(36).slice(2)}`,
      name: "Acme Dental",
      category: null,
      description: null,
      logoUrl: null,
      defaultLanguage: "en",
      googleReviewUrl: G,
      services: [],
      socialLinks: [],
    },
    qr: { id: "q9", campaignId: null },
    campaign: null,
  };
}
