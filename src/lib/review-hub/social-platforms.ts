/**
 * Social platforms: display metadata, URL normalisation and sanitising.
 * Pure (no framework imports) so server, client and tests share it.
 * Icons are embedded base64 SVGs (Simple Icons, CC0) so the public page makes
 * no third-party request.
 */
import { ICON_B64 } from "./social-icons.generated";

export const SOCIAL_PLATFORMS = [
  "instagram",
  "facebook",
  "youtube",
  "x",
  "linkedin",
  "whatsapp",
  "threads",
  "telegram",
  "pinterest",
  "snapchat",
  "tiktok",
  "website",
] as const;
export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];

export interface SocialLink {
  platform: SocialPlatform;
  url: string;
}

export interface PlatformMeta {
  label: string;
  cta: string;
  /** CSS `background` for the tile. */
  bg: string;
  /** Glyph colour (the mask is filled with this). */
  fg: string;
  /** Light tiles get a thin inset ring. */
  ring: boolean;
  /** Base64 SVG, or null for the generic globe. */
  icon: string | null;
  hosts: string[];
  placeholder: string;
  fromHandle: ((handle: string) => string) | null;
}

const HANDLE_RE = /^[A-Za-z0-9._-]{1,100}$/;

export const PLATFORM: Record<SocialPlatform, PlatformMeta> = {
  instagram: {
    label: "Instagram",
    cta: "Follow on Instagram",
    bg: "radial-gradient(circle at 30% 107%, #fdf497 0%, #fdf497 5%, #fd5949 45%, #d6249f 60%, #285AEB 90%)",
    fg: "#ffffff",
    ring: false,
    icon: ICON_B64.instagram,
    hosts: ["instagram.com", "instagr.am"],
    placeholder: "@yourbusiness or instagram.com/yourbusiness",
    fromHandle: (h) => `https://www.instagram.com/${h}`,
  },
  facebook: {
    label: "Facebook",
    cta: "Like us on Facebook",
    bg: "#1877F2",
    fg: "#ffffff",
    ring: false,
    icon: ICON_B64.facebook,
    hosts: ["facebook.com", "fb.com", "fb.me", "fb.watch"],
    placeholder: "yourpage or facebook.com/yourpage",
    fromHandle: (h) => `https://www.facebook.com/${h}`,
  },
  youtube: {
    label: "YouTube",
    cta: "Subscribe on YouTube",
    bg: "#ffffff",
    fg: "#FF0000",
    ring: true,
    icon: ICON_B64.youtube,
    hosts: ["youtube.com", "youtu.be"],
    placeholder: "@yourchannel or youtube.com/@yourchannel",
    fromHandle: (h) => `https://www.youtube.com/@${h}`,
  },
  x: {
    label: "X",
    cta: "Follow on X",
    bg: "#000000",
    fg: "#ffffff",
    ring: false,
    icon: ICON_B64.x,
    hosts: ["x.com", "twitter.com"],
    placeholder: "@yourbusiness or x.com/yourbusiness",
    fromHandle: (h) => `https://x.com/${h}`,
  },
  linkedin: {
    label: "LinkedIn",
    cta: "Connect on LinkedIn",
    bg: "#0A66C2",
    fg: "#ffffff",
    ring: false,
    icon: ICON_B64.linkedin,
    hosts: ["linkedin.com", "lnkd.in"],
    placeholder: "https://www.linkedin.com/company/yourbusiness",
    fromHandle: null,
  },
  whatsapp: {
    label: "WhatsApp",
    cta: "Chat on WhatsApp",
    bg: "#25D366",
    fg: "#ffffff",
    ring: false,
    icon: ICON_B64.whatsapp,
    hosts: ["wa.me", "whatsapp.com"],
    placeholder: "98XXXXXXXX or wa.me/91XXXXXXXXXX",
    fromHandle: null, // handled specially (digits)
  },
  threads: {
    label: "Threads",
    cta: "Follow on Threads",
    bg: "#000000",
    fg: "#ffffff",
    ring: false,
    icon: ICON_B64.threads,
    hosts: ["threads.net", "threads.com"],
    placeholder: "@yourbusiness or threads.net/@yourbusiness",
    fromHandle: (h) => `https://www.threads.net/@${h}`,
  },
  telegram: {
    label: "Telegram",
    cta: "Join on Telegram",
    bg: "#26A5E4",
    fg: "#ffffff",
    ring: false,
    icon: ICON_B64.telegram,
    hosts: ["t.me", "telegram.me", "telegram.org"],
    placeholder: "@yourchannel or t.me/yourchannel",
    fromHandle: (h) => `https://t.me/${h}`,
  },
  pinterest: {
    label: "Pinterest",
    cta: "Follow on Pinterest",
    bg: "#E60023",
    fg: "#ffffff",
    ring: false,
    icon: ICON_B64.pinterest,
    hosts: ["pinterest.com", "pinterest.co.uk", "pinterest.in", "pin.it"],
    placeholder: "yourbusiness or pinterest.com/yourbusiness",
    fromHandle: (h) => `https://www.pinterest.com/${h}`,
  },
  snapchat: {
    label: "Snapchat",
    cta: "Add on Snapchat",
    bg: "#FFFC00",
    fg: "#000000",
    ring: true,
    icon: ICON_B64.snapchat,
    hosts: ["snapchat.com"],
    placeholder: "@yourbusiness or snapchat.com/add/yourbusiness",
    fromHandle: (h) => `https://www.snapchat.com/add/${h}`,
  },
  tiktok: {
    label: "TikTok",
    cta: "Follow on TikTok",
    bg: "#000000",
    fg: "#ffffff",
    ring: false,
    icon: ICON_B64.tiktok,
    hosts: ["tiktok.com"],
    placeholder: "@yourbusiness or tiktok.com/@yourbusiness",
    fromHandle: (h) => `https://www.tiktok.com/@${h}`,
  },
  website: {
    label: "Website",
    cta: "Visit our website",
    bg: "#475569",
    fg: "#ffffff",
    ring: false,
    icon: null,
    hosts: [],
    placeholder: "https://www.yourbusiness.com",
    fromHandle: null,
  },
};

