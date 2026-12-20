/**
 * Notification service.
 *
 * Two audiences:
 *   1. Event producers (review sync, feedback funnel, subscription checks, …)
 *      call `emit()` / `emitToTenant()` to record something worth surfacing.
 *   2. The dashboard reads its feed via `list()` / `unreadCount()` and manages
 *      state via `markRead()` etc.
 *
 * Emission never throws into the caller: a notification failing to write must
 * not fail the business action that triggered it (a review still syncs even if
 * the "new review" toast can't be recorded). All emit paths swallow-and-log.
 */

import {
  NotificationLevel,
  NotificationType,
  type Notification,
  type Prisma,
} from "@prisma/client";
import { notificationRepository } from "@/server/repositories/notification.repository";
import { logger } from "@/server/utils/logger";
import {
  parsePagination,
  buildPagedResult,
  type PaginationQuery,
} from "@/server/utils/pagination";
import type { AuthContext } from "@/server/auth/requireSession";

export interface NotificationDto {
  id: string;
  type: NotificationType;
  level: NotificationLevel;
  title: string;
  body: string | null;
  link: string | null;
  data: unknown;
  read: boolean;
  createdAt: string;
}

function toDto(n: Notification): NotificationDto {
  return {
    id: n.id,
    type: n.type,
    level: n.level,
    title: n.title,
    body: n.body,
    link: n.link,
    data: n.data ?? null,
    read: n.readAt !== null,
    createdAt: n.createdAt.toISOString(),
  };
}

export interface EmitInput {
  tenantId: string;
  /** Omit or null = workspace-wide (all users in the tenant see it). */
  userId?: string | null;
  type: NotificationType;
  level?: NotificationLevel;
  title: string;
  body?: string | null;
  link?: string | null;
  data?: Prisma.InputJsonValue;
  /**
   * Idempotency key. When set, a matching notification already present for the
   * tenant short-circuits the write — the same trial-ending warning or the same
   * sync failure won't stack up.
   */
  dedupeKey?: string;
}

