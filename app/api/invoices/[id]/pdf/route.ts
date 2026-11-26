import { NextRequest, NextResponse } from "next/server";
import PDFDocument from "pdfkit";
import { Types } from "mongoose";
import fs from "node:fs";
import path from "node:path";

import connectDB from "@/lib/db";
import { requireUser } from "@/lib/auth";
import Invoice from "@/models/Invoice";
import BusinessProfile from "@/models/BusinessProfile";
import Customer from "@/models/Customer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* ------------------------------------------------------------------ */
/* LAYOUT (A4 = 595 x 842)                                             */
/* ------------------------------------------------------------------ */

const LEFT = 30;
const RIGHT = 565;
const WIDTH = RIGHT - LEFT;
const TOP = 28;
const BOTTOM = 806;
const MID = LEFT + WIDTH / 2; // 297.5
const DIVIDER_X = 335;

const HEADER_BOTTOM = 106;
const META_ROW_H = 22;
const META_BOTTOM = HEADER_BOTTOM + META_ROW_H * 2; // 150
const PARTY_BOTTOM = 238;
const TABLE_HEAD_H = 20;
const BODY_BOTTOM = 462;
const TOTAL_ROW_H = 20;
const BAND_A_TOP = BODY_BOTTOM + TOTAL_ROW_H; // 482
const BAND_B_TOP = 634;
const BAND_C_TOP = 716;
const CONT_TABLE_Y = 62;

const NAVY = "#1E3A8A";
const INK = "#0F172A";
const MUTED = "#64748B";
const BORDER = "#64748B";
const GRID = "#CBD5E1";
const HEAD_FILL = "#E8EEF7";
const SOFT_FILL = "#F1F5F9";

type Data = Record<string, any>;

type Align = "left" | "right" | "center";

const COLS: Array<{
  key: string;
  label: string;
  x: number;
  w: number;
  align: Align;
}> = [
  { key: "sr", label: "Sr", x: 30, w: 22, align: "center" },
  { key: "desc", label: "Description of Goods", x: 52, w: 168, align: "left" },
  { key: "hsn", label: "HSN/SAC", x: 220, w: 52, align: "left" },
  { key: "qty", label: "Qty", x: 272, w: 32, align: "right" },
  { key: "rate", label: "Rate", x: 304, w: 56, align: "right" },
  { key: "taxable", label: "Taxable Value", x: 360, w: 62, align: "right" },
  { key: "gstp", label: "GST %", x: 422, w: 34, align: "right" },
  { key: "gst", label: "GST Amt", x: 456, w: 54, align: "right" },
  { key: "amt", label: "Amount", x: 510, w: 55, align: "right" },
];

/* ------------------------------------------------------------------ */
/* HELPERS                                                             */
/* ------------------------------------------------------------------ */

function safe(value: unknown, fallback = "-"): string {
  if (value === null || value === undefined) return fallback;
  const result = String(value).trim();
  return result || fallback;
}

function num(value: unknown): number {
  const result = Number(value ?? 0);
  return Number.isFinite(result) ? result : 0;
}

function inr(value: unknown): string {
  return num(value).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function money(value: unknown): string {
  return `Rs. ${inr(value)}`;
}

function formatDate(value: unknown): string {
  if (!value) return "-";
  const date = new Date(value as string | Date);
  if (Number.isNaN(date.getTime())) return "-";

  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(date);
}

const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
  "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
  "Seventeen", "Eighteen", "Nineteen",
];
const TENS = [
  "", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety",
];

function below100(n: number): string {
  if (n < 20) return ONES[n];
  return TENS[Math.floor(n / 10)] + (n % 10 ? ` ${ONES[n % 10]}` : "");
}

function below1000(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  return [h ? `${ONES[h]} Hundred` : "", r ? below100(r) : ""]
    .filter(Boolean)
    .join(" ");
}

