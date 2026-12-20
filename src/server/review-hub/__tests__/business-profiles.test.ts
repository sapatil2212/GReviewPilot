import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ALL_PROFILES,
  GENERIC_PROFILE,
  highlightsFor,
  profileFor,
} from "@/lib/review-hub/business-profiles";
import { hasPositiveWords, BAD_CONTENT } from "../ai-guards";
import { buildDraftPrompt } from "../ai.service";
import { publicConfig, type PublicTarget } from "../public.service";

const id = (b: Parameters<typeof profileFor>[0]) => profileFor(b).id;

test("profileFor: category decides the business type", () => {
  const cases: Array<[string, string]> = [
    ["Dental Clinic", "dental"],
    ["Orthodontist", "dental"],
    ["Smile Care Clinic", "dental"],
    ["Skin Clinic", "clinic"],
    ["Multispeciality Hospital", "clinic"],
    ["Physiotherapy", "clinic"],
    ["Veterinary clinic", "clinic"],
    ["Restaurant", "restaurant"],
    ["Biryani House", "restaurant"],
    ["Cafe", "cafe"],
    ["Café & Bakery", "cafe"],
    ["Juice Bar", "cafe"],
    ["Hair & Beauty Bar", "salon"],
    ["Unisex Salon", "salon"],
    ["Resort & Spa", "hotel"],
    ["Hotel", "hotel"],
    ["Gym", "gym"],
    ["Yoga Studio", "gym"],
    ["Coaching Classes", "education"],
    ["Car Service Center", "automotive"],
    ["Two-wheeler workshop", "automotive"],
    ["AC Repair", "home-services"],
    ["Pest Control", "home-services"],
    ["Mobile Shop", "retail"],
    ["Jewellery Showroom", "retail"],
    ["Digital Marketing Agency", "professional"],
    ["Chartered Accountants", "professional"],
  ];
  for (const [category, want] of cases) assert.equal(id({ category }), want, category);
});

test("profileFor: words inside other words do not match", () => {
  assert.equal(id({ category: "Barber shop" }), "salon"); // not "bar" -> restaurant
  assert.equal(id({ category: "Healthcare" }), "clinic");
  assert.equal(id({ category: "Day care" }), "education");
  assert.equal(id({ category: "Careers consulting" }), "professional"); // "care" is not a car
});

test("profileFor: falls back to name, then description, then generic", () => {
  assert.equal(id({ category: "", name: "Sharma Dental Care" }), "dental");
  assert.equal(id({ category: null, name: "Acme", description: "We are a family restaurant." }), "restaurant");
  assert.equal(id({ category: "Something unusual", name: "Acme" }), "generic");
  assert.equal(profileFor({}), GENERIC_PROFILE);
});

test("profileFor: category wins over a misleading name", () => {
  assert.equal(id({ category: "Dental Clinic", name: "Brightwave Digital Products LLP" }), "dental");
});

test("every profile has usable highlight sets", () => {
  for (const p of ALL_PROFILES) {
    for (const band of ["negative", "mixed", "positive"] as const) {
      const set = p.highlights[band];
      assert.ok(set.length >= 5 && set.length <= 8, `${p.id}.${band} has ${set.length}`);
      assert.equal(new Set(set).size, set.length, `${p.id}.${band} has duplicates`);
      for (const chip of set) {
        assert.ok(chip.length >= 5 && chip.length <= 40, `${p.id}: "${chip}" length`);
        assert.equal(BAD_CONTENT.test(chip), false, `${p.id}: "${chip}" bad content`);
      }
    }
    // Negative chips must not carry praise into a 1-2 star review.
    for (const chip of p.highlights.negative) assert.equal(hasPositiveWords(chip), false, `${p.id}: "${chip}"`);
    assert.ok(p.label && p.noun && p.topics.length >= 4, p.id);
  }
});

test("highlightsFor: same structure for every rating, set follows the rating", () => {
  const sets = profileFor({ category: "Restaurant" }).highlights;
  assert.equal(highlightsFor(sets, 1), sets.negative);
  assert.equal(highlightsFor(sets, 2), sets.negative);
  assert.equal(highlightsFor(sets, 3), sets.mixed);
  assert.equal(highlightsFor(sets, 4), sets.positive);
  assert.equal(highlightsFor(sets, 5), sets.positive);
});

test("prompt: business type, typical topics and the background-only rule", () => {
  const p = buildDraftPrompt({
    business: { id: "b", name: "Spice Route", category: "Restaurant", description: "Award-winning biryani since 1990.", services: ["Biryani", "Thali"] },
    rating: 5,
    language: "en",
    feedback: "",
    count: 3,
    avoid: [],
  });
  assert.match(p, /Type of business: restaurant\./);
  assert.match(p, /usually talk about: taste of the food/);
  assert.match(p, /background only/);
  assert.match(p, /Never present anything from them \(services, description, typical topics\) as part of the customer's experience/);
  assert.match(p, /my visit to this restaurant/);
  assert.match(p, /\(no details given, rating only\)/);
});

test("prompt: generic business still gets the rules", () => {
  const p = buildDraftPrompt({ business: { id: "b", name: "Acme" }, rating: 3, language: "hi", feedback: "ok", count: 3, avoid: [] });
  assert.match(p, /Type of business: local business\./);
  assert.match(p, /my visit to this place/);
});

test("publicConfig: sends the business's highlight chips to the review page", () => {
  const t: PublicTarget = {
    tenantId: "t1",
    business: {
      id: "b1", name: "Glow Studio", category: "Unisex Salon", description: null, logoUrl: null,
      defaultLanguage: "en", googleReviewUrl: "https://g.page/r/Cabc123/review", services: [], socialLinks: [],
    },
    qr: null,
    campaign: null,
  };
  const c = publicConfig(t);
  assert.deepEqual(c.highlights, profileFor({ category: "Unisex Salon" }).highlights);
  assert.ok(c.highlights.positive.includes("Stylist listened carefully"));
  assert.equal("tenantId" in c, false);
});
