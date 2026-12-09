"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import {
  Sparkles,
  Upload,
  Download,
  SlidersHorizontal,
  Edit3,
  Eye,
  Play,
  Pause,
  RotateCcw,
  Maximize2,
  Minimize2,
  Award,
  ZoomIn,
  ZoomOut,
  Plus,
  FileUp,
  Clock,
  Check,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import type {
  AnswerValue,
  AppSettings,
  ElementType,
  ExamElement,
  ExamSession,
  GradeResult,
} from "@/types/exam";
import {
  listSavedSessions,
  loadLastSession,
  loadSessionById,
  loadSettings,
  savePdfAndSession,
  saveSettings,
} from "@/lib/storage";
import { exportAnsweredPdf } from "@/lib/pdf-export";
import { generateSampleExamPdf } from "@/lib/sample-exam";
import { PdfPageCanvas } from "./PdfPageCanvas";
import { QuestionNavigator } from "./QuestionNavigator";
import { SettingsDialog } from "./SettingsDialog";
import { GradingDialog } from "./GradingDialog";

function formatTime(totalSeconds: number): string {
  const abs = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(abs / 3600);
  const mins = Math.floor((abs % 3600) / 60);
  const secs = abs % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function ExamStudio() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [gradingOpen, setGradingOpen] = useState(false);

  const [session, setSession] = useState<ExamSession | null>(null);
  const [pdfBytes, setPdfBytes] = useState<ArrayBuffer | null>(null);
  const [pdfPages, setPdfPages] = useState<PDFPageProxy[]>([]);
  const [recentSessions, setRecentSessions] = useState<ExamSession[]>([]);

  const [scale, setScale] = useState(1.25);
  const [editMode, setEditMode] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [activeElementId, setActiveElementId] = useState<string | null>(null);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeProgress, setAnalyzeProgress] = useState<{ current: number; total: number } | null>(
    null
  );
  const [isGrading, setIsGrading] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<"saved" | "saving">("saved");

  // Exam timer state
  const [timerRunning, setTimerRunning] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pdfDocRef = useRef<PDFDocumentProxy | null>(null);

  // Load last session & recent sessions on mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [last, recents] = await Promise.all([
        loadLastSession(),
        listSavedSessions(),
      ]);
      if (cancelled) return;
      setRecentSessions(recents);
      if (last) {
        setSession(last.session);
        setPdfBytes(last.pdfBytes);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Load PDF.js document whenever pdfBytes changes
  useEffect(() => {
    if (!pdfBytes) {
      setPdfPages([]);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

        // Clone buffer because PDF.js may transfer/detach the ArrayBuffer
        const copy = pdfBytes.slice(0);
        const loadingTask = pdfjs.getDocument({ data: copy });
        const doc = await loadingTask.promise;
        if (cancelled) {
          await loadingTask.destroy();
          return;
        }
        pdfDocRef.current = doc;

        const pages: PDFPageProxy[] = [];
        for (let i = 1; i <= doc.numPages; i++) {
          const page = await doc.getPage(i);
          pages.push(page);
        }
        if (!cancelled) {
          setPdfPages(pages);
        }
      } catch (err) {
        console.error("Failed to load PDF:", err);
        if (!cancelled) {
          setErrorBanner("Could not render this PDF file. Please try another PDF.");
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pdfBytes]);

  // Exam timer tick
  useEffect(() => {
    if (!timerRunning || !session) return;
    const id = window.setInterval(() => {
      setSession((prev) =>
        prev ? { ...prev, elapsedSeconds: prev.elapsedSeconds + 1 } : prev
      );
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, session !== null]);

  // Debounced auto-save to IndexedDB
  useEffect(() => {
    if (!session) return;
    setSaveState("saving");
    const timer = window.setTimeout(async () => {
      try {
        await savePdfAndSession(session);
        setSaveState("saved");
      } catch {
        // ignore
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [session]);

  const openPdfBuffer = useCallback(async (fileName: string, buffer: ArrayBuffer) => {
    setErrorBanner(null);
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
    const loadingTask = pdfjs.getDocument({ data: buffer.slice(0) });
    const doc = await loadingTask.promise;
    const pageCount = doc.numPages;
    await loadingTask.destroy();

    const newSession: ExamSession = {
      id: `${fileName}-${buffer.byteLength}-${Date.now()}`,
      fileName,
      pageCount,
      elements: [],
      answers: {},
      elapsedSeconds: 0,
      updatedAt: Date.now(),
    };

    await savePdfAndSession(newSession, buffer);
    setPdfBytes(buffer);
    setSession(newSession);
    setTimerRunning(false);
    setEditMode(false);
    setRecentSessions(await listSavedSessions());
  }, []);

  const handleFileSelected = async (file: File) => {
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setErrorBanner("Please select a .pdf file.");
      return;
    }
    const buf = await file.arrayBuffer();
    await openPdfBuffer(file.name, buf);
  };

  const handleLoadSampleExam = async () => {
    const buf = await generateSampleExamPdf();
    await openPdfBuffer("Midterm-Practice-Exam.pdf", buf);
  };

  const renderPageToBase64Jpeg = async (page: PDFPageProxy): Promise<string> => {
    const baseViewport = page.getViewport({ scale: 1 });
    const targetWidth = 1024;
    const renderScale = Math.min(2.0, Math.max(1.0, targetWidth / baseViewport.width));
    const viewport = page.getViewport({ scale: renderScale });

    const canvas = document.createElement("canvas");
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas context unavailable");

    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    const dataUrl = canvas.toDataURL("image/jpeg", 0.75);
    return dataUrl.split(",")[1];
  };

  const handleAnalyzeWithGemma = async () => {
    if (!session || pdfPages.length === 0) return;
    setErrorBanner(null);
    setIsAnalyzing(true);
    const total = pdfPages.length;
    setAnalyzeProgress({ current: 0, total });

    try {
      const CONCURRENCY = 4;
      let nextIndex = 0;
      let completed = 0;
      const resultsByPage = new Map<number, ExamElement[]>();

      const worker = async () => {
        while (nextIndex < total) {
          const idx = nextIndex++;
          const pageNumber = idx + 1;
          const imageBase64 = await renderPageToBase64Jpeg(pdfPages[idx]);
          const res = await fetch("/api/analyze-page", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              imageBase64,
              mimeType: "image/jpeg",
              pageNumber,
              totalPages: total,
              model: settings.model,
              apiKey: settings.apiKey || undefined,
            }),
          });

          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || `Failed on page ${pageNumber}`);
          }

          resultsByPage.set(
            pageNumber,
            Array.isArray(data.elements) ? data.elements : []
          );
          completed++;
          setAnalyzeProgress({ current: completed, total });

          // Progressively merge completed pages so the user can start answering immediately
          const merged: ExamElement[] = [];
          for (let p = 1; p <= total; p++) {
            const pageEls = resultsByPage.get(p);
            if (pageEls) merged.push(...pageEls);
          }
          setSession((prev) =>
            prev
              ? {
                  ...prev,
                  elements: merged,
                  updatedAt: Date.now(),
                }
              : prev
          );
        }
      };

      const workers = Array.from(
        { length: Math.min(CONCURRENCY, total) },
        () => worker()
      );
      await Promise.all(workers);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Failed to analyze PDF with Gemma 4."
      );
    } finally {
      setIsAnalyzing(false);
      setAnalyzeProgress(null);
    }
  };

  const handleGradeExam = async () => {
    if (!session || pdfPages.length === 0) return;
    setErrorBanner(null);
    setIsGrading(true);

    try {
      const pageCountToAttach = Math.min(pdfPages.length, 6);
      const pageImages = await Promise.all(
        Array.from({ length: pageCountToAttach }, async (_, i) => ({
          page: i + 1,
          imageBase64: await renderPageToBase64Jpeg(pdfPages[i]),
        }))
      );

      const res = await fetch("/api/grade-exam", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          elements: session.elements,
          answers: session.answers,
          pageImages,
          model: settings.model,
          apiKey: settings.apiKey || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Grading failed");
      }

      setSession((prev) =>
        prev
          ? {
              ...prev,
              gradingReport: data.report,
              updatedAt: Date.now(),
            }
          : prev
      );
      setGradingOpen(true);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Failed to grade exam.");
    } finally {
      setIsGrading(false);
    }
  };

  const handleExportPdf = async () => {
    if (!session || !pdfBytes) return;
    setIsExporting(true);
    setErrorBanner(null);
    try {
      const outBytes = await exportAnsweredPdf(
        pdfBytes,
        session.elements,
        session.answers
      );
      const blob = new Blob([outBytes.buffer as ArrayBuffer], {
        type: "application/pdf",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const baseName = session.fileName.replace(/\.pdf$/i, "");
      a.download = `${baseName}-answered.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Failed to export PDF.");
    } finally {
      setIsExporting(false);
    }
  };

  const handleAddElement = (type: ElementType) => {
    if (!session) return;
    const nextNum = String(session.elements.length + 1);
    const id = `manual-${Date.now()}`;
    const newEl: ExamElement = {
      id,
      page: 1,
      questionNumber: nextNum,
      questionLabel: `Question ${nextNum}`,
      type,
      box: {
        x: 0.12,
        y: 0.2,
        width: type === "short_text" ? 0.35 : 0.72,
        height: type === "short_text" ? 0.045 : type === "long_text" ? 0.16 : 0.22,
      },
      options:
        type === "mcq"
          ? ["A", "B", "C", "D"].map((letter, idx) => ({
              id: `${id}-opt-${idx}`,
              label: letter,
              box: {
                x: 0.12,
                y: 0.2 + idx * 0.032,
                width: 0.16,
                height: 0.028,
              },
            }))
          : undefined,
      maxPoints: 1,
    };

    setSession((prev) =>
      prev
        ? {
            ...prev,
            elements: [...prev.elements, newEl],
            updatedAt: Date.now(),
          }
        : prev
    );
    setActiveElementId(id);
    setEditMode(true);
  };

  const gradesByElementId = useMemo(() => {
    const map: Record<string, GradeResult> = {};
    if (session?.gradingReport?.results) {
      for (const r of session.gradingReport.results) {
        map[r.elementId] = r;
      }
    }
    return map;
  }, [session?.gradingReport]);

  const timerDisplay = useMemo(() => {
    const elapsed = session?.elapsedSeconds ?? 0;
    if (settings.examDurationMinutes > 0) {
      const remaining = settings.examDurationMinutes * 60 - elapsed;
      return {
        text: formatTime(remaining),
        isOvertime: remaining < 0,
      };
    }
    return { text: formatTime(elapsed), isOvertime: false };
  }, [session?.elapsedSeconds, settings.examDurationMinutes]);

  // Empty / Upload screen
  if (!session || !pdfBytes) {
    return (
      <div className="min-h-screen flex flex-col">
        <header className="px-6 py-4 border-b border-[var(--surface-border)] bg-[var(--surface-panel)] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold text-sm">
              G4
            </div>
            <div>
              <h1 className="text-base font-semibold leading-tight">ExamPaper Studio</h1>
              <p className="text-xs text-[var(--surface-muted)]">
                Interactive PDF Exam Viewer powered by Gemma 4 Vision
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium border border-[var(--surface-border)] hover:bg-[var(--surface-bg)]"
          >
            <SlidersHorizontal className="w-4 h-4" />
            Settings
          </button>
        </header>

        <main className="flex-1 flex flex-col items-center justify-center p-6">
          <div className="w-full max-w-xl space-y-6">
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0];
                if (file) handleFileSelected(file);
              }}
              className="rounded-2xl border-2 border-dashed border-[var(--surface-border)] bg-[var(--surface-panel)] p-10 text-center space-y-4 shadow-sm"
            >
              <div className="mx-auto w-14 h-14 rounded-2xl bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                <Upload className="w-7 h-7" />
              </div>
              <div>
                <h2 className="text-xl font-semibold">Upload an Exam Paper (.PDF)</h2>
                <p className="mt-1.5 text-sm text-[var(--surface-muted)]">
                  Gemma 4 Vision automatically detects multiple-choice options, fill-in-the-blanks,
                  essay boxes, and math scratchpads right on your PDF.
                </p>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFileSelected(file);
                }}
              />

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 text-white font-medium text-sm hover:bg-blue-700 shadow-sm cursor-pointer"
                >
                  <FileUp className="w-4 h-4" />
                  Choose PDF File
                </button>
                <button
                  type="button"
                  onClick={handleLoadSampleExam}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-[var(--surface-border)] bg-[var(--surface-bg)] font-medium text-sm hover:border-blue-500/50 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-blue-500" />
                  Load Sample Exam PDF
                </button>
              </div>
            </div>

            {recentSessions.length > 0 && (
              <div className="rounded-xl border border-[var(--surface-border)] bg-[var(--surface-panel)] p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--surface-muted)] mb-2">
                  Recent Saved Exams
                </h3>
                <div className="space-y-1.5">
                  {recentSessions.slice(0, 5).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={async () => {
                        const loaded = await loadSessionById(s.id);
                        if (loaded) {
                          setSession(loaded.session);
                          setPdfBytes(loaded.pdfBytes);
                        }
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-left text-sm hover:bg-[var(--surface-bg)] transition-colors"
                    >
                      <span className="font-medium truncate">{s.fileName}</span>
                      <span className="text-xs text-[var(--surface-muted)] shrink-0 ml-2">
                        {s.elements.length} questions • {s.pageCount}p
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </main>

        <SettingsDialog
          open={settingsOpen}
          settings={settings}
          onClose={() => setSettingsOpen(false)}
          onSave={(next) => {
            setSettings(next);
            saveSettings(next);
          }}
        />
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col overflow-hidden">
      {/* Studio Top Bar */}
      <header className="shrink-0 px-4 py-2.5 border-b border-[var(--surface-border)] bg-[var(--surface-panel)] flex flex-wrap items-center justify-between gap-2 z-30">
        <div className="flex items-center gap-3 min-w-0">
          {!focusMode && (
            <button
              type="button"
              onClick={() => {
                setSession(null);
                setPdfBytes(null);
                setTimerRunning(false);
              }}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[var(--surface-border)] hover:bg-[var(--surface-bg)]"
            >
              ← Exams
            </button>
          )}
          <div className="min-w-0">
            <h1 className="text-sm font-semibold truncate max-w-[220px]">
              {session.fileName}
            </h1>
            <p className="text-[11px] text-[var(--surface-muted)] flex items-center gap-1.5">
              <span>{session.pageCount} pages</span>
              <span>•</span>
              <span className="inline-flex items-center gap-1">
                {saveState === "saving" ? "Saving..." : <><Check className="w-3 h-3 text-emerald-500" /> Saved</>}
              </span>
            </p>
          </div>
        </div>

        {/* Center Actions */}
        <div className="flex flex-wrap items-center gap-1.5">
          {!focusMode && (
            <>
              <button
                type="button"
                disabled={isAnalyzing}
                onClick={handleAnalyzeWithGemma}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
              >
                {isAnalyzing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                {isAnalyzing && analyzeProgress
                  ? `Analyzing ${analyzeProgress.current}/${analyzeProgress.total}...`
                  : "Analyze with Gemma 4"}
              </button>

              <button
                type="button"
                aria-pressed={editMode}
                onClick={() => setEditMode((m) => !m)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                  editMode
                    ? "bg-amber-500/15 border-amber-500 text-amber-600 dark:text-amber-400"
                    : "border-[var(--surface-border)] hover:bg-[var(--surface-bg)]"
                }`}
              >
                {editMode ? <Eye className="w-3.5 h-3.5" /> : <Edit3 className="w-3.5 h-3.5" />}
                {editMode ? "Done Editing" : "Edit Boxes"}
              </button>

              {editMode && (
                <div className="flex items-center gap-1 pl-1 border-l border-[var(--surface-border)]">
                  {(
                    [
                      ["mcq", "+ MCQ"],
                      ["short_text", "+ Short"],
                      ["long_text", "+ Essay"],
                      ["drawing", "+ Draw"],
                    ] as const
                  ).map(([type, label]) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => handleAddElement(type)}
                      className="inline-flex items-center gap-0.5 px-2 py-1 rounded text-[11px] font-medium bg-[var(--surface-bg)] border border-[var(--surface-border)] hover:border-amber-500"
                    >
                      <Plus className="w-3 h-3" />
                      {label.replace("+ ", "")}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}

          {/* Exam Timer */}
          <div className="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--surface-border)] bg-[var(--surface-bg)] text-xs font-mono">
            <Clock className="w-3.5 h-3.5 text-[var(--surface-muted)]" />
            <span className={timerDisplay.isOvertime ? "text-rose-500 font-bold" : ""}>
              {timerDisplay.text}
            </span>
            <button
              type="button"
              aria-label={timerRunning ? "Pause timer" : "Start timer"}
              onClick={() => setTimerRunning((r) => !r)}
              className="p-0.5 hover:text-blue-500"
            >
              {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              aria-label="Reset timer"
              onClick={() => {
                setTimerRunning(false);
                setSession((prev) => (prev ? { ...prev, elapsedSeconds: 0 } : prev));
              }}
              className="p-0.5 hover:text-blue-500"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>

          <button
            type="button"
            aria-pressed={focusMode}
            onClick={() => setFocusMode((f) => !f)}
            title={focusMode ? "Exit Focus Mode" : "Focus Mode"}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[var(--surface-border)] hover:bg-[var(--surface-bg)]"
          >
            {focusMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            {focusMode ? "Exit Focus" : "Focus"}
          </button>
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-1.5">
          {!focusMode && (
            <>
              <div className="flex items-center border border-[var(--surface-border)] rounded-lg overflow-hidden">
                <button
                  type="button"
                  aria-label="Zoom out"
                  onClick={() => setScale((s) => Math.max(0.6, +(s - 0.15).toFixed(2)))}
                  className="p-1.5 hover:bg-[var(--surface-bg)]"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="px-2 text-xs font-mono">
                  {Math.round(scale * 100)}%
                </span>
                <button
                  type="button"
                  aria-label="Zoom in"
                  onClick={() => setScale((s) => Math.min(2.4, +(s + 0.15).toFixed(2)))}
                  className="p-1.5 hover:bg-[var(--surface-bg)]"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                disabled={isGrading || session.elements.length === 0}
                onClick={handleGradeExam}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50 cursor-pointer"
              >
                {isGrading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Award className="w-3.5 h-3.5" />
                )}
                {isGrading ? "Grading..." : "Grade Exam"}
              </button>

              {session.gradingReport && (
                <button
                  type="button"
                  onClick={() => setGradingOpen(true)}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  {session.gradingReport.totalScore}/{session.gradingReport.totalMaxScore}
                </button>
              )}

              <button
                type="button"
                disabled={isExporting}
                onClick={handleExportPdf}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--surface-border)] hover:bg-[var(--surface-bg)] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export PDF
              </button>

              <button
                type="button"
                aria-label="Settings"
                onClick={() => setSettingsOpen(true)}
                className="p-1.5 rounded-lg border border-[var(--surface-border)] hover:bg-[var(--surface-bg)]"
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </header>

      {/* Error Banner */}
      {errorBanner && (
        <div
          role="alert"
          className="px-4 py-2 bg-rose-500/15 border-b border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {errorBanner}
          </span>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="underline font-medium shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {!focusMode && (
          <QuestionNavigator
            elements={session.elements}
            answers={session.answers}
            grades={gradesByElementId}
            activeElementId={activeElementId}
            onJumpToElement={(el) => {
              setActiveElementId(el.id);
              const domEl =
                document.getElementById(`exam-el-${el.id}`) ||
                document.getElementById(`pdf-page-${el.page}`);
              domEl?.scrollIntoView({ behavior: "smooth", block: "center" });
            }}
          />
        )}

        <main className="flex-1 overflow-y-auto p-6 space-y-6 bg-[var(--surface-bg)]">
          {pdfPages.map((page, index) => {
            const pageNumber = index + 1;
            const pageElements = session.elements.filter((el) => el.page === pageNumber);

            return (
              <PdfPageCanvas
                key={`${session.id}-p${pageNumber}`}
                pageNumber={pageNumber}
                pdfPage={page}
                scale={scale}
                elements={pageElements}
                answers={session.answers}
                grades={gradesByElementId}
                editMode={editMode}
                activeElementId={activeElementId}
                onSelectElement={setActiveElementId}
                onAnswerChange={(elementId, val) =>
                  setSession((prev) =>
                    prev
                      ? {
                          ...prev,
                          answers: { ...prev.answers, [elementId]: val },
                          updatedAt: Date.now(),
                        }
                      : prev
                  )
                }
                onElementUpdate={(updated) =>
                  setSession((prev) =>
                    prev
                      ? {
                          ...prev,
                          elements: prev.elements.map((e) =>
                            e.id === updated.id ? updated : e
                          ),
                          updatedAt: Date.now(),
                        }
                      : prev
                  )
                }
                onElementDelete={(elementId) =>
                  setSession((prev) =>
                    prev
                      ? {
                          ...prev,
                          elements: prev.elements.filter((e) => e.id !== elementId),
                          updatedAt: Date.now(),
                        }
                      : prev
                  )
                }
              />
            );
          })}
        </main>
      </div>

      <SettingsDialog
        open={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onSave={(next) => {
          setSettings(next);
          saveSettings(next);
        }}
      />

      <GradingDialog
        open={gradingOpen}
        report={session.gradingReport || null}
        onClose={() => setGradingOpen(false)}
      />
    </div>
  );
}
