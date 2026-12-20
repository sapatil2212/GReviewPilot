/**
 * Publishing owner replies to Google Business Profile.
 *
 * A `ReviewReply` row is a local record. Until it has been pushed to Google it
 * is invisible to the reviewer and to the public, so this service is what makes
 * the product's "reply to your Google reviews" promise literally true. Every
 * write path in `review.service.ts` calls through here, and the resulting
 * `publishState` is what the UI must read — never the mere existence of a row.
 *
 * Two design points worth knowing before changing anything here:
 *
 * 1. **Failure is expected and must not lose the reply.** The Business Profile
 *    APIs are gated per Cloud project, so until that access is granted every
 *    push returns `GOOGLE_API_DISABLED`. That is recorded as `UNAVAILABLE`
 *    rather than `FAILED`, the local reply is kept, and the retry sweep picks
 *    it up later — so the backlog written while access was pending publishes
 *    itself once access lands, with no user action.
 *
 * 2. **Google stores one reply per review.** The v4 endpoint is an upsert on a
 *    singleton subresource with no identifier of its own, while locally we keep
 *    an append-only history. Only the newest active local reply is ever pushed,
 *    which is why editing a reply re-publishes rather than creating anything.
 */

import { ReplyPublishState } from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { googleAccountService } from "@/server/services/google/googleAccount.service";
import { GoogleApiError } from "@/server/services/google/googleClient";
import { userFacingGoogleMessage } from "@/server/google/gateway/errorClassifier";
import type { GoogleErrorCategory } from "@/server/google/gateway/types";
import { logger } from "@/server/utils/logger";

/**
 * How many times a *transient* failure is retried before the reply is parked as
 * FAILED. Deliberately does not apply to `UNAVAILABLE`: that state means the
 * Cloud project is not allowlisted yet, which is an operator condition no
 * number of retries can influence, and stranding a tenant's replies because
 * our own access request was slow would be the wrong outcome.
 */
const MAX_TRANSIENT_ATTEMPTS = 8;

/** Categories where the same request may well succeed later, untouched. */
const TRANSIENT: ReadonlySet<GoogleErrorCategory> = new Set([
  "GOOGLE_QUOTA_EXCEEDED",
  "GOOGLE_RATE_LIMIT",
  "GOOGLE_SERVER_ERROR",
  "GOOGLE_NETWORK_ERROR",
]);

/**
 * Categories the tenant can clear by reconnecting Google. Also retryable, but
 * only after a human acts, so they share the PENDING state and are surfaced
 * with reconnect copy.
 */
const NEEDS_RECONNECT: ReadonlySet<GoogleErrorCategory> = new Set([
  "GOOGLE_AUTH_ERROR",
  "GOOGLE_SCOPE_INSUFFICIENT",
  "GOOGLE_CONSENT_REQUIRED",
]);

export interface ReplyPublishOutcome {
  state: ReplyPublishState;
  /** Sanitized and safe to show a tenant. Null when the push succeeded. */
  message: string | null;
}

const PUBLISHED: ReplyPublishOutcome = {
  state: ReplyPublishState.PUBLISHED,
  message: null,
};

/**
 * Map a Google failure onto a publish state.
 *
 * `attempts` is the count *including* the attempt that just failed, so a
 * transient category converts to FAILED only once the budget is genuinely
 * exhausted.
 */
function classifyFailure(
  category: GoogleErrorCategory | undefined,
  attempts: number,
): ReplyPublishState {
  if (category === "GOOGLE_API_DISABLED" || category === "GOOGLE_CONFIG_ERROR") {
    return ReplyPublishState.UNAVAILABLE;
  }
  if (category && NEEDS_RECONNECT.has(category)) {
    return ReplyPublishState.PENDING;
  }
  if (category && TRANSIENT.has(category)) {
    return attempts >= MAX_TRANSIENT_ATTEMPTS
      ? ReplyPublishState.FAILED
      : ReplyPublishState.PENDING;
  }
  // NOT_FOUND (review deleted at Google), PERMISSION_ERROR (this account does
  // not manage the profile) and INVALID_REQUEST (Google rejected the content,
  // e.g. a policy violation) are all decided — retrying repeats the rejection.
  return ReplyPublishState.FAILED;
}

/** Copy for the states that are not a Google error category. */
function messageForState(
  state: ReplyPublishState,
  category: GoogleErrorCategory | undefined,
): string | null {
  if (state === ReplyPublishState.PUBLISHED) return null;
  if (category) return userFacingGoogleMessage(category);
  return "Your reply is saved. We could not reach Google just now and will publish it automatically.";
}

async function record(
  replyId: string,
  outcome: ReplyPublishOutcome,
  opts: { attempts: number; googleUpdateTime?: Date | null; error?: string | null },
): Promise<ReplyPublishOutcome> {
  await prisma.reviewReply.update({
    where: { id: replyId },
    data: {
      publishState: outcome.state,
      publishAttempts: opts.attempts,
      lastPublishAt: new Date(),
      publishedAt:
        outcome.state === ReplyPublishState.PUBLISHED ? new Date() : null,
      ...(opts.googleUpdateTime !== undefined
        ? { googleUpdateTime: opts.googleUpdateTime }
        : {}),
      publishError: opts.error ?? null,
    },
  });
  return outcome;
}

