/**
 * Review campaign service.
 *
 * Builds and sends review-request campaigns over email / WhatsApp / SMS / QR,
 * with per-recipient tracking tokens driving click and conversion analytics.
 *
 * Email sends for real over SMTP. WhatsApp/SMS are "prepared": the service
 * generates per-recipient click-to-send links (wa.me) or message text with a
 * tracking link, which the operator sends (there is no SMS/WhatsApp gateway
 * wired yet). QR produces one tracking link + QR image scanned by many.
 */

import {
  AuditAction,
  CampaignChannel,
  CampaignRecipientStatus,
  CampaignStatus,
  NotificationLevel,
  NotificationType,
} from "@prisma/client";
import { randomBytes } from "node:crypto";
import QRCode from "qrcode";
import { campaignRepository } from "@/server/repositories/campaign.repository";
import { auditRepository } from "@/server/repositories/audit.repository";
import { emailService } from "@/server/email/email.service";
import { emailSettingsService } from "@/server/services/emailSettings.service";
import { notificationService } from "@/server/services/notification.service";
import { subscriptionService } from "@/server/services/subscription.service";
import { prisma } from "@/server/db/prisma";
import { env } from "@/server/utils/env";
import { logger } from "@/server/utils/logger";
import { NotFoundError, ValidationError } from "@/server/utils/errors";
import { parsePagination, buildPagedResult } from "@/server/utils/pagination";
import type { AuthContext } from "@/server/auth/requireSession";

function token(): string {
  return randomBytes(18).toString("hex");
}

function trackingUrl(t: string): string {
  return `${env.APP_URL}/r/c/${t}`;
}

function renderMessage(tpl: string, vars: { name: string; link: string }): string {
  return tpl
    .replace(/\{\{\s*name\s*\}\}/gi, vars.name || "there")
    .replace(/\{\{\s*link\s*\}\}/gi, vars.link);
}

export interface CampaignInput {
  name: string;
  channel: CampaignChannel;
  subject?: string;
  message: string;
  locationId?: string;
  scheduledAt?: string;
  recipients?: Array<{ name?: string; email?: string; phone?: string }>;
}

