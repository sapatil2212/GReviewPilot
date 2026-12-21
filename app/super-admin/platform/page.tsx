"use client";

/**
 * /super-admin/platform — global platform settings, marketing CMS blocks,
 * and broadcast announcements (fan out to tenant notification feeds).
 */

import { useEffect, useState } from "react";
import { SlidersHorizontal, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/fetcher";
import { useApi } from "@/lib/api/useApi";

type Tab = "settings" | "content" | "announcements";

export default function PlatformPage() {
  const [tab, setTab] = useState<Tab>("settings");
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white flex items-center gap-2">
          <SlidersHorizontal className="h-5 w-5 text-blue-400" />
          <span>Platform Controls</span>
        </h1>
        <p className="text-xs text-slate-400 mt-0.5">
          Live global settings, marketing content blocks, and workspace broadcast announcements.
        </p>
      </div>
      <div className="flex gap-2 border-b border-slate-800">
        {(["settings", "content", "announcements"] as Tab[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={
              "-mb-px border-b-2 px-3.5 py-2 text-xs font-semibold capitalize transition " +
              (tab === t
                ? "border-blue-500 text-blue-400"
                : "border-transparent text-slate-400 hover:text-slate-200")
            }
          >
            {t}
          </button>
        ))}
      </div>
      {tab === "settings" && <SettingsTab />}
      {tab === "content" && <ContentTab />}
      {tab === "announcements" && <AnnouncementsTab />}
    </div>
  );
}

function SettingsTab() {
  const settings = useApi(
    () => apiFetch<{ settings: Record<string, unknown> }>("/api/super-admin/settings").then((r) => r.data),
    [],
  );
  const [saving, setSaving] = useState<string | null>(null);

  async function save(key: string, value: unknown) {
    setSaving(key);
    try {
      await apiFetch("/api/super-admin/settings", {
        method: "PUT",
        body: JSON.stringify({ key, value }),
      });
      await settings.refresh();
      toast.success("Platform setting updated");
    } catch {
      toast.error("Could not save setting");
    } finally {
      setSaving(null);
    }
  }

  if (settings.loading && !settings.data) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-xs text-slate-400 flex items-center gap-2">
        <RefreshCw className="h-4 w-4 animate-spin text-blue-400" />
        <span>Loading platform settings…</span>
      </div>
    );
  }

  const s = settings.data?.settings ?? {};
  return (
    <div className="max-w-xl space-y-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-lg">
      <Toggle
        label="Maintenance mode"
        description="Flags the platform as undergoing maintenance"
        checked={Boolean(s.maintenanceMode)}
        disabled={saving === "maintenanceMode"}
        onChange={(v) => void save("maintenanceMode", v)}
      />
      <Toggle
        label="Allow self-serve signups"
        description="Controls whether new users can sign up via /auth (manual Super Admin onboarding still works)"
        checked={s.allowSignups !== false}
        disabled={saving === "allowSignups"}
        onChange={(v) => void save("allowSignups", v)}
      />
      <NumberRow
        label="Default trial days"
        description="Trial length assigned to new self-serve trial signups"
        value={Number(s.defaultTrialDays ?? 7)}
        disabled={saving === "defaultTrialDays"}
        onSave={(v) => void save("defaultTrialDays", v)}
      />
      <TextRow
        label="Support email"
        description="Platform-wide support contact email"
        value={String(s.supportEmail ?? "")}
        disabled={saving === "supportEmail"}
        onSave={(v) => void save("supportEmail", v)}
      />
    </div>
  );
}

