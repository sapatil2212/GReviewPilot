import { test } from "node:test";
import assert from "node:assert/strict";
import { makeFakeDb } from "./fakeDb";
import { createAllInOne, publicAllInOne } from "../allInOne.service";
import { approve, recordEvent, resolvePublicTarget, type PublicTarget } from "../public.service";
import { AppError, NotFoundError, ValidationError } from "@/server/utils/errors";

function stub(table: object, method: string, fn: () => Promise<never>) {
  (table as Record<string, unknown>)[method] = fn;
}

const TOKEN = "AbCdEfGhIjKlMnOpQrStUv12";
const BIZ_TOKEN = "ZyXwVuTsRqPoNmLkJiHgFe98";
const G = "https://g.page/r/CabcDEF123/review";

const biz = (over: Record<string, unknown> = {}) => ({
  id: "b1",
  tenantId: "t1",
  name: "Acme Dental",
  category: "Dental",
  description: null,
  logoUrl: null,
  defaultLanguage: "en",
  googleReviewUrl: G,
  services: ["Cleaning"],
  socialLinks: [{ platform: "instagram", url: "https://www.instagram.com/acme" }],
  status: "active",
  deletedAt: null,
  publicToken: BIZ_TOKEN,
  ...over,
});

const aio = (over: Record<string, unknown> = {}) => ({
  id: "q1",
  tenantId: "t1",
  businessId: "b1",
  token: TOKEN,
  label: "Desk",
  showBooking: false,
  showReview: true,
  showSocial: true,
  scanCount: 0,
  lastScanAt: null,
  status: "active",
  deletedAt: null,
  ...over,
});

test("publicAllInOne: null for invalid token, deleted QR, inactive or deleted business", async () => {
  assert.equal(await publicAllInOne("short", makeFakeDb({ businesses: [biz()], allInOnes: [aio()] })), null);
  assert.equal(await publicAllInOne("not valid token!!!!!!!!!", makeFakeDb({})), null);
  assert.equal(await publicAllInOne(TOKEN, makeFakeDb({ businesses: [biz()], allInOnes: [aio({ deletedAt: new Date() })] })), null);
  assert.equal(await publicAllInOne(TOKEN, makeFakeDb({ businesses: [biz()], allInOnes: [aio({ status: "inactive" })] })), null);
  assert.equal(await publicAllInOne(TOKEN, makeFakeDb({ businesses: [biz({ status: "inactive" })], allInOnes: [aio()] })), null);
  assert.equal(await publicAllInOne(TOKEN, makeFakeDb({ businesses: [biz({ deletedAt: new Date() })], allInOnes: [aio()] })), null);
});

test("publicAllInOne: returns sections and counts the scan", async () => {
  const db = makeFakeDb({ businesses: [biz()], allInOnes: [aio()] });
  const r = await publicAllInOne(TOKEN, db);
  assert.ok(r);
  assert.equal(r.reviewUrl, `/rv/${BIZ_TOKEN}`);
  assert.equal(r.bookingUrl, null);
  assert.equal(r.socialLinks.length, 1);
  assert.equal(db.rvAllInOneQr.rows[0]!.scanCount, 1);
});

test("publicAllInOne: hides sections that cannot be shown; booking never shows in Phase 1", async () => {
  const db = makeFakeDb({
    businesses: [biz({ googleReviewUrl: null, socialLinks: [] })],
    allInOnes: [aio({ showBooking: true })],
  });
  const r = await publicAllInOne(TOKEN, db);
  assert.ok(r);
  assert.equal(r.reviewUrl, null);
  assert.equal(r.bookingUrl, null);
  assert.deepEqual(r.socialLinks, []);
});

test("publicAllInOne: a failing scan counter never breaks the page", async () => {
  const db = makeFakeDb({ businesses: [biz()], allInOnes: [aio()] });
  stub(db.rvAllInOneQr, "update", async () => {
    throw new Error("db down");
  });
  assert.ok(await publicAllInOne(TOKEN, db));
});

const input = (over: Record<string, unknown> = {}) => ({
  businessId: "b1",
  label: "Desk",
  showBooking: false,
  showReview: true,
  showSocial: true,
  fgColor: "#0f172a",
  bgColor: "#ffffff",
  includeLogo: false,
  ...over,
});

test("createAllInOne: prerequisite errors", async () => {
  const ctx = { tenantId: "t1" };
  await assert.rejects(createAllInOne(ctx, input(), makeFakeDb({ businesses: [] })), NotFoundError);
  // tenant isolation
  await assert.rejects(createAllInOne({ tenantId: "other" }, input(), makeFakeDb({ businesses: [biz()] })), NotFoundError);
  await assert.rejects(createAllInOne(ctx, input(), makeFakeDb({ businesses: [biz({ deletedAt: new Date() })] })), NotFoundError);
  await assert.rejects(createAllInOne(ctx, input({ includeLogo: true }), makeFakeDb({ businesses: [biz()] })), /logo/i);
  await assert.rejects(createAllInOne(ctx, input(), makeFakeDb({ businesses: [biz({ googleReviewUrl: null })] })), /Google review link/);
  await assert.rejects(createAllInOne(ctx, input(), makeFakeDb({ businesses: [biz({ socialLinks: [] })] })), /social link/);
  await assert.rejects(createAllInOne(ctx, input({ showBooking: true }), makeFakeDb({ businesses: [biz()] })), ValidationError);
  const ok = await createAllInOne(ctx, input(), makeFakeDb({ businesses: [biz()] }));
  assert.match(ok.token, /^[A-Za-z0-9_-]{24}$/);
});

