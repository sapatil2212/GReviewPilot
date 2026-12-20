/**
 * Business-type profiles for the Review module.
 *
 * A profile tailors two things to the kind of business:
 *   1. The tap-to-select highlight chips customers see on the review page.
 *      The customer picks what is true for them, so the review fits the
 *      business while staying the customer's own account.
 *   2. Vocabulary hints for the AI, so drafts use the words people naturally
 *      use for that kind of place ("treatment" at a clinic, "food" at a
 *      restaurant).
 *
 * Profiles never supply facts. The AI is told these are background only and
 * must not present them as the customer's experience.
 *
 * Pure: no framework imports, shared by server, client and tests.
 */

export interface HighlightSets {
  negative: string[];
  mixed: string[];
  positive: string[];
}

export interface BusinessProfile {
  id: string;
  /** Kind of business, used in prompts: "dental clinic". */
  label: string;
  /** Short noun a rating-only draft may use: "my visit to this clinic". */
  noun: string;
  /** What customers of this kind of business usually talk about. */
  topics: string[];
  highlights: HighlightSets;
}

const GENERIC: BusinessProfile = {
  id: "generic",
  label: "local business",
  noun: "place",
  topics: ["service", "staff", "waiting time", "pricing", "cleanliness", "communication"],
  highlights: {
    negative: [
      "Long waiting time",
      "Staff was not helpful",
      "Service was slow",
      "Poor communication",
      "Not as expected",
      "Felt expensive",
      "Place was not clean",
    ],
    mixed: [
      "Service was okay",
      "Some things were good",
      "Waiting time was average",
      "Could be better",
      "Staff was polite",
      "Fair pricing",
    ],
    positive: [
      "Friendly staff",
      "Clean and hygienic",
      "Quick service",
      "Fair pricing",
      "Explained everything well",
      "Comfortable place",
    ],
  },
};

/**
 * Order matters: the first profile whose pattern matches wins, so more
 * specific types (dental) come before broader ones (clinic).
 */
