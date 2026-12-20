/**
 * Brand tiles for the Review Hub. Each logo is a CSS mask (embedded base64
 * SVG, so no third-party request) filled with the glyph colour on a tile
 * filled with the brand colour.
 */
import type { CSSProperties } from "react";
import {
  GLOBE_SVG_B64,
  GOOGLE_G_SVG,
  PLATFORM,
  type SocialPlatform,
} from "@/lib/review-hub/social-platforms";

const SIZES = {
  xs: { box: 24, glyph: 14, radius: 6 },
  sm: { box: 32, glyph: 18, radius: 8 },
  md: { box: 48, glyph: 26, radius: 12 },
  lg: { box: 60, glyph: 32, radius: 14 },
} as const;

export type LogoSize = keyof typeof SIZES;

export function SocialLogo({ platform, size = "md" }: { platform: SocialPlatform; size?: LogoSize }) {
  const meta = PLATFORM[platform];
  const s = SIZES[size];
  const mask = `url(data:image/svg+xml;base64,${meta.icon ?? GLOBE_SVG_B64})`;
  const glyph: CSSProperties = {
    width: s.glyph,
    height: s.glyph,
    backgroundColor: meta.fg,
    WebkitMaskImage: mask,
    maskImage: mask,
    WebkitMaskRepeat: "no-repeat",
    maskRepeat: "no-repeat",
    WebkitMaskPosition: "center",
    maskPosition: "center",
    WebkitMaskSize: "contain",
    maskSize: "contain",
    display: "block",
  };
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center"
      style={{
        width: s.box,
        height: s.box,
        borderRadius: s.radius,
        background: meta.bg,
        boxShadow: meta.ring ? "inset 0 0 0 1px rgba(15,23,42,0.14)" : undefined,
      }}
    >
      <span style={glyph} />
    </span>
  );
}

const G_SRC = `data:image/svg+xml;base64,${btoa(GOOGLE_G_SVG)}`;

export function GoogleLogo({ size = "md" }: { size?: LogoSize }) {
  const s = SIZES[size];
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center bg-white"
      style={{
        width: s.box,
        height: s.box,
        borderRadius: s.radius,
        boxShadow: "inset 0 0 0 1px rgba(15,23,42,0.14)",
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={G_SRC} alt="" width={s.glyph} height={s.glyph} />
    </span>
  );
}

/** Logos are rendered only from https URLs or allowed data URIs. */
export function safeLogoSrc(url: string | null | undefined): string | null {
  if (!url) return null;
  if (/^https:\/\//i.test(url)) return url;
  if (/^data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(url)) return url;
  return null;
}

export function BusinessMark({
  name,
  logoUrl,
  size = 64,
}: {
  name: string;
  logoUrl: string | null | undefined;
  size?: number;
}) {
  const src = safeLogoSrc(logoUrl);
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={`${name} logo`}
        width={size}
        height={size}
        className="rounded-2xl bg-white object-contain ring-1 ring-slate-200"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="inline-flex items-center justify-center rounded-2xl bg-slate-900 font-bold text-white"
      style={{ width: size, height: size, fontSize: size / 2.4 }}
    >
      {(name.trim()[0] ?? "?").toUpperCase()}
    </span>
  );
}