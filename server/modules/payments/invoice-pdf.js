// Renders a stored invoice as a one-page A4 PDF. Hand-written PDF with the standard
// Helvetica fonts, so no PDF library is needed; it only ever draws text and lines.
// Standard fonts cover Latin-1 only, so amounts are written as "INR 2,240.82" rather
// than with the rupee sign, and other characters outside Latin-1 become "?".

const PAGE = { width: 595, height: 842, margin: 50 };

// Helvetica advance widths (per 1000 units) for the characters amounts use; others
// fall back to an average. Only used to right-align the amount column.
const WIDTHS = { " ": 278, ",": 278, ".": 278, "-": 333, "/": 278, "%": 889, "0": 556, "1": 556, "2": 556, "3": 556, "4": 556, "5": 556, "6": 556, "7": 556, "8": 556, "9": 556, I: 278, N: 722, R: 722, U: 722, S: 667, D: 722 };
const textWidth = (text, size) => [...text].reduce((sum, char) => sum + (WIDTHS[char] ?? 556), 0) * size / 1000;

function latin1(text) {
  return String(text ?? "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u00b7/g, "-")
    .replace(/\u20b9/g, "INR ")
    .replace(/[^\x20-\x7e\xa0-\xff]/g, "?");
}

const escapePdf = (text) => latin1(text).replace(/[\\()]/g, (char) => `\\${char}`);

export function invoiceMoney(minor, currency) {
  const value = (minor / 100).toFixed(2);
  const [whole, paise] = value.split(".");
  const grouped = currency === "INR"
    ? whole.replace(/(\d)(?=(\d\d)+\d$)/g, "$1,")
    : whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${currency} ${grouped}.${paise}`;
}

// Wraps text to a width, by words, for the address and notes.
function wrap(text, size, width) {
  const lines = [];
  for (const paragraph of latin1(text).split(/\n/)) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (textWidth(next, size) > width && line) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    lines.push(line);
  }
  return lines;
}

export function renderInvoicePdf(invoice) {
  const ops = [];
  const { margin, width } = PAGE;
  const right = width - margin;
  let y = PAGE.height - margin;

  const text = (value, x, { size = 10, bold = false, align = "left" } = {}) => {
    const clean = latin1(value);
    const left = align === "right" ? x - textWidth(clean, size) : x;
    ops.push(`BT /${bold ? "F2" : "F1"} ${size} Tf ${left.toFixed(2)} ${y.toFixed(2)} Td (${escapePdf(clean)}) Tj ET`);
  };
  const rule = () => ops.push(`0.8 G 0.6 w ${margin} ${(y + 6).toFixed(2)} m ${right} ${(y + 6).toFixed(2)} l S 0 G`);
  const down = (amount) => { y -= amount; };

  const { seller, buyer, line } = invoice;
  const isExport = invoice.kind === "export_invoice";
  const money = (minor) => invoiceMoney(minor, invoice.currency);

  text(isExport ? "INVOICE (EXPORT OF SERVICES)" : "TAX INVOICE", margin, { size: 16, bold: true });
  text(invoice.number, right, { size: 11, bold: true, align: "right" });
  down(28);

  text(seller.name, margin, { size: 11, bold: true });
  text(`Date: ${invoice.issued_on}`, right, { align: "right" });
  down(14);
  for (const addressLine of wrap(seller.address, 10, 280)) { text(addressLine, margin); down(13); }
  text(`GSTIN: ${seller.gstin}`, margin); down(13);
  text(`State: ${seller.state} (code ${seller.stateCode})`, margin); down(13);
  if (seller.email) { text(`Email: ${seller.email}`, margin); down(13); }
  down(12);

  text("Bill to", margin, { bold: true }); down(14);
  if (buyer.name) { text(buyer.name, margin); down(13); }
  text(buyer.email, margin); down(13);
  text(`Place of supply: ${buyer.placeOfSupply}`, margin); down(24);

  text("Description", margin, { bold: true });
  text("SAC", 360, { bold: true });
  text(`Amount (${invoice.currency})`, right, { bold: true, align: "right" });
  down(8); rule(); down(14);
  text(line.description, margin);
  text(line.sac, 360);
  text(money(invoice.taxable_minor), right, { align: "right" });
  down(13);
  text(line.detail, margin, { size: 9 }); down(18);
  rule(); down(14);

  const total = (label, minor, bold = false) => {
    text(label, 360, { bold });
    text(money(minor), right, { align: "right", bold });
    down(15);
  };
  total("Taxable value", invoice.taxable_minor);
  if (!isExport) {
    const half = (line.gstRatePercent ?? 18) / 2;
    if (invoice.igst_minor) total(`IGST @ ${line.gstRatePercent ?? 18}%`, invoice.igst_minor);
    else {
      total(`CGST @ ${half}%`, invoice.cgst_minor);
      total(`SGST @ ${half}%`, invoice.sgst_minor);
    }
  }
  down(2); rule(); down(8);
  total("Total", invoice.total_minor, true);
  down(14);

  const notes = [];
  if (isExport) notes.push(seller.lut ? `Supply meant for export under LUT ${seller.lut} without payment of IGST.` : "Supply meant for export of services without payment of IGST.");
  notes.push(`Paid online through Razorpay${line.method ? ` (${line.method})` : ""}${line.paymentId ? `, payment ${line.paymentId}` : ""}.`);
  notes.push("This is a computer-generated invoice and does not need a signature.");
  for (const note of notes) {
    for (const noteLine of wrap(note, 9, right - margin)) { text(noteLine, margin, { size: 9 }); down(12); }
  }

  return buildPdf(ops.join("\n"));
}

// Assembles the PDF objects and cross-reference table around one page of content.
function buildPdf(content) {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.width} ${PAGE.height}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
    `<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
  const offsets = [];
  objects.forEach((body, index) => {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, "latin1");
}
