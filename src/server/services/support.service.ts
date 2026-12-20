/**
 * Support tickets.
 *
 * Tenants raise tickets and reply; super admins triage across all workspaces.
 * The two sides share the SupportTicket + SupportTicketMessage models; message
 * `authorType` records which side wrote each message so the transcript renders
 * correctly even after the author row is gone.
 */

import {
  AuditAction,
  NotificationLevel,
  NotificationType,
  SupportAuthorType,
  SupportPriority,
  SupportTicketStatus,
  type Prisma,
  type SupportTicket,
} from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { auditRepository } from "@/server/repositories/audit.repository";
import { notificationService } from "@/server/services/notification.service";
import { NotFoundError } from "@/server/utils/errors";
import { parsePagination, buildPagedResult } from "@/server/utils/pagination";
import type { AuthContext } from "@/server/auth/requireSession";

function summary(t: SupportTicket & { _count?: { messages: number }; tenant?: { name: string } | null }) {
  return {
    id: t.id,
    tenantId: t.tenantId,
    tenantName: t.tenant?.name ?? null,
    subject: t.subject,
    status: t.status,
    priority: t.priority,
    category: t.category,
    messageCount: t._count?.messages ?? 0,
    lastMessageAt: t.lastMessageAt.toISOString(),
    createdAt: t.createdAt.toISOString(),
  };
}

async function detail(id: string, where: Prisma.SupportTicketWhereInput) {
  const t = await prisma.supportTicket.findFirst({
    where: { id, ...where },
    include: {
      tenant: { select: { name: true } },
      messages: { orderBy: { createdAt: "asc" } },
    },
  });
  if (!t) throw new NotFoundError("Ticket not found");
  return {
    ...summary(t),
    messages: t.messages.map((m) => ({
      id: m.id,
      authorType: m.authorType,
      authorId: m.authorId,
      body: m.body,
      createdAt: m.createdAt.toISOString(),
    })),
  };
}

export const supportService = {
  // ---- Tenant side ----

  async listForTenant(ctx: AuthContext, query: URLSearchParams) {
    const pagination = parsePagination(query);
    const where: Prisma.SupportTicketWhereInput = { tenantId: ctx.tenantId };
    const [items, total] = await prisma.$transaction([
      prisma.supportTicket.findMany({
        where,
        include: { _count: { select: { messages: true } } },
        orderBy: { lastMessageAt: "desc" },
        skip: (pagination.page - 1) * pagination.pageSize,
        take: pagination.pageSize,
      }),
      prisma.supportTicket.count({ where }),
    ]);
    return buildPagedResult(items.map(summary), total, pagination);
  },

  getForTenant(ctx: AuthContext, id: string) {
    return detail(id, { tenantId: ctx.tenantId });
  },

  async createForTenant(
    ctx: AuthContext,
    input: { subject: string; message: string; priority?: SupportPriority; category?: string },
  ) {
    const ticket = await prisma.supportTicket.create({
      data: {
        tenantId: ctx.tenantId,
        subject: input.subject,
        priority: input.priority ?? SupportPriority.NORMAL,
        category: input.category ?? null,
        createdById: ctx.userId,
        lastMessageAt: new Date(),
        messages: {
          create: {
            tenantId: ctx.tenantId,
            authorId: ctx.userId,
            authorType: SupportAuthorType.TENANT,
            body: input.message,
          },
        },
      },
    });
    await auditRepository.record({
      action: AuditAction.SUPPORT_TICKET_CREATED,
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      metadata: { ticketId: ticket.id },
    });
    return this.getForTenant(ctx, ticket.id);
  },

  async replyForTenant(ctx: AuthContext, id: string, body: string) {
    const ticket = await prisma.supportTicket.findFirst({ where: { id, tenantId: ctx.tenantId } });
    if (!ticket) throw new NotFoundError("Ticket not found");
    await prisma.supportTicketMessage.create({
      data: { ticketId: id, tenantId: ctx.tenantId, authorId: ctx.userId, authorType: SupportAuthorType.TENANT, body },
    });
    await prisma.supportTicket.update({
      where: { id },
      data: { lastMessageAt: new Date(), status: SupportTicketStatus.OPEN, resolvedAt: null },
    });
    return this.getForTenant(ctx, id);
  },

  // ---- Super admin side (cross-tenant) ----

  async listAll(query: URLSearchParams) {
    const pagination = parsePagination(query);
    const statusParam = query.get("status");
    const where: Prisma.SupportTicketWhereInput = {
      ...(statusParam && statusParam in SupportTicketStatus ? { status: statusParam as SupportTicketStatus } : {}),
      ...(pagination.search ? { subject: { contains: pagination.search } } : {}),
    };
    const [items, total] = await prisma.$transaction([
      prisma.supportTicket.findMany({
        where,
        include: { _count: { select: { messages: true } }, tenant: { select: { name: true } } },
        orderBy: [{ status: "asc" }, { lastMessageAt: "desc" }],
        skip: (pagination.page - 1) * pagination.pageSize,
        take: pagination.pageSize,
      }),
      prisma.supportTicket.count({ where }),
    ]);
    return buildPagedResult(items.map(summary), total, pagination);
  },

  getAny(id: string) {
    return detail(id, {});
  },

  async replyAsAdmin(ctx: AuthContext, id: string, body: string) {
    const ticket = await prisma.supportTicket.findUnique({ where: { id } });
    if (!ticket) throw new NotFoundError("Ticket not found");
    await prisma.supportTicketMessage.create({
      data: { ticketId: id, tenantId: ticket.tenantId, authorId: ctx.userId, authorType: SupportAuthorType.SUPER_ADMIN, body },
    });
    await prisma.supportTicket.update({
      where: { id },
      data: { lastMessageAt: new Date(), status: SupportTicketStatus.PENDING, assignedAdminId: ctx.userId },
    });
    await auditRepository.record({
      action: AuditAction.SUPPORT_TICKET_REPLIED,
      tenantId: ticket.tenantId,
      userId: ctx.userId,
      metadata: { ticketId: id },
    });
    void notificationService.emitToTenant({
      tenantId: ticket.tenantId,
      type: NotificationType.SUPPORT_REPLY,
      level: NotificationLevel.INFO,
      title: "Support replied to your ticket",
      body: `"${ticket.subject}" has a new reply from support.`,
      link: `/dashboard/support?ticket=${id}`,
    });
    return this.getAny(id);
  },

  async setStatus(ctx: AuthContext, id: string, status: SupportTicketStatus) {
    const ticket = await prisma.supportTicket.findUnique({ where: { id } });
    if (!ticket) throw new NotFoundError("Ticket not found");
    await prisma.supportTicket.update({
      where: { id },
      data: {
        status,
        resolvedAt: status === SupportTicketStatus.RESOLVED || status === SupportTicketStatus.CLOSED ? new Date() : null,
      },
    });
    await auditRepository.record({
      action: AuditAction.SUPPORT_TICKET_STATUS_CHANGED,
      tenantId: ticket.tenantId,
      userId: ctx.userId,
      metadata: { ticketId: id, status },
    });
    return this.getAny(id);
  },

  async adminStats() {
    const [open, pending, resolved] = await prisma.$transaction([
      prisma.supportTicket.count({ where: { status: SupportTicketStatus.OPEN } }),
      prisma.supportTicket.count({ where: { status: SupportTicketStatus.PENDING } }),
      prisma.supportTicket.count({ where: { status: { in: [SupportTicketStatus.RESOLVED, SupportTicketStatus.CLOSED] } } }),
    ]);
    return { open, pending, resolved };
  },
};