// ---------- public review flow ----------
const target = (over: Partial<PublicTarget> = {}): PublicTarget => ({
  tenantId: "t1",
  business: {
    id: "b1",
    name: "Acme Dental",
    category: null,
    description: null,
    logoUrl: null,
    defaultLanguage: "en",
    googleReviewUrl: G,
    services: [],
    socialLinks: [{ platform: "instagram", url: "https://www.instagram.com/acme" }],
  },
  qr: { id: "q9", campaignId: null },
  campaign: null,
  ...over,
});

test("resolvePublicTarget: review QR token and business token; 404 when inactive/deleted", async () => {
  const qr = { id: "q9", tenantId: "t1", businessId: "b1", token: TOKEN, status: "active", deletedAt: null, campaignId: null };
  const t1 = await resolvePublicTarget(TOKEN, makeFakeDb({ businesses: [biz()], qrCodes: [qr] }));
  assert.equal(t1?.qr?.id, "q9");
  const t2 = await resolvePublicTarget(BIZ_TOKEN, makeFakeDb({ businesses: [biz()] }));
  assert.equal(t2?.qr, null);
  assert.equal(await resolvePublicTarget(TOKEN, makeFakeDb({ businesses: [biz({ deletedAt: new Date() })], qrCodes: [qr] })), null);
  assert.equal(await resolvePublicTarget(BIZ_TOKEN, makeFakeDb({ businesses: [biz({ status: "inactive" })] })), null);
  const camp = { id: "c1", status: "inactive", deletedAt: null, name: "x" };
  assert.equal(
    await resolvePublicTarget(TOKEN, makeFakeDb({ businesses: [biz()], qrCodes: [{ ...qr, campaignId: "c1" }], campaigns: [camp] })),
    null,
  );
  assert.equal(await resolvePublicTarget("bad", makeFakeDb({})), null);
});

test("page_view is deduplicated per visitor, QR and 30 minutes", async () => {
  const db = makeFakeDb({});
  const e = { visitorId: "visitor-0001", eventType: "page_view" as const };
  assert.equal((await recordEvent(target(), e, db)).recorded, true);
  assert.equal((await recordEvent(target(), e, db)).recorded, false);
  // another visitor counts
  assert.equal((await recordEvent(target(), { ...e, visitorId: "visitor-0002" }, db)).recorded, true);
  // another QR counts
  assert.equal((await recordEvent(target({ qr: { id: "q10", campaignId: null } }), e, db)).recorded, true);
  // after 30 minutes it counts again
  for (const r of db.rvEvent.rows) r.createdAt = new Date(Date.now() - 31 * 60 * 1000);
  assert.equal((await recordEvent(target(), e, db)).recorded, true);
});

test("social_opened is accepted only for platforms the business shows", async () => {
  const db = makeFakeDb({});
  const base = { visitorId: "visitor-0001", eventType: "social_opened" as const };
  assert.equal((await recordEvent(target(), { ...base, platform: "instagram" }, db)).recorded, true);
  await assert.rejects(recordEvent(target(), { ...base, platform: "facebook" }, db), ValidationError);
  await assert.rejects(recordEvent(target(), base, db), ValidationError);
});

test("analytics write failures never break the journey", async () => {
  const db = makeFakeDb({});
  stub(db.rvEvent, "create", async () => {
    throw new Error("db down");
  });
  assert.deepEqual(await recordEvent(target(), { visitorId: "visitor-0001", eventType: "rating_selected", rating: 3 }, db), { recorded: false });
});

const approveBody = {
  visitorId: "visitor-0001",
  rating: 1 as const,
  language: "en" as const,
  feedback: "",
  finalText: "I waited a long time and nobody explained why.",
  edited: false,
  confirmed: true as const,
};

test("approve: needs a Google link, otherwise 409; same link for every rating", async () => {
  const noLink = target();
  noLink.business.googleReviewUrl = null;
  await assert.rejects(approve(noLink, approveBody, makeFakeDb({})), (e: unknown) => e instanceof AppError && e.status === 409);
  const urls = new Set<string>();
  for (const rating of [1, 2, 3, 4, 5] as const) {
    const db = makeFakeDb({});
    const r = await approve(target(), { ...approveBody, rating }, db);
    urls.add(r.googleUrl);
    assert.equal(r.jobId, null);
    assert.equal(db.rvApproval.rows.length, 1);
    assert.ok(db.rvEvent.rows.some((x) => x.eventType === "draft_approved"));
  }
  assert.equal(urls.size, 1);
});

// AI tests live in ai-claude.test.ts.
