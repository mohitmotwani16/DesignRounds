const SITE_URL = "https://designrounds.in";
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);

export function formatInvoiceMoney(minor, currency) {
  const locale = currency === "INR" ? "en-IN" : "en-US";
  return new Intl.NumberFormat(locale, { style: "currency", currency, minimumFractionDigits: 2 }).format(minor / 100);
}

// "2027-01-02" -> "2 January 2027"; anything else is shown as it is.
function invoiceDate(value) {
  const text = value instanceof Date ? value.toISOString() : String(value);
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (!match) return text;
  return new Date(Date.UTC(+match[1], +match[2] - 1, +match[3])).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

// Sent once per invoice, right after the payment that it covers. The invoice itself is
// downloaded from Orders on the profile page while signed in, so the email carries no attachment.
export function invoiceEmail({ invoice, appUrl = SITE_URL }) {
  const total = formatInvoiceMoney(invoice.total_minor, invoice.currency);
  const subject = `Your DesignRounds invoice ${invoice.number}`;
  const link = `${appUrl}/profile#orders`;
  const text = [
    "Hi there,",
    "",
    `Thanks for buying ${invoice.line.description}. Your invoice ${invoice.number}, dated ${invoiceDate(invoice.issued_on)}, is for ${total}.`,
    "",
    `Download it any time from Orders on your profile page while signed in: ${link}`,
    "",
    `${invoice.seller.name} · GSTIN ${invoice.seller.gstin}`,
  ].join("\n");
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:32px 16px;background:#f3f4f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#14161f">
<main style="max-width:520px;margin:0 auto;padding:32px;background:#fff;border:1px solid #e4e6ef;border-radius:16px">
<p style="margin:0 0 22px;font-size:17px;font-weight:700">design<span style="color:#5b5bd6">rounds</span></p>
<h1 style="margin:0 0 14px;font-size:24px">Your invoice ${escapeHtml(invoice.number)}</h1>
<p style="margin:0 0 12px;line-height:1.65;color:#4a5064">Thanks for buying ${escapeHtml(invoice.line.description)}. Your invoice, dated ${escapeHtml(invoiceDate(invoice.issued_on))}, is for <strong>${escapeHtml(total)}</strong>.</p>
<p style="margin:0 0 22px;line-height:1.65;color:#4a5064">Download it any time from Orders on your profile page while signed in.</p>
<p style="margin:0 0 12px"><a href="${escapeHtml(link)}" style="display:inline-block;padding:11px 18px;border-radius:8px;background:#5b5bd6;color:#fff;text-decoration:none;font-weight:700">Download invoice</a></p>
<p style="margin:28px 0 0;padding-top:18px;border-top:1px solid #eceef4;color:#8a8fa3;font-size:12px">${escapeHtml(invoice.seller.name)} · GSTIN ${escapeHtml(invoice.seller.gstin)}</p>
</main></body></html>`;
  return { subject, text, html };
}