export const campaignService = {
  async list(ctx: AuthContext, query: URLSearchParams) {
    const pagination = parsePagination(query);
    const { items, total } = await campaignRepository.list({
      tenantId: ctx.tenantId,
      filter: {
        status: (query.get("status") as CampaignStatus) || undefined,
        channel: (query.get("channel") as CampaignChannel) || undefined,
      },
      pagination,
    });
    return buildPagedResult(items.map(serialize), total, pagination);
  },

  async stats(ctx: AuthContext) {
    const [count, agg] = await campaignRepository.stats(ctx.tenantId);
    const sent = agg._sum.sentCount ?? 0;
    const clicks = agg._sum.clickCount ?? 0;
    const conversions = agg._sum.conversionCount ?? 0;
    return {
      campaigns: count,
      recipients: agg._sum.recipientCount ?? 0,
      sent,
      clicks,
      conversions,
      clickRate: sent > 0 ? Math.round((clicks / sent) * 100) : 0,
      conversionRate: sent > 0 ? Math.round((conversions / sent) * 100) : 0,
    };
  },

  async get(ctx: AuthContext, id: string) {
    const campaign = await campaignRepository.findByIdForTenant(id, ctx.tenantId);
    if (!campaign) throw new NotFoundError("Campaign not found");
    const recipients = await campaignRepository.listRecipients(id);
    return {
      ...serialize(campaign),
      recipients: recipients.map((r) => ({
        id: r.id,
        name: r.name,
        email: r.email,
        phone: r.phone,
        status: r.status,
        link: trackingUrl(r.token),
        waLink: r.phone
          ? `https://wa.me/${r.phone.replace(/[^0-9]/g, "")}?text=${encodeURIComponent(renderMessage(campaign.message, { name: r.name ?? "there", link: trackingUrl(r.token) }))}`
          : null,
        sentAt: r.sentAt?.toISOString() ?? null,
        clickedAt: r.clickedAt?.toISOString() ?? null,
        convertedAt: r.convertedAt?.toISOString() ?? null,
      })),
    };
  },

  async create(ctx: AuthContext, input: CampaignInput) {
    await subscriptionService.assertWithinLimit(ctx, "campaignsPerMonth");
    const recipients = input.recipients ?? [];
    const campaign = await campaignRepository.create({
      tenant: { connect: { id: ctx.tenantId } },
      name: input.name,
      channel: input.channel,
      subject: input.subject ?? null,
      message: input.message,
      locationId: input.locationId ?? null,
      scheduledAt: input.scheduledAt ? new Date(input.scheduledAt) : null,
      createdById: ctx.userId,
      recipientCount: recipients.length,
    });

    if (recipients.length > 0) {
      await campaignRepository.addRecipients(
        recipients.map((r) => ({
          campaignId: campaign.id,
          tenantId: ctx.tenantId,
          name: r.name ?? null,
          email: r.email ?? null,
          phone: r.phone ?? null,
          token: token(),
        })),
      );
    }

    await auditRepository.record({
      action: AuditAction.CAMPAIGN_CREATED,
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      metadata: { campaignId: campaign.id, channel: input.channel },
    });

    return this.get(ctx, campaign.id);
  },

  async update(
    ctx: AuthContext,
    id: string,
    input: {
      name?: string;
      subject?: string;
      message?: string;
      locationId?: string;
      scheduledAt?: string | null;
    },
  ) {
    const campaign = await campaignRepository.findByIdForTenant(id, ctx.tenantId);
    if (!campaign) throw new NotFoundError("Campaign not found");
    if (campaign.status === CampaignStatus.SENT) {
      throw new ValidationError("A sent campaign can't be edited.");
    }
    await campaignRepository.update(id, {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.subject !== undefined ? { subject: input.subject } : {}),
      ...(input.message !== undefined ? { message: input.message } : {}),
      ...(input.locationId !== undefined ? { locationId: input.locationId } : {}),
      ...(input.scheduledAt !== undefined ? { scheduledAt: input.scheduledAt ? new Date(input.scheduledAt) : null } : {}),
    });
    return this.get(ctx, id);
  },

  async remove(ctx: AuthContext, id: string) {
    const res = await campaignRepository.remove(id, ctx.tenantId);
    if (res.count === 0) throw new NotFoundError("Campaign not found");
  },

  async addRecipients(ctx: AuthContext, id: string, recipients: Array<{ name?: string; email?: string; phone?: string }>) {
    const campaign = await campaignRepository.findByIdForTenant(id, ctx.tenantId);
    if (!campaign) throw new NotFoundError("Campaign not found");
    await campaignRepository.addRecipients(
      recipients.map((r) => ({
        campaignId: id,
        tenantId: ctx.tenantId,
        name: r.name ?? null,
        email: r.email ?? null,
        phone: r.phone ?? null,
        token: token(),
      })),
    );
    await campaignRepository.incrementCounters(id, { recipientCount: recipients.length });
    return this.get(ctx, id);
  },

  /**
   * Send (or prepare) a campaign. Email delivers over SMTP; other channels
   * generate links the operator sends and mark recipients accordingly.
   */
  async send(ctx: AuthContext, id: string) {
    const campaign = await campaignRepository.findByIdForTenant(id, ctx.tenantId);
    if (!campaign) throw new NotFoundError("Campaign not found");
    if (campaign.status === CampaignStatus.SENT) {
      throw new ValidationError("This campaign has already been sent.");
    }

    // QR campaigns need a single tracking token even without recipients.
    let recipients = await campaignRepository.listRecipients(id, CampaignRecipientStatus.PENDING);
    if (campaign.channel === CampaignChannel.QR && recipients.length === 0) {
      const existing = await campaignRepository.listRecipients(id);
      if (existing.length === 0) {
        await campaignRepository.addRecipients([
          { campaignId: id, tenantId: ctx.tenantId, name: "QR scans", token: token() },
        ]);
        await campaignRepository.incrementCounters(id, { recipientCount: 1 });
        recipients = await campaignRepository.listRecipients(id, CampaignRecipientStatus.PENDING);
      }
    }

    if (recipients.length === 0) {
      throw new ValidationError("Add recipients before sending.");
    }

    const smtp =
      campaign.channel === CampaignChannel.EMAIL
        ? (await emailSettingsService.resolveLeadDelivery(ctx.tenantId).catch(() => ({ smtp: undefined }))).smtp
        : undefined;

    /**
     * Channels this app can actually deliver on its own.
     *
     * SMS and WhatsApp have no provider wired up, so their recipients get a
     * tracking link the operator sends by hand. Those must not be recorded as
     * SENT — doing so reported deliveries that never happened, and inflated
     * `sentCount` and the campaign analytics built on top of it.
     *
     * QR counts as delivered because there is nothing to deliver: the token is
     * live the moment it exists, and the scan is the customer's action.
     */
    const selfDelivering =
      campaign.channel === CampaignChannel.EMAIL ||
      campaign.channel === CampaignChannel.QR;

    let sent = 0;
    let prepared = 0;
    let failed = 0;

    for (const r of recipients) {
      const link = trackingUrl(r.token);
      const rendered = renderMessage(campaign.message, { name: r.name ?? "there", link });
      try {
        if (campaign.channel === CampaignChannel.EMAIL) {
          if (!r.email) {
            await campaignRepository.updateRecipient(r.id, { status: CampaignRecipientStatus.FAILED, error: "No email address" });
            failed++;
            continue;
          }
          await emailService.sendReviewCampaignEmail({
            to: r.email,
            subject: campaign.subject || `We'd love your feedback`,
            businessName: (await tenantName(ctx.tenantId)) ?? "Our business",
            body: rendered,
            reviewUrl: link,
            smtp,
          });
        }
        if (selfDelivering) {
          await campaignRepository.updateRecipient(r.id, {
            status: CampaignRecipientStatus.SENT,
            sentAt: new Date(),
          });
          sent++;
        } else {
          // Link is ready; nothing has been transmitted. `sentAt` stays null so
          // no report can claim a delivery time.
          await campaignRepository.updateRecipient(r.id, {
            status: CampaignRecipientStatus.QUEUED,
          });
          prepared++;
        }
      } catch (err) {
        logger.warn("Campaign recipient send failed", {
          campaignId: id,
          recipientId: r.id,
          err: err instanceof Error ? err.message : String(err),
        });
        await campaignRepository.updateRecipient(r.id, {
          status: CampaignRecipientStatus.FAILED,
          error: err instanceof Error ? err.message.slice(0, 500) : "Send failed",
        });
        failed++;
      }
    }

    await campaignRepository.update(id, { status: CampaignStatus.SENT, sentAt: new Date() });
    // Only real deliveries increment sentCount, so open/click rates stay
    // meaningful for the channels we actually send on.
    await campaignRepository.incrementCounters(id, { sentCount: sent, failedCount: failed });

    await auditRepository.record({
      action: AuditAction.CAMPAIGN_SENT,
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      metadata: { campaignId: id, sent, prepared, failed, channel: campaign.channel },
    });
    void notificationService.emitToTenant({
      tenantId: ctx.tenantId,
      type: NotificationType.CAMPAIGN_COMPLETED,
      level: NotificationLevel.SUCCESS,
      title: selfDelivering
        ? `Campaign "${campaign.name}" sent`
        : `Campaign "${campaign.name}" ready to send`,
      body: selfDelivering
        ? `${sent} recipient${sent === 1 ? "" : "s"} processed${failed ? `, ${failed} failed` : ""}.`
        : `${prepared} tracking link${prepared === 1 ? "" : "s"} generated. ${campaign.channel === CampaignChannel.SMS ? "SMS" : "WhatsApp"} messages are not sent by GReviewPilot — copy the links to your own sending tool.`,
      link: `/dashboard/campaigns?highlight=${id}`,
    });

    return { ...(await this.get(ctx, id)), sent, prepared, failed };
  },

  /** QR data URL for a QR campaign's tracking link. */
  async qrDataUrl(ctx: AuthContext, id: string): Promise<{ url: string; dataUrl: string }> {
    const campaign = await campaignRepository.findByIdForTenant(id, ctx.tenantId);
    if (!campaign) throw new NotFoundError("Campaign not found");
    const recipients = await campaignRepository.listRecipients(id);
    let t = recipients[0]?.token;
    if (!t) {
      t = token();
      await campaignRepository.addRecipients([{ campaignId: id, tenantId: ctx.tenantId, name: "QR scans", token: t }]);
      await campaignRepository.incrementCounters(id, { recipientCount: 1 });
    }
    const url = trackingUrl(t);
    const dataUrl = await QRCode.toDataURL(url, { width: 512, margin: 1 });
    return { url, dataUrl };
  },

  // ---- Tracking (public) ----

  /** Resolve the funnel path a token should land on. */
  async resolveFunnelUrl(token: string): Promise<string> {
    const recipient = await campaignRepository.findRecipientByToken(token);
    if (!recipient) return env.APP_URL;
    const campaign = await prisma.reviewCampaign.findUnique({
      where: { id: recipient.campaignId },
      select: { tenantId: true, locationId: true, tenant: { select: { slug: true } } },
    });
    if (!campaign?.tenant?.slug) return env.APP_URL;

    const location = campaign.locationId
      ? await prisma.location.findFirst({ where: { id: campaign.locationId, tenantId: campaign.tenantId }, select: { slug: true } })
      : await prisma.location.findFirst({ where: { tenantId: campaign.tenantId, status: "ACTIVE", deletedAt: null }, select: { slug: true } });

    if (!location?.slug) return env.APP_URL;
    return `${env.APP_URL}/review/${campaign.tenant.slug}/${location.slug}`;
  },

  /** Mark a click (first click counts) — called by the tracking redirect. */
  async markClicked(token: string): Promise<void> {
    const recipient = await campaignRepository.findRecipientByToken(token);
    if (!recipient) return;
    if (!recipient.clickedAt) {
      await campaignRepository.updateRecipient(recipient.id, {
        status: recipient.status === CampaignRecipientStatus.CONVERTED ? recipient.status : CampaignRecipientStatus.CLICKED,
        clickedAt: new Date(),
      });
      await campaignRepository.incrementCounters(recipient.campaignId, { clickCount: 1 });
    }
  },

  /** Mark a conversion (review redirect) — called from the funnel via cookie. */
  async markConverted(token: string): Promise<void> {
    const recipient = await campaignRepository.findRecipientByToken(token);
    if (!recipient || recipient.convertedAt) return;
    await campaignRepository.updateRecipient(recipient.id, {
      status: CampaignRecipientStatus.CONVERTED,
      convertedAt: new Date(),
    });
    await campaignRepository.incrementCounters(recipient.campaignId, { conversionCount: 1 });
  },
};

async function tenantName(tenantId: string): Promise<string | null> {
  const t = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { name: true } });
  return t?.name ?? null;
}

function serialize(c: {
  id: string;
  name: string;
  channel: CampaignChannel;
  status: CampaignStatus;
  subject: string | null;
  message: string;
  locationId: string | null;
  scheduledAt: Date | null;
  sentAt: Date | null;
  recipientCount: number;
  sentCount: number;
  clickCount: number;
  conversionCount: number;
  failedCount: number;
  createdAt: Date;
}) {
  return {
    id: c.id,
    name: c.name,
    channel: c.channel,
    status: c.status,
    subject: c.subject,
    message: c.message,
    locationId: c.locationId,
    scheduledAt: c.scheduledAt?.toISOString() ?? null,
    sentAt: c.sentAt?.toISOString() ?? null,
    recipientCount: c.recipientCount,
    sentCount: c.sentCount,
    clickCount: c.clickCount,
    conversionCount: c.conversionCount,
    failedCount: c.failedCount,
    createdAt: c.createdAt.toISOString(),
  };
}