function inrWords(value: number): string {
  const abs = Math.abs(value);
  let rupees = Math.floor(abs);
  let paise = Math.round((abs - rupees) * 100);

  if (paise === 100) {
    rupees += 1;
    paise = 0;
  }

  if (rupees === 0 && paise === 0) return "Rupees Zero Only";

  const crore = Math.floor(rupees / 10000000);
  const lakh = Math.floor((rupees % 10000000) / 100000);
  const thousand = Math.floor((rupees % 100000) / 1000);
  const rest = rupees % 1000;

  const parts: string[] = [];
  if (crore) parts.push(`${below1000(crore)} Crore`);
  if (lakh) parts.push(`${below100(lakh)} Lakh`);
  if (thousand) parts.push(`${below100(thousand)} Thousand`);
  if (rest) parts.push(below1000(rest));

  let words = `Rupees ${parts.length ? parts.join(" ") : "Zero"}`;
  if (paise) words += ` and ${below100(paise)} Paise`;
  return `${words} Only`;
}

function ln(
  doc: PDFKit.PDFDocument,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color = BORDER,
  width = 0.6
) {
  doc.save();
  doc.moveTo(x1, y1).lineTo(x2, y2).lineWidth(width).strokeColor(color).stroke();
  doc.restore();
}

function fillRect(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
) {
  doc.save();
  doc.rect(x, y, w, h).fill(color);
  doc.restore();
}

type TxtOpts = {
  size?: number;
  bold?: boolean;
  color?: string;
  align?: Align;
  lines?: number;
};

/** Text that never spills out of its box (fixed height + ellipsis). */
function txt(
  doc: PDFKit.PDFDocument,
  text: string,
  x: number,
  y: number,
  w: number,
  o: TxtOpts = {}
) {
  const size = o.size ?? 7.5;
  const lines = o.lines ?? 1;

  doc
    .font(o.bold ? "Helvetica-Bold" : "Helvetica")
    .fontSize(size)
    .fillColor(o.color ?? INK)
    .text(text, x, y, {
      width: w,
      height: lines * size * 1.25,
      align: o.align ?? "left",
      ellipsis: true,
    });
}

function label(doc: PDFKit.PDFDocument, text: string, x: number, y: number) {
  txt(doc, text.toUpperCase(), x, y, 250, {
    size: 6.5,
    bold: true,
    color: NAVY,
  });
}

function joinParts(parts: unknown[], sep = ", "): string {
  return parts
    .filter((v) => v !== null && v !== undefined && String(v).trim())
    .map((v) => String(v).trim())
    .join(sep);
}

