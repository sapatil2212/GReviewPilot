/**
 * Browser-side actions shared by the QR dashboard pages.
 */
import { toast } from "sonner";

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export async function copyText(text: string, message = "Link copied") {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(message);
  } catch {
    toast.error("Could not copy. Copy it manually.");
  }
}

export async function shareLink(title: string, url: string) {
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({ title, url });
      return;
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
    }
  }
  await copyText(url);
}

/** Opens a print-ready poster. The window opens synchronously so pop-up blockers allow it. */
export async function printPoster(args: { businessName: string; line: string; svgUrl: string }) {
  const w = window.open("", "_blank");
  if (!w) {
    toast.error("Allow pop-ups to print the poster.");
    return;
  }
  try {
    const res = await fetch(args.svgUrl, { credentials: "same-origin" });
    if (!res.ok) throw new Error("Could not load the QR code");
    const svg = await res.text();
    w.document.open();
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(args.businessName)}</title>
<style>
  body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;margin:0;display:flex;justify-content:center}
  .poster{width:100%;max-width:640px;text-align:center;padding:48px 32px;box-sizing:border-box}
  h1{font-size:34px;margin:0 0 8px;color:#0f172a}
  p{font-size:18px;color:#475569;margin:0 0 28px}
  .qr{width:420px;max-width:100%;margin:0 auto;border:1px solid #e2e8f0;border-radius:16px;padding:12px;box-sizing:border-box}
  .qr svg{width:100%;height:auto;display:block}
  @media print{.qr{border:0;padding:0}.poster{padding:24px}}
</style></head>
<body onload="setTimeout(function(){window.print()},300)">
  <div class="poster">
    <h1>${escapeHtml(args.businessName)}</h1>
    <p>${escapeHtml(args.line)}</p>
    <div class="qr">${svg}</div>
    <p style="margin-top:24px;font-size:15px">Scan with your phone camera</p>
  </div>
</body></html>`);
    w.document.close();
  } catch (e) {
    w.close();
    toast.error(e instanceof Error ? e.message : "Could not prepare the poster");
  }
}