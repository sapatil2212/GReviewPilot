"use client";

/**
 * /dashboard/campaigns — Review Campaign Builder.
 *
 * Create email / WhatsApp / SMS / QR campaigns that ask past customers for a
 * review, then track clicks and conversions. Email sends over SMTP; WhatsApp
 * and SMS produce per-recipient send links; QR produces a scannable code.
 */

import { useState } from "react";
import {
  Copy,
  Loader2,
  Megaphone,
  MousePointerClick,
  Plus,
  QrCode as QrIcon,
  Send,
  Star,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/dashboard/page-header";
import { EmptyState } from "@/components/dashboard/empty-state";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { Field, Input, Select, Textarea } from "@/components/dashboard/field";
import { useApi } from "@/lib/api/useApi";
import { campaignsApi, type CampaignChannel, type CampaignDetailDto, type RecipientInput } from "@/lib/api/campaigns";
import { locationsApi } from "@/lib/api";
import { ApiClientError } from "@/lib/fetcher";

const CHANNELS: Array<{ value: CampaignChannel; label: string }> = [
  { value: "EMAIL", label: "Email" },
  { value: "WHATSAPP", label: "WhatsApp" },
  { value: "SMS", label: "SMS" },
  { value: "QR", label: "QR code" },
];

function parseRecipients(text: string): RecipientInput[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.split(",").map((p) => p.trim());
      const r: RecipientInput = {};
      for (const p of parts) {
        if (p.includes("@")) r.email = p;
        else if (/\d{5,}/.test(p.replace(/\D/g, ""))) r.phone = p;
        else if (!r.name) r.name = p;
      }
      return r;
    })
    .filter((r) => r.name || r.email || r.phone);
}

