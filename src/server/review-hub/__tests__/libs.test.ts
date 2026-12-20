import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeSocialLink, sanitizeSocialLinks } from "@/lib/review-hub/social-platforms";
import { validateGoogleReviewUrl } from "@/lib/review-hub/google-url";
import { qrSvg, safeColor } from "../qr";
import { draftSimilarity, hasPositiveWords, isValidDraft, selectDrafts, extractJson } from "../ai-guards";

const url = (p: Parameters<typeof normalizeSocialLink>[0], v: string) => {
  const r = normalizeSocialLink(p, v);
  return r.error === undefined ? r.url : `ERR:${r.error}`;
};

test("normalizeSocialLink: handles and full URLs", () => {
  assert.equal(url("instagram", "@acme"), "https://www.instagram.com/acme");
  assert.equal(url("instagram", "instagram.com/acme"), "https://instagram.com/acme");
  assert.equal(url("instagram", "http://instagram.com/acme"), "https://instagram.com/acme");
  assert.equal(url("x", "@acme"), "https://x.com/acme");
  assert.equal(url("telegram", "acme"), "https://t.me/acme");
  assert.equal(url("snapchat", "acme"), "https://www.snapchat.com/add/acme");
  assert.equal(url("tiktok", "@acme"), "https://www.tiktok.com/@acme");
  assert.equal(url("instagram", "john.doe"), "https://www.instagram.com/john.doe");
});

test("normalizeSocialLink: wrong host rejected", () => {
  const r = url("instagram", "https://evil.com/acme");
  assert.match(r, /^ERR:This link is not on Instagram \(it points to evil\.com\)/);
  assert.match(url("facebook", "https://facebook.com.evil.com/x"), /^ERR:/);
});

test("normalizeSocialLink: YouTube sub_confirmation", () => {
  assert.equal(url("youtube", "@acme"), "https://www.youtube.com/@acme?sub_confirmation=1");
  assert.match(url("youtube", "https://www.youtube.com/channel/UC123"), /sub_confirmation=1/);
  assert.doesNotMatch(url("youtube", "https://www.youtube.com/watch?v=abc"), /sub_confirmation/);
});

test("normalizeSocialLink: WhatsApp numbers", () => {
  assert.equal(url("whatsapp", "9876543210"), "https://wa.me/919876543210");
  assert.equal(url("whatsapp", "+91 98765-43210"), "https://wa.me/919876543210");
  assert.equal(url("whatsapp", "https://wa.me/14155550123"), "https://wa.me/14155550123");
  assert.match(url("whatsapp", "abc"), /^ERR:/);
});

test("normalizeSocialLink: LinkedIn needs a full link; website rules", () => {
  assert.match(url("linkedin", "acme"), /^ERR:/);
  assert.equal(url("linkedin", "linkedin.com/company/acme"), "https://linkedin.com/company/acme");
  assert.equal(url("website", "example.com"), "https://example.com/");
  assert.match(url("website", "http://localhost:3000"), /^ERR:/);
  assert.match(url("website", "http://192.168.1.1"), /^ERR:/);
  assert.match(url("website", "intranet"), /^ERR:/);
  assert.match(url("website", "https://user:pw@example.com"), /^ERR:/);
});

test("sanitizeSocialLinks: dedupes and drops invalid", () => {
  const out = sanitizeSocialLinks([
    { platform: "instagram", url: "@acme" },
    { platform: "instagram", url: "@other" },
    { platform: "facebook", url: "https://evil.com/x" },
    { platform: "nope", url: "x" },
    null,
    { platform: "x", url: "acme" },
  ]);
  assert.deepEqual(out, [
    { platform: "instagram", url: "https://www.instagram.com/acme" },
    { platform: "x", url: "https://x.com/acme" },
  ]);
  assert.deepEqual(sanitizeSocialLinks("bad"), []);
});

test("validateGoogleReviewUrl: accepted shapes", () => {
  for (const [u, kind] of [
    ["https://g.page/r/CabcDEF123/review", "short"],
    ["https://g.co/kgs/abc123", "short"],
    ["https://maps.app.goo.gl/AbCd123", "short"],
    ["https://goo.gl/maps/abc", "short"],
    ["https://search.google.com/local/writereview?placeid=ChIJ123", "writereview"],
    ["https://www.google.com/maps/place/Acme/@1,2,3z", "maps"],
    ["https://www.google.co.in/maps/place/x", "maps"],
    ["https://www.google.com/search?q=acme+reviews", "search"],
    ["https://www.google.in/search#lrd=0x1:0x2,3", "search"],
  ] as const) {
    const r = validateGoogleReviewUrl(u);
    assert.equal(r.valid, true, u);
    assert.equal(r.kind, kind, u);
  }
});

