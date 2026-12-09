"use client";

import React from "react";
import { CheckCircle2, Circle, FileText, PenTool, ListChecks, AlignLeft } from "lucide-react";
import type { AnswerValue, ExamElement, GradeResult } from "@/types/exam";

interface QuestionNavigatorProps {
  elements: ExamElement[];
  answers: Record<string, AnswerValue>;
  grades?: Record<string, GradeResult>;
  activeElementId: string | null;
  onJumpToElement: (element: ExamElement) => void;
}

export function isElementAnswered(el: ExamElement, ans?: AnswerValue): boolean {
  if (!ans) return false;
  if (el.type === "mcq") return Boolean(ans.selectedOptions && ans.selectedOptions.length > 0);
  if (el.type === "short_text" || el.type === "long_text") return Boolean(ans.text && ans.text.trim().length > 0);
  if (el.type === "drawing") return Boolean(ans.drawingDataUrl && ans.drawingDataUrl.length > 0);
  return false;
}

function TypeIcon({ type }: { type: ExamElement["type"] }) {
  switch (type) {
    case "mcq":
      return <ListChecks className="w-3.5 h-3.5 shrink-0" />;
    case "short_text":
      return <FileText className="w-3.5 h-3.5 shrink-0" />;
    case "long_text":
      return <AlignLeft className="w-3.5 h-3.5 shrink-0" />;
    case "drawing":
      return <PenTool className="w-3.5 h-3.5 shrink-0" />;
  }
}

export function QuestionNavigator({
  elements,
  answers,
  grades,
  activeElementId,
  onJumpToElement,
}: QuestionNavigatorProps) {
  const answeredCount = elements.filter((el) => isElementAnswered(el, answers[el.id])).length;
  const pct = elements.length > 0 ? Math.round((answeredCount / elements.length) * 100) : 0;

  return (
    <aside
      aria-label="Question navigator"
      className="w-72 shrink-0 border-r border-[var(--surface-border)] bg-[var(--surface-panel)] flex flex-col h-full overflow-hidden"
    >
      <div className="p-4 border-b border-[var(--surface-border)]">
        <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[var(--surface-muted)]">
          <span>Questions</span>
          <span>
            {answeredCount} / {elements.length}
          </span>
        </div>
        <div className="mt-2 h-2 w-full rounded-full bg-[var(--surface-bg)] overflow-hidden">
          <div
            className="h-full bg-blue-600 transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {elements.length === 0 ? (
          <div className="p-4 text-center text-xs text-[var(--surface-muted)] leading-relaxed">
            No interactive elements yet. Click <strong>Analyze with Gemma 4</strong> above to
            automatically detect questions and answer boxes, or enable <strong>Edit Boxes</strong> to
            add them manually.
          </div>
        ) : (
          elements.map((el) => {
            const answered = isElementAnswered(el, answers[el.id]);
            const grade = grades?.[el.id];
            const isActive = activeElementId === el.id;

            return (
              <button
                key={el.id}
                type="button"
                onClick={() => onJumpToElement(el)}
                className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors flex items-start gap-2.5 ${
                  isActive
                    ? "bg-blue-600/10 border-blue-500/50 text-[var(--surface-fg)]"
                    : "border-transparent hover:bg-[var(--surface-bg)] text-[var(--surface-fg)]"
                }`}
              >
                <span className="mt-0.5">
                  {answered ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  ) : (
                    <Circle className="w-4 h-4 text-[var(--surface-muted)] shrink-0" />
                  )}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold flex items-center gap-1.5">
                      <TypeIcon type={el.type} />
                      <span>Q{el.questionNumber}</span>
                    </span>
                    <span className="text-[10px] text-[var(--surface-muted)]">
                      p.{el.page}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--surface-muted)] truncate">
                    {el.questionLabel}
                  </p>
                  {grade && (
                    <span
                      className={`mt-1 inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                        grade.status === "correct"
                          ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                          : grade.status === "partial"
                          ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                          : "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {grade.score}/{grade.maxScore} pts • {grade.status}
                    </span>
                  )}
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
