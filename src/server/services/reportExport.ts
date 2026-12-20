/**
 * Report renderers — turn a ReportPayload into a downloadable PDF or CSV.
 *
 * PDF uses pdf-lib with a standard font (no embedding, no filesystem). Text is
 * sanitized to WinAnsi-safe characters first, because pdf-lib throws on
 * anything a standard font can't encode (stars, emoji, curly quotes).
 */

import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { ReportPayload, ReportSection } from "@/server/services/report.service";

// ---- CSV ----

function csvCell(value: string): string {
  const v = value ?? "";
  return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export function reportToCsv(p: ReportPayload): string {
  const lines: string[] = [];
  lines.push(csvCell(p.title));
  lines.push(csvCell(`${p.businessName} — ${p.periodLabel}`));
  lines.push(csvCell(`Generated ${new Date(p.generatedAt).toLocaleString()}`));
  lines.push("");

  for (const s of p.sections) {
    lines.push(csvCell(s.title));
    if (s.type === "kpis") {
      for (const it of s.items) lines.push([it.label, it.value].map(csvCell).join(","));
    } else if (s.type === "table") {
      lines.push(s.columns.map(csvCell).join(","));
      for (const row of s.rows) lines.push(row.map(csvCell).join(","));
    } else if (s.type === "list") {
      for (const it of s.items) lines.push(csvCell(it));
    } else if (s.type === "text") {
      lines.push(csvCell(s.body));
    }
    lines.push("");
  }
  return lines.join("\r\n");
}

// ---- PDF ----

function sanitize(s: string): string {
  return (s ?? "")
    .replace(/★/g, "*")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    // Keep tab/newline + printable ASCII + Latin-1 supplement (WinAnsi-safe).
    .replace(/[^\t\n\r\x20-\x7E\xA0-\xFF]/g, "");
}

const A4: [number, number] = [595.28, 841.89];
const MARGIN = 48;
const LINE = 15;

class PdfWriter {
  private doc!: PDFDocument;
  private font!: PDFFont;
  private bold!: PDFFont;
  private page!: PDFPage;
  private y = 0;
  private width = 0;

  async init() {
    this.doc = await PDFDocument.create();
    this.font = await this.doc.embedFont(StandardFonts.Helvetica);
    this.bold = await this.doc.embedFont(StandardFonts.HelveticaBold);
    this.addPage();
  }

  private addPage() {
    this.page = this.doc.addPage(A4);
    this.width = this.page.getWidth() - MARGIN * 2;
    this.y = this.page.getHeight() - MARGIN;
  }

  private ensure(space: number) {
    if (this.y - space < MARGIN) this.addPage();
  }

  private wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
    const words = sanitize(text).split(/\s+/);
    const lines: string[] = [];
    let current = "";
    for (const w of words) {
      const trial = current ? `${current} ${w}` : w;
      if (font.widthOfTextAtSize(trial, size) > maxWidth && current) {
        lines.push(current);
        current = w;
      } else {
        current = trial;
      }
    }
    if (current) lines.push(current);
    return lines.length ? lines : [""];
  }

  private truncate(text: string, font: PDFFont, size: number, maxWidth: number): string {
    let s = sanitize(text);
    if (font.widthOfTextAtSize(s, size) <= maxWidth) return s;
    while (s.length > 1 && font.widthOfTextAtSize(s + "…", size) > maxWidth) s = s.slice(0, -1);
    return s + "…";
  }

  line(text: string, opts: { size?: number; bold?: boolean; color?: [number, number, number]; indent?: number } = {}) {
    const size = opts.size ?? 10;
    const font = opts.bold ? this.bold : this.font;
    const color = opts.color ?? [0.1, 0.12, 0.16];
    const x = MARGIN + (opts.indent ?? 0);
    for (const ln of this.wrap(text, font, size, this.width - (opts.indent ?? 0))) {
      this.ensure(LINE);
      this.page.drawText(ln, { x, y: this.y, size, font, color: rgb(color[0], color[1], color[2]) });
      this.y -= LINE;
    }
  }

  gap(h = LINE / 2) {
    this.y -= h;
  }

  hr() {
    this.ensure(8);
    this.page.drawLine({
      start: { x: MARGIN, y: this.y + 4 },
      end: { x: MARGIN + this.width, y: this.y + 4 },
      thickness: 0.5,
      color: rgb(0.85, 0.87, 0.9),
    });
    this.y -= 8;
  }

  keyValueRow(label: string, value: string) {
    this.ensure(LINE);
    const size = 10;
    this.page.drawText(this.truncate(label, this.font, size, this.width * 0.6), {
      x: MARGIN,
      y: this.y,
      size,
      font: this.font,
      color: rgb(0.35, 0.4, 0.47),
    });
    const val = this.truncate(value, this.bold, size, this.width * 0.38);
    const vw = this.bold.widthOfTextAtSize(val, size);
    this.page.drawText(val, {
      x: MARGIN + this.width - vw,
      y: this.y,
      size,
      font: this.bold,
      color: rgb(0.1, 0.12, 0.16),
    });
    this.y -= LINE;
  }

  tableRow(cells: string[], colWidths: number[], header = false) {
    this.ensure(LINE);
    const size = 9;
    const font = header ? this.bold : this.font;
    let x = MARGIN;
    cells.forEach((cell, i) => {
      const w = colWidths[i] ?? 60;
      this.page.drawText(this.truncate(cell, font, size, w - 6), {
        x,
        y: this.y,
        size,
        font,
        color: header ? rgb(0.25, 0.3, 0.37) : rgb(0.15, 0.18, 0.23),
      });
      x += w;
    });
    this.y -= LINE;
  }

  section(s: ReportSection) {
    this.gap();
    this.line(s.title, { size: 12, bold: true, color: [0.12, 0.29, 0.79] });
    this.gap(4);
    if (s.type === "kpis") {
      for (const it of s.items) this.keyValueRow(it.label, it.value);
    } else if (s.type === "table") {
      const n = s.columns.length;
      const colWidths = s.columns.map((_, i) => (i === 0 ? this.width * 0.4 : (this.width * 0.6) / Math.max(1, n - 1)));
      this.tableRow(s.columns, colWidths, true);
      for (const row of s.rows) this.tableRow(row, colWidths);
    } else if (s.type === "list") {
      for (const it of s.items) this.line(`•  ${it}`, { indent: 6 });
    } else if (s.type === "text") {
      this.line(s.body);
    }
  }

  async render(p: ReportPayload): Promise<Uint8Array> {
    this.line(p.title, { size: 20, bold: true });
    this.gap(2);
    this.line(`${p.businessName}  ·  ${p.plan} plan`, { size: 11, color: [0.35, 0.4, 0.47] });
    this.line(`${p.periodLabel}  ·  Generated ${new Date(p.generatedAt).toLocaleString()}`, {
      size: 9,
      color: [0.55, 0.6, 0.66],
    });
    this.gap(2);
    this.hr();
    for (const s of p.sections) this.section(s);
    return this.doc.save();
  }
}

export async function reportToPdf(p: ReportPayload): Promise<Uint8Array> {
  const writer = new PdfWriter();
  await writer.init();
  return writer.render(p);
}
