/**
 * The look every page the app prints shares: a painted night across the top
 * with a gold rule under it, then the app's own typefaces on white, which spares
 * the printer's ink. Each is a standalone HTML page printed from a hidden frame,
 * so "Save as PDF" in the print dialog gives a clean file.
 */
import { ART } from '../data/art';

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const STYLE = `
  @page { size: A4; margin: 13mm 0; } @page :first { margin-top: 0; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  html, body { margin: 0; background: #fff; }
  body { font: 12px/1.55 Inter, system-ui, sans-serif; color: #2b1c36; }
  h1, h2 { font-family: 'Cormorant Garamond', Georgia, serif; font-weight: 600; font-variant-numeric: lining-nums; }
  .top { position: relative; isolation: isolate; overflow: hidden; display: flex; justify-content: space-between; align-items: center; gap: 30px; min-height: 44mm; padding: 8mm 16mm; color: #fff6e2; border-bottom: 1.2mm solid #c9963f; }
  .top > img { position: absolute; z-index: -1; }
  .top .sky { inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: center 34%; }
  .top .wheel { right: -34mm; top: -30mm; width: 104mm; opacity: .42; } .top:has(.side) .wheel { opacity: .2; }
  .top h1 { margin: 0; font-size: 38px; line-height: 1.1; } .top p { margin: 5px 0 0; font-size: 13px; color: #ecd9ab; }
  .top .side { text-align: right; text-shadow: 0 1px 6px #0d0726, 0 0 2px #0d0726; } .top .side span { color: #ecd9ab; }
  main { padding: 6mm 16mm 0; } p { margin: 0 0 6px; }
  h2 { display: flex; align-items: center; gap: 10px; margin: 20px 0 8px; font-size: 21px; line-height: 1.2; color: #6d4712; break-after: avoid; } h2::after { content: ''; flex: 1; border-top: 1px solid #dcc391; }
  ul, ol { margin: 0; padding-left: 17px; } li { margin: 0 0 4px; break-inside: avoid; } li::marker { color: #a87723; font-weight: 700; }
  table { width: 100%; border-collapse: collapse; margin-top: 6px; } tr { break-inside: avoid; }
  th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #eadcbd; vertical-align: top; } tbody tr:nth-child(even) td { background: #f8f0df; }
  th { font-size: 9.5px; text-transform: uppercase; letter-spacing: .1em; color: #8c6420; border-bottom: 1.5px solid #c9963f; } .num { text-align: right; white-space: nowrap; }
  .muted, i { color: #7d6c7a; } i { font-size: 10px; } a { color: #7a4d10; }
  .foot { margin-top: 26px; font-size: 10.5px; }
`;

/** A complete page. `heading`, `sub` and `side` stand on the painted band; every piece must already be escaped. */
export const printPage = (o: { title: string; heading: string; sub?: string; side?: string; style?: string; body: string }) =>
  `<!doctype html><html><head><meta charset="utf-8"><title>${esc(o.title)}</title><style>${STYLE}${o.style ?? ''}</style></head><body>
    <div class="top"><img class="sky" src="${ART.nebula}" alt=""><img class="wheel" src="${ART.wheelDisc}" alt=""><div><h1>${o.heading}</h1>${o.sub ? `<p>${o.sub}</p>` : ''}</div>${o.side ? `<div class="side">${o.side}</div>` : ''}</div>
    <main>${o.body}</main></body></html>`;

/** Prints a page from a hidden frame, once its pictures and typefaces are in. */
export async function printHtml(html: string) {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  document.body.appendChild(frame);
  // the app's own faces: their files are already on the page, so only the rules are copied
  const faces = Array.from(document.styleSheets)
    .flatMap((x) => { try { return Array.from(x.cssRules); } catch { return []; } })
    .filter((r) => r instanceof CSSFontFaceRule)
    .map((r) => r.cssText)
    .join('');
  const doc = frame.contentDocument!;
  doc.open();
  doc.write(html.replace('<style>', () => `<base href="${esc(document.baseURI)}"><style>${faces}`));
  doc.close();
  await Promise.all(Array.from(doc.images).map((img) => img.decode().catch(() => {})));
  await doc.fonts.ready;
  frame.contentWindow?.focus();
  frame.contentWindow?.print();
  setTimeout(() => frame.remove(), 60_000);
}
