"use client";

import React, { useEffect, useRef, useState } from "react";
import { Eraser, Pen, RotateCcw, Trash2 } from "lucide-react";

interface DrawingScratchpadProps {
  value?: string;
  onChange: (dataUrl: string) => void;
  questionNumber: string;
}

const PEN_COLORS = [
  { label: "Blue ink", value: "#1d4ed8" },
  { label: "Black ink", value: "#111827" },
  { label: "Red ink", value: "#dc2626" },
];

export function DrawingScratchpad({
  value,
  onChange,
  questionNumber,
}: DrawingScratchpadProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [penColor, setPenColor] = useState("#1d4ed8");
  const [isEraser, setIsEraser] = useState(false);
  const [lineWidth, setLineWidth] = useState(2.5);
  const historyRef = useRef<string[]>([]);
  const lastLoadedRef = useRef<string | undefined>(undefined);

  // Sync canvas pixel size to container and restore saved drawing
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const rect = container.getBoundingClientRect();
    const w = Math.max(120, Math.floor(rect.width));
    const h = Math.max(80, Math.floor(rect.height));

    if (canvas.width !== w || canvas.height !== h) {
      const prevData = canvas.width > 0 && canvas.height > 0 ? canvas.toDataURL("image/png") : null;
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (ctx && (value || prevData)) {
        const src = value || prevData;
        if (src) {
          const img = new Image();
          img.onload = () => {
            ctx.clearRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
          };
          img.src = src;
        }
      }
    }
  }, [value]);

  useEffect(() => {
    if (value && value !== lastLoadedRef.current) {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (canvas && ctx) {
        const img = new Image();
        img.onload = () => {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        };
        img.src = value;
        lastLoadedRef.current = value;
      }
    }
  }, [value]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    historyRef.current.push(canvas.toDataURL("image/png"));
    if (historyRef.current.length > 20) historyRef.current.shift();

    canvas.setPointerCapture(e.pointerId);
    const pt = getPoint(e);
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = isEraser ? lineWidth * 5 : lineWidth;
    ctx.globalCompositeOperation = isEraser ? "destination-out" : "source-over";
    ctx.strokeStyle = penColor;
    setIsDrawing(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const pt = getPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const finishStroke = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL("image/png");
    lastLoadedRef.current = dataUrl;
    onChange(dataUrl);
  };

  const handleUndo = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const prev = historyRef.current.pop();
    if (!canvas || !ctx) return;
    if (!prev) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      lastLoadedRef.current = "";
      onChange("");
      return;
    }
    const img = new Image();
    img.onload = () => {
      ctx.globalCompositeOperation = "source-over";
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/png");
      lastLoadedRef.current = dataUrl;
      onChange(dataUrl);
    };
    img.src = prev;
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    historyRef.current.push(canvas.toDataURL("image/png"));
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    lastLoadedRef.current = "";
    onChange("");
  };

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full rounded border border-blue-500/40 bg-blue-500/[0.03] group"
    >
      {/* Floating compact scratchpad toolbar */}
      <div className="absolute top-1 right-1 z-10 flex items-center gap-1 rounded-md bg-[var(--surface-panel)]/95 border border-[var(--surface-border)] px-1.5 py-0.5 shadow-sm opacity-85 group-hover:opacity-100 transition-opacity">
        {PEN_COLORS.map((c) => (
          <button
            key={c.value}
            type="button"
            aria-label={c.label}
            title={c.label}
            onClick={() => {
              setIsEraser(false);
              setPenColor(c.value);
            }}
            className={`w-4 h-4 rounded-full border ${
              !isEraser && penColor === c.value
                ? "ring-2 ring-blue-500 ring-offset-1 border-white"
                : "border-black/20"
            }`}
            style={{ backgroundColor: c.value }}
          />
        ))}
        <button
          type="button"
          aria-label="Pen"
          title="Pen"
          onClick={() => setIsEraser(false)}
          className={`p-1 rounded ${!isEraser ? "bg-blue-500/15 text-blue-600 dark:text-blue-400" : "text-[var(--surface-muted)]"}`}
        >
          <Pen className="w-3 h-3" />
        </button>
        <button
          type="button"
          aria-label="Eraser"
          title="Eraser"
          onClick={() => setIsEraser(true)}
          className={`p-1 rounded ${isEraser ? "bg-blue-500/15 text-blue-600 dark:text-blue-400" : "text-[var(--surface-muted)]"}`}
        >
          <Eraser className="w-3 h-3" />
        </button>
        <select
          aria-label="Stroke width"
          value={lineWidth}
          onChange={(e) => setLineWidth(Number(e.target.value))}
          className="text-[10px] bg-transparent text-[var(--surface-fg)] border-none outline-none cursor-pointer"
        >
          <option value={1.5}>Thin</option>
          <option value={2.5}>Med</option>
          <option value={4.5}>Bold</option>
        </select>
        <button
          type="button"
          aria-label="Undo stroke"
          title="Undo"
          onClick={handleUndo}
          className="p-1 rounded text-[var(--surface-muted)] hover:text-[var(--surface-fg)]"
        >
          <RotateCcw className="w-3 h-3" />
        </button>
        <button
          type="button"
          aria-label="Clear drawing"
          title="Clear"
          onClick={handleClear}
          className="p-1 rounded text-[var(--surface-muted)] hover:text-red-500"
        >
          <Trash2 className="w-3 h-3" />
        </button>
      </div>

      <canvas
        ref={canvasRef}
        aria-label={`Drawing scratchpad for Question ${questionNumber}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishStroke}
        onPointerCancel={finishStroke}
        className="w-full h-full touch-none cursor-crosshair block"
      />
    </div>
  );
}
