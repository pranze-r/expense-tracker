// Builds Excel (.xlsx) and PDF reports of a book, entirely on this device —
// so exporting works offline, and nothing is sent to a server. The two
// libraries are loaded only when you actually export, so they don't slow
// down the rest of the app.

import type { LocalTransaction } from "./db";
import { personLabel } from "./profile";
import { compareForLedger } from "./entryOrder";

// ---------- Period ----------

export type PeriodKey = "ALL" | "THIS_MONTH" | "LAST_MONTH" | "LAST_30" | "THIS_YEAR" | "CUSTOM";

// Inclusive local days as "YYYY-MM-DD". null = no limit on that side.
export interface DateRange {
  from: string | null;
  to: string | null;
}

const pad = (n: number) => String(n).padStart(2, "0");
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const round2 = (n: number) => Math.round(n * 100) / 100;

export function rangeFor(
  period: PeriodKey,
  custom: { from: string; to: string } = { from: "", to: "" },
  now = new Date()
): DateRange {
  const y = now.getFullYear();
  const m = now.getMonth();
  switch (period) {
    case "THIS_MONTH":
      return { from: dayKey(new Date(y, m, 1)), to: dayKey(new Date(y, m + 1, 0)) };
    case "LAST_MONTH":
      return { from: dayKey(new Date(y, m - 1, 1)), to: dayKey(new Date(y, m, 0)) };
    case "LAST_30":
      return { from: dayKey(new Date(y, now.getMonth(), now.getDate() - 29)), to: dayKey(now) };
    case "THIS_YEAR":
      return { from: `${y}-01-01`, to: `${y}-12-31` };
    case "CUSTOM":
      return { from: custom.from || null, to: custom.to || null };
    default:
      return { from: null, to: null };
  }
}

