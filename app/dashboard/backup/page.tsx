"use client";

/**
 * /dashboard/backup — export a full JSON archive of the workspace, or restore
 * a previously exported archive (safe fields only).
 */

import { useRef, useState } from "react";
import { Download, Loader2, RotateCcw, Shield } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/dashboard/page-header";
import { useApi } from "@/lib/api/useApi";
import { apiFetch } from "@/lib/fetcher";

interface BackupMeta {
  id: string;
  status: string;
  sizeBytes: number;
  counts: Record<string, number> | null;
  note: string | null;
  createdAt: string;
  restoredAt: string | null;
}

function useBackupList() {
  return useApi(
    () => apiFetch<{ items: BackupMeta[] }>("/api/private/backup").then((r) => r.data),
    [],
  );
}

export default function BackupPage() {
  const list = useBackupList();
  const [exporting, setExporting] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  function fmtBytes(b: number) {
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / 1024 / 1024).toFixed(2)} MB`;
  }

  async function exportBackup() {
    setExporting(true);
    try {
      const res = await fetch("/api/private/backup", { method: "POST" });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error?.message ?? "Export failed");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `workspace-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      await list.refresh();
      toast.success("Backup downloaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Export failed");
    } finally {
      setExporting(false);
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!confirm(`Restore data from "${file.name}"? This will overwrite your workspace settings, profile, locations, review tags, and QR codes. Reviews and media are not affected.`)) {
      e.target.value = "";
      return;
    }
    setRestoring(true);
    try {
      const text = await file.text();
      const archive = JSON.parse(text);
      const result = await apiFetch<{ restored: Record<string, number> }>(
        "/api/private/backup/restore",
        { method: "POST", body: JSON.stringify(archive) },
      );
      await list.refresh();
      const counts = result.data.restored;
      toast.success(
        `Restore complete: ${counts.locations ?? 0} locations, ${counts.reviewTags ?? 0} tags, ${counts.qrCodes ?? 0} QR codes.`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Restore failed");
    } finally {
      setRestoring(false);
      e.target.value = "";
    }
  }

  return (
    <>
      <PageHeader
        title="Backup & Restore"
        description="Export your workspace data as a JSON archive or restore from a previous backup."
        breadcrumbs={[{ label: "Backup & Restore" }]}
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={exportBackup}
              disabled={exporting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {exporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              Export backup
            </button>
            <button
              onClick={() => fileRef.current?.click()}
              disabled={restoring}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              {restoring ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RotateCcw className="h-3.5 w-3.5" />
              )}
              Restore
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={handleFileSelect}
            />
          </div>
        }
      />

      {/* Info box */}
      <div className="mb-4 rounded-2xl border border-blue-200 bg-blue-50 p-4">
        <div className="flex items-start gap-2.5">
          <Shield className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
          <div className="text-[12.5px] text-blue-800 space-y-1">
            <p className="font-semibold">What&apos;s included in an export</p>
            <ul className="space-y-0.5 text-blue-700">
              <li>• Workspace settings, branding, contact info</li>
              <li>• Business profile, categories, attributes</li>
              <li>• All locations (settings and hours)</li>
              <li>• Review tags and QR codes</li>
              <li>• All synced reviews and Google Posts (read-only)</li>
            </ul>
            <p className="mt-2 font-semibold">What restore rewrites</p>
            <p className="text-blue-700">Settings, profile, locations, review tags, QR codes. Reviews and media are not affected — they re-sync from Google.</p>
          </div>
        </div>
      </div>

      {/* History */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h3 className="mb-3 text-sm font-semibold text-slate-900">Backup history</h3>
        {list.loading ? (
          <div className="flex justify-center py-6">
            <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
          </div>
        ) : (list.data?.items.length ?? 0) === 0 ? (
          <p className="text-xs text-slate-500">No backups yet. Click &ldquo;Export backup&rdquo; to create one.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[11px]">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-500">
                  <th className="py-1.5 pr-3 font-semibold">Date</th>
                  <th className="py-1.5 pr-3 font-semibold">Size</th>
                  <th className="py-1.5 pr-3 font-semibold">Contents</th>
                  <th className="py-1.5 pr-3 font-semibold">Restored</th>
                  <th className="py-1.5 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {list.data!.items.map((b) => (
                  <tr key={b.id} className="border-b border-slate-50">
                    <td className="py-1.5 pr-3 text-slate-700">
                      {new Date(b.createdAt).toLocaleString()}
                    </td>
                    <td className="py-1.5 pr-3 text-slate-500">{fmtBytes(b.sizeBytes)}</td>
                    <td className="py-1.5 pr-3 text-slate-500">
                      {b.counts
                        ? Object.entries(b.counts)
                            .filter(([, v]) => v > 0)
                            .map(([k, v]) => `${v} ${k}`)
                            .join(", ")
                        : "—"}
                    </td>
                    <td className="py-1.5 pr-3 text-slate-500">
                      {b.restoredAt ? new Date(b.restoredAt).toLocaleDateString() : "—"}
                    </td>
                    <td className="py-1.5">
                      <span
                        className={
                          "rounded-full px-1.5 py-0.5 text-[9px] font-semibold " +
                          (b.status === "READY"
                            ? "bg-emerald-100 text-emerald-700"
                            : b.status === "RESTORED"
                              ? "bg-blue-100 text-blue-700"
                              : "bg-slate-200 text-slate-600")
                        }
                      >
                        {b.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
