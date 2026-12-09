import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

/**
 * Generates a clean 2-page sample STEM & Humanities exam PDF in-browser
 * so users can immediately test Gemma 4 Vision detection, answering, grading, and export.
 */
export async function generateSampleExamPdf(): Promise<ArrayBuffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  // Page 1
  const p1 = doc.addPage([612, 792]); // US Letter
  p1.drawText("MIDTERM PRACTICE EXAMINATION — COMPUTER SCIENCE & MATH", {
    x: 54,
    y: 735,
    size: 14,
    font: bold,
    color: rgb(0.1, 0.1, 0.15),
  });
  p1.drawText("Instructions: Answer all questions in the designated spaces below.", {
    x: 54,
    y: 715,
    size: 10,
    font,
    color: rgb(0.35, 0.35, 0.4),
  });
  p1.drawLine({
    start: { x: 54, y: 702 },
    end: { x: 558, y: 702 },
    thickness: 1,
    color: rgb(0.8, 0.82, 0.85),
  });

  // Q1: MCQ
  p1.drawText("1. [2 pts] What is the average-case time complexity of binary search on a sorted array of n items?", {
    x: 54,
    y: 672,
    size: 11,
    font: bold,
  });
  const q1Opts = [
    "(A) O(n)",
    "(B) O(log n)",
    "(C) O(n log n)",
    "(D) O(1)",
  ];
  q1Opts.forEach((opt, i) => {
    p1.drawText(opt, { x: 72, y: 648 - i * 22, size: 10.5, font });
  });

  // Q2: MCQ
  p1.drawText("2. [2 pts] Which HTTP status code indicates that a request succeeded and created a new resource?", {
    x: 54,
    y: 535,
    size: 11,
    font: bold,
  });
  const q2Opts = [
    "(A) 200 OK",
    "(B) 201 Created",
    "(C) 204 No Content",
    "(D) 301 Moved Permanently",
  ];
  q2Opts.forEach((opt, i) => {
    p1.drawText(opt, { x: 72, y: 511 - i * 22, size: 10.5, font });
  });

  // Q3: Fill in the blank
  p1.drawText("3. [2 pts] Solve for x:  3x + 7 = 22.   Write your final value below:", {
    x: 54,
    y: 395,
    size: 11,
    font: bold,
  });
  p1.drawText("x =", { x: 72, y: 365, size: 11, font });
  p1.drawRectangle({
    x: 100,
    y: 353,
    width: 160,
    height: 28,
    borderColor: rgb(0.5, 0.55, 0.6),
    borderWidth: 1,
  });

  // Q4: Short Answer
  p1.drawText("4. [4 pts] Briefly explain the difference between a stack and a queue.", {
    x: 54,
    y: 300,
    size: 11,
    font: bold,
  });
  p1.drawRectangle({
    x: 54,
    y: 170,
    width: 504,
    height: 115,
    borderColor: rgb(0.5, 0.55, 0.6),
    borderWidth: 1,
  });

  // Page 2
  const p2 = doc.addPage([612, 792]);
  p2.drawText("5. [5 pts] Sketch a simple binary search tree containing the values 10, 5, 15, 3, 7.", {
    x: 54,
    y: 725,
    size: 11,
    font: bold,
  });
  p2.drawText("Use the scratchpad box below to draw your tree:", {
    x: 54,
    y: 707,
    size: 10,
    font,
    color: rgb(0.35, 0.35, 0.4),
  });
  p2.drawRectangle({
    x: 54,
    y: 440,
    width: 504,
    height: 250,
    borderColor: rgb(0.5, 0.55, 0.6),
    borderWidth: 1,
  });

  p2.drawText("6. [5 pts] Essay: Why is HTTPS important for modern web applications?", {
    x: 54,
    y: 400,
    size: 11,
    font: bold,
  });
  p2.drawRectangle({
    x: 54,
    y: 140,
    width: 504,
    height: 245,
    borderColor: rgb(0.5, 0.55, 0.6),
    borderWidth: 1,
  });

  const bytes = await doc.save();
  return bytes.buffer as ArrayBuffer;
}
