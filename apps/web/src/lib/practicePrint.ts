/**
 * Printable pages for the practice: the client's remedy checklist, an invoice
 * or receipt, and the prediction track record. Every piece of user text is
 * escaped.
 */
import {
  AREA_LABEL, REMEDY_KIND_LABEL, invoiceTotals, money, safeLink,
  type Business, type Invoice, type RemedyPlan, type Score, type TrackedPrediction,
} from './practice';
import { esc, printPage } from './printPage';

const lines = (s: string) => esc(s).replace(/\n/g, '<br>');
const fmtDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

const STYLE = `
  .box { display: inline-block; width: 16px; height: 16px; border: 1.5px solid #a87723; border-radius: 4px; vertical-align: -3px; text-align: center; font-size: 12px; line-height: 13px; background: #fffdf7; }
  .total td { font-size: 15px; font-weight: 700; border-top: 1.5px solid #c9963f; border-bottom: 0; }
  .stamp { display: inline-block; border: 2px solid #1c7f8c; color: #1c7f8c; padding: 3px 14px; border-radius: 6px; font-weight: 700; letter-spacing: .1em; transform: rotate(-3deg); } .void { border-color: #b2432a; color: #b2432a; }
  .pay { margin-top: 18px; padding: 12px 14px; border: 1px solid #dcc391; border-radius: 10px; background: #fffdf7; word-break: break-all; }
  .bill { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; font-size: 14px; }
  .score { display: flex; gap: 12px; margin: 4px 0 8px; } .score div { flex: 1; padding: 10px 14px; border: 1px solid #dcc391; border-radius: 10px; background: #fffdf7; } .score b { display: block; font: 600 30px/1.1 'Cormorant Garamond', Georgia, serif; font-variant-numeric: lining-nums; color: #6d4712; }
`;

const from = (b: Business) =>
  b.name || b.contact || b.address
    ? `${b.name ? `<b>${esc(b.name)}</b><br>` : ''}${b.address ? `${lines(b.address)}<br>` : ''}${b.contact ? `<span>${lines(b.contact)}</span>` : ''}`
    : '';

export function remedyChecklistHtml(client: string, plan: RemedyPlan, business: Business): string {
  const items = plan.items.map((x) => `<tr><td>${esc(REMEDY_KIND_LABEL[x.kind])}</td><td>${esc(x.text)}</td><td>${esc(x.how)}</td></tr>`).join('');
  const checks = plan.checkIns
    .map((c) => `<tr><td><span class="box">${c.status === 'done' ? '✓' : c.status === 'missed' ? '–' : ''}</span></td><td>${fmtDay(c.date)}</td>${plan.items.map(() => '<td><span class="box"></span></td>').join('')}<td>${lines(c.note)}</td></tr>`)
    .join('');
  return printPage({ title: `Remedies for ${client}`, heading: 'Remedy checklist', sub: `For <b>${esc(client)}</b>, starting ${fmtDay(plan.startedOn)}`, side: from(business), style: STYLE, body: `
    ${plan.note ? `<p>${lines(plan.note)}</p>` : ''}
    <h2>What to do</h2>
    <table><thead><tr><th>Kind</th><th>Remedy</th><th>How often</th></tr></thead><tbody>${items || '<tr><td colspan="3" class="muted">No remedies added yet.</td></tr>'}</tbody></table>
    ${plan.checkIns.length ? `<h2>Check-ins</h2>
    <p class="muted">Tick each remedy you kept up since the last check-in, and bring this sheet to the next one.</p>
    <table><thead><tr><th>Checked in</th><th>Date</th>${plan.items.map((_, i) => `<th>${i + 1}</th>`).join('')}<th>Notes</th></tr></thead><tbody>${checks}</tbody></table>` : ''}
    <p class="foot muted">These are traditional practices, offered as reflection and habit. They are optional, you don't need to buy anything, and no remedy replaces medical, legal or financial help.</p>
  ` });
}

