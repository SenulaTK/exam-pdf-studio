import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import type { ElementType, ExamElement, McqOption, NormalizedBox } from "@/types/exam";

interface RawBox {
  xmin: number;
  ymin: number;
  xmax: number;
  ymax: number;
}

interface RawOption {
  label: string;
  xmin: number;
  ymin: number;
  xmax: number;
  ymax: number;
}

interface RawDetectedElement {
  questionNumber: string;
  questionLabel: string;
  type: ElementType;
  multiSelect?: boolean;
  maxPoints?: number;
  box: RawBox;
  options?: RawOption[];
}

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

function normalizeBox(raw: RawBox): NormalizedBox {
  const x1 = clamp01((raw?.xmin ?? 0) / 1000);
  const y1 = clamp01((raw?.ymin ?? 0) / 1000);
  const x2 = clamp01((raw?.xmax ?? 100) / 1000);
  const y2 = clamp01((raw?.ymax ?? 100) / 1000);

  const x = Math.min(x1, x2);
  const y = Math.min(y1, y2);
  const width = Math.max(0.02, Math.abs(x2 - x1));
  const height = Math.max(0.02, Math.abs(y2 - y1));

  return {
    x,
    y,
    width: Math.min(width, 1 - x),
    height: Math.min(height, 1 - y),
  };
}

function parseJsonSafe(rawText: string): { elements?: RawDetectedElement[] } {
  const trimmed = rawText.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const jsonStr = fenceMatch ? fenceMatch[1].trim() : trimmed;
  return JSON.parse(jsonStr);
}

const ANALYSIS_SCHEMA = {
  type: "object",
  properties: {
    elements: {
      type: "array",
      description: "Detected interactive answer regions on this exam page",
      items: {
        type: "object",
        properties: {
          questionNumber: {
            type: "string",
            description: "Question number or identifier, e.g. '1', '2a', '3'",
          },
          questionLabel: {
            type: "string",
            description: "Brief summary of the question prompt (max 80 chars)",
          },
          type: {
            type: "string",
            enum: ["mcq", "short_text", "long_text", "drawing"],
            description:
              "mcq for multiple choice/checkboxes, short_text for fill-in-the-blank or 1-line answers, long_text for multi-line/essay boxes, drawing for math work/diagrams/graphs",
          },
          multiSelect: {
            type: "boolean",
            description: "True only if multiple options can be selected",
          },
          maxPoints: {
            type: "number",
            description: "Points for this question if shown on the exam, else 1",
          },
          box: {
            type: "object",
            properties: {
              ymin: { type: "number" },
              xmin: { type: "number" },
              ymax: { type: "number" },
              xmax: { type: "number" },
            },
            required: ["ymin", "xmin", "ymax", "xmax"],
          },
          options: {
            type: "array",
            description: "For mcq only: exact bounding box for each clickable option (A, B, C, D...)",
            items: {
              type: "object",
              properties: {
                label: { type: "string" },
                ymin: { type: "number" },
                xmin: { type: "number" },
                ymax: { type: "number" },
                xmax: { type: "number" },
              },
              required: ["label", "ymin", "xmin", "ymax", "xmax"],
            },
          },
        },
        required: ["questionNumber", "questionLabel", "type", "box"],
      },
    },
  },
  required: ["elements"],
};

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      imageBase64,
      mimeType = "image/jpeg",
      pageNumber = 1,
      totalPages = 1,
      model = "gemma-4-31b-it",
      apiKey,
    } = body as {
      imageBase64?: string;
      mimeType?: string;
      pageNumber?: number;
      totalPages?: number;
      model?: string;
      apiKey?: string;
    };

    if (!imageBase64) {
      return NextResponse.json({ error: "Missing imageBase64" }, { status: 400 });
    }

    const resolvedKey = (apiKey || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "").trim();
    if (!resolvedKey) {
      return NextResponse.json(
        {
          error:
            "Missing Google AI Studio API key. Add your key in Settings (top-right gear icon) or set GEMINI_API_KEY in .env.local.",
        },
        { status: 400 }
      );
    }

    const allowedModels = new Set(["gemma-4-31b-it", "gemma-4-26b-a4b-it"]);
    const selectedModel = allowedModels.has(model) ? model : "gemma-4-31b-it";

    const ai = new GoogleGenAI({ apiKey: resolvedKey });

    const prompt = `You are analyzing page ${pageNumber} of ${totalPages} of an exam paper.
Identify every question's ANSWER AREA on this page where a student should write, type, select, or draw their answer.

Coordinate system:
- Use integer coordinates from 0 to 1000, where (xmin=0, ymin=0) is top-left and (xmax=1000, ymax=1000) is bottom-right.
- Place each bounding box strictly over the BLANK / ANSWER SPACE or CHOICE CHECKBOXES/LABELS, NOT over the question prompt text itself (except for MCQ options where the box should cover each option's circle/letter and label so the student can click it).

Rules by question type:
1. "mcq": Multiple-choice or true/false. Set "box" to encompass all options, and populate "options" with one entry per choice (e.g. "A", "B", "C", "D") whose ymin/xmin/ymax/xmax tightly covers that choice's bubble/checkbox + label.
2. "short_text": Fill-in-the-blank lines, single-number math answers, or 1-line short answers. Box should cover the blank line or answer box.
3. "long_text": Multi-line written responses or essays. Box should cover the ruled lines or blank response area.
4. "drawing": Geometry/graphing/freehand math derivation areas where a scratchpad canvas is best.

If this page is a cover sheet or has no answerable questions, return {"elements": []}.`;

    const interaction = await ai.interactions.create({
      model: selectedModel,
      input: [
        { type: "text", text: prompt },
        {
          type: "image",
          data: imageBase64,
          mime_type: mimeType as "image/jpeg" | "image/png" | "image/webp",
        },
      ],
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: ANALYSIS_SCHEMA,
      },
    });

    const outputText = interaction.output_text;
    if (!outputText) {
      return NextResponse.json({ elements: [] });
    }

    const parsed = parseJsonSafe(outputText);
    const rawElements = Array.isArray(parsed.elements) ? parsed.elements : [];

    const elements: ExamElement[] = rawElements.map((item, idx) => {
      const id = `p${pageNumber}-q${item.questionNumber || idx + 1}-${crypto.randomUUID().slice(0, 6)}`;
      const box = normalizeBox(item.box);

      let options: McqOption[] | undefined;
      if (item.type === "mcq" && Array.isArray(item.options) && item.options.length > 0) {
        options = item.options.map((opt, oIdx) => ({
          id: `${id}-opt-${oIdx}`,
          label: opt.label || String.fromCharCode(65 + oIdx),
          box: normalizeBox({
            xmin: opt.xmin,
            ymin: opt.ymin,
            xmax: opt.xmax,
            ymax: opt.ymax,
          }),
        }));
      }

      return {
        id,
        page: pageNumber,
        questionNumber: String(item.questionNumber || idx + 1),
        questionLabel: (item.questionLabel || `Question ${idx + 1}`).slice(0, 120),
        type: item.type || "short_text",
        box,
        options,
        multiSelect: Boolean(item.multiSelect),
        maxPoints: typeof item.maxPoints === "number" && item.maxPoints > 0 ? item.maxPoints : 1,
      };
    });

    return NextResponse.json({ elements, model: selectedModel });
  } catch (err) {
    console.error("analyze-page error:", err);
    const message = err instanceof Error ? err.message : "Failed to analyze PDF page with Gemma 4";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
