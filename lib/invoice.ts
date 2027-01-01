/** The customer's bill: opens in a new tab, ready to print. */

// Opens an invoice in a new tab using a Blob URL. Chrome/Firefox block
// data:text/html popups as anti-phishing, so window.open('data:...') silently
// does nothing — that's why the Invoice button appeared broken.
export function openInvoice(inv: any) {
  if (!inv) { alert('Invoice not available for this booking yet.'); return; }
  const html = renderInvoiceHtml(inv);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const win = window.open(url, '_blank');
  if (!win || win.closed) {
    // Popup blocker — fall back to a download so the user still gets the file.
    const a = document.createElement('a');
    a.href = url;
    a.download = `invoice-${inv.invoiceNumber || inv.bookingRef || 'safar'}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }
  // Release the blob after the new tab has had a chance to load it.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Names and addresses are typed by people: never let them become HTML in the bill. */
function escaped(raw: any): any {
  return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, typeof v === 'string'
    ? v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;') : v]));
}

/** The refundable deposit has its own lines: it is paid by the customer but isn't part of the price. */
function depositTable(inv: any, fmt: (p: number) => string): string {
  if (!(inv.depositPaise > 0)) return '';
  const row = (label: string, paise: number) => `<tr><td>${label}</td><td class="right">${fmt(paise)}</td></tr>`;
  const rows = [row(inv.advancePaid === false ? 'Deposit (not paid yet)' : 'Deposit paid with the advance', inv.depositPaise)];
  if (inv.depositKeptPaise > 0) rows.push(row('Kept for damage', inv.depositKeptPaise));
  switch (inv.depositStatus) {
    case 'HELD': rows.push(row('To be returned after the rental', inv.depositPaise)); break;
    case 'CLAIMED': rows.push(row('On hold: damage reported', inv.depositPaise)); break;
    case 'REFUNDED': rows.push(row('Refunded', inv.depositRefundPaise)); break;
    case 'REFUND_REQUESTED':
    case 'REFUND_FAILED': rows.push(row('Refund in progress', inv.depositRefundPaise)); break;
  }
  return `<table><tr><th>Refundable deposit (not part of the total above)</th><th class="right">Amount</th></tr>${rows.join('')}</table>`;
}

/** APPLIANCE_RENTAL → Appliance rental */
function serviceName(type?: string): string {
  const s = (type || 'Service').replace(/_/g, ' ').toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function renderInvoiceHtml(raw: any): string {
  const inv = escaped(raw);
  const fmt = (p: number) => '\u20B9' + (p / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 });
  // Reconcile: the Food line should equal totalPaise minus all add-ons so the
  // invoice adds up. The backend stores foodPaise as guestCount × perPlate, but
  // the chef may have quoted a different total (discount, packaging, etc.),
  // which previously produced "Food 6,250 vs Total 6,000".
  const addOns = (Number(inv.decorationPaise) || 0)
               + (Number(inv.cakePaise) || 0)
               + (Number(inv.staffPaise) || 0);
  const foodForDisplay = Math.max(0, (Number(inv.totalPaise) || 0) - addOns);
  // Only cook and catering bookings have food; the rest are one service
  const isFood = inv.type !== 'EVENT_BOOKING' || Number(inv.foodPaise) > 0;
  const item = isFood ? `Food (${inv.guestCount || inv.guestsCount || '-'} guests)` : serviceName(inv.eventType);
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Invoice ${inv.invoiceNumber}</title>
<style>body{font-family:system-ui;max-width:700px;margin:40px auto;padding:20px;color:#333}
h1{color:#f97316;margin:0}table{width:100%;border-collapse:collapse;margin:16px 0}
td,th{padding:8px 12px;text-align:left;border-bottom:1px solid #eee}th{background:#f9fafb}
.total{font-weight:700;font-size:18px}.right{text-align:right}.badge{background:#f97316;color:#fff;padding:2px 8px;border-radius:12px;font-size:12px}
@media print{button{display:none}}</style></head><body>
<div style="display:flex;justify-content:space-between;align-items:center">
<div><h1>BhramanKaro</h1><p style="margin:4px 0;color:#888">${inv.company}${inv.companyAddress ? `, ${inv.companyAddress}` : ''}</p>${inv.gstin ? `<p style="margin:0;font-size:12px;color:#aaa">GSTIN: ${inv.gstin}</p>` : ''}</div>
<div style="text-align:right"><h2 style="margin:0">INVOICE</h2><p style="margin:4px 0;font-size:14px">${inv.invoiceNumber}</p>
<span class="badge">${serviceName(inv.status)}</span></div></div><hr>
<table><tr><td><strong>Customer:</strong> ${inv.customerName || '-'}</td><td><strong>${isFood ? 'Chef' : 'Vendor'}:</strong> ${inv.chefName || '-'}</td></tr>
<tr><td><strong>Ref:</strong> ${inv.bookingRef}</td><td><strong>Date:</strong> ${inv.serviceDate || inv.eventDate || '-'}</td></tr>
<tr><td><strong>Address:</strong> ${inv.address || inv.venueAddress || '-'}, ${inv.city || '-'}</td>
<td>${isFood ? `<strong>Guests:</strong> ${inv.guestsCount || inv.guestCount || '-'}` : ''}</td></tr></table>
<table><tr><th>Item</th><th class="right">Amount</th></tr>
${foodForDisplay > 0 ? `<tr><td>${item}</td><td class="right">${fmt(foodForDisplay)}</td></tr>` : ''}
${inv.decorationPaise > 0 ? `<tr><td>Decoration</td><td class="right">${fmt(inv.decorationPaise)}</td></tr>` : ''}
${inv.cakePaise > 0 ? `<tr><td>Cake</td><td class="right">${fmt(inv.cakePaise)}</td></tr>` : ''}
${inv.staffPaise > 0 ? `<tr><td>Staff</td><td class="right">${fmt(inv.staffPaise)}</td></tr>` : ''}
<tr><td><strong>Total</strong></td><td class="right total">${fmt(inv.totalPaise)}</td></tr>
<tr><td>${inv.advancePaid === false ? 'Advance (not paid yet)' : 'Advance Paid'}</td><td class="right" style="color:green">${fmt(inv.advancePaidPaise - (inv.depositPaise || 0))}</td></tr>
${inv.balancePaidPaise > 0 ? `<tr><td>Balance Paid</td><td class="right" style="color:green">${fmt(inv.balancePaidPaise)}</td></tr>` : ''}
<tr><td><strong>Balance Due</strong></td><td class="right" style="color:#f97316">${fmt(inv.balanceDuePaise)}</td></tr></table>
${depositTable(inv, fmt)}
<p style="text-align:center;color:#aaa;margin-top:40px;font-size:12px">Thank you for choosing BhramanKaro!</p>
<button onclick="window.print()" style="margin:20px auto;display:block;padding:8px 24px;background:#f97316;color:#fff;border:none;border-radius:8px;cursor:pointer">Print Invoice</button>
</body></html>`;
}
