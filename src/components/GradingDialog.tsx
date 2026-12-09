"use client";

import React, { useEffect, useId, useRef } from "react";
import { Award, CheckCircle2, AlertCircle, XCircle, X } from "lucide-react";
import type { ExamGradingReport } from "@/types/exam";

interface GradingDialogProps {
  open: boolean;
  report: ExamGradingReport | null;
  onClose: () => void;
}

export function GradingDialog({ open, report, onClose }: GradingDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  if (!report) return null;

  const pct =
    report.totalMaxScore > 0
      ? Math.round((report.totalScore / report.totalMaxScore) * 100)
      : 0;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      {...({ closedby: "any" } as Record<string, string>)}
      className="m-auto w-full max-w-2xl rounded-xl border border-[var(--surface-border)] bg-[var(--surface-panel)] text-[var(--surface-fg)] p-0 shadow-2xl"
    >
      <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--surface-border)]">
        <h1 id={titleId} className="text-base font-semibold flex items-center gap-2">
          <Award className="w-5 h-5 text-blue-500" />
          Gemma 4 Exam Feedback &amp; Score
        </h1>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close grading report"
          className="p-1.5 rounded-lg text-[var(--surface-muted)] hover:bg-[var(--surface-bg)]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-5 max-h-[75vh] overflow-y-auto space-y-5">
        <div className="flex items-center justify-between p-4 rounded-xl bg-blue-600/10 border border-blue-500/25">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
              Total Score
            </p>
            <p className="text-3xl font-bold mt-0.5">
              {report.totalScore} / {report.totalMaxScore}{" "}
              <span className="text-lg font-medium text-[var(--surface-muted)]">
                ({pct}%)
              </span>
            </p>
          </div>
          <p className="text-sm max-w-sm text-right text-[var(--surface-fg)]">
            {report.overallFeedback}
          </p>
        </div>

        <div className="space-y-2.5">
          {report.results.map((r) => (
            <div
              key={r.elementId}
              className="p-3.5 rounded-lg border border-[var(--surface-border)] bg-[var(--surface-bg)]/60 flex items-start gap-3"
            >
              <span className="mt-0.5 shrink-0">
                {r.status === "correct" ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                ) : r.status === "partial" ? (
                  <AlertCircle className="w-5 h-5 text-amber-500" />
                ) : (
                  <XCircle className="w-5 h-5 text-rose-500" />
                )}
              </span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">
                    Question {r.questionNumber}
                  </span>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded bg-[var(--surface-panel)] border border-[var(--surface-border)]">
                    {r.score} / {r.maxScore} pts
                  </span>
                </div>
                <p className="mt-1 text-sm text-[var(--surface-muted)] leading-relaxed">
                  {r.feedback}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="px-5 py-3 border-t border-[var(--surface-border)] flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 text-white hover:bg-blue-700"
        >
          Done
        </button>
      </div>
    </dialog>
  );
}
