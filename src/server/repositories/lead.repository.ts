/**
 * Lead repository — tenant-wide view over website form submissions.
 *
 * The per-site inbox lives in siteForm.service; this is the workspace-level
 * pipeline: every lead across every site, with assignment, follow-up, source,
 * and a running note history layered on top of the raw SiteFormSubmission.
 */

import { Prisma, SiteFormSubmissionStatus } from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { buildOrderBy, type PaginationQuery } from "@/server/utils/pagination";

const LEAD_INCLUDE = {
  form: { select: { id: true, name: true, site: { select: { id: true, name: true } } } },
  _count: { select: { notes: true } },
} satisfies Prisma.SiteFormSubmissionInclude;

export type LeadRow = Prisma.SiteFormSubmissionGetPayload<{ include: typeof LEAD_INCLUDE }>;

const SORTABLE = ["createdAt", "followUpAt", "status", "name"] as const;

export interface LeadFilter {
  status?: SiteFormSubmissionStatus;
  assignedToId?: string;
  unassigned?: boolean;
  formId?: string;
  source?: string;
  followUpDue?: boolean;
  includeSpam?: boolean;
}

function buildWhere(tenantId: string, f: LeadFilter, search?: string): Prisma.SiteFormSubmissionWhereInput {
  return {
    tenantId,
    ...(f.status ? { status: f.status } : f.includeSpam ? {} : { status: { not: SiteFormSubmissionStatus.SPAM } }),
    ...(f.assignedToId ? { assignedToId: f.assignedToId } : {}),
    ...(f.unassigned ? { assignedToId: null } : {}),
    ...(f.formId ? { formId: f.formId } : {}),
    ...(f.source ? { source: f.source } : {}),
    ...(f.followUpDue ? { followUpAt: { not: null, lte: new Date() } } : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search } },
            { email: { contains: search } },
            { phone: { contains: search } },
          ],
        }
      : {}),
  };
}

export const leadRepository = {
  list(args: { tenantId: string; filter: LeadFilter; pagination: PaginationQuery }) {
    const where = buildWhere(args.tenantId, args.filter, args.pagination.search);
    const orderBy = buildOrderBy(args.pagination, SORTABLE, "createdAt");
    const skip = (args.pagination.page - 1) * args.pagination.pageSize;
    const take = args.pagination.pageSize;
    return prisma
      .$transaction([
        prisma.siteFormSubmission.findMany({ where, include: LEAD_INCLUDE, orderBy, skip, take }),
        prisma.siteFormSubmission.count({ where }),
      ])
      .then(([items, total]) => ({ items, total }));
  },

  findByIdForTenant(id: string, tenantId: string) {
    return prisma.siteFormSubmission.findFirst({
      where: { id, tenantId },
      include: {
        ...LEAD_INCLUDE,
        notes: { orderBy: { createdAt: "desc" } },
      },
    });
  },

  update(id: string, data: Prisma.SiteFormSubmissionUpdateInput) {
    return prisma.siteFormSubmission.update({ where: { id }, data, include: LEAD_INCLUDE });
  },

  addNote(submissionId: string, tenantId: string, authorId: string | null, body: string) {
    return prisma.leadNote.create({
      data: { submissionId, tenantId, authorId, body },
    });
  },

  listNotes(submissionId: string) {
    return prisma.leadNote.findMany({ where: { submissionId }, orderBy: { createdAt: "desc" } });
  },

  removeNote(noteId: string, tenantId: string) {
    return prisma.leadNote.deleteMany({ where: { id: noteId, tenantId } });
  },

  exportRows(tenantId: string, filter: LeadFilter) {
    return prisma.siteFormSubmission.findMany({
      where: buildWhere(tenantId, filter),
      include: LEAD_INCLUDE,
      orderBy: { createdAt: "desc" },
      take: 5000,
    });
  },

  stats(tenantId: string) {
    return prisma.$transaction([
      prisma.siteFormSubmission.count({ where: { tenantId, status: { not: SiteFormSubmissionStatus.SPAM } } }),
      prisma.siteFormSubmission.count({ where: { tenantId, status: SiteFormSubmissionStatus.NEW } }),
      prisma.siteFormSubmission.count({ where: { tenantId, assignedToId: null, status: { not: SiteFormSubmissionStatus.SPAM } } }),
      prisma.siteFormSubmission.count({ where: { tenantId, followUpAt: { not: null, lte: new Date() } } }),
    ]);
  },

  /** Distinct non-null sources for the filter dropdown. */
  async distinctSources(tenantId: string): Promise<string[]> {
    const rows = await prisma.siteFormSubmission.findMany({
      where: { tenantId, source: { not: null } },
      select: { source: true },
      distinct: ["source"],
      take: 50,
    });
    return rows.map((r) => r.source!).filter(Boolean);
  },
};