function addressText(address: Data = {}): string {
  const seen = new Set<string>();
  const place = [address.city, address.district, address.state]
    .map((v) => (v ? String(v).trim() : ""))
    .filter(Boolean)
    .filter((v) => {
      const key = v.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .join(", ");

  const street = joinParts([address.addressLine1, address.addressLine2]);
  const cityLine = joinParts([place, address.pincode], " - ");

  return joinParts([street, cityLine, address.country]);
}

function figures(item: Data) {
  const qty = num(item.quantity);
  const rate = num(item.rate);
  const gstRate = num(item.gstRate);
  let total = num(item.totalAmount);

  let taxable: number;
  if (item.taxableValue != null) taxable = num(item.taxableValue);
  else if (item.taxableAmount != null) taxable = num(item.taxableAmount);
  else if (total > 0) taxable = total / (1 + gstRate / 100);
  else taxable = qty * rate;

  let gst: number;
  if (item.totalTax != null) gst = num(item.totalTax);
  else if (total > 0) gst = total - taxable;
  else gst = (taxable * gstRate) / 100;

  if (total <= 0) total = taxable + gst;

  return { qty, rate, gstRate, taxable, gst, total };
}

/* ------------------------------------------------------------------ */
/* DRAWING BLOCKS                                                      */
/* ------------------------------------------------------------------ */

function drawFrame(doc: PDFKit.PDFDocument) {
  doc.save();
  doc
    .rect(LEFT, TOP, WIDTH, BOTTOM - TOP)
    .lineWidth(0.8)
    .strokeColor(BORDER)
    .stroke();
  doc.rect(LEFT, TOP, WIDTH, 4).fill(NAVY);
  doc.restore();
}

function drawTableHeader(doc: PDFKit.PDFDocument, y: number): number {
  fillRect(doc, LEFT, y, WIDTH, TABLE_HEAD_H, HEAD_FILL);
  ln(doc, LEFT, y, RIGHT, y);
  ln(doc, LEFT, y + TABLE_HEAD_H, RIGHT, y + TABLE_HEAD_H);

  for (const col of COLS) {
    if (col.x > LEFT) ln(doc, col.x, y, col.x, y + TABLE_HEAD_H, GRID);
    txt(doc, col.label.toUpperCase(), col.x + 4, y + 7, col.w - 8, {
      size: 6.3,
      bold: true,
      color: "#243B63",
      align: col.align,
    });
  }

  return y + TABLE_HEAD_H;
}

function drawBodyGrid(doc: PDFKit.PDFDocument, top: number) {
  for (const col of COLS) {
    if (col.x > LEFT) ln(doc, col.x, top, col.x, BODY_BOTTOM, GRID);
  }
}

function metaCell(
  doc: PDFKit.PDFDocument,
  title: string,
  value: string,
  x: number,
  y: number,
  w: number
) {
  txt(doc, title.toUpperCase(), x + 8, y + 4, w - 16, {
    size: 6,
    bold: true,
    color: MUTED,
  });
  txt(doc, value, x + 8, y + 12, w - 16, { size: 8.5, bold: true });
}

/* ------------------------------------------------------------------ */
/* ROUTE                                                               */
/* ------------------------------------------------------------------ */

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();

    if (!user) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    await connectDB();

    const { id } = await context.params;

    if (!Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid invoice ID" },
        { status: 400 }
      );
    }

    // INVOICE
    const invoice = (await Invoice.findOne({
      _id: id,
      ownerId: user.id,
    }).lean()) as Data | null;

    if (!invoice) {
      return NextResponse.json(
        { success: false, message: "Invoice not found" },
        { status: 404 }
      );
    }

    if (!invoice.items?.length) {
      return NextResponse.json(
        { success: false, message: "Invoice has no items" },
        { status: 400 }
      );
    }

    // BUSINESS PROFILE
    const profile = (await BusinessProfile.findOne({
      _id: invoice.businessProfileId,
      ownerId: user.id,
    }).lean()) as Data | null;

    const supplier = invoice.supplier ?? {};
    const supplierName =
      safe(supplier.tradeName, "") || safe(supplier.legalName, "Business");

    // CUSTOMER
    let customerRecord: Data | null = null;

    if (
      invoice.customerId &&
      Types.ObjectId.isValid(String(invoice.customerId))
    ) {
      customerRecord = (await Customer.findOne({
        _id: invoice.customerId,
        ownerId: user.id,
        businessProfileId: invoice.businessProfileId,
      }).lean()) as Data | null;
    }

    // Old invoice fallback: saved snapshot
    const customer = customerRecord ?? invoice.customer ?? {};
    const billingAddress = customer.billingAddress ?? {};
    const shippingText = addressText(customer.shippingAddress ?? {});

    const buyerName = safe(customer.name, "Buyer");
    const buyerAddress = addressText(billingAddress) || "Address not available";
    const buyerPhone = safe(customer.phone, "");
    const buyerEmail = safe(customer.email, "");
    const buyerGSTIN = safe(customer.gstin, "");
    const buyerPAN = safe(customer.pan, "");

    const registered =
      customer.gstRegistrationType === "REGISTERED" && !!buyerGSTIN;

    const isInter = num(invoice.totalIgst) > 0;
    const invoiceNumber = safe(invoice.invoiceNumber);
    const invoiceStatus = safe(invoice.invoiceStatus);

    // PDF DOCUMENT (zero margins => PDFKit never auto-adds a page)
    const doc = new PDFDocument({
      size: "A4",
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
      bufferPages: true,
      info: {
        Title: `Tax Invoice ${invoice.invoiceNumber}`,
        Author: supplierName,
        Subject: "GST Tax Invoice",
      },
    });

    const chunks: Buffer[] = [];

    const pdfPromise = new Promise<Buffer>((resolve, reject) => {
      doc.on("data", (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);
    });

    drawFrame(doc);

    /* ---------------- HEADER ---------------- */

    const logoPath = path.join(process.cwd(), "public", "company-logo.JPEG");

    if (fs.existsSync(logoPath)) {
      try {
        doc.save();
        doc.image(logoPath, 38, 38, { fit: [54, 54] });
        doc.restore();
      } catch {
        doc.restore();
      }
    }

    txt(doc, supplierName, 100, 38, 270, { size: 14, bold: true });

    txt(
      doc,
      joinParts([
        supplier.address,
        supplier.city,
        supplier.state,
        supplier.pincode,
      ]) || "-",
      100,
      56,
      270,
      { size: 7.5, color: "#475569", lines: 2 }
    );

    txt(doc, `GSTIN: ${safe(supplier.gstin)}`, 100, 77, 270, {
      size: 8,
      bold: true,
    });

    const contact = joinParts([supplier.phone, supplier.email], "  |  ");
    if (contact) {
      txt(doc, contact, 100, 88, 270, { size: 7.5, color: "#475569" });
    }

    txt(doc, "TAX INVOICE", 380, 38, 177, {
      size: 17,
      bold: true,
      color: NAVY,
      align: "right",
    });

    txt(doc, "ORIGINAL FOR RECIPIENT", 380, 60, 177, {
      size: 6.5,
      bold: true,
      color: MUTED,
      align: "right",
    });

    const issued = invoiceStatus === "ISSUED";
    doc.save();
    doc.roundedRect(487, 74, 70, 16, 3).fill(issued ? "#E8F7EE" : "#FFF4E5");
    doc.restore();
    txt(doc, invoiceStatus, 487, 79, 70, {
      size: 7,
      bold: true,
      color: issued ? "#166534" : "#9A3412",
      align: "center",
    });

    ln(doc, LEFT, HEADER_BOTTOM, RIGHT, HEADER_BOTTOM);

    /* ---------------- META GRID ---------------- */

    const cw = WIDTH / 3;
    const placeState = safe(invoice.placeOfSupply?.state);
    const placeCode = invoice.placeOfSupply?.stateCode;
    const placeOfSupply = placeCode
      ? `${placeState} (${placeCode})`
      : placeState;

    metaCell(doc, "Invoice No.", invoiceNumber, LEFT, HEADER_BOTTOM, cw);
    metaCell(doc, "Invoice Date", formatDate(invoice.invoiceDate), LEFT + cw, HEADER_BOTTOM, cw);
    metaCell(doc, "Due Date", formatDate(invoice.dueDate), LEFT + cw * 2, HEADER_BOTTOM, cw);

    const row2 = HEADER_BOTTOM + META_ROW_H;
    metaCell(doc, "Place of Supply", placeOfSupply, LEFT, row2, cw);
    metaCell(
      doc,
      "Supply Type",
      safe(invoice.supplyType).replace(/_/g, " "),
      LEFT + cw,
      row2,
      cw
    );
    metaCell(
      doc,
      "Reverse Charge",
      invoice.reverseCharge ? "Yes" : "No",
      LEFT + cw * 2,
      row2,
      cw
    );

    ln(doc, LEFT, row2, RIGHT, row2, GRID);
    ln(doc, LEFT + cw, HEADER_BOTTOM, LEFT + cw, META_BOTTOM, GRID);
    ln(doc, LEFT + cw * 2, HEADER_BOTTOM, LEFT + cw * 2, META_BOTTOM, GRID);
    ln(doc, LEFT, META_BOTTOM, RIGHT, META_BOTTOM);

    /* ---------------- PARTIES ---------------- */

    label(doc, "Bill To (Buyer)", 38, META_BOTTOM + 7);
    txt(doc, buyerName, 38, META_BOTTOM + 18, 250, { size: 9.5, bold: true });
    txt(doc, buyerAddress, 38, META_BOTTOM + 32, 250, {
      size: 7.5,
      color: "#475569",
      lines: 2,
    });

    const buyerInfo = [
      registered
        ? `GSTIN: ${buyerGSTIN}`
        : `GST Status: Unregistered${buyerPAN ? `  |  PAN: ${buyerPAN}` : ""}`,
      buyerPhone ? `Mobile: ${buyerPhone}` : "",
      buyerEmail ? `Email: ${buyerEmail}` : "",
    ].filter(Boolean);

    buyerInfo.forEach((value, i) => {
      txt(doc, value, 38, META_BOTTOM + 55 + i * 10, 250, {
        size: 7.5,
        bold: i === 0,
        color: i === 0 ? INK : "#475569",
      });
    });

    label(doc, "Ship To", MID + 8, META_BOTTOM + 7);
    txt(doc, buyerName, MID + 8, META_BOTTOM + 18, 250, { size: 9.5, bold: true });
    txt(
      doc,
      shippingText || "Same as billing address",
      MID + 8,
      META_BOTTOM + 32,
      250,
      { size: 7.5, color: shippingText ? "#475569" : MUTED, lines: 2 }
    );
    txt(doc, `State: ${placeOfSupply}`, MID + 8, META_BOTTOM + 55, 250, {
      size: 7.5,
      color: "#475569",
    });

    ln(doc, MID, META_BOTTOM, MID, PARTY_BOTTOM, GRID);

    /* ---------------- ITEMS TABLE ---------------- */

    const rows = (invoice.items as Data[]).map((item, index) => {
      const f = figures(item);
      doc.font("Helvetica").fontSize(7.5);
      const descH = Math.min(
        doc.heightOfString(safe(item.productName), { width: 160 }),
        27
      );
      return { item, f, index, descH, h: Math.max(22, descH + 12) };
    });

    let y = drawTableHeader(doc, PARTY_BOTTOM);
    let bodyTop = y;

    for (const row of rows) {
      if (y + row.h > BODY_BOTTOM) {
        // Overflow safety: continue table on a new page (rare for normal invoices)
        drawBodyGrid(doc, bodyTop);
        doc.addPage();
        drawFrame(doc);
        txt(doc, `TAX INVOICE - ${invoiceNumber} (Continued)`, LEFT + 10, 40, 400, {
          size: 10,
          bold: true,
          color: NAVY,
        });
        y = drawTableHeader(doc, CONT_TABLE_Y);
        bodyTop = y;
      }

      const { item, f } = row;
      const mid = y + (row.h - 8) / 2;

      const cells: Record<string, string> = {
        sr: String(row.index + 1),
        hsn: safe(item.hsnCode),
        qty: String(f.qty),
        rate: inr(f.rate),
        taxable: inr(f.taxable),
        gstp: `${f.gstRate}%`,
        gst: inr(f.gst),
        amt: inr(f.total),
      };

      for (const col of COLS) {
        if (col.key === "desc") continue;
        txt(doc, cells[col.key], col.x + 4, mid, col.w - 8, {
          size: 7.5,
          bold: col.key === "amt",
          align: col.align,
        });
      }

      const descLines = Math.max(1, Math.round(row.descH / 8.7));
      txt(
        doc,
        safe(item.productName),
        COLS[1].x + 4,
        y + (row.h - row.descH) / 2,
        COLS[1].w - 8,
        { size: 7.5, lines: Math.min(descLines, 3) }
      );

      y += row.h;
      ln(doc, LEFT, y, RIGHT, y, GRID, 0.4);
    }

    drawBodyGrid(doc, bodyTop);

    /* ---------------- TABLE TOTAL ROW ---------------- */

    const sumQty = rows.reduce((s, r) => s + r.f.qty, 0);
    const sumTaxable = rows.reduce((s, r) => s + r.f.taxable, 0);
    const sumGst = rows.reduce((s, r) => s + r.f.gst, 0);
    const sumTotal = rows.reduce((s, r) => s + r.f.total, 0);

    fillRect(doc, LEFT, BODY_BOTTOM, WIDTH, TOTAL_ROW_H, SOFT_FILL);
    ln(doc, LEFT, BODY_BOTTOM, RIGHT, BODY_BOTTOM);
    ln(doc, LEFT, BAND_A_TOP, RIGHT, BAND_A_TOP);

    const ty = BODY_BOTTOM + 6;
    txt(doc, "TOTAL (INR)", COLS[1].x + 4, ty, 160, { size: 7.5, bold: true });
    txt(doc, String(sumQty), COLS[3].x + 4, ty, COLS[3].w - 8, { size: 7.5, bold: true, align: "right" });
    txt(doc, inr(sumTaxable), COLS[5].x + 4, ty, COLS[5].w - 8, { size: 7.5, bold: true, align: "right" });
    txt(doc, inr(sumGst), COLS[7].x + 4, ty, COLS[7].w - 8, { size: 7.5, bold: true, align: "right" });
    txt(doc, inr(sumTotal), COLS[8].x + 4, ty, COLS[8].w - 8, { size: 7.5, bold: true, align: "right" });

    /* ---------------- BAND A: WORDS + TAX SUMMARY | TOTALS ---------------- */

    // Amount in words
    label(doc, "Amount in words", 38, BAND_A_TOP + 7);
    txt(
      doc,
      safe(invoice.amountInWords, "") || inrWords(num(invoice.grandTotal)),
      38,
      BAND_A_TOP + 18,
      289,
      { size: 8, bold: true, lines: 2 }
    );

    const taxTop = BAND_A_TOP + 46;
    ln(doc, LEFT, taxTop, DIVIDER_X, taxTop, GRID);

    // HSN-wise tax summary
    type Group = { hsn: string; rate: number | null; taxable: number; gst: number };
    const groups = new Map<string, Group>();

    for (const r of rows) {
      const hsn = safe(r.item.hsnCode);
      const key = `${hsn}|${r.f.gstRate}`;
      const g = groups.get(key) ?? { hsn, rate: r.f.gstRate, taxable: 0, gst: 0 };
      g.taxable += r.f.taxable;
      g.gst += r.f.gst;
      groups.set(key, g);
    }

    let list = Array.from(groups.values());
    if (list.length > 6) {
      const rest = list.slice(5);
      list = list.slice(0, 5);
      list.push({
        hsn: "Others",
        rate: null,
        taxable: rest.reduce((s, g) => s + g.taxable, 0),
        gst: rest.reduce((s, g) => s + g.gst, 0),
      });
    }

    const TCOLS: Array<{ label: string; x: number; w: number; align: Align }> = [
      { label: "HSN/SAC", x: 30, w: 55, align: "left" },
      { label: "Taxable", x: 85, w: 62, align: "right" },
      { label: "Rate", x: 147, w: 36, align: "right" },
      { label: "CGST", x: 183, w: 50, align: "right" },
      { label: "SGST", x: 233, w: 50, align: "right" },
      { label: "IGST", x: 283, w: 52, align: "right" },
    ];

    const thY = taxTop + 4;
    fillRect(doc, LEFT, thY, DIVIDER_X - LEFT, 14, HEAD_FILL);
    for (const c of TCOLS) {
      txt(doc, c.label.toUpperCase(), c.x + 4, thY + 4.5, c.w - 8, {
        size: 6,
        bold: true,
        color: "#243B63",
        align: c.align,
      });
    }

    list.forEach((g, i) => {
      const ry = thY + 14 + i * 12 + 2;
      const cgst = isInter ? 0 : g.gst / 2;
      const igst = isInter ? g.gst : 0;
      const vals = [
        g.hsn,
        inr(g.taxable),
        g.rate === null ? "-" : `${g.rate}%`,
        inr(cgst),
        inr(cgst),
        inr(igst),
      ];
      TCOLS.forEach((c, ci) => {
        txt(doc, vals[ci], c.x + 4, ry, c.w - 8, { size: 6.8, align: c.align });
      });
    });

    // Totals (right)
    const tx = DIVIDER_X + 8;
    const tw = RIGHT - tx - 8;
    let ry = BAND_A_TOP + 8;

    const totalRows: Array<[string, unknown]> = [
      ["Subtotal", invoice.subtotal],
      ["Discount", invoice.totalDiscount],
      ["Taxable Value", invoice.taxableValue],
    ];
    if (isInter) {
      totalRows.push(["IGST", invoice.totalIgst]);
    } else {
      totalRows.push(["CGST", invoice.totalCgst], ["SGST", invoice.totalSgst]);
    }
    totalRows.push(["Round Off", invoice.roundOff]);

    for (const [name, amount] of totalRows) {
      txt(doc, name, tx, ry, 100, { size: 7.8, color: "#475569" });
      txt(doc, money(amount), tx + 100, ry, tw - 100, {
        size: 7.8,
        align: "right",
      });
      ry += 13;
    }

    ry += 3;
    fillRect(doc, DIVIDER_X + 1, ry, RIGHT - DIVIDER_X - 1, 24, NAVY);
    txt(doc, "GRAND TOTAL", tx, ry + 8, 100, { size: 9, bold: true, color: "#FFFFFF" });
    txt(doc, money(invoice.grandTotal), tx + 90, ry + 8, tw - 90, {
      size: 9.5,
      bold: true,
      color: "#FFFFFF",
      align: "right",
    });
    ry += 31;

    txt(doc, "Paid", tx, ry, 100, { size: 7.8, color: "#475569" });
    txt(doc, money(invoice.paidAmount), tx + 100, ry, tw - 100, { size: 7.8, align: "right" });
    ry += 13;
    txt(doc, "Balance Due", tx, ry, 100, { size: 8.5, bold: true });
    txt(doc, money(invoice.balanceAmount), tx + 100, ry, tw - 100, {
      size: 8.5,
      bold: true,
      color: NAVY,
      align: "right",
    });

    ln(doc, LEFT, BAND_B_TOP, RIGHT, BAND_B_TOP);

    /* ---------------- BAND B: BANK | NOTES + TERMS ---------------- */

    const bank = profile?.bankDetails ?? {};
    const bankRows: Array<[string, string]> = (
      [
        ["Bank Name", bank.bankName],
        ["Account Holder", bank.accountHolder],
        ["Account Number", bank.accountNumber],
        ["IFSC Code", bank.ifsc],
        ["Branch", bank.branch],
      ] as Array<[string, unknown]>
    )
      .filter(([, v]) => Boolean(v))
      .map(([k, v]) => [k, String(v)]);

    const showBank = !!profile?.invoiceSettings?.showBankDetails && bankRows.length > 0;

    label(doc, showBank ? "Bank Details" : "Payment Details", 38, BAND_B_TOP + 7);

    const leftRows: Array<[string, string]> = showBank
      ? bankRows
      : [
          ["Payment Status", safe(invoice.paymentStatus)],
          ["Due Date", formatDate(invoice.dueDate)],
        ];

    leftRows.forEach(([k, v], i) => {
      const by = BAND_B_TOP + 21 + i * 11;
      txt(doc, k, 38, by, 80, { size: 7, color: MUTED });
      txt(doc, v, 120, by, 205, { size: 7.3, bold: true });
    });

    const note =
      safe(invoice.notes, "") ||
      "Thank you for your business. We appreciate your trust.";
    const terms = safe(invoice.terms ?? invoice.termsAndConditions, "");

    label(doc, "Notes", tx, BAND_B_TOP + 7);
    txt(doc, note, tx, BAND_B_TOP + 17, tw, { size: 7, color: "#475569", lines: 2 });

    if (terms) {
      label(doc, "Terms & Conditions", tx, BAND_B_TOP + 44);
      txt(doc, terms, tx, BAND_B_TOP + 54, tw, { size: 7, color: "#475569", lines: 2 });
    }

    ln(doc, LEFT, BAND_C_TOP, RIGHT, BAND_C_TOP);

    /* ---------------- BAND C: DECLARATION | SIGNATURE ---------------- */

    label(doc, "Declaration", 38, BAND_C_TOP + 8);
    txt(
      doc,
      "We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.",
      38,
      BAND_C_TOP + 19,
      285,
      { size: 7, color: "#475569", lines: 3 }
    );
    txt(doc, `Payment Status: ${safe(invoice.paymentStatus)}`, 38, BAND_C_TOP + 56, 285, {
      size: 7.5,
      bold: true,
    });

    txt(doc, `For ${supplierName}`, tx, BAND_C_TOP + 8, tw, {
      size: 8,
      bold: true,
      align: "center",
    });
    ln(doc, tx + 25, BAND_C_TOP + 64, RIGHT - 33, BAND_C_TOP + 64);
    txt(doc, "Authorised Signatory", tx, BAND_C_TOP + 69, tw, {
      size: 7.5,
      bold: true,
      color: "#334155",
      align: "center",
    });

    // vertical divider through bands A-C
    ln(doc, DIVIDER_X, BAND_A_TOP, DIVIDER_X, BOTTOM);

    /* ---------------- PAGE FOOTER ---------------- */

    const pages = doc.bufferedPageRange();
    for (let p = pages.start; p < pages.start + pages.count; p++) {
      doc.switchToPage(p);
      txt(
        doc,
        `${invoiceNumber}  |  This is a computer generated invoice.`,
        LEFT,
        814,
        360,
        { size: 6.8, color: MUTED }
      );
      txt(doc, `Page ${p - pages.start + 1} of ${pages.count}`, 430, 814, 135, {
        size: 6.8,
        color: MUTED,
        align: "right",
      });
    }

    doc.end();

    const pdfBuffer = await pdfPromise;

    const filename = invoiceNumber.replace(/[^a-zA-Z0-9-_]/g, "-");

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${filename}.pdf"`,
        "Content-Length": String(pdfBuffer.length),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("INVOICE PDF ERROR:", error);

    return NextResponse.json(
      { success: false, message: "Unable to generate invoice PDF" },
      { status: 500 }
    );
  }
}