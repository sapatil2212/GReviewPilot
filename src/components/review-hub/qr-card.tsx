"use client";
import type { ReactNode } from "react";
import { Copy, Download, ExternalLink, Printer, Share2, Trash2 } from "lucide-react";
import { GhostButton } from "./ui";

export function QrCard({
  imageSrc,
  label,
  subtitle,
  chips,
  stats,
  warning,
  extra,
  onCopy,
  openHref,
  pngHref,
  svgHref,
  onPrint,
  onShare,
  onDelete,
  inactive,
}: {
  imageSrc: string;
  label: string;
  subtitle: string;
  chips?: ReactNode;
  stats: ReactNode;
  warning?: ReactNode;
  extra?: ReactNode;
  onCopy: () => void;
  openHref: string;
  pngHref: string;
  svgHref: string;
  onPrint: () => void;
  onShare: () => void;
  onDelete: () => void;
  inactive?: boolean;
}) {
  return (
    <div className={"rounded-2xl border bg-white p-4 " + (inactive ? "border-slate-200 opacity-70" : "border-slate-200")}>
      <div className="flex gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imageSrc}
          alt={`QR code for ${label}`}
          width={112}
          height={112}
          loading="lazy"
          className="h-28 w-28 shrink-0 rounded-xl border border-slate-200 bg-white"
        />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold text-slate-900">{label}</h3>
          <p className="truncate text-xs text-slate-500">{subtitle}</p>
          {chips && <div className="mt-2 flex flex-wrap gap-1.5">{chips}</div>}
          <div className="mt-2 text-xs text-slate-600">{stats}</div>
          {extra}
        </div>
      </div>
      {warning && (
        <div className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">{warning}</div>
      )}
      <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
        <GhostButton onClick={onCopy}>
          <Copy className="h-3.5 w-3.5" /> Copy link
        </GhostButton>
        <a
          href={openHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ExternalLink className="h-3.5 w-3.5" /> Open
        </a>
        <a
          href={pngHref}
          download
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Download className="h-3.5 w-3.5" /> PNG
        </a>
        <a
          href={svgHref}
          download
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Download className="h-3.5 w-3.5" /> SVG
        </a>
        <GhostButton onClick={onPrint}>
          <Printer className="h-3.5 w-3.5" /> Print poster
        </GhostButton>
        <GhostButton onClick={onShare}>
          <Share2 className="h-3.5 w-3.5" /> Share
        </GhostButton>
        <GhostButton onClick={onDelete} className="ml-auto text-red-600" aria-label={`Delete ${label}`}>
          <Trash2 className="h-3.5 w-3.5" /> Delete
        </GhostButton>
      </div>
    </div>
  );
}