test("validateGoogleReviewUrl: rejected shapes", () => {
  for (const u of [
    "",
    "not a url",
    "http://g.page/r/abc/review",
    "https://g.page/r/abc",
    "https://g.page/abc/review",
    "https://user:pw@g.page/r/abc/review",
    "https://g.page:8443/r/abc/review",
    "https://evil.com/maps/x",
    "https://google.com.evil.com/maps/x",
    "https://www.google.com/local/writereview",
    "https://www.google.com/",
    "https://www.google.com/search",
    "https://g.co/",
  ]) {
    assert.equal(validateGoogleReviewUrl(u).valid, false, u);
  }
});

test("qrSvg: logo overlay only for allowed URLs", async () => {
  const plain = await qrSvg("https://x.test/l/abc");
  assert.doesNotMatch(plain, /<image/);
  const https = await qrSvg("https://x.test/l/abc", { logoUrl: "https://cdn.test/logo.png" });
  assert.match(https, /<image[^>]+https:\/\/cdn\.test\/logo\.png/);
  const data = await qrSvg("https://x.test/l/abc", { logoUrl: "data:image/png;base64,AAAA" });
  assert.match(data, /<image/);
  for (const bad of ["http://cdn.test/l.png", "data:image/svg+xml;base64,AAAA", "javascript:alert(1)", "data:text/html;base64,AAAA"]) {
    assert.doesNotMatch(await qrSvg("https://x.test/l/abc", { logoUrl: bad }), /<image/, bad);
  }
});

test("qrSvg: colours cannot inject", async () => {
  assert.equal(safeColor('#fff"/><script>', "#000000"), "#000000");
  const svg = await qrSvg("https://x.test", { fg: '"><script>', bg: "red" });
  assert.doesNotMatch(svg, /script/);
});

test("draftSimilarity", () => {
  const a = "The staff were polite and the doctor explained everything clearly";
  assert.equal(draftSimilarity(a, a), 1);
  assert.ok(draftSimilarity(a, "Parking was a problem and the waiting room was crowded today") < 0.1);
  assert.ok(draftSimilarity(a, "The staff were polite and the doctor explained everything well") > 0.45);
  assert.equal(draftSimilarity("", a), 0);
});

test("sentiment guard: 1-2 star drafts reject praise", () => {
  const harsh = "I waited over an hour and nobody told me why. The service was slow and I left unhappy with how it went.";
  assert.equal(isValidDraft(harsh, 1), true);
  assert.equal(isValidDraft("I waited long but the staff was friendly and I would recommend them to anyone.", 2), false);
  assert.equal(isValidDraft("I waited long but the staff was friendly and I would recommend them to anyone.", 5), true);
  assert.equal(hasPositiveWords("बहुत अच्छा अनुभव रहा"), true);
  assert.equal(hasPositiveWords("Bahut accha service tha"), true);
  assert.equal(hasPositiveWords("Intezaar bahut lamba tha aur kisi ne nahi bataya"), false);
});

test("BAD_CONTENT: links, emails, phones, hashtags, emoji", () => {
  const ok = "The visit went fine and the staff explained the treatment plan to me clearly.";
  assert.equal(isValidDraft(ok, 4), true);
  for (const bad of [
    ok + " See www.example.com",
    ok + " Visit https://x.test",
    ok + " mail me at a@b.com",
    ok + " call 98765 43210",
    ok + " #blessed",
    ok + " \u{1F600}",
  ]) {
    assert.equal(isValidDraft(bad, 4), false, bad);
  }
});

test("selectDrafts: drops near-duplicates and recent history", () => {
  const d1 = "I visited for a routine check and the doctor took time to explain every step of the plan to me.";
  const d1b = "I visited for a routine check and the doctor took time to explain every step of the plan to us.";
  const d2 = "Parking was easy and the front desk sorted out my appointment quickly without any confusion.";
  assert.deepEqual(selectDrafts([d1, d1b, d2], 4, []), [d1, d2]);
  assert.deepEqual(selectDrafts([d1, d2], 4, [d1]), [d2]);
});

test("extractJson is tolerant", () => {
  assert.deepEqual(extractJson('```json\n{"drafts":["a"]}\n```'), { drafts: ["a"] });
  assert.deepEqual(extractJson('Sure! {"drafts":["a","b",]} thanks'), { drafts: ["a", "b"] });
  assert.equal(extractJson("nope"), null);
});