export function invoiceHtml(client: string, inv: Invoice, business: Business): string {
  const t = invoiceTotals(inv);
  const m = (n: number) => esc(money(n, inv.currency));
  const receipt = inv.status === 'paid';
  const rows = inv.lines.map((l) => `<tr><td>${esc(l.description)}</td><td class="num">${l.qty}</td><td class="num">${m(l.price)}</td><td class="num">${m(l.qty * l.price)}</td></tr>`).join('');
  const link = safeLink(inv.paymentLink);
  const stamp = receipt ? `<span class="stamp">PAID${inv.paidOn ? ` ${fmtDay(inv.paidOn)}` : ''}</span>` : inv.status === 'void' ? '<span class="stamp void">VOID</span>' : '';
  return printPage({ title: `${receipt ? 'Receipt' : 'Invoice'} ${inv.number}`, heading: receipt ? 'Receipt' : 'Invoice', sub: `${esc(inv.number)}, issued ${fmtDay(inv.issuedOn)}`, side: from(business), style: STYLE, body: `
    <div class="bill"><div><span class="muted">Billed to</span><br><b>${esc(client)}</b></div>${stamp}</div>
    <table><thead><tr><th>Description</th><th class="num">Qty</th><th class="num">Price</th><th class="num">Amount</th></tr></thead><tbody>${rows}
      <tr><td colspan="3" class="num">Subtotal</td><td class="num">${m(t.subtotal)}</td></tr>
      ${inv.taxRate ? `<tr><td colspan="3" class="num">${esc(business.taxLabel || 'Tax')} (${inv.taxRate}%)</td><td class="num">${m(t.tax)}</td></tr>` : ''}
      <tr class="total"><td colspan="3" class="num">${receipt ? 'Paid' : 'Total due'}</td><td class="num">${m(t.total)}</td></tr></tbody></table>
    ${receipt && inv.method ? `<p>Paid by ${esc(inv.method)}.</p>` : ''}
    ${!receipt && inv.status !== 'void' && link ? `<div class="pay"><b>Pay online:</b> <a href="${esc(link)}">${esc(link)}</a></div>` : ''}
    ${inv.note ? `<p>${lines(inv.note)}</p>` : ''}
    ${business.footer ? `<p class="foot muted">${lines(business.footer)}</p>` : ''}
  ` });
}

export function trackRecordHtml(list: TrackedPrediction[], s: Score, business: Business, opts: { names: boolean }): string {
  const checked = list.filter((p) => p.entry.outcome && p.entry.outcome !== 'open');
  const label = { 'came-true': 'Came true', partly: 'Partly', 'did-not': 'Did not happen', open: 'Not yet known' } as const;
  const rows = checked
    .map((p, i) => `<tr><td>${opts.names ? esc(p.client) : `Client ${i + 1}`}</td><td>${fmtDay(p.entry.at.slice(0, 10))}</td><td>${p.entry.area ? esc(AREA_LABEL[p.entry.area]) : ''}</td><td>${esc(p.entry.text)}</td><td>${label[p.entry.outcome ?? 'open']}</td></tr>`)
    .join('');
  const box = (n: string | number, label: string) => `<div><b>${n}</b>${label}</div>`;
  return printPage({ title: 'Prediction track record', heading: 'Prediction track record', sub: `as of ${fmtDay(new Date().toISOString().slice(0, 10))}`, side: from(business), style: STYLE, body: `
    <div class="score">${box(s.total, 'predictions logged')}${box(s.checked, 'checked')}${box(s.hits, 'came true')}${box(s.partly, 'partly')}${box(s.misses, 'did not')}${s.rate !== null ? box(`${Math.round(s.rate * 100)}%`, 'score') : ''}</div>
    ${s.rate !== null ? '<p class="muted">In the score, partly counts as half.</p>' : ''}
    <h2>Checked predictions</h2>
    <table><thead><tr><th>Client</th><th>Made</th><th>Area</th><th>Prediction</th><th>Outcome</th></tr></thead><tbody>${rows || '<tr><td colspan="5" class="muted">Nothing checked yet.</td></tr>'}</tbody></table>
    <p class="foot muted">Every prediction made is listed once it has been checked, hits and misses alike.</p>
  ` });
}

export function downloadFile(text: string, name: string, type: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
