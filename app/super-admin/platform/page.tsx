"use client";

/**
 * /super-admin/platform — platform settings, marketing CMS blocks, and
 * broadcast announcements (fan out to tenant notification feeds).
 */

import { useState } from "react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/fetcher";
import { useApi } from "@/lib/api/useApi";

type Tab = "settings" | "content" | "announcements";

export default function PlatformPage() {
  const [tab, setTab] = useState<Tab>("settings");
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">Platform</h1>
        <p className="text-sm text-slate-400">Global settings, marketing content, and broadcasts.</p>
      </div>
      <div className="flex gap-2 border-b border-slate-800">
        {(["settings", "content", "announcements"] as Tab[]).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={"-mb-px border-b-2 px-3 py-2 text-xs font-semibold capitalize " + (tab === t ? "border-blue-500 text-blue-400" : "border-transparent text-slate-400 hover:text-slate-200")}>{t}</button>
        ))}
      </div>
      {tab === "settings" && <SettingsTab />}
      {tab === "content" && <ContentTab />}
      {tab === "announcements" && <AnnouncementsTab />}
    </div>
  );
}

function SettingsTab() {
  const settings = useApi(() => apiFetch<{ settings: Record<string, unknown> }>("/api/super-admin/settings").then((r) => r.data), []);
  const [saving, setSaving] = useState<string | null>(null);

  async function save(key: string, value: unknown) {
    setSaving(key);
    try {
      await apiFetch("/api/super-admin/settings", { method: "PUT", body: JSON.stringify({ key, value }) });
      await settings.refresh();
      toast.success("Saved");
    } catch {
      toast.error("Could not save");
    } finally {
      setSaving(null);
    }
  }

  const s = settings.data?.settings ?? {};
  return (
    <div className="max-w-lg space-y-4 rounded-xl border border-slate-800 bg-slate-900/50 p-4">
      <Toggle label="Maintenance mode" checked={Boolean(s.maintenanceMode)} disabled={saving === "maintenanceMode"} onChange={(v) => save("maintenanceMode", v)} />
      <Toggle label="Allow new signups" checked={s.allowSignups !== false} disabled={saving === "allowSignups"} onChange={(v) => save("allowSignups", v)} />
      <NumberRow label="Default trial days" value={Number(s.defaultTrialDays ?? 7)} disabled={saving === "defaultTrialDays"} onSave={(v) => save("defaultTrialDays", v)} />
      <TextRow label="Support email" value={String(s.supportEmail ?? "")} disabled={saving === "supportEmail"} onSave={(v) => save("supportEmail", v)} />
    </div>
  );
}

function ContentTab() {
  const content = useApi(() => apiFetch<{ items: Array<{ id: string; key: string; title: string | null; type: string; body: unknown; status: string }> }>("/api/super-admin/content").then((r) => r.data), []);
  const [form, setForm] = useState({ key: "", title: "", type: "block", text: "", status: "DRAFT" });
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!form.key.trim()) { toast.error("Key is required"); return; }
    setSaving(true);
    try {
      await apiFetch("/api/super-admin/content", { method: "POST", body: JSON.stringify({ key: form.key.trim(), title: form.title || undefined, type: form.type, body: { text: form.text }, status: form.status }) });
      setForm({ key: "", title: "", type: "block", text: "", status: "DRAFT" });
      await content.refresh();
      toast.success("Saved");
    } catch {
      toast.error("Could not save");
    } finally {
      setSaving(false);
    }
  }
  async function remove(id: string) {
    await apiFetch(`/api/super-admin/content/${id}`, { method: "DELETE" }).catch(() => null);
    await content.refresh();
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
        <h2 className="mb-3 text-sm font-semibold text-white">New / update block</h2>
        <div className="space-y-2">
          <Input placeholder="key (e.g. home.hero)" value={form.key} onChange={(v) => setForm({ ...form, key: v })} />
          <Input placeholder="title" value={form.title} onChange={(v) => setForm({ ...form, title: v })} />
          <div className="flex gap-2">
            <Input placeholder="type" value={form.type} onChange={(v) => setForm({ ...form, type: v })} />
            <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 text-sm text-slate-200">
              <option value="DRAFT">DRAFT</option>
              <option value="PUBLISHED">PUBLISHED</option>
            </select>
          </div>
          <textarea placeholder="content text" rows={4} value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-200" />
          <button onClick={save} disabled={saving} className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60">Save block</button>
        </div>
      </div>
      <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
        <h2 className="mb-3 text-sm font-semibold text-white">Blocks</h2>
        <ul className="space-y-1.5">
          {content.data?.items.map((c) => (
            <li key={c.id} className="flex items-center justify-between rounded-lg border border-slate-800 px-2.5 py-2">
              <div className="min-w-0">
                <div className="truncate text-[12px] font-semibold text-white">{c.key}</div>
                <div className="text-[10px] text-slate-500">{c.type} · {c.status}</div>
              </div>
              <button onClick={() => remove(c.id)} className="text-[11px] text-rose-400 hover:underline">delete</button>
            </li>
          ))}
          {(content.data?.items.length ?? 0) === 0 && <li className="text-xs text-slate-500">No content blocks yet.</li>}
        </ul>
      </div>
    </div>
  );
}

