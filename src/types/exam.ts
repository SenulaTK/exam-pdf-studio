export type ElementType = "mcq" | "short_text" | "long_text" | "drawing";

export type GemmaModelId = "gemma-4-31b-it" | "gemma-4-26b-a4b-it";

/**
 * Normalized bounding box in [0, 1] relative to the page width & height,
 * with origin (0, 0) at the top-left corner of the PDF page.
 */
export interface NormalizedBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface McqOption {
  id: string;
  label: string;
  box: NormalizedBox;
}

export interface ExamElement {
  id: string;
  page: number; // 1-indexed
  questionNumber: string;
  questionLabel: string;
  type: ElementType;
  box: NormalizedBox;
  options?: McqOption[];
  multiSelect?: boolean;
  maxPoints?: number;
}

export interface AnswerValue {
  selectedOptions?: string[];
  text?: string;
  drawingDataUrl?: string;
  updatedAt: number;
}

export interface GradeResult {
  elementId: string;
  questionNumber: string;
  score: number;
  maxScore: number;
  status: "correct" | "partial" | "incorrect" | "unanswered";
  feedback: string;
}

export interface ExamGradingReport {
  totalScore: number;
  totalMaxScore: number;
  overallFeedback: string;
  results: GradeResult[];
  gradedAt: number;
}

export interface ExamSession {
  id: string;
  fileName: string;
  pageCount: number;
  elements: ExamElement[];
  answers: Record<string, AnswerValue>;
  gradingReport?: ExamGradingReport;
  elapsedSeconds: number;
  updatedAt: number;
}

export interface AppSettings {
  model: GemmaModelId;
  apiKey: string; // Optional user-supplied Google AI Studio key; falls back to server GEMINI_API_KEY
  examDurationMinutes: number; // 0 = count-up stopwatch, > 0 = countdown timer
}
