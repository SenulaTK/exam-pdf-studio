import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { AnswerValue, ExamElement } from "@/types/exam";

function wrapText(
  text: string,
  maxWidth: number,
  font: Awaited<ReturnType<PDFDocument["embedFont"]>>,
  fontSize: number
): string[] {
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push("");
      continue;
    }
    const words = para.split(/\s+/);
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

export async function exportAnsweredPdf(
  originalPdfBytes: ArrayBuffer,
  elements: ExamElement[],
  answers: Record<string, AnswerValue>
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(originalPdfBytes);
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const pages = pdfDoc.getPages();
  const inkColor = rgb(0.09, 0.25, 0.68); // Crisp blue-pen ink

  for (const el of elements) {
    const page = pages[el.page - 1];
    if (!page) continue;

    const { width: pageW, height: pageH } = page.getSize();
    const ans = answers[el.id];
    if (!ans) continue;

    if (el.type === "mcq" && ans.selectedOptions?.length && el.options?.length) {
      for (const optId of ans.selectedOptions) {
        const opt = el.options.find((o) => o.id === optId);
        if (!opt) continue;
        const ox = opt.box.x * pageW;
        const oy = pageH - (opt.box.y + opt.box.height) * pageH;
        const ow = opt.box.width * pageW;
        const oh = opt.box.height * pageH;

        page.drawRectangle({
          x: ox,
          y: oy,
          width: ow,
          height: oh,
          borderColor: inkColor,
          borderWidth: 1.5,
          color: rgb(0.14, 0.39, 0.92),
          opacity: 0.14,
          borderOpacity: 0.85,
        });

        page.drawText("✓", {
          x: ox + 3,
          y: oy + Math.max(2, oh * 0.2),
          size: Math.min(14, Math.max(9, oh * 0.7)),
          font: boldFont,
          color: inkColor,
        });
      }
    } else if ((el.type === "short_text" || el.type === "long_text") && ans.text?.trim()) {
      const bx = el.box.x * pageW;
      const by = pageH - (el.box.y + el.box.height) * pageH;
      const bw = el.box.width * pageW;
      const bh = el.box.height * pageH;

      const padding = 6;
      const fontSize = el.type === "short_text" ? Math.min(12, Math.max(9, bh * 0.55)) : 10.5;
      const lineHeight = fontSize * 1.3;
      const lines = wrapText(ans.text.trim(), Math.max(40, bw - padding * 2), font, fontSize);

      let cursorY = by + bh - padding - fontSize;
      for (const line of lines) {
        if (cursorY < by + 2) break;
        page.drawText(line, {
          x: bx + padding,
          y: cursorY,
          size: fontSize,
          font,
          color: inkColor,
        });
        cursorY -= lineHeight;
      }
    } else if (el.type === "drawing" && ans.drawingDataUrl) {
      try {
        const pngImage = await pdfDoc.embedPng(ans.drawingDataUrl);
        const bx = el.box.x * pageW;
        const by = pageH - (el.box.y + el.box.height) * pageH;
        const bw = el.box.width * pageW;
        const bh = el.box.height * pageH;
        page.drawImage(pngImage, {
          x: bx,
          y: by,
          width: bw,
          height: bh,
        });
      } catch (e) {
        console.warn("Could not embed drawing for", el.id, e);
      }
    }
  }

  return pdfDoc.save();
}