function ContentTab() {
  const content = useApi(
    () =>
      apiFetch<{
        items: Array<{ id: string; key: string; title: string | null; type: string; body: unknown; status: string }>;
      }>("/api/super-admin/content").then((r) => r.data),
    [],
  );
  const [form, setForm] = useState({ key: "", title: "", type: "block", text: "", status: "DRAFT" });
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!form.key.trim()) {
      toast.error("Key is required");
      return;
    }
    setSaving(true);
    try {
      await apiFetch("/api/super-admin/content", {
        method: "POST",
        body: JSON.stringify({
          key: form.key.trim(),
          title: form.title || undefined,
          type: form.type,
          body: { text: form.text },
          status: form.status,
        }),
      });
      setForm({ key: "", title: "", type: "block", text: "", status: "DRAFT" });
      await content.refresh();
      toast.success("Content block saved");
    } catch {
      toast.error("Could not save");
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    await apiFetch(`/api/super-admin/content/${id}`, { method: "DELETE" }).catch(() => null);
    await content.refresh();
    toast.success("Content block deleted");
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-lg">
        <h2 className="mb-3 text-sm font-semibold text-white">New / Update Content Block</h2>
        <div className="space-y-2.5 text-xs">
          <Input placeholder="key (e.g. home.hero)" value={form.key} onChange={(v) => setForm({ ...form, key: v })} />
          <Input placeholder="title" value={form.title} onChange={(v) => setForm({ ...form, title: v })} />
          <div className="flex gap-2">
            <Input placeholder="type" value={form.type} onChange={(v) => setForm({ ...form, type: v })} />
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200"
            >
              <option value="DRAFT">DRAFT</option>
              <option value="PUBLISHED">PUBLISHED</option>
            </select>
          </div>
          <textarea
            placeholder="content text"
            rows={4}
            value={form.text}
            onChange={(e) => setForm({ ...form, text: e.target.value })}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200"
          />
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving}
            className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
          >
            Save block
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-lg">
        <h2 className="mb-3 text-sm font-semibold text-white">Content Blocks</h2>
        <ul className="space-y-2">
          {content.data?.items.map((c) => (
            <li key={c.id} className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/50 px-3 py-2.5">
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-white">{c.key}</div>
                <div className="text-[10.5px] text-slate-500">{c.type} · {c.status}</div>
              </div>
              <button type="button" onClick={() => void remove(c.id)} className="text-[11px] text-rose-400 hover:underline">
                Delete
              </button>
            </li>
          ))}
          {(content.data?.items.length ?? 0) === 0 && (
            <li className="py-6 text-center text-xs text-slate-500">No content blocks yet.</li>
          )}
        </ul>
      </div>
    </div>
  );
}

