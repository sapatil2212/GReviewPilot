/**
 * GET /api/private/reports/[id]/export?format=pdf|csv — download a report.
 */

import type { NextRequest } from "next/server";
import { AuditAction } from "@prisma/client";
import { requireSession } from "@/server/auth/requireSession";
import { requirePermission } from "@/server/permissions/permissions";
import { reportService, type ReportPayload } from "@/server/services/report.service";
import { reportToCsv, reportToPdf } from "@/server/services/reportExport";
import { auditRepository } from "@/server/repositories/audit.repository";
import { handleError } from "@/server/utils/response";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "report:read");
    const { id } = await params;
    const format = new URL(req.url).searchParams.get("format") === "csv" ? "csv" : "pdf";

    const row = await reportService.get(ctx, id);
    const payload = row.payload as unknown as ReportPayload;
    const base = `${payload.title.replace(/\s+/g, "-").toLowerCase()}-${row.createdAt.toISOString().slice(0, 10)}`;

    await auditRepository.record({
      action: AuditAction.REPORT_EXPORTED,
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      metadata: { reportId: id, format },
    });

    if (format === "csv") {
      return new Response(reportToCsv(payload), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${base}.csv"`,
        },
      });
    }

    const pdf = await reportToPdf(payload);
    return new Response(Buffer.from(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${base}.pdf"`,
      },
    });
  } catch (err) {
    return handleError(err);
  }
}
