"use client";

import React, { useRef } from "react";
import { Check, GripVertical, Plus, Trash2 } from "lucide-react";
import type {
  AnswerValue,
  ElementType,
  ExamElement,
  GradeResult,
  NormalizedBox,
} from "@/types/exam";
import { DrawingScratchpad } from "./DrawingScratchpad";

interface ExamElementOverlayProps {
  element: ExamElement;
  answer?: AnswerValue;
  grade?: GradeResult;
  editMode: boolean;
  isActive: boolean;
  containerSize: { width: number; height: number };
  onSelect: () => void;
  onAnswerChange: (value: AnswerValue) => void;
  onElementUpdate: (updated: ExamElement) => void;
  onElementDelete: () => void;
}

function clampBox(b: NormalizedBox): NormalizedBox {
  const x = Math.max(0, Math.min(0.96, b.x));
  const y = Math.max(0, Math.min(0.96, b.y));
  const width = Math.max(0.04, Math.min(1 - x, b.width));
  const height = Math.max(0.025, Math.min(1 - y, b.height));
  return { x, y, width, height };
}

export function ExamElementOverlay({
  element,
  answer,
  grade,
  editMode,
  isActive,
  containerSize,
  onSelect,
  onAnswerChange,
  onElementUpdate,
  onElementDelete,
}: ExamElementOverlayProps) {
  const dragState = useRef<{
    mode: "move" | "resize";
    startX: number;
    startY: number;
    initialBox: NormalizedBox;
  } | null>(null);

  const startPointerAction = (
    e: React.PointerEvent,
    mode: "move" | "resize"
  ) => {
    e.stopPropagation();
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragState.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      initialBox: { ...element.box },
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragState.current || containerSize.width <= 0 || containerSize.height <= 0) {
      return;
    }
    const dx = (e.clientX - dragState.current.startX) / containerSize.width;
    const dy = (e.clientY - dragState.current.startY) / containerSize.height;
    const init = dragState.current.initialBox;

    if (dragState.current.mode === "move") {
      onElementUpdate({
        ...element,
        box: clampBox({
          ...init,
          x: init.x + dx,
          y: init.y + dy,
        }),
      });
    } else {
      onElementUpdate({
        ...element,
        box: clampBox({
          ...init,
          width: init.width + dx,
          height: init.height + dy,
        }),
      });
    }
  };

  const endPointerAction = () => {
    dragState.current = null;
  };

  const toggleMcqOption = (optId: string) => {
    const current = answer?.selectedOptions || [];
    let next: string[];
    if (element.multiSelect) {
      next = current.includes(optId)
        ? current.filter((id) => id !== optId)
        : [...current, optId];
    } else {
      next = current.includes(optId) ? [] : [optId];
    }
    onAnswerChange({
      ...answer,
      selectedOptions: next,
      updatedAt: Date.now(),
    });
  };

  const addMcqOption = () => {
    const existing = element.options || [];
    const nextLetter = String.fromCharCode(65 + existing.length);
    const newOpt = {
      id: `${element.id}-opt-${Date.now()}`,
      label: nextLetter,
      box: {
        x: element.box.x,
        y: Math.min(0.95, element.box.y + existing.length * 0.032),
        width: Math.min(0.18, element.box.width),
        height: 0.028,
      },
    };
    onElementUpdate({
      ...element,
      options: [...existing, newOpt],
    });
  };

  const gradeBadgeColor =
    grade?.status === "correct"
      ? "bg-emerald-600 text-white"
      : grade?.status === "partial"
      ? "bg-amber-500 text-white"
      : grade?.status === "incorrect"
      ? "bg-rose-600 text-white"
      : "bg-slate-600 text-white";

  // In Answer Mode for MCQ with option sub-boxes, render each option directly at its exact PDF coordinates!
  if (!editMode && element.type === "mcq" && element.options && element.options.length > 0) {
    const selected = answer?.selectedOptions || [];
    return (
      <>
        {element.options.map((opt, idx) => {
          const isChecked = selected.includes(opt.id);
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                onSelect();
                toggleMcqOption(opt.id);
              }}
              aria-pressed={isChecked}
              aria-label={`Question ${element.questionNumber} option ${opt.label}`}
              style={{
                left: `${opt.box.x * 100}%`,
                top: `${opt.box.y * 100}%`,
                width: `${opt.box.width * 100}%`,
                height: `${opt.box.height * 100}%`,
              }}
              className={`absolute z-10 flex items-center rounded transition-all cursor-pointer ${
                isChecked
                  ? "bg-blue-600/20 ring-2 ring-blue-600 shadow-sm"
                  : "bg-blue-500/[0.04] hover:bg-blue-500/15 ring-1 ring-blue-500/25"
              }`}
            >
              <span
                className={`ml-0.5 inline-flex items-center justify-center w-4 h-4 rounded-full text-[10px] font-bold shrink-0 ${
                  isChecked
                    ? "bg-blue-600 text-white"
                    : "bg-white/85 text-blue-700 border border-blue-400"
                }`}
              >
                {isChecked ? <Check className="w-3 h-3" /> : opt.label.slice(0, 1)}
              </span>
              {idx === 0 && grade && (
                <span
                  title={grade.feedback}
                  className={`ml-auto mr-1 px-1.5 py-0.5 rounded text-[10px] font-semibold shadow ${gradeBadgeColor}`}
                >
                  {grade.score}/{grade.maxScore}
                </span>
              )}
            </button>
          );
        })}
      </>
    );
  }

  return (
    <div
      id={`exam-el-${element.id}`}
      onClick={onSelect}
      style={{
        left: `${element.box.x * 100}%`,
        top: `${element.box.y * 100}%`,
        width: `${element.box.width * 100}%`,
        height: `${element.box.height * 100}%`,
      }}
      className={`absolute z-10 transition-shadow ${
        editMode
          ? "border-2 border-dashed border-amber-500 bg-amber-500/10 rounded"
          : isActive
          ? "ring-2 ring-blue-500 rounded"
          : ""
      }`}
    >
      {/* Grade badge in Answer Mode */}
      {!editMode && grade && (
        <div
          title={grade.feedback}
          className={`absolute -top-5 right-0 z-20 px-1.5 py-0.5 rounded text-[10px] font-semibold shadow ${gradeBadgeColor}`}
        >
          Q{element.questionNumber}: {grade.score}/{grade.maxScore}
        </div>
      )}

      {/* Edit Mode Chrome */}
      {editMode && (
        <div className="absolute -top-7 left-0 right-0 flex items-center gap-1 bg-slate-900 text-white text-[11px] px-1.5 py-0.5 rounded shadow-md z-30 w-max max-w-[320px]">
          <button
            type="button"
            aria-label="Drag to move box"
            onPointerDown={(e) => startPointerAction(e, "move")}
            onPointerMove={handlePointerMove}
            onPointerUp={endPointerAction}
            className="cursor-grab active:cursor-grabbing p-0.5 text-amber-300"
          >
            <GripVertical className="w-3.5 h-3.5" />
          </button>
          <input
            type="text"
            aria-label="Question number"
            value={element.questionNumber}
            onChange={(e) =>
              onElementUpdate({ ...element, questionNumber: e.target.value })
            }
            className="w-8 bg-slate-800 border border-slate-700 rounded px-1 text-center text-[11px]"
          />
          <select
            aria-label="Element type"
            value={element.type}
            onChange={(e) =>
              onElementUpdate({
                ...element,
                type: e.target.value as ElementType,
              })
            }
            className="bg-slate-800 border border-slate-700 rounded px-1 text-[11px]"
          >
            <option value="mcq">MCQ</option>
            <option value="short_text">Short Text</option>
            <option value="long_text">Long Text</option>
            <option value="drawing">Drawing</option>
          </select>
          {element.type === "mcq" && (
            <button
              type="button"
              onClick={addMcqOption}
              title="Add MCQ option"
              className="p-0.5 hover:text-blue-300"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            aria-label="Delete element"
            onClick={(e) => {
              e.stopPropagation();
              onElementDelete();
            }}
            className="p-0.5 text-rose-400 hover:text-rose-300 ml-1"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Resize handle in Edit Mode */}
      {editMode && (
        <div
          role="slider"
          aria-label="Resize answer box"
          aria-valuenow={Math.round(element.box.width * 100)}
          tabIndex={0}
          onPointerDown={(e) => startPointerAction(e, "resize")}
          onPointerMove={handlePointerMove}
          onPointerUp={endPointerAction}
          className="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 bg-amber-500 border-2 border-white rounded-sm cursor-nwse-resize z-30 shadow"
        />
      )}

      {/* Interactive Answer Controls (disabled in Edit Mode so dragging is smooth) */}
      {!editMode && element.type === "short_text" && (
        <input
          type="text"
          aria-label={`Answer for Question ${element.questionNumber}: ${element.questionLabel}`}
          value={answer?.text || ""}
          placeholder={`Q${element.questionNumber} answer...`}
          onChange={(e) =>
            onAnswerChange({
              ...answer,
              text: e.target.value,
              updatedAt: Date.now(),
            })
          }
          className="w-full h-full px-2 text-sm font-medium text-blue-800 bg-blue-50/75 hover:bg-blue-50/90 focus:bg-white/95 border border-blue-400/50 rounded shadow-xs outline-none placeholder:text-blue-400/70"
        />
      )}

      {!editMode && element.type === "long_text" && (
        <textarea
          aria-label={`Answer for Question ${element.questionNumber}: ${element.questionLabel}`}
          value={answer?.text || ""}
          placeholder={`Write your response for Q${element.questionNumber}...`}
          onChange={(e) =>
            onAnswerChange({
              ...answer,
              text: e.target.value,
              updatedAt: Date.now(),
            })
          }
          className="w-full h-full p-2 text-sm leading-relaxed text-blue-900 bg-blue-50/70 hover:bg-blue-50/90 focus:bg-white/95 border border-blue-400/50 rounded shadow-xs outline-none resize-none placeholder:text-blue-400/70"
        />
      )}

      {!editMode && element.type === "drawing" && (
        <DrawingScratchpad
          value={answer?.drawingDataUrl}
          questionNumber={element.questionNumber}
          onChange={(dataUrl) =>
            onAnswerChange({
              ...answer,
              drawingDataUrl: dataUrl,
              updatedAt: Date.now(),
            })
          }
        />
      )}

      {!editMode && element.type === "mcq" && (!element.options || element.options.length === 0) && (
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-white/85 rounded border border-blue-400/50">
          {["A", "B", "C", "D"].map((letter) => {
            const isChecked = (answer?.selectedOptions || []).includes(letter);
            return (
              <button
                key={letter}
                type="button"
                aria-pressed={isChecked}
                onClick={() => toggleMcqOption(letter)}
                className={`px-2 py-0.5 text-xs font-semibold rounded border ${
                  isChecked
                    ? "bg-blue-600 text-white border-blue-600"
                    : "bg-white text-slate-700 border-slate-300 hover:border-blue-400"
                }`}
              >
                {letter}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