export const googleReplyPublishService = {
  /**
   * Push one local reply to Google and persist the result.
   *
   * Never throws for a Google-side failure: the caller has already committed
   * the reply locally, and turning "Google is unavailable" into a failed reply
   * request would make the user think their text was lost. The outcome is
   * returned so the caller can tell the user what actually happened.
   */
  async publishReply(
    tenantId: string,
    replyId: string,
  ): Promise<ReplyPublishOutcome> {
    const reply = await prisma.reviewReply.findFirst({
      where: { id: replyId, deletedAt: null, review: { tenantId } },
      select: {
        id: true,
        comment: true,
        publishAttempts: true,
        isFromGoogle: true,
        review: { select: { id: true, googleReviewName: true } },
      },
    });

    if (!reply) {
      // Deleted or superseded between write and push. Nothing to publish.
      return { state: ReplyPublishState.NOT_APPLICABLE, message: null };
    }

    // Already live on Google — it was read from there. Pushing it back would
    // rewrite the reviewer-visible reply with identical text for no reason.
    if (reply.isFromGoogle) {
      return record(reply.id, PUBLISHED, {
        attempts: reply.publishAttempts,
      });
    }

    const resourceName = reply.review.googleReviewName;
    if (!resourceName) {
      // Manual review, or one resolved through the Places fallback. There is no
      // Business Profile review to attach a reply to, and that is not an error.
      return record(
        reply.id,
        {
          state: ReplyPublishState.NOT_APPLICABLE,
          message:
            "This review is not linked to a Google Business Profile, so the reply stays in GReviewPilot only.",
        },
        { attempts: reply.publishAttempts },
      );
    }

    const attempts = reply.publishAttempts + 1;

    let client;
    try {
      ({ client } = await googleAccountService.getClient(tenantId));
    } catch {
      // No connection, or credentials that cannot be used. Reconnecting fixes
      // it, so keep the reply queued rather than failing it.
      return record(
        reply.id,
        {
          state: ReplyPublishState.PENDING,
          message:
            "Your reply is saved. Reconnect Google to publish it to your Business Profile.",
        },
        { attempts, error: "No usable Google connection for this workspace" },
      );
    }

    try {
      const res = await client.updateReviewReply(resourceName, reply.comment);
      logger.info("Published review reply to Google", {
        tenantId,
        replyId: reply.id,
        reviewId: reply.review.id,
      });
      return record(reply.id, PUBLISHED, {
        attempts,
        googleUpdateTime: res.updateTime ? new Date(res.updateTime) : null,
      });
    } catch (err) {
      const category =
        err instanceof GoogleApiError ? err.category : undefined;
      const state = classifyFailure(category, attempts);
      const detail = err instanceof Error ? err.message : String(err);

      logger.warn("Review reply publish failed", {
        tenantId,
        replyId: reply.id,
        reviewId: reply.review.id,
        category,
        state,
        attempts,
        err: detail,
      });

      return record(
        reply.id,
        { state, message: messageForState(state, category) },
        { attempts, error: detail.slice(0, 2000) },
      );
    }
  },

  /**
   * Remove the reply from Google, best effort.
   *
   * Called when a local reply is deleted. Returns whether Google acknowledged
   * it. A 404 counts as success — the desired end state (no public reply) is
   * already true.
   */
  async deleteReplyOnGoogle(
    tenantId: string,
    reviewId: string,
  ): Promise<boolean> {
    const review = await prisma.review.findFirst({
      where: { id: reviewId, tenantId },
      select: { googleReviewName: true },
    });
    if (!review?.googleReviewName) return false;

    try {
      const { client } = await googleAccountService.getClient(tenantId);
      await client.deleteReviewReply(review.googleReviewName);
      return true;
    } catch (err) {
      const category =
        err instanceof GoogleApiError ? err.category : undefined;
      if (category === "GOOGLE_NOT_FOUND") return true;
      logger.warn("Could not remove review reply from Google", {
        tenantId,
        reviewId,
        category,
        err: err instanceof Error ? err.message : String(err),
      });
      return false;
    }
  },

  /**
   * Retry sweep for replies that never reached Google.
   *
   * Runs on the scheduled cron. This is the mechanism that drains the backlog
   * accumulated while the Cloud project was waiting on Business Profile API
   * access: those rows sit in `UNAVAILABLE` and publish on the first sweep
   * after access is granted, without anyone re-typing anything.
   *
   * Oldest attempt first so a large backlog drains fairly rather than starving
   * the earliest replies.
   */
  async retryPending(limit = 50): Promise<{
    considered: number;
    published: number;
    stillPending: number;
    unavailable: number;
    failed: number;
  }> {
    const due = await prisma.reviewReply.findMany({
      where: {
        deletedAt: null,
        publishState: {
          in: [ReplyPublishState.PENDING, ReplyPublishState.UNAVAILABLE],
        },
        review: { googleReviewName: { not: null } },
      },
      orderBy: [{ lastPublishAt: { sort: "asc", nulls: "first" } }],
      take: limit,
      select: { id: true, review: { select: { tenantId: true } } },
    });

    const report = {
      considered: due.length,
      published: 0,
      stillPending: 0,
      unavailable: 0,
      failed: 0,
    };

    for (const row of due) {
      const outcome = await this.publishReply(row.review.tenantId, row.id);
      switch (outcome.state) {
        case ReplyPublishState.PUBLISHED:
          report.published += 1;
          break;
        case ReplyPublishState.PENDING:
          report.stillPending += 1;
          break;
        case ReplyPublishState.UNAVAILABLE:
          report.unavailable += 1;
          break;
        case ReplyPublishState.FAILED:
          report.failed += 1;
          break;
      }

      // One unavailable answer means the project is not allowlisted, which is
      // true for every other row too. Stop rather than burning the whole batch
      // on a guaranteed rejection.
      if (outcome.state === ReplyPublishState.UNAVAILABLE) {
        report.unavailable = report.considered - report.published;
        break;
      }
    }

    if (report.considered > 0) {
      logger.info("Review reply publish sweep complete", report);
    }
    return report;
  },
};