const PROFILES: Array<{ match: RegExp; profile: BusinessProfile }> = [
  {
    match: /\b(dental|dentist|dentistry|orthodont\w*|tooth|teeth|smile\s*(care|studio|clinic))\b/i,
    profile: {
      id: "dental",
      label: "dental clinic",
      noun: "clinic",
      topics: ["treatment", "pain during the procedure", "how the dentist explained things", "hygiene", "waiting time", "billing", "staff"],
      highlights: {
        negative: [
          "Long waiting time",
          "Treatment was painful",
          "Not explained properly",
          "Felt rushed",
          "Billing was not clear",
          "Clinic was not clean",
          "Staff was not helpful",
        ],
        mixed: [
          "Treatment was okay",
          "Some waiting",
          "Explained most things",
          "Billing could be clearer",
          "Staff was polite",
          "Clinic was crowded",
        ],
        positive: [
          "Painless treatment",
          "Explained every step",
          "Clean and hygienic clinic",
          "On-time appointment",
          "Gentle dentist",
          "Clear billing",
          "Friendly staff",
        ],
      },
    },
  },
  {
    match:
      /\b(clinic|hospital|doctor|physician|medical|health\s*care|healthcare|physio\w*|diagnostic\w*|patholog\w*|lab|laborator\w*|pharmacy|chemist|derma\w*|skin|eye|ent|ayurved\w*|homeo\w*|nursing|maternity|pediatric\w*|paediatric\w*|ortho\w*|cardio\w*|gyn\w*|veterinar\w*|vet)\b/i,
    profile: {
      id: "clinic",
      label: "medical clinic",
      noun: "clinic",
      topics: ["consultation", "how the doctor explained the condition", "waiting time", "staff", "cleanliness", "billing", "follow-up"],
      highlights: {
        negative: [
          "Long waiting time",
          "Doctor did not explain properly",
          "Felt rushed",
          "Staff was not helpful",
          "Billing was not clear",
          "Clinic was not clean",
          "Appointment was delayed",
        ],
        mixed: [
          "Consultation was okay",
          "Some waiting",
          "Doctor explained most things",
          "Staff was polite",
          "Clinic was crowded",
          "Billing could be clearer",
        ],
        positive: [
          "Doctor listened carefully",
          "Explained the condition clearly",
          "Short waiting time",
          "Clean clinic",
          "Helpful staff",
          "Clear billing",
        ],
      },
    },
  },
  {
    match: /\b(caf[eé]|coffee|tea\s*(house|room|stall|point)|chai|bakery|bakers|patisserie|dessert\w*|ice\s*cream|juice|smoothie|creamery)\b/i,
    profile: {
      id: "cafe",
      label: "café",
      noun: "café",
      topics: ["coffee or drinks", "food", "ambience", "seating", "service speed", "staff", "pricing"],
      highlights: {
        negative: [
          "Coffee was not good",
          "Slow service",
          "Order was wrong",
          "Too noisy",
          "Felt overpriced",
          "Tables were not clean",
        ],
        mixed: [
          "Coffee was okay",
          "Service was average",
          "Nice place but crowded",
          "Pricing was a bit high",
          "Limited seating",
        ],
        positive: [
          "Great coffee",
          "Tasty snacks",
          "Cozy ambience",
          "Quick service",
          "Friendly staff",
          "Good for working",
        ],
      },
    },
  },
  {
    match:
      /\b(restaurant|restro|dhaba|kitchen|biryani|food|foods|dining|diner|bistro|eatery|eateries|pizza\w*|burger\w*|grill|bbq|barbecue|mess|tiffin|caterer\w*|catering|thali|bar|pub|brewery|lounge|cuisine|sweets?|mithai)\b/i,
    profile: {
      id: "restaurant",
      label: "restaurant",
      noun: "restaurant",
      topics: ["taste of the food", "portion size", "service speed", "staff", "ambience", "cleanliness", "value for money"],
      highlights: {
        negative: [
          "Food was cold",
          "Food was not tasty",
          "Long wait for food",
          "Order was wrong",
          "Staff was not attentive",
          "Felt overpriced",
          "Tables were not clean",
        ],
        mixed: [
          "Food was okay",
          "Service was average",
          "Some dishes were good",
          "Portions were small",
          "Waiting time was average",
          "Pricing was a bit high",
        ],
        positive: [
          "Tasty food",
          "Good portion size",
          "Quick service",
          "Friendly staff",
          "Nice ambience",
          "Value for money",
          "Clean place",
        ],
      },
    },
  },
  {
    match:
      /\b(salon|spa|beauty|parlou?r|barber\w*|hair\w*|nail\w*|makeup|make-up|grooming|unisex|lash\w*|brow\w*|waxing|bridal|tattoo\w*)\b/i,
    profile: {
      id: "salon",
      label: "salon",
      noun: "salon",
      topics: ["the haircut or treatment result", "how well the stylist listened", "hygiene", "waiting time", "products used", "pricing", "staff"],
      highlights: {
        negative: [
          "Not the style I asked for",
          "Long waiting time",
          "Stylist was rushed",
          "Tools were not clean",
          "Felt overpriced",
          "Staff was not helpful",
        ],
        mixed: [
          "Result was okay",
          "Some waiting",
          "Stylist was polite",
          "Pricing was a bit high",
          "Place was crowded",
        ],
        positive: [
          "Loved the haircut",
          "Stylist listened carefully",
          "Clean and hygienic",
          "Relaxing experience",
          "On-time appointment",
          "Good products used",
        ],
      },
    },
  },
  {
    match: /\b(gym|fitness|yoga|crossfit|zumba|pilates|martial\s*arts?|karate|boxing|dance\s*(studio|academy|class\w*)|aerobics|wellness\s*cent(er|re))\b/i,
    profile: {
      id: "gym",
      label: "gym",
      noun: "gym",
      topics: ["trainers", "equipment", "cleanliness", "crowding", "timings", "membership pricing"],
      highlights: {
        negative: [
          "Equipment not maintained",
          "Too crowded",
          "Trainer was not attentive",
          "Place was not clean",
          "Membership felt expensive",
          "Timings were not followed",
        ],
        mixed: [
          "Equipment was okay",
          "Sometimes crowded",
          "Trainers were average",
          "Pricing was a bit high",
          "Changing rooms could be better",
        ],
        positive: [
          "Helpful trainers",
          "Good equipment",
          "Clean gym",
          "Not crowded",
          "Flexible timings",
          "Good value membership",
        ],
      },
    },
  },
  {
    match: /\b(hotel|resort|home\s*stay|homestay|lodge|lodging|hostel|guest\s*house|guesthouse|inn|villa|cottage|bnb|b&b|serviced\s*apartment\w*)\b/i,
    profile: {
      id: "hotel",
      label: "hotel",
      noun: "hotel",
      topics: ["room", "cleanliness", "check-in", "staff", "food", "location", "value for money"],
      highlights: {
        negative: [
          "Room was not clean",
          "Slow check-in",
          "Staff was not helpful",
          "Noisy room",
          "Food was not good",
          "Felt overpriced",
        ],
        mixed: [
          "Room was okay",
          "Check-in took a while",
          "Food was average",
          "Staff was polite",
          "Pricing was a bit high",
        ],
        positive: [
          "Clean room",
          "Smooth check-in",
          "Helpful staff",
          "Good breakfast",
          "Peaceful stay",
          "Great location",
          "Value for money",
        ],
      },
    },
  },
  {
    match:
      /\b(school|coaching|academy|institute|tuition\w*|classes|college|training|tutor\w*|learning|education\w*|preschool|play\s*school|daycare|day\s*care|creche)\b/i,
    profile: {
      id: "education",
      label: "coaching or education centre",
      noun: "institute",
      topics: ["teachers", "how clearly topics were taught", "study material", "batch size", "timings", "fees", "progress"],
      highlights: {
        negative: [
          "Teaching was not clear",
          "Batches too large",
          "Classes were irregular",
          "Fees felt high",
          "No doubt-solving",
          "Staff was not helpful",
        ],
        mixed: [
          "Teaching was okay",
          "Some classes were good",
          "Material could be better",
          "Fees were a bit high",
          "Timings were average",
        ],
        positive: [
          "Teachers explain clearly",
          "Good study material",
          "Doubts solved patiently",
          "Small batch size",
          "Regular classes",
          "Supportive staff",
        ],
      },
    },
  },
  {
    match:
      /\b(cars?|auto|automobile\w*|automotive|garage|motors?|bikes?|two[\s-]?wheeler\w*|tyres?|tires?|car\s*wash|service\s*cent(er|re)|workshop|dealership)\b/i,
    profile: {
      id: "automotive",
      label: "vehicle service centre",
      noun: "service centre",
      topics: ["quality of the repair or service", "delivery time", "cost estimate versus final bill", "explanation of the work", "staff"],
      highlights: {
        negative: [
          "Vehicle not ready on time",
          "Problem not fixed",
          "Bill higher than estimate",
          "Work not explained",
          "Staff was not helpful",
        ],
        mixed: [
          "Service was okay",
          "Took longer than expected",
          "Pricing was a bit high",
          "Staff was polite",
          "Some issues remain",
        ],
        positive: [
          "Problem fixed properly",
          "Delivered on time",
          "Fair and clear bill",
          "Explained the work done",
          "Helpful staff",
        ],
      },
    },
  },
  {
    match:
      /\b(repair\w*|plumb\w*|electrician\w*|electrical|cleaning|cleaners?|pest\s*control|ac\s*(service|repair)|appliance\w*|interior\w*|contractor\w*|carpent\w*|painters?|painting|movers|packers|laundry|dry\s*clean\w*|tailor\w*|alteration\w*|courier|photograph\w*|studio|event\w*|decorat\w*)\b/i,
    profile: {
      id: "home-services",
      label: "home or local service provider",
      noun: "service",
      topics: ["quality of the work", "punctuality", "communication", "cleanliness after the job", "pricing", "staff behaviour"],
      highlights: {
        negative: [
          "Arrived late",
          "Work was not done properly",
          "Poor communication",
          "Charged more than quoted",
          "Left a mess",
          "Unprofessional behaviour",
        ],
        mixed: [
          "Work was okay",
          "Arrived a bit late",
          "Pricing was a bit high",
          "Communication could be better",
          "Polite staff",
        ],
        positive: [
          "Work done neatly",
          "On time",
          "Clear communication",
          "Fair pricing",
          "Cleaned up after work",
          "Professional team",
        ],
      },
    },
  },
  {
    match:
      /\b(shop|store|stores|mart|supermarket|boutique|showroom|retail\w*|jewell?er\w*|jewell?ery|electronics|mobiles?|optical\w*|opticians?|furniture|garments?|apparel|clothing|fashion|footwear|shoes|hardware|stationery|gifts?|books?|toys?|grocery|groceries|kirana|pharma)\b/i,
    profile: {
      id: "retail",
      label: "shop",
      noun: "shop",
      topics: ["product range", "product quality", "pricing", "staff help", "billing", "returns or exchange"],
      highlights: {
        negative: [
          "Limited stock",
          "Product quality was poor",
          "Staff was not helpful",
          "Felt overpriced",
          "Slow billing",
          "Exchange was difficult",
        ],
        mixed: [
          "Range was okay",
          "Some products were good",
          "Pricing was a bit high",
          "Staff was polite",
          "Billing took a while",
        ],
        positive: [
          "Good product range",
          "Good quality products",
          "Helpful staff",
          "Fair prices",
          "Quick billing",
          "Easy exchange",
        ],
      },
    },
  },
  {
    match:
      /\b(agency|digital|software|it\s*(services|solutions|company)|tech\w*|consult\w*|marketing|advertis\w*|design\w*|developer\w*|development|web|app|seo|solutions|llp|pvt|private\s*limited|ltd|chartered\s*accountants?|ca\s*firm|accounting|tax\w*|law|legal|advocates?|lawyers?|finance|financial|insurance|real\s*estate|property|properties|travel\w*|tours?|recruit\w*|hr\s*services|printing|logistics)\b/i,
    profile: {
      id: "professional",
      label: "professional services firm",
      noun: "team",
      topics: ["quality of the work delivered", "communication", "meeting deadlines", "understanding of requirements", "pricing", "support after delivery"],
      highlights: {
        negative: [
          "Missed deadlines",
          "Poor communication",
          "Requirements not understood",
          "Quality was below expectation",
          "Charged more than agreed",
          "No support after delivery",
        ],
        mixed: [
          "Work was okay",
          "Some delays",
          "Communication could be better",
          "Pricing was a bit high",
          "Helpful in parts",
        ],
        positive: [
          "Delivered on time",
          "Clear communication",
          "Understood requirements well",
          "Quality work",
          "Responsive support",
          "Transparent pricing",
        ],
      },
    },
  },
];

