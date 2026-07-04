import { jsPDF } from "jspdf";

const MARGIN = 44;
const PAGE_WIDTH = 595.28; // A4 in points
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const GOLD = [217, 155, 41];
const DARK = [17, 17, 23];
const GRAY = [90, 90, 100];
const TEXT = [30, 30, 36];

function addWrappedText(doc, text, x, y, options = {}) {
  const { maxWidth = CONTENT_WIDTH, lineHeight = 15, fontSize = 10.5 } = options;
  doc.setFontSize(fontSize);
  const lines = doc.splitTextToSize(text, maxWidth);
  doc.text(lines, x, y);
  return y + lines.length * lineHeight;
}

export function generateReportPdf(result) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  let y = 0;

  // Header band
  doc.setFillColor(...DARK);
  doc.rect(0, 0, PAGE_WIDTH, 108, "F");
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(3);
  doc.line(0, 108, PAGE_WIDTH, 108);

  doc.setTextColor(...GOLD);
  doc.setFontSize(10);
  doc.setFont("courier", "bold");
  doc.text("RELU CONSULTANCY  ·  COMPANY RESEARCH REPORT", MARGIN, 44);

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(26);
  doc.text(result.companyName || "Unknown Company", MARGIN, 80);

  y = 140;

  const section = (title) => {
    doc.setTextColor(...GOLD);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text(title.toUpperCase(), MARGIN, y);
    doc.setDrawColor(220, 220, 225);
    doc.setLineWidth(0.75);
    doc.line(MARGIN, y + 6, PAGE_WIDTH - MARGIN, y + 6);
    y += 26;
  };

  const field = (label, value) => {
    doc.setTextColor(...GRAY);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text(label, MARGIN, y);
    doc.setTextColor(...TEXT);
    doc.setFont("helvetica", "normal");
    const lines = doc.splitTextToSize(String(value || "Not publicly listed"), CONTENT_WIDTH - 120);
    doc.text(lines, MARGIN + 110, y);
    y += Math.max(16, lines.length * 14);
  };

  section("Company Information");
  field("Website", result.website);
  field("Phone", result.phone);
  field("Address", result.address);
  y += 8;

  if (result.summary) {
    doc.setTextColor(...TEXT);
    doc.setFont("helvetica", "italic");
    y = addWrappedText(doc, result.summary, MARGIN, y, { fontSize: 10.5, lineHeight: 14 });
    y += 14;
  }

  section("Products & Services");
  doc.setTextColor(...TEXT);
  doc.setFont("helvetica", "normal");
  (result.products || []).forEach((p) => {
    y = addWrappedText(doc, `•  ${p}`, MARGIN, y, { lineHeight: 14 });
  });
  y += 12;

  section("AI-Generated Pain Points");
  (result.painPoints || []).forEach((p) => {
    y = addWrappedText(doc, `•  ${p}`, MARGIN, y, { lineHeight: 14 });
    y += 4;
  });
  y += 8;

  if (y > 680) {
    doc.addPage();
    y = 60;
  }

  section("Competitors");
  (result.competitors || []).forEach((c) => {
    doc.setTextColor(...TEXT);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.text(c.name || "Unknown", MARGIN, y);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...GRAY);
    doc.text(c.website || "", MARGIN + 160, y);
    y += 18;
  });

  return doc;
}

export function pdfToBase64(doc) {
  return doc.output("datauristring").split(",")[1];
}