function AnnouncementsTab() {
  const list = useApi(() => apiFetch<{ items: Array<{ id: string; title: string; audience: string; level: string; publishedAt: string | null; deliveredCount: number }> }>("/api/super-admin/announcements").then((r) => r.data), []);
  const [form, setForm] = useState({ title: "", body: "", level: "INFO", audience: "ALL" });
  const [busy, setBusy] = useState(false);

  async function create() {
    if (!form.title.trim() || !form.body.trim()) { toast.error("Title and body required"); return; }
    setBusy(true);
    try {
      await apiFetch("/api/super-admin/announcements", { method: "POST", body: JSON.stringify(form) });
      setForm({ title: "", body: "", level: "INFO", audience: "ALL" });
      await list.refresh();
      toast.success("Created");
    } catch { toast.error("Could not create"); } finally { setBusy(false); }
  }
  async function publish(id: string) {
    try {
      const { message } = await apiFetch(`/api/super-admin/announcements/${id}/publish`, { method: "POST" });
      await list.refresh();
      toast.success(message ?? "Published");
    } catch { toast.error("Publish failed"); }
  }
  async function remove(id: string) {
    await apiFetch(`/api/super-admin/announcements/${id}`, { method: "DELETE" }).catch(() => null);
    await list.refresh();
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
        <h2 className="mb-3 text-sm font-semibold text-white">New announcement</h2>
        <div className="space-y-2">
          <Input placeholder="title" value={form.title} onChange={(v) => setForm({ ...form, title: v })} />
          <textarea placeholder="message" rows={3} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-200" />
          <div className="flex gap-2">
            <select value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })} className="flex-1 rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 text-sm text-slate-200">
              {["INFO", "SUCCESS", "WARNING", "CRITICAL"].map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
            <select value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })} className="flex-1 rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 text-sm text-slate-200">
              {["ALL", "ACTIVE", "TRIAL", "PAID"].map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>
          <button onClick={create} disabled={busy} className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60">Create draft</button>
        </div>
      </div>
      <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
        <h2 className="mb-3 text-sm font-semibold text-white">Announcements</h2>
        <ul className="space-y-1.5">
          {list.data?.items.map((a) => (
            <li key={a.id} className="rounded-lg border border-slate-800 px-2.5 py-2">
              <div className="flex items-center justify-between">
                <div className="truncate text-[12px] font-semibold text-white">{a.title}</div>
                <span className="text-[10px] text-slate-500">{a.audience} · {a.level}</span>
              </div>
              <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500">
                <span>{a.publishedAt ? `Delivered to ${a.deliveredCount}` : "Draft"}</span>
                <div className="flex gap-2">
                  <button onClick={() => publish(a.id)} className="text-blue-400 hover:underline">{a.publishedAt ? "Re-send" : "Publish"}</button>
                  <button onClick={() => remove(a.id)} className="text-rose-400 hover:underline">delete</button>
                </div>
              </div>
            </li>
          ))}
          {(list.data?.items.length ?? 0) === 0 && <li className="text-xs text-slate-500">No announcements yet.</li>}
        </ul>
      </div>
    </div>
  );
}

function Input({ placeholder, value, onChange }: { placeholder: string; value: string; onChange: (v: string) => void }) {
  return <input placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-slate-200" />;
}
function Toggle({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center justify-between">
      <span className="text-sm text-slate-300">{label}</span>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4" />
    </label>
  );
}
function NumberRow({ label, value, disabled, onSave }: { label: string; value: number; disabled?: boolean; onSave: (v: number) => void }) {
  const [v, setV] = useState(String(value));
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-sm text-slate-300">{label}</span>
      <div className="flex gap-2">
        <input type="number" value={v} onChange={(e) => setV(e.target.value)} className="w-20 rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-sm text-slate-200" />
        <button onClick={() => onSave(Number(v))} disabled={disabled} className="rounded-md border border-slate-700 px-2 py-1 text-xs text-slate-300 hover:bg-slate-800">Save</button>
      </div>
    </div>
  );
}
function TextRow({ label, value, disabled, onSave }: { label: string; value: string; disabled?: boolean; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-sm text-slate-300">{label}</span>
      <div className="flex gap-2">
        <input value={v} onChange={(e) => setV(e.target.value)} className="w-48 rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-sm text-slate-200" />
        <button onClick={() => onSave(v)} disabled={disabled} className="rounded-md border border-slate-700 px-2 py-1 text-xs text-slate-300 hover:bg-slate-800">Save</button>
      </div>
    </div>
  );
}
