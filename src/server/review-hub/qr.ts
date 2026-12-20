/**
 * QR image generation (server only). Colours are hex-validated so they can
 * never inject into the SVG.
 */
import QRCode from "qrcode";
import { PUBLIC_HUB_PATH, PUBLIC_REVIEW_PATH } from "@/lib/review-hub/constants";

export function safeColor(v: unknown, fallback: string): string {
  return typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v) ? v : fallback;
}

/** Only https URLs or raster data URIs may be embedded in the QR. */
export function isAllowedQrLogo(url: unknown): url is string {
  if (typeof url !== "string") return false;
  if (url.length > 400_000) return false;
  return /^https:\/\//i.test(url) || /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(url);
}

function escAttr(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export interface QrSvgOptions {
  fg?: string;
  bg?: string;
  logoUrl?: string | null;
}

export async function qrSvg(url: string, opts: QrSvgOptions = {}): Promise<string> {
  const fg = safeColor(opts.fg, "#0f172a");
  const bg = safeColor(opts.bg, "#ffffff");
  const svg = await QRCode.toString(url, {
    type: "svg",
    errorCorrectionLevel: "H",
    margin: 2,
    width: 512,
    color: { dark: fg, light: bg },
  });
  if (!isAllowedQrLogo(opts.logoUrl)) return svg;

  const vb = /viewBox="0 0 (\d+) (\d+)"/.exec(svg);
  const size = vb ? Number(vb[1]) : 0;
  if (!size) return svg;
  const logo = size * 0.22;
  const pad = logo * 0.14;
  const x = (size - logo) / 2;
  const overlay =
    `<rect x="${x - pad}" y="${x - pad}" width="${logo + pad * 2}" height="${logo + pad * 2}" rx="${pad * 1.5}" fill="${bg}"/>` +
    `<image x="${x}" y="${x}" width="${logo}" height="${logo}" preserveAspectRatio="xMidYMid meet" href="${escAttr(opts.logoUrl)}"/>`;
  return svg.replace("</svg>", `${overlay}</svg>`);
}

export async function qrPng(url: string, opts: { fg?: string; bg?: string } = {}): Promise<Buffer> {
  return QRCode.toBuffer(url, {
    type: "png",
    errorCorrectionLevel: "H",
    margin: 2,
    width: 1024,
    color: { dark: safeColor(opts.fg, "#0f172a"), light: safeColor(opts.bg, "#ffffff") },
  });
}

export function reviewUrl(origin: string, token: string): string {
  return `${origin}${PUBLIC_REVIEW_PATH}/${token}`;
}

export function hubUrl(origin: string, token: string): string {
  return `${origin}${PUBLIC_HUB_PATH}/${token}`;
}