/** Generic globe used when a platform has no brand mark. Mask glyph. */
export const GLOBE_SVG_B64 = btoa(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9.5"/><path d="M2.5 12h19"/><path d="M12 2.5c2.6 2.6 4 5.8 4 9.5s-1.4 6.9-4 9.5c-2.6-2.6-4-5.8-4-9.5s1.4-6.9 4-9.5z"/></svg>',
);



/** Multi-colour Google "G" for the review tile. */
export const GOOGLE_G_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';

export function isSocialPlatform(v: unknown): v is SocialPlatform {
  return typeof v === "string" && (SOCIAL_PLATFORMS as readonly string[]).includes(v);
}

export type NormalizeResult = { url: string; error?: undefined } | { error: string; url?: undefined };

const MAX_URL = 500;

function hostMatches(host: string, domains: string[]): boolean {
  return domains.some((d) => host === d || host.endsWith("." + d));
}

function isPublicWebsiteHost(host: string): boolean {
  if (!host || !host.includes(".")) return false;
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) return false;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return false; // raw IPv4
  if (host.startsWith("[") || host.includes(":")) return false; // IPv6
  if (!/^[a-z0-9.-]+$/.test(host) && !host.startsWith("xn--") && !/^[\p{L}\p{N}.-]+$/u.test(host)) return false;
  return true;
}

function looksLikeUrl(input: string, platform: SocialPlatform): boolean {
  if (/^https?:\/\//i.test(input)) return true;
  if (platform === "website") return true;
  const head = input.toLowerCase().split(/[/?#]/)[0] ?? "";
  if (!head.includes(".")) return false;
  const bare = head.replace(/^www\./, "");
  return hostMatches(bare, PLATFORM[platform].hosts);
}

export function normalizeSocialLink(platform: SocialPlatform, input: string): NormalizeResult {
  const meta = PLATFORM[platform];
  if (!meta) return { error: "Unknown platform." };
  const raw = String(input ?? "").trim();
  if (!raw) return { error: `Enter your ${meta.label} link.` };
  if (raw.length > 2000) return { error: "This link is too long." };

  let candidate: string | null = null;

  if (looksLikeUrl(raw, platform)) {
    candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  } else if (platform === "whatsapp") {
    const digits = raw.replace(/[\s()+-]/g, "");
    if (!/^\d+$/.test(digits)) return { error: "Enter a phone number with digits only, or a wa.me link." };
    const full = digits.length === 10 ? `91${digits}` : digits;
    if (full.length < 8 || full.length > 15) return { error: "Enter a valid WhatsApp number." };
    candidate = `https://wa.me/${full}`;
  } else if (platform === "linkedin") {
    return { error: "Paste the full LinkedIn link, for example linkedin.com/company/yourbusiness." };
  } else if (meta.fromHandle) {
    const handle = raw.replace(/^@+/, "");
    if (!HANDLE_RE.test(handle)) return { error: `Enter a valid ${meta.label} handle or link.` };
    candidate = meta.fromHandle(handle);
  } else {
    return { error: `Enter a valid ${meta.label} link.` };
  }

  let u: URL;
  try {
    u = new URL(candidate);
  } catch {
    return { error: "This is not a valid link." };
  }
  if (u.username || u.password) return { error: "The link must not contain credentials." };
  if (u.port && u.port !== "443") return { error: "The link must not use a custom port." };
  u.protocol = "https:";
  u.port = "";
  const host = u.hostname.toLowerCase();

  if (platform === "website") {
    if (!isPublicWebsiteHost(host)) return { error: "Enter a public website address, such as www.example.com." };
  } else if (!hostMatches(host, meta.hosts)) {
    return { error: `This link is not on ${meta.label} (it points to ${host}).` };
  }

  if (platform === "youtube" && /^\/(@|channel\/|c\/|user\/)/.test(u.pathname)) {
    u.searchParams.set("sub_confirmation", "1");
  }

  const url = u.href;
  if (url.length > MAX_URL) return { error: `This link is too long (max ${MAX_URL} characters).` };
  return { url };
}

/**
 * Cleans a stored or submitted list: known platforms only, re-normalised,
 * one link per platform, invalid entries dropped. Run on every read and write.
 */
export function sanitizeSocialLinks(value: unknown): SocialLink[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<SocialPlatform>();
  const out: SocialLink[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const { platform, url } = item as { platform?: unknown; url?: unknown };
    if (!isSocialPlatform(platform) || typeof url !== "string") continue;
    if (seen.has(platform)) continue;
    const r = normalizeSocialLink(platform, url);
    if (r.error !== undefined) continue;
    seen.add(platform);
    out.push({ platform, url: r.url });
  }
  return out;
}

export function sortSocialLinks(links: SocialLink[]): SocialLink[] {
  return [...links].sort(
    (a, b) => SOCIAL_PLATFORMS.indexOf(a.platform) - SOCIAL_PLATFORMS.indexOf(b.platform),
  );
}