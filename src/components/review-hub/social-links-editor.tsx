"use client";
import type { ReactNode } from "react";
import { Plus, X } from "lucide-react";
import {
  PLATFORM,
  SOCIAL_PLATFORMS,
  type SocialPlatform,
} from "@/lib/review-hub/social-platforms";
import { Input } from "@/components/dashboard/field";
import { SocialLogo } from "./social-logo";

export interface SocialRow {
  platform: SocialPlatform;
  url: string;
}

/** One row per platform: logo, input with placeholder, inline error, remove. */
export function SocialLinksEditor({
  rows,
  onChange,
  errors,
  maxRows,
  limitNote,
}: {
  rows: SocialRow[];
  onChange: (rows: SocialRow[]) => void;
  /** Keyed by platform. */
  errors?: Partial<Record<SocialPlatform, string>>;
  /** Plan cap on links. null/undefined = no cap. */
  maxRows?: number | null;
  /** Shown instead of the add buttons once the cap is reached. */
  limitNote?: ReactNode;
}) {
  const used = new Set(rows.map((r) => r.platform));
  const capped = typeof maxRows === "number" && rows.length >= maxRows;
  const available = capped ? [] : SOCIAL_PLATFORMS.filter((p) => !used.has(p));

  return (
    <div className="space-y-1.5">
      {rows.length === 0 && (
        <p className="text-[11px] text-slate-500">No social links yet. Add the ones customers should see.</p>
      )}
      {rows.map((row) => (
        <div key={row.platform}>
          <div className="flex items-center gap-2">
            <SocialLogo platform={row.platform} size="xs" />
            <div className="min-w-0 flex-1">
              <Input
                compact
                aria-label={`${PLATFORM[row.platform].label} link`}
                value={row.url}
                invalid={Boolean(errors?.[row.platform])}
                placeholder={PLATFORM[row.platform].placeholder}
                onChange={(e) =>
                  onChange(rows.map((r) => (r.platform === row.platform ? { ...r, url: e.target.value } : r)))
                }
              />
            </div>
            <button
              type="button"
              aria-label={`Remove ${PLATFORM[row.platform].label}`}
              onClick={() => onChange(rows.filter((r) => r.platform !== row.platform))}
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-red-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          {errors?.[row.platform] && (
            <p className="ml-8 mt-0.5 text-[11px] font-medium text-red-600">{errors[row.platform]}</p>
          )}
        </div>
      ))}
      {available.length > 0 && (
        <div className="flex flex-wrap gap-1 pt-1">
          {available.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onChange([...rows, { platform: p, url: "" }])}
              className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10.5px] font-medium text-slate-600 hover:bg-slate-50"
            >
              <Plus className="h-2.5 w-2.5" /> {PLATFORM[p].label}
            </button>
          ))}
        </div>
      )}
      {capped && limitNote && <div className="pt-1">{limitNote}</div>}
    </div>
  );
}