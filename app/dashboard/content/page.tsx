"use client";

/**
 * /dashboard/content — AI Content Studio.
 *
 * Generate on-brand marketing content (descriptions, FAQs, SEO copy, blog
 * drafts, captions, headlines, ideas) grounded in the workspace's Business
 * Personality, and keep a searchable library of what was produced.
 */

import { useState } from "react";
import { Copy, Loader2, Pin, PinOff, Sparkles, Trash2, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/dashboard/page-header";
import { EmptyState } from "@/components/dashboard/empty-state";
import { Field, Input, Select, Textarea } from "@/components/dashboard/field";
import { useApi } from "@/lib/api/useApi";
import { contentApi, type ContentDraftDto, type ContentKind } from "@/lib/api/content";
import { ApiClientError } from "@/lib/fetcher";

const KINDS: Array<{ value: ContentKind; label: string }> = [
  { value: "BUSINESS_DESCRIPTION", label: "Business description" },
  { value: "FAQ", label: "FAQ" },
  { value: "SEO_CONTENT", label: "SEO content" },
  { value: "BLOG_POST", label: "Blog post" },
  { value: "SOCIAL_CAPTION", label: "Social caption" },
  { value: "HEADLINE", label: "Headlines" },
  { value: "MARKETING_IDEA", label: "Marketing ideas" },
  { value: "CUSTOM", label: "Custom" },
];

export default function ContentStudioPage() {
  const [kind, setKind] = useState<ContentKind>("BUSINESS_DESCRIPTION");
  const [brief, setBrief] = useState("");
  const [tone, setTone] = useState("");
  const [keywords, setKeywords] = useState("");
  const [generating, setGenerating] = useState(false);
  const [result, setResult] = useState<ContentDraftDto | null>(null);
  const [filter, setFilter] = useState<ContentKind | "">("");

  const library = useApi(
    () => contentApi.list({ kind: filter || undefined, pageSize: 30 }),
    [filter],
  );

  async function generate() {
    setGenerating(true);
    try {
      const draft = await contentApi.generate({
        kind,
        brief: brief.trim() || undefined,
        tone: tone.trim() || undefined,
        keywords: kind === "SEO_CONTENT" && keywords.trim() ? keywords.split(",").map((k) => k.trim()).filter(Boolean) : undefined,
      });
      setResult(draft);
      await library.refresh();
      toast.success("Content generated");
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Generation failed");
    } finally {
      setGenerating(false);
    }
  }

  function copy(text: string) {
    navigator.clipboard.writeText(text).then(
      () => toast.success("Copied"),
      () => toast.error("Copy failed"),
    );
  }

  async function togglePin(d: ContentDraftDto) {
    await contentApi.setPinned(d.id, !d.pinned).catch(() => null);
    await library.refresh();
  }

  async function remove(id: string) {
    await contentApi.remove(id).catch(() => null);
    if (result?.id === id) setResult(null);
    await library.refresh();
  }

  return (
    <>
      <PageHeader
        title="AI Content Studio"
        description="Generate on-brand descriptions, FAQs, SEO copy, blog posts, captions, and more — in your business voice."
        breadcrumbs={[{ label: "AI Content Studio" }]}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Generator */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <Wand2 className="h-4 w-4 text-blue-500" /> Generate
          </h3>
          <div className="space-y-3">
            <Field label="Content type">
              <Select value={kind} onChange={(e) => setKind(e.target.value as ContentKind)}>
                {KINDS.map((k) => (
                  <option key={k.value} value={k.value}>{k.label}</option>
                ))}
              </Select>
            </Field>
            <Field label="Brief" hint="what it's about (optional)">
              <Textarea
                rows={3}
                value={brief}
                onChange={(e) => setBrief(e.target.value)}
                placeholder="e.g. Emphasize our same-day service and 20 years of experience"
              />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Tone" hint="optional">
                <Input value={tone} onChange={(e) => setTone(e.target.value)} placeholder="friendly, expert…" />
              </Field>
              {kind === "SEO_CONTENT" && (
                <Field label="Keywords" hint="comma-separated">
                  <Input value={keywords} onChange={(e) => setKeywords(e.target.value)} placeholder="dentist pune, …" />
                </Field>
              )}
            </div>
            <button
              onClick={generate}
              disabled={generating}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {generating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              Generate content
            </button>
          </div>
        </section>

        {/* Result */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Result</h3>
            {result && (
              <button onClick={() => copy(result.output)} className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:underline">
                <Copy className="h-3 w-3" /> Copy
              </button>
            )}
          </div>
          {generating ? (
            <div className="flex h-40 items-center justify-center text-slate-400"><Loader2 className="h-5 w-5 animate-spin" /></div>
          ) : !result ? (
            <div className="flex h-40 items-center justify-center text-center text-xs text-slate-400">
              Generated content will appear here.
            </div>
          ) : (
            <div className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-[13px] leading-relaxed text-slate-800">
              {result.output}
            </div>
          )}
        </section>
      </div>

      {/* Library */}
      <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">Content library</h3>
          <Select value={filter} onChange={(e) => setFilter(e.target.value as ContentKind | "")} className="max-w-[12rem]" compact>
            <option value="">All types</option>
            {KINDS.map((k) => (
              <option key={k.value} value={k.value}>{k.label}</option>
            ))}
          </Select>
        </div>
        {library.loading ? (
          <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>
        ) : (library.data?.items.length ?? 0) === 0 ? (
          <EmptyState icon={Sparkles} title="Nothing saved yet" description="Generated content is saved here automatically." />
        ) : (
          <ul className="space-y-2">
            {library.data!.items.map((d) => (
              <li key={d.id} className="rounded-lg border border-slate-200 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                        {KINDS.find((k) => k.value === d.kind)?.label ?? d.kind}
                      </span>
                      {d.title && <span className="truncate text-[12.5px] font-semibold text-slate-800">{d.title}</span>}
                    </div>
                    <p className="mt-1 line-clamp-2 whitespace-pre-wrap text-[11.5px] text-slate-600">{d.output}</p>
                    <div className="mt-1 text-[10px] text-slate-400">{new Date(d.createdAt).toLocaleString()}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button onClick={() => copy(d.output)} className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" title="Copy"><Copy className="h-3.5 w-3.5" /></button>
                    <button onClick={() => togglePin(d)} className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" title={d.pinned ? "Unpin" : "Pin"}>
                      {d.pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
                    </button>
                    <button onClick={() => remove(d.id)} className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600" title="Delete"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
