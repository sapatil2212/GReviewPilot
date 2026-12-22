/**
 * Email service — orchestrates template rendering and delivery.
 * Route handlers and services call this; they never touch templates
 * or the transport directly.
 */

import { emailClient, sendWithSmtp, type SmtpTransportConfig } from "./client";
import {
  invitationTemplate,
  newDeviceLoginTemplate,
  passwordChangedTemplate,
  passwordResetTemplate,
  signupOtpTemplate,
  siteLeadTemplate,
  verifyEmailTemplate,
  welcomeTemplate,
} from "./templates";
import { env } from "@/server/utils/env";
import { logger } from "@/server/utils/logger";

/**
 * Fire-and-forget send. Wraps every send so a broken SMTP call
 * never crashes the primary request (signup, reset, etc.).
 */
async function safeSend(to: string, msg: { subject: string; html: string; text?: string }) {
  try {
    await emailClient.send({ to, ...msg });
  } catch (err) {
    logger.error("Failed to send email", {
      to,
      subject: msg.subject,
      err: err instanceof Error ? err.message : String(err),
    });
  }
}

export const emailService = {
  /**
   * Notify a tenant of a new website enquiry.
   *
   * Sent to each recipient separately rather than as one multi-recipient
   * message, so notification addresses are not disclosed to each other.
   */
  async sendSiteLeadEmail(opts: {
    to: string[];
    siteName: string;
    formName: string;
    fields: Array<{ label: string; value: string }>;
    pagePath?: string | null;
    /** When present, deliver through the tenant's own mail server. */
    smtp?: SmtpTransportConfig;
  }) {
    const msg = siteLeadTemplate({
      appUrl: env.APP_URL,
      siteName: opts.siteName,
      formName: opts.formName,
      fields: opts.fields,
      pagePath: opts.pagePath,
      dashboardUrl: `${env.APP_URL}/dashboard/website`,
    });
    await Promise.all(
      opts.to.map((recipient) =>
        opts.smtp
          ? sendWithSmtp(opts.smtp, { to: recipient, ...msg }).catch((err) =>
              logger.error("Tenant SMTP lead email failed", {
                to: recipient,
                err: err instanceof Error ? err.message : String(err),
              }),
            )
          : safeSend(recipient, msg),
      ),
    );
  },

  /**
   * Deliver a public contact-form enquiry to our own support mailbox.
   *
   * Throws on failure rather than swallowing it, because the visitor is shown a
   * confirmation only when this resolves. A form that silently discards
   * messages while claiming they were received is worse than one that reports a
   * problem and invites the sender to email directly.
   *
   * `replyTo` is the sender's address so support can reply from the mailbox
   * without copy-pasting; the envelope From stays our own so the message is not
   * rejected by SPF/DMARC.
   */
  async sendContactEnquiryEmail(opts: {
    to: string;
    topic: string;
    name: string;
    email: string;
    company?: string;
    locations?: string;
    message: string;
  }) {
    const esc = (s: string) =>
      s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const rows: Array<[string, string]> = [
      ["Topic", opts.topic],
      ["Name", opts.name],
      ["Email", opts.email],
      ...(opts.company ? ([["Company", opts.company]] as Array<[string, string]>) : []),
      ...(opts.locations ? ([["Locations", opts.locations]] as Array<[string, string]>) : []),
    ];
    const html = `<!doctype html><html><body style="font-family:Arial,Helvetica,sans-serif;background:#f6f8fb;padding:24px;">
  <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:28px;">
    <h2 style="margin:0 0 16px;color:#0f172a;">New enquiry from greviewpilot.com</h2>
    <table style="width:100%;border-collapse:collapse;font-size:14px;color:#334155;">
      ${rows
        .map(
          ([k, v]) =>
            `<tr><td style="padding:6px 0;color:#64748b;width:110px;">${k}</td><td style="padding:6px 0;font-weight:600;">${esc(v)}</td></tr>`,
        )
        .join("")}
    </table>
    <div style="margin-top:18px;padding-top:16px;border-top:1px solid #e2e8f0;color:#334155;font-size:14px;line-height:1.6;white-space:pre-wrap;">${esc(
      opts.message,
    )}</div>
  </div>
</body></html>`;
    const text = [
      ...rows.map(([k, v]) => `${k}: ${v}`),
      "",
      opts.message,
    ].join("\n");
    await emailClient.send({
      to: opts.to,
      subject: `[${opts.topic}] Enquiry from ${opts.name}`,
      html,
      text,
      replyTo: opts.email,
    });
  },

  /**
   * Business Growth Plan enrolment. One copy to the admin inbox, one to the
   * person who submitted the form. Both use our authenticated From address.
   */
  async sendBusinessGrowthEnrolment(opts: {
    adminTo: string;
    name: string;
    email: string;
    phone: string;
    businessName: string;
    city: string;
    locations: string;
    website?: string;
  }) {
    const esc = (s: string) =>
      s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const rows: Array<[string, string]> = [
      ["Name", opts.name],
      ["Email", opts.email],
      ["Phone", opts.phone],
      ["Business", opts.businessName],
      ["City", opts.city],
      ["Locations", opts.locations],
      ["Website", opts.website ?? "Not provided"],
      ["Plan", "Business Growth Plan · ₹1,499/month"],
    ];
    const table = rows
      .map(
        ([k, v]) =>
          `<tr><td style="padding:6px 0;color:#64748b;width:120px;">${k}</td><td style="padding:6px 0;font-weight:600;">${esc(v)}</td></tr>`,
      )
      .join("");
    const text = rows.map(([k, v]) => `${k}: ${v}`).join("\n");
    const wrap = (title: string, intro: string) => `<!doctype html><html><body style="font-family:Arial,Helvetica,sans-serif;background:#f6f8fb;padding:24px;">
  <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:28px;">
    <h2 style="margin:0 0 8px;color:#0f172a;">${title}</h2>
    <p style="margin:0 0 16px;color:#475569;font-size:14px;line-height:1.5;">${intro}</p>
    <table style="width:100%;border-collapse:collapse;font-size:14px;color:#334155;">${table}</table>
    <p style="margin:18px 0 0;color:#64748b;font-size:12px;">Custom website and GMB profile creation and optimisation are subject to terms and conditions. This email is not a payment receipt and does not activate a workspace.</p>
  </div>
</body></html>`;

    await emailClient.send({
      to: opts.adminTo,
      subject: `Business Growth Plan enrolment — ${opts.businessName}`,
      html: wrap(
        "New Business Growth Plan enrolment",
        "Someone asked to enrol from the pricing page. Reply to this message to reach them.",
      ),
      text,
      replyTo: opts.email,
    });
    await emailClient.send({
      to: opts.email,
      subject: "We received your Business Growth Plan enrolment",
      html: wrap(
        "Thanks, we have your enrolment",
        `Hi ${esc(opts.name)}, we received your Business Growth Plan request for ${esc(opts.businessName)}. A person on the GReviewPilot team will contact you about next steps. Nothing has been charged.`,
      ),
      text: `Hi ${opts.name},\n\nWe received your Business Growth Plan request. Nothing has been charged. We will contact you about next steps.\n\n${text}`,
    });
  },

  /**
   * Send a test message through a tenant's SMTP config, so they can confirm
   * the connection works before relying on it for real leads. Throws on
   * failure (unlike the fire-and-forget lead path) so the UI can surface why.
   */
  async sendSmtpTestEmail(opts: { smtp: SmtpTransportConfig; to: string }) {
    await sendWithSmtp(opts.smtp, {
      to: opts.to,
      subject: "Your SMTP connection works",
      html: `<p>This is a test email from your website builder. If you are reading this, your SMTP settings are working and new website leads will be delivered to your inbox.</p>`,
      text: "This is a test email from your website builder. Your SMTP settings are working.",
    });
  },

  async sendVerificationEmail(opts: { to: string; firstName?: string; token: string }) {
    const verifyUrl = `${env.APP_URL}/auth/verify-email?token=${encodeURIComponent(opts.token)}`;
    const msg = verifyEmailTemplate({
      appUrl: env.APP_URL,
      firstName: opts.firstName,
      verifyUrl,
    });
    await safeSend(opts.to, msg);
  },

  async sendWelcomeEmail(opts: { to: string; firstName?: string }) {
    const msg = welcomeTemplate({ appUrl: env.APP_URL, firstName: opts.firstName });
    await safeSend(opts.to, msg);
  },

  async sendPasswordResetEmail(opts: { to: string; firstName?: string; token: string }) {
    const resetUrl = `${env.APP_URL}/auth/reset-password?token=${encodeURIComponent(opts.token)}`;
    const msg = passwordResetTemplate({
      appUrl: env.APP_URL,
      firstName: opts.firstName,
      resetUrl,
    });
    await safeSend(opts.to, msg);
  },

  async sendPasswordChangedEmail(opts: {
    to: string;
    firstName?: string;
    ipAddress?: string | null;
  }) {
    const msg = passwordChangedTemplate({
      appUrl: env.APP_URL,
      firstName: opts.firstName,
      ipAddress: opts.ipAddress,
    });
    await safeSend(opts.to, msg);
  },

  async sendSignupOtpEmail(opts: { to: string; firstName?: string; code: string }) {
    const msg = signupOtpTemplate({
      appUrl: env.APP_URL,
      firstName: opts.firstName,
      code: opts.code,
    });
    await safeSend(opts.to, msg);
  },

  async sendInvitationEmail(opts: {
    to: string;
    firstName?: string;
    inviterName?: string;
    tenantName: string;
    role: string;
    token: string;
    message?: string;
    expiresInHours: number;
  }) {
    const inviteUrl = `${env.APP_URL}/auth/invitation?token=${encodeURIComponent(opts.token)}`;
    const msg = invitationTemplate({
      appUrl: env.APP_URL,
      firstName: opts.firstName,
      inviterName: opts.inviterName,
      tenantName: opts.tenantName,
      role: opts.role,
      inviteUrl,
      message: opts.message,
      expiresInHours: opts.expiresInHours,
    });
    await safeSend(opts.to, msg);
  },

  async sendNewDeviceLoginEmail(opts: {
    to: string;
    firstName?: string;
    browser?: string | null;
    os?: string | null;
    ipAddress?: string | null;
  }) {
    const msg = newDeviceLoginTemplate({
      appUrl: env.APP_URL,
      firstName: opts.firstName,
      browser: opts.browser,
      os: opts.os,
      ipAddress: opts.ipAddress,
    });
    await safeSend(opts.to, msg);
  },

  /**
   * Review-request email for a campaign. Throws on failure so the campaign
   * sender can mark the recipient FAILED (unlike the fire-and-forget paths).
   * `reviewUrl` is the per-recipient tracking link that funnels to Google.
   */
  async sendReviewCampaignEmail(opts: {
    to: string;
    subject: string;
    businessName: string;
    body: string;
    reviewUrl: string;
    smtp?: SmtpTransportConfig;
  }) {
    const safeBody = opts.body.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br/>");
    const html = `<!doctype html><html><body style="font-family:Arial,Helvetica,sans-serif;background:#f6f8fb;padding:24px;">
  <div style="max-width:520px;margin:0 auto;background:#fff;border-radius:12px;padding:28px;">
    <h2 style="margin:0 0 12px;color:#0f172a;">${opts.businessName}</h2>
    <div style="color:#334155;font-size:14px;line-height:1.6;">${safeBody}</div>
    <div style="text-align:center;margin:24px 0 8px;">
      <a href="${opts.reviewUrl}" style="background:#2563eb;color:#fff;text-decoration:none;padding:12px 24px;border-radius:8px;font-weight:600;font-size:14px;display:inline-block;">Leave a review</a>
    </div>
    <p style="color:#94a3b8;font-size:11px;text-align:center;margin-top:16px;">If the button doesn't work, copy this link: ${opts.reviewUrl}</p>
  </div>
</body></html>`;
    const text = `${opts.body}\n\nLeave a review: ${opts.reviewUrl}`;
    const msg = { subject: opts.subject, html, text };
    if (opts.smtp) {
      await sendWithSmtp(opts.smtp, { to: opts.to, ...msg });
    } else {
      await emailClient.send({ to: opts.to, ...msg });
    }
  },
};
