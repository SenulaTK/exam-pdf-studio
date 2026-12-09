"use client";

import React, { useEffect, useRef, useState } from "react";
import type { PDFPageProxy } from "pdfjs-dist";
import type { AnswerValue, ExamElement, GradeResult } from "@/types/exam";
import { ExamElementOverlay } from "./ExamElementOverlay";

interface PdfPageCanvasProps {
  pageNumber: number;
  pdfPage: PDFPageProxy;
  scale: number;
  elements: ExamElement[];
  answers: Record<string, AnswerValue>;
  grades?: Record<string, GradeResult>;
  editMode: boolean;
  activeElementId: string | null;
  onSelectElement: (id: string) => void;
  onAnswerChange: (elementId: string, val: AnswerValue) => void;
  onElementUpdate: (updated: ExamElement) => void;
  onElementDelete: (elementId: string) => void;
}

export function PdfPageCanvas({
  pageNumber,
  pdfPage,
  scale,
  elements,
  answers,
  grades,
  editMode,
  activeElementId,
  onSelectElement,
  onAnswerChange,
  onElementUpdate,
  onElementDelete,
}: PdfPageCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !pdfPage) return;

    const viewport = pdfPage.getViewport({ scale });
    const dpr = window.devicePixelRatio || 1;

    canvas.width = Math.floor(viewport.width * dpr);
    canvas.height = Math.floor(viewport.height * dpr);
    canvas.style.width = `${Math.floor(viewport.width)}px`;
    canvas.style.height = `${Math.floor(viewport.height)}px`;

    setSize({
      width: Math.floor(viewport.width),
      height: Math.floor(viewport.height),
    });

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const renderTask = pdfPage.render({
      canvasContext: ctx,
      viewport,
      canvas,
    });

    return () => {
      renderTask.cancel();
    };
  }, [pdfPage, scale]);

  return (
    <section
      id={`pdf-page-${pageNumber}`}
      aria-label={`Page ${pageNumber}`}
      className="relative mx-auto bg-white shadow-lg ring-1 ring-black/10 dark:ring-white/10 rounded-sm overflow-hidden"
      style={{
        width: size.width ? `${size.width}px` : "auto",
        height: size.height ? `${size.height}px` : "auto",
      }}
    >
      <canvas ref={canvasRef} className="block" />

      {/* Interactive answer overlays */}
      {size.width > 0 &&
        elements.map((el) => (
          <ExamElementOverlay
            key={el.id}
            element={el}
            answer={answers[el.id]}
            grade={grades?.[el.id]}
            editMode={editMode}
            isActive={activeElementId === el.id}
            containerSize={size}
            onSelect={() => onSelectElement(el.id)}
            onAnswerChange={(val) => onAnswerChange(el.id, val)}
            onElementUpdate={onElementUpdate}
            onElementDelete={() => onElementDelete(el.id)}
          />
        ))}

      <div className="pointer-events-none absolute bottom-2 right-3 px-2 py-0.5 rounded bg-black/50 text-white text-[10px] font-medium">
        Page {pageNumber}
      </div>
    </section>
  );
}
