const SITE_URL = "https://designrounds.in";
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);

// "2027-03-30" -> "30 March 2027".
function longDate(isoDate) {
  const [year, month, day] = String(isoDate).split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

// Sent once per end date, about a week before a Plus pass runs out. Passes don't renew,
// so this is the only notice a member gets before losing Plus.
export function plusEndingEmail({ name, endsOn, appUrl = SITE_URL }) {
  const when = longDate(endsOn);
  const greeting = name ? `Hi ${name},` : "Hi there,";
  const subject = `Your DesignRounds Plus pass ends on ${when}`;
  const link = `${appUrl}/plus`;
  const text = [
    greeting,
    "",
    `Your Plus pass ends on ${when}. Passes don't renew, so after that your account goes back to the free plan. Your designs, rounds and reviews stay in your account.`,
    "",
    `If your interviews are still ahead, you can extend Plus with a new pass. It starts the day after this one ends, so no days are lost: ${link}`,
    "",
    "DesignRounds · Practice system design by doing it",
  ].join("\n");
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:32px 16px;background:#f3f4f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#14161f">
<main style="max-width:520px;margin:0 auto;padding:32px;background:#fff;border:1px solid #e4e6ef;border-radius:16px">
<p style="margin:0 0 22px;font-size:17px;font-weight:700">design<span style="color:#5b5bd6">rounds</span></p>
<h1 style="margin:0 0 14px;font-size:24px">Your Plus pass ends on ${escapeHtml(when)}</h1>
<p style="margin:0 0 12px;line-height:1.65;color:#4a5064">${escapeHtml(greeting)} Passes don't renew, so after that date your account goes back to the free plan. Your designs, rounds and reviews stay in your account.</p>
<p style="margin:0 0 22px;line-height:1.65;color:#4a5064">If your interviews are still ahead, you can extend Plus with a new pass. It starts the day after this one ends, so no days are lost.</p>
<p style="margin:0 0 12px"><a href="${escapeHtml(link)}" style="display:inline-block;padding:11px 18px;border-radius:8px;background:#5b5bd6;color:#fff;text-decoration:none;font-weight:700">Extend Plus</a></p>
<p style="margin:28px 0 0;padding-top:18px;border-top:1px solid #eceef4;color:#8a8fa3;font-size:12px">DesignRounds · Practice system design by doing it · <a href="${escapeHtml(SITE_URL)}" style="color:#5b5bd6">designrounds.in</a></p>
</main></body></html>`;
  return { subject, text, html };
}
