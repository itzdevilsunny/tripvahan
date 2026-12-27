export interface GstInvoiceRecord {
  invoice_number: string;
  financial_year: string;
  sac_code: string;
  booking_code: string;
  issued_to: string;
  issued_by: string;
  circuit_title: string;
  vehicle_label: string;
  taxable_amount_inr: number;
  gst_rate_pct: number;
  cgst_amount_inr: number;
  sgst_amount_inr: number;
  total_amount_inr: number;
  issued_at: string;
}

function pdfEscape(text: string): string {
  return String(text || "")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function fmtInr(n: number): string {
  return `INR ${Number(n || 0).toFixed(2)}`;
}

/**
 * Generates a valid, dependency-free PDF-1.4 GST Tax Invoice buffer.
 */
export function buildGstInvoicePdfBuffer(inv: GstInvoiceRecord): Buffer {
  const lines: Array<{ text: string; size: number; bold?: boolean; y: number }> = [
    { text: "TRIPVAHAN - TAX INVOICE (GST)", size: 16, bold: true, y: 760 },
    { text: "Outstation Group Travel & Verified Yellow-Plate Cab Marketplace", size: 9, y: 742 },
    { text: "--------------------------------------------------------------------------------", size: 10, y: 726 },
    { text: `Invoice Number : ${inv.invoice_number}`, size: 11, bold: true, y: 706 },
    { text: `Financial Year : ${inv.financial_year}`, size: 10, y: 688 },
    { text: `Invoice Date   : ${new Date(inv.issued_at).toLocaleDateString("en-IN")}`, size: 10, y: 672 },
    { text: `Booking Code   : #${inv.booking_code}`, size: 10, y: 656 },
    { text: `SAC Code       : ${inv.sac_code} (Passenger Transport by Motor Cab)`, size: 10, y: 640 },
    { text: "--------------------------------------------------------------------------------", size: 10, y: 622 },
    { text: `Billed To      : ${inv.issued_to}`, size: 10, y: 602 },
    { text: `Fleet Partner  : ${inv.issued_by}`, size: 10, y: 586 },
    { text: `Route          : ${inv.circuit_title}`, size: 10, y: 570 },
    { text: `Vehicle        : ${inv.vehicle_label}`, size: 10, y: 554 },
    { text: "--------------------------------------------------------------------------------", size: 10, y: 536 },
    { text: "FARE & GST BREAKDOWN", size: 11, bold: true, y: 516 },
    { text: `Taxable Value (Excl. GST)       : ${fmtInr(inv.taxable_amount_inr)}`, size: 10, y: 494 },
    { text: `CGST (${(inv.gst_rate_pct / 2).toFixed(1)}%)                     : ${fmtInr(inv.cgst_amount_inr)}`, size: 10, y: 476 },
    { text: `SGST (${(inv.gst_rate_pct / 2).toFixed(1)}%)                     : ${fmtInr(inv.sgst_amount_inr)}`, size: 10, y: 458 },
    { text: "--------------------------------------------------------------------------------", size: 10, y: 440 },
    { text: `GRAND TOTAL (Incl. ${inv.gst_rate_pct.toFixed(1)}% GST)   : ${fmtInr(inv.total_amount_inr)}`, size: 12, bold: true, y: 420 },
    { text: "--------------------------------------------------------------------------------", size: 10, y: 400 },
    { text: "This is a computer-generated GST tax invoice issued sequentially via Tripvahan.", size: 9, y: 376 },
    { text: "SAC 996412 standard passenger transport GST split shown as CGST + SGST.", size: 9, y: 360 },
  ];

  const streamParts = lines.map(
    (l) =>
      `BT /${l.bold ? "F2" : "F1"} ${l.size} Tf 50 ${l.y} Td (${pdfEscape(l.text)}) Tj ET`
  );
  const contentStream = streamParts.join("\n");

  const objects: string[] = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >> endobj",
    "4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Courier >> endobj",
    "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold >> endobj",
    `6 0 obj << /Length ${Buffer.byteLength(contentStream, "utf8")} >> stream\n${contentStream}\nendstream endobj`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];

  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += `${obj}\n`;
  }

  const xrefOffset = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return Buffer.from(pdf, "utf8");
}