function AnnouncementsTab() {
  const list = useApi(
    () =>
      apiFetch<{
        items: Array<{ id: string; title: string; audience: string; level: string; publishedAt: string | null; deliveredCount: number }>;
      }>("/api/super-admin/announcements").then((r) => r.data),
    [],
  );
  const [form, setForm] = useState({ title: "", body: "", level: "INFO", audience: "ALL" });
  const [busy, setBusy] = useState(false);

  async function create() {
    if (!form.title.trim() || !form.body.trim()) {
      toast.error("Title and body required");
      return;
    }
    setBusy(true);
    try {
      await apiFetch("/api/super-admin/announcements", { method: "POST", body: JSON.stringify(form) });
      setForm({ title: "", body: "", level: "INFO", audience: "ALL" });
      await list.refresh();
      toast.success("Announcement draft created");
    } catch {
      toast.error("Could not create announcement");
    } finally {
      setBusy(false);
    }
  }

  async function publish(id: string) {
    try {
      const { message } = await apiFetch(`/api/super-admin/announcements/${id}/publish`, { method: "POST" });
      await list.refresh();
      toast.success(message ?? "Broadcast published to workspaces");
    } catch {
      toast.error("Publish failed");
    }
  }

  async function remove(id: string) {
    await apiFetch(`/api/super-admin/announcements/${id}`, { method: "DELETE" }).catch(() => null);
    await list.refresh();
    toast.success("Announcement deleted");
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-lg">
        <h2 className="mb-3 text-sm font-semibold text-white">New Broadcast Announcement</h2>
        <div className="space-y-2.5 text-xs">
          <Input placeholder="title" value={form.title} onChange={(v) => setForm({ ...form, title: v })} />
          <textarea
            placeholder="message"
            rows={3}
            value={form.body}
            onChange={(e) => setForm({ ...form, body: e.target.value })}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200"
          />
          <div className="flex gap-2">
            <select
              value={form.level}
              onChange={(e) => setForm({ ...form, level: e.target.value })}
              className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200"
            >
              {["INFO", "SUCCESS", "WARNING", "CRITICAL"].map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
            <select
              value={form.audience}
              onChange={(e) => setForm({ ...form, audience: e.target.value })}
              className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200"
            >
              {["ALL", "ACTIVE", "TRIAL", "PAID"].map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={() => void create()}
            disabled={busy}
            className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
          >
            Create draft
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-lg">
        <h2 className="mb-3 text-sm font-semibold text-white">Announcements</h2>
        <ul className="space-y-2">
          {list.data?.items.map((a) => (
            <li key={a.id} className="rounded-xl border border-slate-800 bg-slate-950/50 px-3 py-2.5">
              <div className="flex items-center justify-between">
                <div className="truncate text-xs font-semibold text-white">{a.title}</div>
                <span className="text-[10px] text-slate-400">{a.audience} · {a.level}</span>
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[10.5px] text-slate-500">
                <span>{a.publishedAt ? `Delivered to ${a.deliveredCount} workspaces` : "Draft"}</span>
                <div className="flex gap-3">
                  <button type="button" onClick={() => void publish(a.id)} className="text-blue-400 hover:underline">
                    {a.publishedAt ? "Re-send" : "Publish"}
                  </button>
                  <button type="button" onClick={() => void remove(a.id)} className="text-rose-400 hover:underline">
                    Delete
                  </button>
                </div>
              </div>
            </li>
          ))}
          {(list.data?.items.length ?? 0) === 0 && (
            <li className="py-6 text-center text-xs text-slate-500">No announcements yet.</li>
          )}
        </ul>
      </div>
    </div>
  );
}

function Input({ placeholder, value, onChange }: { placeholder: string; value: string; onChange: (v: string) => void }) {
  return (
    <input
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200"
    />
  );
}

function Toggle({
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-4 border-b border-slate-800/70 pb-3 cursor-pointer">
      <div>
        <div className="text-xs font-semibold text-white">{label}</div>
        <div className="text-[11px] text-slate-400">{description}</div>
      </div>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 rounded border-slate-700"
      />
    </label>
  );
}

function NumberRow({
  label,
  description,
  value,
  disabled,
  onSave,
}: {
  label: string;
  description: string;
  value: number;
  disabled?: boolean;
  onSave: (v: number) => void;
}) {
  const [v, setV] = useState(String(value));
  useEffect(() => {
    setV(String(value));
  }, [value]);

  return (
    <div className="flex items-center justify-between gap-4 border-b border-slate-800/70 pb-3">
      <div>
        <div className="text-xs font-semibold text-white">{label}</div>
        <div className="text-[11px] text-slate-400">{description}</div>
      </div>
      <div className="flex gap-2">
        <input
          type="number"
          value={v}
          onChange={(e) => setV(e.target.value)}
          className="w-20 rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200"
        />
        <button
          type="button"
          onClick={() => onSave(Number(v))}
          disabled={disabled}
          className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-50"
        >
          Save
        </button>
      </div>
    </div>
  );
}

function TextRow({
  label,
  description,
  value,
  disabled,
  onSave,
}: {
  label: string;
  description: string;
  value: string;
  disabled?: boolean;
  onSave: (v: string) => void;
}) {
  const [v, setV] = useState(value);
  useEffect(() => {
    setV(value);
  }, [value]);

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div>
        <div className="text-xs font-semibold text-white">{label}</div>
        <div className="text-[11px] text-slate-400">{description}</div>
      </div>
      <div className="flex gap-2">
        <input
          value={v}
          onChange={(e) => setV(e.target.value)}
          placeholder="support@company.com"
          className="w-48 rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200"
        />
        <button
          type="button"
          onClick={() => onSave(v)}
          disabled={disabled}
          className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-50"
        >
          Save
        </button>
      </div>
    </div>
  );
}