export default function CampaignsPage() {
  const [channel, setChannel] = useState<CampaignChannel>("EMAIL");
  const [form, setForm] = useState({ name: "", subject: "", message: "Hi {{name}}, thanks for choosing us! We'd love a quick review: {{link}}", locationId: "", recipients: "" });
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<CampaignDetailDto | null>(null);
  const [sending, setSending] = useState(false);
  const [qr, setQr] = useState<{ url: string; dataUrl: string } | null>(null);

  const stats = useApi(() => campaignsApi.stats(), []);
  const list = useApi(() => campaignsApi.list({ page: 1 }), []);
  const locations = useApi(() => locationsApi.list({ pageSize: 100, status: "ACTIVE", sortBy: "name" }), []);

  async function create() {
    if (!form.name.trim() || !form.message.trim()) {
      toast.error("Name and message are required");
      return;
    }
    setCreating(true);
    try {
      const recipients = channel === "QR" ? [] : parseRecipients(form.recipients);
      const c = await campaignsApi.create({
        name: form.name.trim(),
        channel,
        subject: channel === "EMAIL" ? form.subject.trim() || undefined : undefined,
        message: form.message.trim(),
        locationId: form.locationId || undefined,
        recipients,
      });
      setForm({ name: "", subject: "", message: form.message, locationId: "", recipients: "" });
      setSelected(c);
      await Promise.all([list.refresh(), stats.refresh()]);
      toast.success("Campaign created");
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Could not create campaign");
    } finally {
      setCreating(false);
    }
  }

  async function open(id: string) {
    setQr(null);
    try {
      const c = await campaignsApi.get(id);
      setSelected(c);
      if (c.channel === "QR") setQr(await campaignsApi.qr(id).catch(() => null));
    } catch {
      toast.error("Could not open campaign");
    }
  }

  async function send() {
    if (!selected) return;
    setSending(true);
    try {
      const c = await campaignsApi.send(selected.id);
      setSelected(c);
      await Promise.all([list.refresh(), stats.refresh()]);
      toast.success(`Sent: ${c.sent}, failed: ${c.failed}`);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Send failed");
    } finally {
      setSending(false);
    }
  }

  async function remove(id: string) {
    await campaignsApi.remove(id).catch(() => null);
    if (selected?.id === id) setSelected(null);
    await Promise.all([list.refresh(), stats.refresh()]);
  }

  function copy(text: string) {
    navigator.clipboard.writeText(text).then(() => toast.success("Copied"), () => toast.error("Copy failed"));
  }

  return (
    <>
      <PageHeader
        title="Review Campaigns"
        description="Turn past customers into fresh reviews. Send by email, WhatsApp, SMS, or QR — and track every click and conversion."
        breadcrumbs={[{ label: "Review Campaigns" }]}
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard icon={Megaphone} label="Campaigns" value={stats.data?.campaigns ?? "—"} accent="blue" />
        <KpiCard icon={Users} label="Sent" value={stats.data?.sent ?? "—"} accent="violet" />
        <KpiCard icon={MousePointerClick} label="Clicks" value={`${stats.data?.clicks ?? 0} (${stats.data?.clickRate ?? 0}%)`} accent="amber" />
        <KpiCard icon={Star} label="Conversions" value={`${stats.data?.conversions ?? 0} (${stats.data?.conversionRate ?? 0}%)`} accent="emerald" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Create + list */}
        <div className="space-y-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-4">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">New campaign</h3>
            <div className="space-y-3">
              <Field label="Name" required>
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="March review drive" />
              </Field>
              <Field label="Channel">
                <Select value={channel} onChange={(e) => setChannel(e.target.value as CampaignChannel)}>
                  {CHANNELS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                </Select>
              </Field>
              {channel === "EMAIL" && (
                <Field label="Email subject">
                  <Input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="We'd love your feedback" />
                </Field>
              )}
              <Field label="Message" hint="{{name}} and {{link}} are replaced">
                <Textarea rows={3} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
              </Field>
              <Field label="Location" hint="funnel target">
                <Select value={form.locationId} onChange={(e) => setForm({ ...form, locationId: e.target.value })}>
                  <option value="">First active location</option>
                  {locations.data?.items.map((l) => <option key={l.id} value={l.id}>{l.name} · {l.city}</option>)}
                </Select>
              </Field>
              {channel !== "QR" && (
                <Field label="Recipients" hint="one per line: name, email, phone">
                  <Textarea rows={4} value={form.recipients} onChange={(e) => setForm({ ...form, recipients: e.target.value })} placeholder={"Sarah, sarah@example.com\nRaj, , +919876543210"} />
                </Field>
              )}
              <button
                onClick={create}
                disabled={creating}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                Create campaign
              </button>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">Campaigns</h3>
            {list.loading ? (
              <div className="flex justify-center py-4"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>
            ) : (list.data?.items.length ?? 0) === 0 ? (
              <p className="text-xs text-slate-500">No campaigns yet.</p>
            ) : (
              <ul className="space-y-1.5">
                {list.data!.items.map((c) => (
                  <li key={c.id} className="group flex items-center justify-between rounded-lg border border-slate-100 px-2.5 py-2">
                    <button onClick={() => open(c.id)} className="min-w-0 text-left">
                      <div className="truncate text-[12px] font-semibold text-slate-800">{c.name}</div>
                      <div className="text-[10px] text-slate-400">{c.channel} · {c.status} · {c.recipientCount} recipients</div>
                    </button>
                    <button onClick={() => remove(c.id)} className="text-slate-300 opacity-0 hover:text-rose-600 group-hover:opacity-100"><Trash2 className="h-3.5 w-3.5" /></button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Detail */}
        <div className="lg:col-span-2">
          {!selected ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <EmptyState icon={Megaphone} title="No campaign selected" description="Create a campaign or pick one to manage recipients and send." />
            </div>
          ) : (
            <div className="space-y-4">
              <section className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">{selected.name}</h3>
                    <p className="text-[11px] text-slate-500">{selected.channel} · {selected.status} · {selected.recipientCount} recipients</p>
                  </div>
                  {selected.status !== "SENT" && (
                    <button onClick={send} disabled={sending} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60">
                      {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                      {selected.channel === "EMAIL" ? "Send emails" : "Mark sent"}
                    </button>
                  )}
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2 text-center text-[11px]">
                  <div className="rounded-lg bg-slate-50 py-1.5"><div className="font-bold text-slate-900">{selected.sentCount}</div><div className="text-slate-400">sent</div></div>
                  <div className="rounded-lg bg-slate-50 py-1.5"><div className="font-bold text-slate-900">{selected.clickCount}</div><div className="text-slate-400">clicks</div></div>
                  <div className="rounded-lg bg-slate-50 py-1.5"><div className="font-bold text-emerald-600">{selected.conversionCount}</div><div className="text-slate-400">reviews</div></div>
                </div>
              </section>

              {selected.channel === "QR" && qr && (
                <section className="rounded-2xl border border-slate-200 bg-white p-4 text-center">
                  <h4 className="mb-2 flex items-center justify-center gap-1.5 text-sm font-semibold text-slate-900"><QrIcon className="h-4 w-4" /> Campaign QR</h4>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={qr.dataUrl} alt="Campaign QR" className="mx-auto h-48 w-48" />
                  <button onClick={() => copy(qr.url)} className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:underline"><Copy className="h-3 w-3" /> Copy link</button>
                </section>
              )}

              {selected.recipients.length > 0 && (
                <section className="rounded-2xl border border-slate-200 bg-white p-4">
                  <h4 className="mb-2 text-sm font-semibold text-slate-900">Recipients</h4>
                  <div className="overflow-x-auto">
                    <table className="w-full text-[11px]">
                      <thead>
                        <tr className="border-b border-slate-200 text-left text-slate-500">
                          <th className="py-1.5 pr-2 font-semibold">Name</th>
                          <th className="py-1.5 pr-2 font-semibold">Contact</th>
                          <th className="py-1.5 pr-2 font-semibold">Status</th>
                          <th className="py-1.5 pr-2 font-semibold">Link</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selected.recipients.map((r) => (
                          <tr key={r.id} className="border-b border-slate-50">
                            <td className="py-1.5 pr-2 text-slate-700">{r.name ?? "—"}</td>
                            <td className="py-1.5 pr-2 text-slate-500">{r.email ?? r.phone ?? "—"}</td>
                            <td className="py-1.5 pr-2"><span className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-600">{r.status}</span></td>
                            <td className="py-1.5 pr-2">
                              <div className="flex gap-1.5">
                                <button onClick={() => copy(r.link)} className="text-blue-600 hover:underline">copy</button>
                                {r.waLink && <a href={r.waLink} target="_blank" rel="noreferrer" className="text-emerald-600 hover:underline">WhatsApp</a>}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {(selected.channel === "WHATSAPP" || selected.channel === "SMS") && (
                    <p className="mt-2 text-[10px] text-slate-400">
                      {selected.channel} messages are prepared with tracking links. Use the WhatsApp links (or copy the link into your SMS tool) to send — automated {selected.channel} delivery needs a provider integration.
                    </p>
                  )}
                </section>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