export const notificationService = {
  // ------------------------------------------------------------------
  // Emission (server-internal)
  // ------------------------------------------------------------------

  /**
   * Record a notification. Best-effort: returns the created row or null and
   * never throws, so producers can `void notificationService.emit(...)`.
   */
  async emit(input: EmitInput): Promise<Notification | null> {
    try {
      if (input.dedupeKey) {
        const existing = await notificationRepository.findByDedupeKey(
          input.tenantId,
          input.dedupeKey,
        );
        if (existing) return existing;
      }
      return await notificationRepository.create({
        tenant: { connect: { id: input.tenantId } },
        ...(input.userId ? { user: { connect: { id: input.userId } } } : {}),
        type: input.type,
        level: input.level ?? NotificationLevel.INFO,
        title: input.title.slice(0, 300),
        body: input.body ?? null,
        link: input.link ?? null,
        data: input.data,
        dedupeKey: input.dedupeKey ?? null,
      });
    } catch (err) {
      logger.warn("notification emit failed", {
        type: input.type,
        tenantId: input.tenantId,
        err: err instanceof Error ? err.message : String(err),
      });
      return null;
    }
  },

  /** Workspace-wide convenience wrapper. */
  emitToTenant(input: Omit<EmitInput, "userId">) {
    return notificationService.emit({ ...input, userId: null });
  },

  // ------------------------------------------------------------------
  // Reads / management (dashboard)
  // ------------------------------------------------------------------

  async list(
    ctx: AuthContext,
    query: URLSearchParams,
  ) {
    const pagination: PaginationQuery = parsePagination(query);
    const unreadOnly = query.get("unreadOnly") === "true";
    const typeParam = query.get("type");
    const type =
      typeParam && typeParam in NotificationType
        ? (typeParam as NotificationType)
        : undefined;

    const { items, total } = await notificationRepository.list({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      filter: { unreadOnly, type },
      pagination,
    });

    const unread = await notificationRepository.unreadCount(
      ctx.tenantId,
      ctx.userId,
    );

    return {
      ...buildPagedResult(items.map(toDto), total, pagination),
      unread,
    };
  },

  async unreadCount(ctx: AuthContext): Promise<{ unread: number }> {
    const unread = await notificationRepository.unreadCount(
      ctx.tenantId,
      ctx.userId,
    );
    return { unread };
  },

  async markRead(ctx: AuthContext, ids: string[]): Promise<{ updated: number }> {
    const res = await notificationRepository.markRead(
      ctx.tenantId,
      ctx.userId,
      ids,
    );
    return { updated: res.count };
  },

  async markAllRead(ctx: AuthContext): Promise<{ updated: number }> {
    const res = await notificationRepository.markAllRead(
      ctx.tenantId,
      ctx.userId,
    );
    return { updated: res.count };
  },

  async remove(ctx: AuthContext, id: string): Promise<{ removed: number }> {
    const res = await notificationRepository.remove(id, ctx.tenantId, ctx.userId);
    return { removed: res.count };
  },

  async clearRead(ctx: AuthContext): Promise<{ removed: number }> {
    const res = await notificationRepository.clearRead(ctx.tenantId, ctx.userId);
    return { removed: res.count };
  },

  // ------------------------------------------------------------------
  // Domain event helpers — thin, well-named wrappers producers call so
  // the copy/level/link for each event lives in one place.
  // ------------------------------------------------------------------

  async newReview(args: {
    tenantId: string;
    reviewId: string;
    reviewerName: string | null;
    starRating: number;
    locationName?: string | null;
  }) {
    const negative = args.starRating <= 2;
    return notificationService.emitToTenant({
      tenantId: args.tenantId,
      type: negative ? NotificationType.NEGATIVE_REVIEW : NotificationType.NEW_REVIEW,
      level: negative ? NotificationLevel.WARNING : NotificationLevel.INFO,
      title: negative
        ? `New ${args.starRating}★ review needs attention`
        : `New ${args.starRating}★ review`,
      body: `${args.reviewerName ?? "A customer"}${
        args.locationName ? ` · ${args.locationName}` : ""
      } left a ${args.starRating}-star review.`,
      link: `/dashboard/reviews?highlight=${args.reviewId}`,
      data: { reviewId: args.reviewId, starRating: args.starRating },
      dedupeKey: `review:${args.reviewId}`,
    });
  },

  async privateFeedback(args: {
    tenantId: string;
    feedbackId: string;
    rating: number;
    locationName?: string | null;
  }) {
    return notificationService.emitToTenant({
      tenantId: args.tenantId,
      type: NotificationType.PRIVATE_FEEDBACK,
      level: NotificationLevel.WARNING,
      title: `Private feedback received (${args.rating}★)`,
      body: `A customer${
        args.locationName ? ` at ${args.locationName}` : ""
      } shared private feedback. Reach out before it becomes a public review.`,
      link: `/dashboard/reviews/feedback?highlight=${args.feedbackId}`,
      data: { feedbackId: args.feedbackId, rating: args.rating },
      dedupeKey: `feedback:${args.feedbackId}`,
    });
  },

  async leadReceived(args: {
    tenantId: string;
    submissionId: string;
    name: string | null;
    formName?: string | null;
  }) {
    return notificationService.emitToTenant({
      tenantId: args.tenantId,
      type: NotificationType.LEAD_RECEIVED,
      level: NotificationLevel.SUCCESS,
      title: "New lead captured",
      body: `${args.name ?? "A visitor"} submitted ${
        args.formName ? `the ${args.formName} form` : "a form"
      } on your website.`,
      link: `/dashboard/requests?highlight=${args.submissionId}`,
      data: { submissionId: args.submissionId },
      dedupeKey: `lead:${args.submissionId}`,
    });
  },
};
