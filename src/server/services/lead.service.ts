/**
 * Lead service — the workspace-wide lead pipeline.
 *
 * Wraps SiteFormSubmission with assignment, follow-up reminders, source, notes,
 * and CSV export. Assigning a lead notifies the assignee; every mutation is
 * audited.
 */

import {
  AuditAction,
  NotificationLevel,
  NotificationType,
  SiteFormSubmissionStatus,
} from "@prisma/client";
import { leadRepository, type LeadRow, type LeadFilter } from "@/server/repositories/lead.repository";
import { auditRepository } from "@/server/repositories/audit.repository";
import { notificationService } from "@/server/services/notification.service";
import { prisma } from "@/server/db/prisma";
import { NotFoundError } from "@/server/utils/errors";
import { parsePagination, buildPagedResult } from "@/server/utils/pagination";
import type { AuthContext } from "@/server/auth/requireSession";
import type { UpdateLeadInput } from "@/server/validators/lead.schema";

export interface LeadDto {
  id: string;
  formId: string;
  formName: string | null;
  siteName: string | null;
  name: string | null;
  email: string | null;
  phone: string | null;
  status: SiteFormSubmissionStatus;
  source: string | null;
  assignedToId: string | null;
  followUpAt: string | null;
  pagePath: string | null;
  referrer: string | null;
  spamScore: number | null;
  noteCount: number;
  createdAt: string;
  readAt: string | null;
}

function fieldsFromData(data: unknown): Array<{ key: string; value: string }> {
  if (!data || typeof data !== "object" || Array.isArray(data)) return [];
  return Object.entries(data as Record<string, unknown>).map(([key, v]) => ({
    key,
    value:
      v === null || v === undefined
        ? ""
        : typeof v === "object"
          ? JSON.stringify(v)
          : String(v),
  }));
}

function toDto(row: LeadRow): LeadDto {
  return {
    id: row.id,
    formId: row.formId,
    formName: row.form?.name ?? null,
    siteName: row.form?.site?.name ?? null,
    name: row.name,
    email: row.email,
    phone: row.phone,
    status: row.status,
    source: row.source,
    assignedToId: row.assignedToId,
    followUpAt: row.followUpAt?.toISOString() ?? null,
    pagePath: row.pagePath,
    referrer: row.referrer,
    spamScore: row.spamScore,
    noteCount: row._count?.notes ?? 0,
    createdAt: row.createdAt.toISOString(),
    readAt: row.readAt?.toISOString() ?? null,
  };
}

