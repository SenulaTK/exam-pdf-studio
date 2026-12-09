"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { Eye, EyeOff, KeyRound, X } from "lucide-react";
import type { AppSettings, GemmaModelId } from "@/types/exam";

interface SettingsDialogProps {
  open: boolean;
  settings: AppSettings;
  onClose: () => void;
  onSave: (next: AppSettings) => void;
}

export function SettingsDialog({
  open,
  settings,
  onClose,
  onSave,
}: SettingsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const [model, setModel] = useState<GemmaModelId>(settings.model);
  const [apiKey, setApiKey] = useState(settings.apiKey);
  const [duration, setDuration] = useState(settings.examDurationMinutes);
  const [showKey, setShowKey] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setModel(settings.model);
      setApiKey(settings.apiKey);
      setDuration(settings.examDurationMinutes);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, settings]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      model,
      apiKey: apiKey.trim(),
      examDurationMinutes: Math.max(0, Number(duration) || 0),
    });
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      {...({ closedby: "any" } as Record<string, string>)}
      className="m-auto w-full max-w-md rounded-xl border border-[var(--surface-border)] bg-[var(--surface-panel)] text-[var(--surface-fg)] p-0 shadow-2xl"
    >
      <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--surface-border)]">
        <h1 id={titleId} className="text-base font-semibold flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-blue-500" />
          Gemma 4 &amp; Exam Settings
        </h1>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close settings"
          className="p-1.5 rounded-lg text-[var(--surface-muted)] hover:bg-[var(--surface-bg)]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="p-5 space-y-4">
        <div>
          <label htmlFor="gemma-model" className="block text-sm font-medium mb-1">
            Gemma 4 Cloud Model
          </label>
          <select
            id="gemma-model"
            value={model}
            onChange={(e) => setModel(e.target.value as GemmaModelId)}
            className="w-full rounded-lg border border-[var(--surface-border)] bg-[var(--surface-bg)] px-3 py-2 text-sm"
          >
            <option value="gemma-4-26b-a4b-it">
              gemma-4-26b-a4b-it (26B MoE — Fastest, Recommended)
            </option>
            <option value="gemma-4-31b-it">
              gemma-4-31b-it (31B Dense — Maximum Accuracy)
            </option>
          </select>
        </div>

        <div>
          <label htmlFor="api-key" className="block text-sm font-medium mb-1">
            Google AI Studio API Key (optional if set on server)
          </label>
          <div className="relative flex items-center">
            <input
              id="api-key"
              type={showKey ? "text" : "password"}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="AIza..."
              autoComplete="off"
              spellCheck={false}
              className="w-full rounded-lg border border-[var(--surface-border)] bg-[var(--surface-bg)] px-3 py-2 pr-10 text-sm font-mono"
            />
            <button
              type="button"
              aria-pressed={showKey}
              aria-label={showKey ? "Hide API key" : "Show API key"}
              onClick={() => setShowKey((s) => !s)}
              className="absolute right-2 p-1 text-[var(--surface-muted)] hover:text-[var(--surface-fg)]"
            >
              {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <p className="mt-1 text-xs text-[var(--surface-muted)]">
            Stored locally in your browser. Used for Gemma 4 Vision analysis and AI grading.
          </p>
        </div>

        <div>
          <label htmlFor="exam-duration" className="block text-sm font-medium mb-1">
            Exam Timer (minutes, 0 = stopwatch)
          </label>
          <input
            id="exam-duration"
            type="text"
            inputMode="numeric"
            pattern="\d*"
            value={String(duration)}
            onChange={(e) => setDuration(Number(e.target.value.replace(/\D/g, "")) || 0)}
            className="w-full rounded-lg border border-[var(--surface-border)] bg-[var(--surface-bg)] px-3 py-2 text-sm"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm font-medium border border-[var(--surface-border)] hover:bg-[var(--surface-bg)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 text-white hover:bg-blue-700"
          >
            Save Settings
          </button>
        </div>
      </form>
    </dialog>
  );
}
