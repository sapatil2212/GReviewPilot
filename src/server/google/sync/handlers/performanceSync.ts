/**
 * PERFORMANCE sync handler.
 *
 * Pulls Business Profile Performance daily metrics (impressions, calls,
 * website clicks, direction requests, …) for every OAuth-linked location and
 * stores them in LocationDailyMetric. Runs from the queued worker only.
 *
 * Only "official" (OAuth) locations have a googleLocationId and are eligible —
 * Quick Connect (Places) locations have no Performance API access.
 */

import {
  GoogleAccountStatus,
  PerformanceMetric,
  SyncStatus,
} from "@prisma/client";
import { googleAccountRepository } from "@/server/repositories/googleAccount.repository";
import { googleAccountService } from "@/server/services/google/googleAccount.service";
import { GoogleApiError } from "@/server/services/google/googleClient";
import { locationMetricRepository } from "@/server/repositories/locationMetric.repository";
import { syncJobService } from "@/server/google/sync/syncJob.service";
import { prisma } from "@/server/db/prisma";
import { logger } from "@/server/utils/logger";

/** Metrics we request. Kept to the set the analytics UI surfaces. */
const METRICS: PerformanceMetric[] = [
  PerformanceMetric.BUSINESS_IMPRESSIONS_DESKTOP_MAPS,
  PerformanceMetric.BUSINESS_IMPRESSIONS_DESKTOP_SEARCH,
  PerformanceMetric.BUSINESS_IMPRESSIONS_MOBILE_MAPS,
  PerformanceMetric.BUSINESS_IMPRESSIONS_MOBILE_SEARCH,
  PerformanceMetric.CALL_CLICKS,
  PerformanceMetric.WEBSITE_CLICKS,
  PerformanceMetric.BUSINESS_DIRECTION_REQUESTS,
  PerformanceMetric.BUSINESS_CONVERSATIONS,
  PerformanceMetric.BUSINESS_BOOKINGS,
];

const METRIC_SET = new Set<string>(METRICS);
/** Rolling window. Google lags a few days, so end a day back and reach ~5 weeks. */
const WINDOW_DAYS = 35;

function ymd(d: Date) {
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

export async function handlePerformanceSync(job: {
  id: string;
  tenantId: string;
  googleAccountId: string | null;
  attemptCount: number;
  triggeredById: string | null;
}) {
  try {
    if (job.googleAccountId) {
      await googleAccountRepository.updateStatus(
        job.googleAccountId,
        GoogleAccountStatus.SYNCING,
      );
    }

    const { client } = await googleAccountService.getClient(job.tenantId);

    const locations = await prisma.location.findMany({
      where: {
        tenantId: job.tenantId,
        googleLocationId: { not: null },
        deletedAt: null,
      },
      select: { id: true, googleLocationId: true, name: true },
    });

    const end = new Date();
    end.setUTCDate(end.getUTCDate() - 1);
    const start = new Date(end);
    start.setUTCDate(start.getUTCDate() - WINDOW_DAYS);

    let processed = 0;
    let created = 0;
    let failed = 0;

    for (const loc of locations) {
      if (!loc.googleLocationId) continue;
      try {
        const rows = await client.fetchDailyMetrics(
          loc.googleLocationId,
          METRICS,
          ymd(start),
          ymd(end),
        );
        const clean = rows
          .filter((r) => METRIC_SET.has(r.metric))
          .map((r) => ({
            date: r.date,
            metric: r.metric as PerformanceMetric,
            value: r.value,
          }));
        const n = await locationMetricRepository.replaceWindow(
          job.tenantId,
          loc.id,
          start,
          clean,
        );
        created += n;
        processed += 1;
      } catch (err) {
        failed += 1;
        // A single location failing (e.g. not verified for performance data)
        // must not abort the whole run.
        logger.warn("Performance sync failed for location", {
          jobId: job.id,
          locationId: loc.id,
          err: err instanceof Error ? err.message : String(err),
        });
        // Re-throw quota/rate errors so the outer catch schedules a retry.
        if (
          err instanceof GoogleApiError &&
          (err.status === 429 ||
            err.category === "GOOGLE_QUOTA_EXCEEDED" ||
            err.category === "GOOGLE_RATE_LIMIT")
        ) {
          throw err;
        }
      }
    }

    await syncJobService.complete(job.id, {
      status:
        failed > 0 && processed === 0 ? SyncStatus.FAILED : failed > 0 ? SyncStatus.PARTIAL : SyncStatus.SUCCESS,
      totalItems: locations.length,
      itemsProcessed: processed,
      itemsCreated: created,
      itemsUpdated: 0,
      itemsFailed: failed,
      metadata: { windowDays: WINDOW_DAYS, metrics: METRICS.length },
    });

    if (job.googleAccountId) {
      await googleAccountRepository.updateStatus(
        job.googleAccountId,
        GoogleAccountStatus.CONNECTED,
      );
    }
  } catch (err) {
    const category =
      err instanceof GoogleApiError && err.category
        ? err.category
        : err instanceof GoogleApiError && err.status === 429
          ? "GOOGLE_QUOTA_EXCEEDED"
          : "GOOGLE_UNKNOWN_ERROR";
    const message = err instanceof Error ? err.message : String(err);
    logger.warn("Performance sync job failed", { jobId: job.id, category, message });

    if (
      category === "GOOGLE_QUOTA_EXCEEDED" ||
      category === "GOOGLE_RATE_LIMIT" ||
      category === "GOOGLE_SERVER_ERROR" ||
      category === "GOOGLE_NETWORK_ERROR"
    ) {
      if (job.googleAccountId) {
        await googleAccountRepository.updateStatus(
          job.googleAccountId,
          GoogleAccountStatus.RATE_LIMITED,
          message,
        );
      }
      await syncJobService.scheduleRetry(job.id, {
        category,
        message,
        attemptCount: job.attemptCount,
      });
      return;
    }

    await syncJobService.complete(job.id, {
      status: SyncStatus.FAILED,
      itemsProcessed: 0,
      itemsCreated: 0,
      itemsUpdated: 0,
      itemsFailed: 1,
      lastErrorCode: category,
      errorMessage: message,
    });

    if (job.googleAccountId) {
      await googleAccountRepository.updateStatus(
        job.googleAccountId,
        GoogleAccountStatus.CONNECTED,
      );
    }
  }
}
