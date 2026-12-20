/**
 * AI Content Studio.
 *
 * First-class generators for the marketing content a local business needs:
 * business descriptions, FAQs, SEO copy, blog drafts, social captions,
 * headlines, and marketing ideas. Every generation is grounded in the tenant's
 * Business Personality (brand voice + offering) via getKnowledge(), and saved
 * to AiContentDraft so results are a browsable library rather than throwaway.
 */

import { AiContentKind, type AiContentDraft } from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { geminiService } from "@/server/services/ai/gemini.service";
import { businessPersonalityService } from "@/server/services/businessPersonality.service";
import type { BusinessKnowledge } from "@/server/ai/personality.types";
import { AppError, NotFoundError } from "@/server/utils/errors";
import {
  buildPagedResult,
  parsePagination,
} from "@/server/utils/pagination";
import type { AuthContext } from "@/server/auth/requireSession";

export interface ContentDraftDto {
  id: string;
  kind: AiContentKind;
  title: string | null;
  prompt: string | null;
  output: string;
  meta: unknown;
  source: string;
  pinned: boolean;
  createdAt: string;
}

function toDto(d: AiContentDraft): ContentDraftDto {
  return {
    id: d.id,
    kind: d.kind,
    title: d.title,
    prompt: d.prompt,
    output: d.output,
    meta: d.meta ?? null,
    source: d.source,
    pinned: d.pinned,
    createdAt: d.createdAt.toISOString(),
  };
}

function brandContext(k: BusinessKnowledge): string {
  const p: string[] = [];
  p.push(`Business: ${k.identity.businessName}${k.identity.industry ? ` (${k.identity.industry})` : ""}.`);
  if (k.identity.businessType) p.push(`Type: ${k.identity.businessType}.`);
  if (k.identity.city) p.push(`City: ${k.identity.city}.`);
  if (k.identity.shortDescription) p.push(`About: ${k.identity.shortDescription}`);
  if (k.identity.uniqueness) p.push(`Unique: ${k.identity.uniqueness}`);
  if (k.offering.services.length) p.push(`Services: ${k.offering.services.join(", ")}.`);
  if (k.offering.products.length) p.push(`Products: ${k.offering.products.join(", ")}.`);
  if (k.offering.usp) p.push(`USP: ${k.offering.usp}`);
  if (k.offering.guarantees) p.push(`Guarantees: ${k.offering.guarantees}`);
  if (k.voice.communicationStyles.length) p.push(`Voice: ${k.voice.communicationStyles.join(", ")}.`);
  if (k.voice.values.length) p.push(`Values: ${k.voice.values.join(", ")}.`);
  if (k.restrictions.neverSay.length) p.push(`Never say: ${k.restrictions.neverSay.join("; ")}.`);
  return p.join("\n");
}

interface GenInput {
  kind: AiContentKind;
  brief?: string;
  tone?: string;
  keywords?: string[];
}

interface GenResult {
  output: string;
  meta: Record<string, unknown>;
  title: string | null;
}

const SYSTEM =
  "You are an expert local-business marketing copywriter. Write in the brand's voice, stay factual (never invent prices, awards, or specifics not provided), and return exactly the requested JSON.";

