import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import type { AnswerValue, ExamElement, ExamGradingReport, GradeResult } from "@/types/exam";

const GRADE_SCHEMA = {
  type: "object",
  properties: {
    overallFeedback: {
      type: "string",
      description: "Concise, encouraging summary of strengths and areas to review",
    },
    results: {
      type: "array",
      items: {
        type: "object",
        properties: {
          elementId: { type: "string" },
          questionNumber: { type: "string" },
          score: { type: "number" },
          maxScore: { type: "number" },
          status: {
            type: "string",
            enum: ["correct", "partial", "incorrect", "unanswered"],
          },
          feedback: { type: "string" },
        },
        required: ["elementId", "questionNumber", "score", "maxScore", "status", "feedback"],
      },
    },
  },
  required: ["overallFeedback", "results"],
};

function parseJsonSafe(rawText: string): {
  overallFeedback?: string;
  results?: GradeResult[];
} {
  const trimmed = rawText.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const jsonStr = fenceMatch ? fenceMatch[1].trim() : trimmed;
  return JSON.parse(jsonStr);
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      elements = [],
      answers = {},
      pageImages = [],
      model = "gemma-4-31b-it",
      apiKey,
    } = body as {
      elements: ExamElement[];
      answers: Record<string, AnswerValue>;
      pageImages?: { page: number; imageBase64: string }[];
      model?: string;
      apiKey?: string;
    };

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

    if (elements.length === 0) {
      return NextResponse.json(
        { error: "No questions detected yet. Analyze the PDF or add answer boxes first." },
        { status: 400 }
      );
    }

    const allowedModels = new Set(["gemma-4-31b-it", "gemma-4-26b-a4b-it"]);
    const selectedModel = allowedModels.has(model) ? model : "gemma-4-31b-it";
    const ai = new GoogleGenAI({ apiKey: resolvedKey });

    const qaSummary = elements.map((el) => {
      const ans = answers[el.id];
      let studentAnswer = "(No answer provided)";
      if (el.type === "mcq" && ans?.selectedOptions?.length) {
        const labels = ans.selectedOptions
          .map((optId) => el.options?.find((o) => o.id === optId)?.label || optId)
          .join(", ");
        studentAnswer = `Selected: ${labels}`;
      } else if ((el.type === "short_text" || el.type === "long_text") && ans?.text?.trim()) {
        studentAnswer = ans.text.trim();
      } else if (el.type === "drawing" && ans?.drawingDataUrl) {
        studentAnswer = `[See attached drawing image for Question ${el.questionNumber}]`;
      }

      return {
        elementId: el.id,
        page: el.page,
        questionNumber: el.questionNumber,
        questionLabel: el.questionLabel,
        type: el.type,
        maxPoints: el.maxPoints ?? 1,
        options: el.options?.map((o) => o.label),
        studentAnswer,
      };
    });

    const inputParts: Array<
      | { type: "text"; text: string }
      | { type: "image"; data: string; mime_type: "image/jpeg" | "image/png" }
    > = [
      {
        type: "text",
        text: `You are an expert, fair exam grader. Grade the student's answers against the exam questions shown in the attached exam page images.

Questions and Student Answers (JSON):
${JSON.stringify(qaSummary, null, 2)}

Instructions:
- Return one result object per elementId in the list above.
- If a student provided no answer, set status="unanswered", score=0, and give a helpful hint.
- For open-ended or math questions, award partial credit when appropriate.
- Keep feedback concise, specific, and educational.`,
      },
    ];

    // Attach up to 6 exam page images for full question context
    for (const p of pageImages.slice(0, 6)) {
      inputParts.push({
        type: "image",
        data: p.imageBase64,
        mime_type: "image/jpeg",
      });
    }

    // Attach any student drawing scratchpad PNGs
    for (const el of elements) {
      if (el.type === "drawing") {
        const dataUrl = answers[el.id]?.drawingDataUrl;
        if (dataUrl && dataUrl.includes(",")) {
          const base64 = dataUrl.split(",")[1];
          inputParts.push({
            type: "text",
            text: `Student's handwritten/drawn answer for Question ${el.questionNumber} (elementId: ${el.id}):`,
          });
          inputParts.push({
            type: "image",
            data: base64,
            mime_type: "image/png",
          });
        }
      }
    }

    const interaction = await ai.interactions.create({
      model: selectedModel,
      input: inputParts,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: GRADE_SCHEMA,
      },
    });

    const outputText = interaction.output_text || "{}";
    const parsed = parseJsonSafe(outputText);
    const results: GradeResult[] = Array.isArray(parsed.results) ? parsed.results : [];

    const totalScore = results.reduce((sum, r) => sum + (Number(r.score) || 0), 0);
    const totalMaxScore = results.reduce((sum, r) => sum + (Number(r.maxScore) || 1), 0);

    const report: ExamGradingReport = {
      totalScore,
      totalMaxScore,
      overallFeedback: parsed.overallFeedback || "Grading complete.",
      results,
      gradedAt: Date.now(),
    };

    return NextResponse.json({ report });
  } catch (err) {
    console.error("grade-exam error:", err);
    const message = err instanceof Error ? err.message : "Failed to grade exam with Gemma 4";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