/**
 * Match order, most specific first. For example "Resort & Spa" must be a
 * hotel (not a salon) and "Hair & Beauty Bar" a salon (not a restaurant).
 */
const ORDER = [
  "dental",
  "clinic",
  "hotel",
  "salon",
  "cafe",
  "restaurant",
  "gym",
  "education",
  "automotive",
  "home-services",
  "retail",
  "professional",
];
PROFILES.sort((a, b) => ORDER.indexOf(a.profile.id) - ORDER.indexOf(b.profile.id));

export const GENERIC_PROFILE = GENERIC;

/**
 * Picks the profile for a business. The owner-entered category is the main
 * signal; the business name and then the description are fallbacks.
 */
export function profileFor(business: {
  category?: string | null;
  name?: string | null;
  description?: string | null;
}): BusinessProfile {
  const sources = [business.category, business.name, business.description?.slice(0, 300)];
  for (const text of sources) {
    if (!text || !text.trim()) continue;
    for (const { match, profile } of PROFILES) {
      if (match.test(text)) return profile;
    }
  }
  return GENERIC;
}

/** The highlight set for a rating. Every rating gets the same flow. */
export function highlightsFor(sets: HighlightSets, rating: number): string[] {
  if (rating <= 2) return sets.negative;
  if (rating === 3) return sets.mixed;
  return sets.positive;
}

export const ALL_PROFILES: BusinessProfile[] = [...PROFILES.map((p) => p.profile), GENERIC];