async function runGeneration(k: BusinessKnowledge, input: GenInput): Promise<GenResult> {
  const ctx = brandContext(k);
  const tone = input.tone?.trim() || k.voice.communicationStyles.join(", ") || "warm and professional";
  const brief = input.brief?.trim();

  switch (input.kind) {
    case AiContentKind.BUSINESS_DESCRIPTION: {
      const r = await geminiService.generateJson<{ short: string; long: string; tagline: string }>(
        `${ctx}\n\nWrite a business description. Tone: ${tone}.${brief ? ` Focus: ${brief}.` : ""}\n` +
          `Return JSON { "tagline": string (max 12 words), "short": string (1-2 sentences, ~250 chars, for Google Business Profile), "long": string (2-3 short paragraphs for a website About section) }.`,
        { systemInstruction: SYSTEM, temperature: 0.8, maxOutputTokens: 900 },
      );
      return {
        title: r.tagline ?? "Business description",
        output: `${r.short}\n\n${r.long}`,
        meta: { tagline: r.tagline, short: r.short, long: r.long },
      };
    }
    case AiContentKind.FAQ: {
      const r = await geminiService.generateJson<{ faqs: Array<{ question: string; answer: string }> }>(
        `${ctx}\n\nWrite frequently asked questions and answers.${brief ? ` Focus: ${brief}.` : ""} Tone: ${tone}.\n` +
          `Return JSON { "faqs": [{ "question": string, "answer": string }] } with 6-10 genuinely useful FAQs for this business.`,
        { systemInstruction: SYSTEM, temperature: 0.6, maxOutputTokens: 1400 },
      );
      const faqs = Array.isArray(r.faqs) ? r.faqs.slice(0, 12) : [];
      return {
        title: "FAQ",
        output: faqs.map((f) => `Q: ${f.question}\nA: ${f.answer}`).join("\n\n"),
        meta: { faqs },
      };
    }
    case AiContentKind.SEO_CONTENT: {
      const r = await geminiService.generateJson<{
        metaTitle: string;
        metaDescription: string;
        keywords: string[];
        content: string;
      }>(
        `${ctx}\n\nWrite SEO content${brief ? ` for: ${brief}` : ""}. Tone: ${tone}.` +
          (input.keywords?.length ? ` Target keywords: ${input.keywords.join(", ")}.` : "") +
          `\nReturn JSON { "metaTitle": string (50-60 chars), "metaDescription": string (140-160 chars), "keywords": string[] (8-12), "content": string (2-3 optimized paragraphs) }.`,
        { systemInstruction: SYSTEM, temperature: 0.6, maxOutputTokens: 1400 },
      );
      return {
        title: r.metaTitle ?? "SEO content",
        output: `${r.content}`,
        meta: { metaTitle: r.metaTitle, metaDescription: r.metaDescription, keywords: r.keywords },
      };
    }
    case AiContentKind.BLOG_POST: {
      const r = await geminiService.generateJson<{ title: string; body: string; excerpt: string }>(
        `${ctx}\n\nWrite a blog post${brief ? ` about: ${brief}` : ""}. Tone: ${tone}.\n` +
          `Return JSON { "title": string, "excerpt": string (1 sentence), "body": string (500-800 words, plain text with paragraph breaks, no markdown headers) }.`,
        { systemInstruction: SYSTEM, temperature: 0.8, maxOutputTokens: 2000 },
      );
      return { title: r.title ?? "Blog post", output: r.body, meta: { title: r.title, excerpt: r.excerpt } };
    }
    case AiContentKind.SOCIAL_CAPTION: {
      const r = await geminiService.generateJson<{ caption: string; hashtags: string[] }>(
        `${ctx}\n\nWrite a social media caption${brief ? ` about: ${brief}` : ""}. Tone: ${tone}.\n` +
          `Return JSON { "caption": string (engaging, 1-3 sentences), "hashtags": string[] (5-8 relevant, no # symbol) }.`,
        { systemInstruction: SYSTEM, temperature: 0.9, maxOutputTokens: 500 },
      );
      const tags = (r.hashtags ?? []).map((h) => (h.startsWith("#") ? h : `#${h}`));
      return { title: "Social caption", output: `${r.caption}\n\n${tags.join(" ")}`, meta: { caption: r.caption, hashtags: tags } };
    }
    case AiContentKind.HEADLINE: {
      const r = await geminiService.generateJson<{ headlines: string[] }>(
        `${ctx}\n\nWrite marketing headlines${brief ? ` for: ${brief}` : ""}. Tone: ${tone}.\n` +
          `Return JSON { "headlines": string[] } with 8 punchy options.`,
        { systemInstruction: SYSTEM, temperature: 0.9, maxOutputTokens: 600 },
      );
      const headlines = r.headlines ?? [];
      return { title: "Headlines", output: headlines.map((h, i) => `${i + 1}. ${h}`).join("\n"), meta: { headlines } };
    }
    case AiContentKind.MARKETING_IDEA: {
      const r = await geminiService.generateJson<{ ideas: Array<{ title: string; detail: string }> }>(
        `${ctx}\n\nSuggest marketing ideas${brief ? ` around: ${brief}` : ""}.\n` +
          `Return JSON { "ideas": [{ "title": string, "detail": string }] } with 6 concrete, low-cost ideas for this local business.`,
        { systemInstruction: SYSTEM, temperature: 0.9, maxOutputTokens: 1200 },
      );
      const ideas = r.ideas ?? [];
      return {
        title: "Marketing ideas",
        output: ideas.map((i) => `• ${i.title}: ${i.detail}`).join("\n"),
        meta: { ideas },
      };
    }
    case AiContentKind.CUSTOM:
    default: {
      const text = await geminiService.generateText(
        `${ctx}\n\nTask: ${brief || "Write marketing copy for this business."}\nTone: ${tone}. Return only the finished copy, no preamble.`,
        { systemInstruction: SYSTEM, temperature: 0.8, maxOutputTokens: 1400 },
      );
      return { title: brief ? brief.slice(0, 80) : "Custom content", output: text, meta: {} };
    }
  }
}

export const aiContentService = {
  async generate(ctx: AuthContext, input: GenInput): Promise<ContentDraftDto> {
    if (!geminiService.isEnabled()) {
      throw new AppError(
        "VALIDATION_ERROR",
        "AI content generation requires Gemini to be configured (set GEMINI_API_KEY).",
        400,
      );
    }
    const knowledge = await businessPersonalityService.getKnowledge(ctx);
    const result = await runGeneration(knowledge, input);

    const saved = await prisma.aiContentDraft.create({
      data: {
        tenantId: ctx.tenantId,
        kind: input.kind,
        title: result.title,
        prompt: input.brief ?? null,
        output: result.output,
        meta: result.meta as object,
        source: "ai",
        createdById: ctx.userId,
      },
    });
    return toDto(saved);
  },

  async list(ctx: AuthContext, query: URLSearchParams) {
    const pagination = parsePagination(query);
    const kindParam = query.get("kind");
    const kind =
      kindParam && kindParam in AiContentKind ? (kindParam as AiContentKind) : undefined;

    const where = { tenantId: ctx.tenantId, ...(kind ? { kind } : {}) };
    const [items, total] = await prisma.$transaction([
      prisma.aiContentDraft.findMany({
        where,
        orderBy: [{ pinned: "desc" }, { createdAt: "desc" }],
        skip: (pagination.page - 1) * pagination.pageSize,
        take: pagination.pageSize,
      }),
      prisma.aiContentDraft.count({ where }),
    ]);
    return buildPagedResult(items.map(toDto), total, pagination);
  },

  async remove(ctx: AuthContext, id: string): Promise<void> {
    const res = await prisma.aiContentDraft.deleteMany({
      where: { id, tenantId: ctx.tenantId },
    });
    if (res.count === 0) throw new NotFoundError("Content not found");
  },

  async setPinned(ctx: AuthContext, id: string, pinned: boolean): Promise<ContentDraftDto> {
    const existing = await prisma.aiContentDraft.findFirst({
      where: { id, tenantId: ctx.tenantId },
    });
    if (!existing) throw new NotFoundError("Content not found");
    const updated = await prisma.aiContentDraft.update({ where: { id }, data: { pinned } });
    return toDto(updated);
  },
};