function fmtDay(key: string) {
  return new Date(`${key}T12:00:00`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function periodLabel(range: DateRange) {
  if (range.from && range.to) return `${fmtDay(range.from)} – ${fmtDay(range.to)}`;
  if (range.from) return `From ${fmtDay(range.from)}`;
  if (range.to) return `Until ${fmtDay(range.to)}`;
  return "All time";
}

// ---------- Report data ----------

export interface ReportEntry {
  day: string; // YYYY-MM-DD
  note: string;
  category: string;
  cashIn: number; // 0 when the entry is money out
  cashOut: number;
  balance: number; // running balance after this entry
  addedBy: string;
  editedBy: string;
}

export interface CategoryTotal {
  name: string;
  cashIn: number;
  cashOut: number;
  count: number;
}

export interface Report {
  bookName: string;
  period: string;
  range: DateRange;
  generatedAt: Date;
  generatedBy: string | null;
  // Balance carried in from before the period (0 for "All time")
  opening: number;
  hasOpening: boolean;
  entries: ReportEntry[];
  totalIn: number;
  totalOut: number;
  closing: number;
  categories: CategoryTotal[];
}

export function buildReport(input: {
  bookName: string;
  transactions: LocalTransaction[];
  categoryNames: Map<string, string>;
  range: DateRange;
  generatedBy?: string | null;
}): Report {
  const { range } = input;

  // Oldest day first, like a ledger — and within a day, in the order the
  // entries were arranged on the book page (the running balance follows it)
  const all = [...input.transactions].sort(compareForLedger);
  const signed = (t: LocalTransaction) => (t.type === "CREDIT" ? t.amount : -t.amount);

  // Entries before the period roll into an opening balance
  let opening = 0;
  let hasEarlier = false;
  if (range.from) {
    for (const t of all) {
      if (dayKey(new Date(t.date)) < range.from) {
        opening += signed(t);
        hasEarlier = true;
      }
    }
  }
  opening = round2(opening);

  const inRange = all.filter((t) => {
    const day = dayKey(new Date(t.date));
    return (!range.from || day >= range.from) && (!range.to || day <= range.to);
  });

  let running = opening;
  let totalIn = 0;
  let totalOut = 0;
  const byCategory = new Map<string, CategoryTotal>();

  const entries: ReportEntry[] = inRange.map((t) => {
    const isIn = t.type === "CREDIT";
    running = round2(running + signed(t));
    if (isIn) totalIn += t.amount;
    else totalOut += t.amount;

    const category = (t.categoryId && input.categoryNames.get(t.categoryId)) || "Uncategorised";
    const bucket = byCategory.get(category) ?? { name: category, cashIn: 0, cashOut: 0, count: 0 };
    if (isIn) bucket.cashIn += t.amount;
    else bucket.cashOut += t.amount;
    bucket.count += 1;
    byCategory.set(category, bucket);

    return {
      day: dayKey(new Date(t.date)),
      note: t.note ?? "",
      category,
      cashIn: isIn ? t.amount : 0,
      cashOut: isIn ? 0 : t.amount,
      balance: running,
      addedBy: personLabel(t.createdById, t.createdByName, null) ?? "",
      editedBy: personLabel(t.updatedById, t.updatedByName, null) ?? "",
    };
  });

  totalIn = round2(totalIn);
  totalOut = round2(totalOut);

  return {
    bookName: input.bookName,
    period: periodLabel(range),
    range,
    generatedAt: new Date(),
    generatedBy: input.generatedBy ?? null,
    opening,
    hasOpening: hasEarlier,
    entries,
    totalIn,
    totalOut,
    closing: round2(opening + totalIn - totalOut),
    categories: Array.from(byCategory.values())
      .map((c) => ({ ...c, cashIn: round2(c.cashIn), cashOut: round2(c.cashOut) }))
      .sort((a, b) => b.cashIn + b.cashOut - (a.cashIn + a.cashOut)),
  };
}

// ---------- Shared helpers ----------

const money = (n: number) =>
  n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function generatedLine(r: Report) {
  const when = r.generatedAt.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  return `Generated ${when}${r.generatedBy ? ` by @${r.generatedBy}` : ""}`;
}

// Calendar day -> a UTC midnight Date, so Excel shows the right day in any timezone
const excelDate = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};

export function reportFileName(r: Report, ext: "xlsx" | "pdf") {
  const slug =
    r.bookName
      .replace(/[^A-Za-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase() || "book";
  const range =
    !r.range.from && !r.range.to ? "all-time" : `${r.range.from ?? "start"}_to_${r.range.to ?? "today"}`;
  return `${slug}-${range}.${ext}`;
}

// Theme colours from the app (without the #)
const GREEN = "1F6F54";
const GREEN_LIGHT = "E8F0EA";
const RUST = "B4532A";
const INK = "1B211D";
const MUTED = "6B7568";

// ---------- Excel ----------

export async function buildExcel(r: Report): Promise<Blob> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Expense Tracker";
  wb.created = new Date();

  const numFmt = "#,##0.00";
  const balFmt = "#,##0.00;[Red]-#,##0.00";
  const headFont = { bold: true, color: { argb: "FFFFFFFF" } };
  const headFill = { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: `FF${GREEN}` } };
  const lightFill = { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: `FF${GREEN_LIGHT}` } };
  const thin = { style: "thin" as const, color: { argb: "FFD6DBD0" } };

  // ----- Summary sheet -----
  const sum = wb.addWorksheet("Summary", { views: [{ showGridLines: false }] });
  sum.columns = [{ width: 30 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 12 }];

  sum.mergeCells("A1:E1");
  sum.getCell("A1").value = r.bookName;
  sum.getCell("A1").font = { bold: true, size: 18, color: { argb: `FF${INK}` } };
  sum.mergeCells("A2:E2");
  sum.getCell("A2").value = r.period;
  sum.getCell("A2").font = { size: 12, color: { argb: `FF${GREEN}` }, bold: true };
  sum.mergeCells("A3:E3");
  sum.getCell("A3").value = generatedLine(r);
  sum.getCell("A3").font = { size: 10, color: { argb: `FF${MUTED}` } };

  let row = 5;
  const figures: Array<[string, number | string, string?]> = [];
  if (r.hasOpening) figures.push(["Opening balance", r.opening]);
  figures.push(["Total cash in", r.totalIn, GREEN]);
  figures.push(["Total cash out", r.totalOut, RUST]);
  figures.push(["Closing balance", r.closing]);
  figures.push(["Number of entries", r.entries.length]);

  sum.getCell(`A${row}`).value = "Summary";
  sum.getCell(`A${row}`).font = headFont;
  sum.getCell(`A${row}`).fill = headFill;
  sum.getCell(`B${row}`).fill = headFill;
  row++;
  for (const [label, value, color] of figures) {
    sum.getCell(`A${row}`).value = label;
    const c = sum.getCell(`B${row}`);
    c.value = value;
    if (typeof value === "number" && label !== "Number of entries") c.numFmt = balFmt;
    c.alignment = { horizontal: "right" };
    c.font = { bold: label === "Closing balance", color: { argb: `FF${color ?? INK}` } };
    sum.getCell(`A${row}`).font = { bold: label === "Closing balance" };
    sum.getCell(`A${row}`).border = { bottom: thin };
    c.border = { bottom: thin };
    row++;
  }

  if (r.categories.length > 0) {
    row += 1;
    const headRow = sum.getRow(row);
    headRow.values = ["By category", "Cash in", "Cash out", "Net", "Entries"];
    headRow.eachCell((cell, col) => {
      cell.font = headFont;
      cell.fill = headFill;
      if (col > 1) cell.alignment = { horizontal: "right" };
    });
    row++;
    for (const c of r.categories) {
      const rr = sum.getRow(row);
      rr.values = [c.name, c.cashIn || null, c.cashOut || null, round2(c.cashIn - c.cashOut), c.count];
      rr.getCell(2).numFmt = numFmt;
      rr.getCell(2).font = { color: { argb: `FF${GREEN}` } };
      rr.getCell(3).numFmt = numFmt;
      rr.getCell(3).font = { color: { argb: `FF${RUST}` } };
      rr.getCell(4).numFmt = balFmt;
      rr.eachCell((cell) => (cell.border = { bottom: thin }));
      row++;
    }
  }

  // ----- Entries sheet -----
  const ws = wb.addWorksheet("Entries", { views: [{ state: "frozen", ySplit: 5, showGridLines: false }] });
  ws.columns = [
    { width: 13 }, // Date
    { width: 36 }, // Description
    { width: 18 }, // Category
    { width: 14 }, // Cash in
    { width: 14 }, // Cash out
    { width: 15 }, // Balance
    { width: 16 }, // Added by
    { width: 16 }, // Edited by
  ];

  ws.mergeCells("A1:H1");
  ws.getCell("A1").value = r.bookName;
  ws.getCell("A1").font = { bold: true, size: 16, color: { argb: `FF${INK}` } };
  ws.mergeCells("A2:H2");
  ws.getCell("A2").value = r.period;
  ws.getCell("A2").font = { bold: true, color: { argb: `FF${GREEN}` } };
  ws.mergeCells("A3:H3");
  ws.getCell("A3").value = generatedLine(r);
  ws.getCell("A3").font = { size: 10, color: { argb: `FF${MUTED}` } };

  const header = ws.getRow(5);
  header.values = ["Date", "Description", "Category", "Cash in", "Cash out", "Balance", "Added by", "Edited by"];
  header.height = 20;
  header.eachCell((cell, col) => {
    cell.font = headFont;
    cell.fill = headFill;
    cell.alignment = { vertical: "middle", horizontal: col >= 4 && col <= 6 ? "right" : "left" };
  });

  let rowNum = 6;
  const firstDataRow = rowNum;
  if (r.hasOpening) {
    const o = ws.getRow(rowNum);
    o.getCell(2).value = "Opening balance";
    o.getCell(6).value = r.opening;
    o.getCell(6).numFmt = balFmt;
    o.font = { italic: true, color: { argb: `FF${MUTED}` } };
    o.eachCell({ includeEmpty: true }, (cell) => (cell.border = { bottom: thin }));
    rowNum++;
  }
  for (const e of r.entries) {
    const rr = ws.getRow(rowNum);
    rr.getCell(1).value = excelDate(e.day);
    rr.getCell(1).numFmt = "dd-mmm-yyyy";
    rr.getCell(1).alignment = { horizontal: "left", vertical: "top" };
    rr.getCell(2).value = e.note || "Untitled";
    rr.getCell(2).alignment = { wrapText: true, vertical: "top" };
    rr.getCell(3).value = e.category;
    rr.getCell(3).alignment = { vertical: "top" };
    if (e.cashIn) {
      rr.getCell(4).value = e.cashIn;
      rr.getCell(4).numFmt = numFmt;
      rr.getCell(4).font = { color: { argb: `FF${GREEN}` } };
    }
    if (e.cashOut) {
      rr.getCell(5).value = e.cashOut;
      rr.getCell(5).numFmt = numFmt;
      rr.getCell(5).font = { color: { argb: `FF${RUST}` } };
    }
    rr.getCell(6).value = e.balance;
    rr.getCell(6).numFmt = balFmt;
    rr.getCell(7).value = e.addedBy;
    rr.getCell(8).value = e.editedBy;
    rr.getCell(7).alignment = { vertical: "top", indent: 1 };
    rr.getCell(8).alignment = { vertical: "top", indent: 1 };
    for (let c = 4; c <= 6; c++) rr.getCell(c).alignment = { vertical: "top", horizontal: "right" };
    rr.eachCell({ includeEmpty: true }, (cell) => (cell.border = { bottom: thin }));
    rowNum++;
  }
  const lastDataRow = rowNum - 1;

  // Totals row (live formulas, so editing a cell in Excel keeps it correct)
  const total = ws.getRow(rowNum);
  total.getCell(2).value = "Total";
  if (r.entries.length > 0) {
    total.getCell(4).value = { formula: `SUM(D${firstDataRow}:D${lastDataRow})`, result: r.totalIn };
    total.getCell(5).value = { formula: `SUM(E${firstDataRow}:E${lastDataRow})`, result: r.totalOut };
  } else {
    total.getCell(4).value = 0;
    total.getCell(5).value = 0;
  }
  total.getCell(6).value = r.closing;
  for (let c = 1; c <= 8; c++) {
    const cell = total.getCell(c);
    cell.font = { bold: true };
    cell.fill = lightFill;
    cell.border = { top: { style: "thin", color: { argb: `FF${GREEN}` } } };
    if (c >= 4 && c <= 6) {
      cell.numFmt = c === 6 ? balFmt : numFmt;
      cell.alignment = { horizontal: "right" };
    }
  }

  if (r.entries.length > 0) ws.autoFilter = { from: "A5", to: `H${lastDataRow}` };

  // Page setup for printing from Excel
  for (const sheet of [sum, ws]) {
    sheet.pageSetup = { orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  }
  ws.pageSetup.printTitlesRow = "5:5";

  const buffer = await wb.xlsx.writeBuffer();
  return new Blob([buffer as ArrayBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

// ---------- PDF ----------

// The PDF's built-in fonts only cover Latin text (and have no ₹), so amounts
// use "Rs.". Text in other scripts (Marathi/Hindi/Devanagari, etc.) can't be
// written with those fonts — and jsPDF can't shape Devanagari conjuncts even
// with a custom font — so such text is drawn by the browser onto a canvas
// (which shapes it correctly) and placed in the PDF as a sharp image.
const LATIN_OK = /^[\n\u0020-\u007E\u00A0-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20B9]*$/;
const needsImage = (s: string) => !LATIN_OK.test(s);

const pdfSafe = (s: string) =>
  s
    .replace(/₹/g, "Rs.")
    // anything still unsupported (only used for short, rarely non-Latin text)
    .replace(/[^\n\u0020-\u007E\u00A0-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026]/gu, "?");

interface TextImage {
  url: string;
  w: number; // mm
  h: number; // mm
}

const PX_PER_MM = 12; // ~300 dpi
const PT_TO_MM = 0.3528;

async function fontStack(weight: "400" | "700", sizePx: number) {
  const css = getComputedStyle(document.body).getPropertyValue("--font-deva").trim();
  const family = [css, '"Noto Sans Devanagari"', '"Nirmala UI"', "Mangal", '"Kohinoor Devanagari"', "sans-serif"]
    .filter(Boolean)
    .join(", ");
  try {
    // make sure the web font is actually loaded before measuring/drawing
    await document.fonts.load(`${weight} ${sizePx}px ${family}`, "अआक्षज्ञ");
  } catch {
    /* fall back to whatever the device has */
  }
  return family;
}

// Draws (and word-wraps) text onto a transparent canvas, `widthMm` wide.
async function rasterText(
  text: string,
  widthMm: number,
  fontPt: number,
  opts: { bold?: boolean; color: string; align?: "left" | "right" } = { color: INK }
): Promise<TextImage> {
  const weight = opts.bold ? "700" : "400";
  const sizePx = fontPt * PT_TO_MM * PX_PER_MM;
  const lineH = sizePx * 1.5; // Devanagari needs generous line height for matras
  const family = await fontStack(weight, sizePx);
  const font = `${weight} ${sizePx}px ${family}`;
  const maxW = Math.max(1, widthMm * PX_PER_MM);

  const measure = document.createElement("canvas").getContext("2d")!;
  measure.font = font;

  const lines: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/(\s+)/)) {
      if (!word) continue;
      if (measure.measureText(line + word).width <= maxW) {
        line += word;
        continue;
      }
      if (line.trim()) lines.push(line.trimEnd());
      line = "";
      // a single word wider than the column: break it by character
      if (measure.measureText(word).width > maxW) {
        for (const ch of Array.from(word)) {
          if (measure.measureText(line + ch).width > maxW && line) {
            lines.push(line);
            line = "";
          }
          line += ch;
        }
      } else {
        line = word.trimStart();
      }
    }
    lines.push(line.trimEnd());
  }

  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(maxW);
  canvas.height = Math.ceil(lineH * lines.length);
  const ctx = canvas.getContext("2d")!;
  ctx.font = font;
  ctx.fillStyle = `#${opts.color}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = opts.align === "right" ? "right" : "left";
  lines.forEach((ln, i) => {
    ctx.fillText(ln, opts.align === "right" ? canvas.width : 0, lineH * i + lineH / 2);
  });

  return { url: canvas.toDataURL("image/png"), w: canvas.width / PX_PER_MM, h: canvas.height / PX_PER_MM };
}

export async function buildPdf(r: Report): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;

  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const M = 14;
  const rgb = (hex: string): [number, number, number] => [
    parseInt(hex.slice(0, 2), 16),
    parseInt(hex.slice(2, 4), 16),
    parseInt(hex.slice(4, 6), 16),
  ];

  // A table cell: plain text when Latin, otherwise a rendered image of the text
  type PdfCell = string | { content: string; styles: { minCellHeight: number }; img: TextImage };
  const makeCell = async (text: string, colW: number, pad: number, color: string): Promise<PdfCell> => {
    if (!needsImage(text)) return pdfSafe(text);
    const img = await rasterText(text, colW - pad * 2, 8, { color });
    return { content: "", styles: { minCellHeight: img.h + pad * 2 }, img };
  };
  // Draws the image of an image-cell once autoTable has laid it out
  const drawImageCell = (data: { cell: { raw: unknown; x: number; y: number; padding: (k: "left" | "top") => number } }) => {
    const img = (data.cell.raw as { img?: TextImage } | null)?.img;
    if (img) doc.addImage(img.url, "PNG", data.cell.x + data.cell.padding("left"), data.cell.y + data.cell.padding("top"), img.w, img.h);
  };

  // Title block
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(...rgb(INK));
  let y: number;
  if (needsImage(r.bookName)) {
    const img = await rasterText(r.bookName, pageW - M * 2, 18, { bold: true, color: INK });
    doc.addImage(img.url, "PNG", M, 11, img.w, img.h);
    y = 11 + img.h - 2;
  } else {
    const titleLines = doc.splitTextToSize(pdfSafe(r.bookName), pageW - M * 2) as string[];
    doc.text(titleLines, M, 18);
    y = 18 + (titleLines.length - 1) * 7;
  }

  doc.setFontSize(11);
  doc.setTextColor(...rgb(GREEN));
  doc.text(pdfSafe(r.period), M, y + 7);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...rgb(MUTED));
  doc.text(pdfSafe(generatedLine(r)), M, y + 12.5);
  y += 18;

  // Key figures
  const labels = [...(r.hasOpening ? ["Opening balance"] : []), "Cash in", "Cash out", "Closing balance"];
  const values = [
    ...(r.hasOpening ? [`Rs. ${money(r.opening)}`] : []),
    `Rs. ${money(r.totalIn)}`,
    `Rs. ${money(r.totalOut)}`,
    `Rs. ${money(r.closing)}`,
  ];
  const colorAt = (i: number): [number, number, number] => {
    const label = labels[i];
    if (label === "Cash in") return rgb(GREEN);
    if (label === "Cash out") return rgb(RUST);
    if (label === "Closing balance" && r.closing < 0) return rgb(RUST);
    return rgb(INK);
  };
  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M },
    head: [labels],
    body: [values],
    theme: "plain",
    styles: { halign: "center", fontSize: 8, cellPadding: 2.5, lineColor: rgb("D6DBD0"), lineWidth: 0.2 },
    headStyles: { textColor: rgb(MUTED), fontStyle: "normal", fillColor: rgb(GREEN_LIGHT) },
    bodyStyles: { fontStyle: "bold", fontSize: 11, cellPadding: 4 },
    didParseCell: (data) => {
      if (data.section === "body") data.cell.styles.textColor = colorAt(data.column.index);
    },
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;

  // By category
  if (r.categories.length > 0) {
    autoTable(doc, {
      startY: y,
      margin: { left: M, right: M },
      head: [["By category", "Cash in", "Cash out", "Entries"]],
      body: await Promise.all(
        r.categories.map(async (c) => [
          await makeCell(c.name, pageW - M * 2 - 78, 2, INK),
          c.cashIn ? money(c.cashIn) : "",
          c.cashOut ? money(c.cashOut) : "",
          String(c.count),
        ])
      ),
      theme: "striped",
      styles: { fontSize: 8.5, cellPadding: 2 },
      headStyles: { fillColor: rgb(GREEN), textColor: 255 },
      alternateRowStyles: { fillColor: rgb("F6F8F4") },
      columnStyles: {
        0: { cellWidth: pageW - M * 2 - 78 },
        1: { halign: "right", textColor: rgb(GREEN), cellWidth: 30 },
        2: { halign: "right", textColor: rgb(RUST), cellWidth: 30 },
        3: { halign: "right", cellWidth: 18 },
      },
      didParseCell: (data) => {
        if (data.section === "head" && data.column.index > 0) data.cell.styles.halign = "right";
      },
      didDrawCell: (data) => {
        if (data.section === "body" && data.column.index === 0) drawImageCell(data);
      },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  }

  // Entries
  const body: PdfCell[][] = [];
  const descW = pageW - M * 2 - 139; // the other columns are fixed (22+26+21+21+23+26)
  if (r.hasOpening) body.push(["", "Opening balance", "", "", "", money(r.opening), ""]);
  for (const e of r.entries) {
    const by = e.addedBy
      ? e.editedBy
        ? `${e.addedBy}\n(edited: ${e.editedBy})`
        : e.addedBy
      : e.editedBy
        ? `(edited: ${e.editedBy})`
        : "";
    body.push([
      new Date(`${e.day}T12:00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }),
      await makeCell(e.note || "Untitled", descW, 1.8, INK),
      await makeCell(e.category, 26, 1.8, INK),
      e.cashIn ? money(e.cashIn) : "",
      e.cashOut ? money(e.cashOut) : "",
      money(e.balance),
      pdfSafe(by),
    ]);
  }

  if (r.entries.length === 0) {
    doc.setFontSize(10);
    doc.setTextColor(...rgb(MUTED));
    doc.text("No entries in this period.", M, y + 4);
  } else {
    autoTable(doc, {
      startY: y,
      margin: { left: M, right: M, bottom: 16 },
      head: [["Date", "Description", "Category", "Cash in", "Cash out", "Balance", "Added by"]],
      body,
      foot: [["", "Total", "", money(r.totalIn), money(r.totalOut), money(r.closing), ""]],
      showFoot: "lastPage",
      theme: "striped",
      styles: { fontSize: 8, cellPadding: 1.8, valign: "top", overflow: "linebreak" },
      headStyles: { fillColor: rgb(GREEN), textColor: 255 },
      footStyles: { fillColor: rgb(GREEN_LIGHT), textColor: rgb(INK), fontStyle: "bold" },
      alternateRowStyles: { fillColor: rgb("F6F8F4") },
      columnStyles: {
        0: { cellWidth: 22 },
        1: { cellWidth: descW },
        2: { cellWidth: 26 },
        3: { halign: "right", cellWidth: 21, textColor: rgb(GREEN) },
        4: { halign: "right", cellWidth: 21, textColor: rgb(RUST) },
        5: { halign: "right", cellWidth: 23 },
        6: { cellWidth: 26 },
      },
      didParseCell: (data) => {
        if ((data.section === "head" || data.section === "foot") && data.column.index >= 3 && data.column.index <= 5) {
          data.cell.styles.halign = "right";
        }
        if (data.section === "foot") {
          if (data.column.index === 3) data.cell.styles.textColor = rgb(GREEN);
          if (data.column.index === 4) data.cell.styles.textColor = rgb(RUST);
        }
        // Opening balance row reads as a note, not an entry
        if (data.section === "body" && r.hasOpening && data.row.index === 0) {
          data.cell.styles.fontStyle = "italic";
          data.cell.styles.textColor = rgb(MUTED);
        }
      },
      didDrawCell: (data) => {
        if (data.section === "body" && (data.column.index === 1 || data.column.index === 2)) drawImageCell(data);
      },
    });
  }

  // Page numbers
  const pages = doc.getNumberOfPages();
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...rgb(MUTED));
  const footerImg = needsImage(r.bookName) ? await rasterText(r.bookName.slice(0, 60), 110, 8, { color: MUTED }) : null;
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    if (footerImg) doc.addImage(footerImg.url, "PNG", M, pageH - 8 - footerImg.h / 2 - 1, footerImg.w, footerImg.h);
    else doc.text(pdfSafe(r.bookName).slice(0, 60), M, pageH - 8);
    doc.text(`Page ${i} of ${pages}`, pageW - M, pageH - 8, { align: "right" });
  }

  return new Blob([doc.output("arraybuffer")], { type: "application/pdf" });
}

// ---------- Saving ----------

// On phones, opens the share sheet (save to Files, send on WhatsApp…) when
// available; otherwise — and on computers — downloads the file.
export async function saveFile(blob: Blob, filename: string) {
  const coarse = typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
  if (coarse && typeof File !== "undefined" && typeof navigator.canShare === "function") {
    const file = new File([blob], filename, { type: blob.type });
    if (navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: filename });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return; // closed the share sheet
        // anything else: fall through to a normal download
      }
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