export const leadService = {
  async list(ctx: AuthContext, query: URLSearchParams) {
    const pagination = parsePagination(query);
    const filter: LeadFilter = {
      status: (query.get("status") as SiteFormSubmissionStatus) || undefined,
      assignedToId: query.get("assignedToId") || undefined,
      unassigned: query.get("unassigned") === "true",
      formId: query.get("formId") || undefined,
      source: query.get("source") || undefined,
      followUpDue: query.get("followUpDue") === "true",
      includeSpam: query.get("includeSpam") === "true",
    };
    const { items, total } = await leadRepository.list({ tenantId: ctx.tenantId, filter, pagination });
    return buildPagedResult(items.map(toDto), total, pagination);
  },

  async stats(ctx: AuthContext) {
    const [total, unread, unassigned, followUpsDue] = await leadRepository.stats(ctx.tenantId);
    const sources = await leadRepository.distinctSources(ctx.tenantId);
    return { total, unread, unassigned, followUpsDue, sources };
  },

  async get(ctx: AuthContext, id: string) {
    const row = await leadRepository.findByIdForTenant(id, ctx.tenantId);
    if (!row) throw new NotFoundError("Lead not found");
    // Mark read on first open.
    if (!row.readAt) {
      await leadRepository.update(id, { readAt: new Date() });
    }
    return {
      ...toDto(row),
      fields: fieldsFromData(row.data),
      notes: (row.notes ?? []).map((n) => ({
        id: n.id,
        body: n.body,
        authorId: n.authorId,
        createdAt: n.createdAt.toISOString(),
      })),
    };
  },

  async update(ctx: AuthContext, id: string, input: UpdateLeadInput): Promise<LeadDto> {
    const existing = await leadRepository.findByIdForTenant(id, ctx.tenantId);
    if (!existing) throw new NotFoundError("Lead not found");

    const data: Parameters<typeof leadRepository.update>[1] = {};
    if (input.status !== undefined) data.status = input.status;
    if (input.source !== undefined) data.source = input.source;
    if (input.followUpAt !== undefined)
      data.followUpAt = input.followUpAt ? new Date(input.followUpAt) : null;
    if (input.assignedToId !== undefined) data.assignedToId = input.assignedToId;

    const updated = await leadRepository.update(id, data);

    // Assignment change → notify the new assignee + audit.
    if (input.assignedToId !== undefined && input.assignedToId !== existing.assignedToId) {
      if (input.assignedToId) {
        void notificationService.emit({
          tenantId: ctx.tenantId,
          userId: input.assignedToId,
          type: NotificationType.LEAD_RECEIVED,
          level: NotificationLevel.INFO,
          title: "A lead was assigned to you",
          body: `${updated.name ?? "A lead"}${updated.form?.name ? ` (${updated.form.name})` : ""} is now yours to follow up.`,
          link: `/dashboard/requests?highlight=${id}`,
        });
      }
      await auditRepository.record({
        action: input.assignedToId ? AuditAction.LEAD_ASSIGNED : AuditAction.LEAD_UNASSIGNED,
        tenantId: ctx.tenantId,
        userId: ctx.userId,
        metadata: { leadId: id, assignedToId: input.assignedToId },
      });
    }
    if (input.followUpAt !== undefined && input.followUpAt) {
      await auditRepository.record({
        action: AuditAction.LEAD_FOLLOWUP_SET,
        tenantId: ctx.tenantId,
        userId: ctx.userId,
        metadata: { leadId: id, followUpAt: input.followUpAt },
      });
    }

    return toDto(updated);
  },

  async addNote(ctx: AuthContext, id: string, body: string) {
    const existing = await leadRepository.findByIdForTenant(id, ctx.tenantId);
    if (!existing) throw new NotFoundError("Lead not found");
    const note = await leadRepository.addNote(id, ctx.tenantId, ctx.userId, body);
    await auditRepository.record({
      action: AuditAction.LEAD_NOTE_ADDED,
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      metadata: { leadId: id },
    });
    return { id: note.id, body: note.body, authorId: note.authorId, createdAt: note.createdAt.toISOString() };
  },

  async removeNote(ctx: AuthContext, noteId: string) {
    const res = await leadRepository.removeNote(noteId, ctx.tenantId);
    if (res.count === 0) throw new NotFoundError("Note not found");
  },

  async exportCsv(ctx: AuthContext, filter: LeadFilter): Promise<{ filename: string; csv: string }> {
    const rows = await leadRepository.exportRows(ctx.tenantId, filter);

    // Resolve assignee names in one query.
    const assigneeIds = [...new Set(rows.map((r) => r.assignedToId).filter((x): x is string => !!x))];
    const users = assigneeIds.length
      ? await prisma.user.findMany({
          where: { id: { in: assigneeIds } },
          select: { id: true, firstName: true, lastName: true },
        })
      : [];
    const nameById = new Map(users.map((u) => [u.id, `${u.firstName} ${u.lastName}`.trim()]));

    const header = ["Date", "Name", "Email", "Phone", "Status", "Source", "Form", "Site", "Assigned to", "Follow-up", "Page"];
    const lines = [header.map(csvCell).join(",")];
    for (const r of rows) {
      lines.push(
        [
          r.createdAt.toISOString(),
          r.name ?? "",
          r.email ?? "",
          r.phone ?? "",
          r.status,
          r.source ?? "",
          r.form?.name ?? "",
          r.form?.site?.name ?? "",
          r.assignedToId ? (nameById.get(r.assignedToId) ?? r.assignedToId) : "",
          r.followUpAt?.toISOString() ?? "",
          r.pagePath ?? "",
        ]
          .map(csvCell)
          .join(","),
      );
    }

    await auditRepository.record({
      action: AuditAction.LEAD_EXPORTED,
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      metadata: { count: rows.length },
    });

    return {
      filename: `leads-${new Date().toISOString().slice(0, 10)}.csv`,
      csv: lines.join("\r\n"),
    };
  },
};

/** RFC-4180 CSV escaping. */
function csvCell(value: string): string {
  const v = value ?? "";
  return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}
