import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MODEL = "gemini-helium";

const DIFFICULTY_LABELS: Record<number, string> = {
  1: "Foundations",
  2: "Developing",
  3: "Proficient",
  4: "Advanced",
  5: "Mastery",
};

const DIFFICULTY_GUIDANCE: Record<number, string> = {
  1: "Test fundamental definitions, core facts, and simple direct recall. Keep wording very clear and approachable.",
  2: "Test basic understanding and straightforward single-step application of a core concept.",
  3: "Test analytical comprehension, connecting two related ideas, or interpreting realistic scenarios.",
  4: "Test multi-step reasoning, trade-off evaluation, problem solving, or subtle distinctions between similar concepts.",
  5: "Test deep mastery, edge cases, counterexamples, synthesis across concepts, or identifying flawed assumptions.",
};

let geminiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured. Please check the Settings > Secrets panel."
    );
  }
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
  }
  return geminiClient;
}

function clampDifficulty(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 2;
  return Math.max(1, Math.min(5, Math.round(n)));
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}

function extractGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|API key not valid/i.test(raw)) {
    return {
      status: 400,
      message:
        "Your Gemini API key appears invalid. Please verify it in Settings > Secrets.",
    };
  }
  if (/PERMISSION_DENIED|403/i.test(raw)) {
    return {
      status: 403,
      message:
        "Permission denied by the Gemini API. Please check your API key in Settings > Secrets.",
    };
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(raw)) {
    return {
      status: 429,
      message:
        "Gemini API rate limit or quota reached. Please wait a moment and try again.",
    };
  }
  if (/GEMINI_API_KEY is not configured/i.test(raw)) {
    return { status: 500, message: raw };
  }
  return {
    status: 502,
    message: raw || "Unable to reach the AI study service right now.",
  };
}

function parseJsonResponse<T>(rawText: string | undefined, context: string): T {
  const cleaned = (rawText ?? "")
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  if (!cleaned) {
    throw new Error(`Empty response received while generating ${context}.`);
  }
  return JSON.parse(cleaned) as T;
}

const app = express();
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (_req: Request, res: Response) => {
  res.json({ ok: true });
});

app.post("/api/quiz/generate-question", async (req: Request, res: Response) => {
  try {
    const topic = sanitizeText(req.body?.topic, 120);
    if (!topic) {
      res.status(400).json({ error: "Please provide a study topic." });
      return;
    }

    const subtopic = sanitizeText(req.body?.subtopic, 120);
    const learnerNotes = sanitizeText(req.body?.learnerNotes, 2500);
    const difficulty = clampDifficulty(req.body?.difficulty);
    const questionIndex = Math.max(1, Number(req.body?.questionIndex) || 1);
    const totalQuestions = Math.max(1, Math.min(20, Number(req.body?.totalQuestions) || 8));

    const recentQuestions = Array.isArray(req.body?.recentQuestions)
      ? req.body.recentQuestions
          .filter((q: unknown): q is string => typeof q === "string")
          .slice(-8)
          .map((q: string) => q.slice(0, 220))
      : [];

    const weakConcepts = Array.isArray(req.body?.weakConcepts)
      ? req.body.weakConcepts
          .filter((c: unknown): c is string => typeof c === "string")
          .slice(-6)
          .map((c: string) => c.slice(0, 80))
      : [];

    const avoidBlock =
      recentQuestions.length > 0
        ? `Do NOT repeat or closely paraphrase any of these recent questions:\n${recentQuestions
            .map((q: string, i: number) => `${i + 1}. ${q}`)
            .join("\n")}`
        : "";

    const focusBlock =
      weakConcepts.length > 0
        ? `The learner recently struggled with these concepts; consider revisiting one of them from a fresh angle if natural: ${weakConcepts.join(", ")}.`
        : "";

    const notesBlock = learnerNotes
      ? `The learner provided these study notes as source material—prioritize accurate questions grounded in these notes:\n"""\n${learnerNotes}\n"""`
      : "";

    const prompt = [
      `Create question ${questionIndex} of ${totalQuestions} for an adaptive study quiz.`,
      `Topic: ${topic}`,
      subtopic ? `Specific subtopic focus: ${subtopic}` : "",
      `Target difficulty: Level ${difficulty} of 5 (${DIFFICULTY_LABELS[difficulty]}). ${DIFFICULTY_GUIDANCE[difficulty]}`,
      notesBlock,
      focusBlock,
      avoidBlock,
      `Requirements:`,
      `- Exactly 4 concise, plausible multiple-choice options with ONE unambiguously correct answer.`,
      `- Avoid "All of the above" or "None of the above".`,
      `- Vary which index (0, 1, 2, or 3) is correct.`,
      `- Include a helpful hint that nudges thinking without giving away the answer.`,
      `- Include a clear, encouraging explanation and a concise one-sentence key takeaway.`,
      `- Never use markdown asterisks or weird formatting artifacts inside option strings.`,
    ]
      .filter(Boolean)
      .join("\n\n");

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: MODEL,
      system_instruction:
        "You are an expert, friendly educator designing adaptive multiple-choice quiz questions. Write crisp, crystal-clear academic questions suited to the exact requested difficulty level.",
      input: prompt,
      generation_config: { thinking_level: "low" },
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            question: { type: "string", description: "Clear question prompt." },
            concept: {
              type: "string",
              description: "Short 2 to 5 word concept tested.",
            },
            options: {
              type: "array",
              items: { type: "string" },
              minItems: 4,
              maxItems: 4,
              description: "Exactly four answer choices.",
            },
            correctIndex: {
              type: "integer",
              minimum: 0,
              maximum: 3,
              description: "Zero-based index of the single correct option.",
            },
            hint: {
              type: "string",
              description: "Helpful clue without revealing the exact answer.",
            },
            explanation: {
              type: "string",
              description: "Concise, plain-language explanation of the correct answer.",
            },
            keyTakeaway: {
              type: "string",
              description: "One memorable sentence summarizing the principle.",
            },
            estimatedSeconds: {
              type: "integer",
              description: "Expected time to answer in seconds (20 to 90).",
            },
          },
          required: [
            "question",
            "concept",
            "options",
            "correctIndex",
            "hint",
            "explanation",
            "keyTakeaway",
            "estimatedSeconds",
          ],
        },
      },
    });

    const parsed = parseJsonResponse<{
      question: string;
      concept: string;
      options: string[];
      correctIndex: number;
      hint: string;
      explanation: string;
      keyTakeaway: string;
      estimatedSeconds: number;
    }>(interaction.output_text, "question");

    if (
      !parsed.question ||
      !Array.isArray(parsed.options) ||
      parsed.options.length !== 4
    ) {
      throw new Error("The AI returned an incomplete question. Please try again.");
    }

    const correctIndex = Math.max(0, Math.min(3, Number(parsed.correctIndex) || 0));

    res.json({
      question: parsed.question.trim(),
      concept: (parsed.concept || topic).trim().slice(0, 80),
      options: parsed.options.map((opt) => String(opt).trim()),
      correctIndex,
      hint: (parsed.hint || "Break the question down into its core definition.").trim(),
      explanation: (parsed.explanation || "").trim(),
      keyTakeaway: (parsed.keyTakeaway || "").trim(),
      difficulty,
      difficultyLabel: DIFFICULTY_LABELS[difficulty],
      estimatedSeconds: Math.max(15, Math.min(120, Number(parsed.estimatedSeconds) || 40)),
    });
  } catch (err) {
    const { status, message } = extractGeminiError(err);
    console.error("[/api/quiz/generate-question]", message);
    res.status(status).json({ error: message });
  }
});

app.post("/api/quiz/feedback", async (req: Request, res: Response) => {
  try {
    const topic = sanitizeText(req.body?.topic, 120);
    const concept = sanitizeText(req.body?.concept, 100);
    const question = sanitizeText(req.body?.question, 800);
    const options = Array.isArray(req.body?.options)
      ? req.body.options.map((o: unknown) => sanitizeText(o, 300)).slice(0, 4)
      : [];
    const selectedIndex = Number(req.body?.selectedIndex);
    const correctIndex = Number(req.body?.correctIndex);
    const difficulty = clampDifficulty(req.body?.difficulty);
    const timeSpentSeconds = Math.max(1, Math.round(Number(req.body?.timeSpentSeconds) || 15));
    const streak = Math.max(0, Math.round(Number(req.body?.streak) || 0));

    if (!question || options.length !== 4) {
      res.status(400).json({ error: "Missing question details for feedback." });
      return;
    }

    const isCorrect = selectedIndex === correctIndex;
    const selectedText = options[selectedIndex] ?? "None";
    const correctText = options[correctIndex] ?? "Unknown";

    const prompt = [
      `Topic: ${topic} | Concept: ${concept} | Difficulty: Level ${difficulty} (${DIFFICULTY_LABELS[difficulty]})`,
      `Question: ${question}`,
      `Options:\n${options.map((o: string, i: number) => `${String.fromCharCode(65 + i)}. ${o}`).join("\n")}`,
      `Student selected: ${String.fromCharCode(65 + selectedIndex)}. ${selectedText}`,
      `Correct answer: ${String.fromCharCode(65 + correctIndex)}. ${correctText}`,
      `Outcome: ${isCorrect ? "CORRECT" : "INCORRECT"} | Time spent: ${timeSpentSeconds}s | Current streak: ${streak}`,
      `Give warm, direct, actionable real-time study feedback tailored to this exact student answer. Keep each field concise (1 to 2 sentences).`,
    ].join("\n\n");

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: MODEL,
      system_instruction:
        "You are a warm, encouraging personal tutor giving immediate post-answer feedback. Never be condescending. Address the exact option the learner picked and help the concept click permanently.",
      input: prompt,
      generation_config: { thinking_level: "minimal" },
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            summary: {
              type: "string",
              description: "Short encouraging 1-sentence headline takeaway on the student's attempt.",
            },
            whySelected: {
              type: "string",
              description:
                "If correct, reinforce the key reasoning behind their choice. If incorrect, gently clarify why their selected option is a common misconception.",
            },
            conceptTip: {
              type: "string",
              description: "A memorable mental model, analogy, or quick rule to lock in this concept.",
            },
            nextStepAdvice: {
              type: "string",
              description: "What to keep in mind for the next adaptive question.",
            },
          },
          required: ["summary", "whySelected", "conceptTip", "nextStepAdvice"],
        },
      },
    });

    const parsed = parseJsonResponse<{
      summary: string;
      whySelected: string;
      conceptTip: string;
      nextStepAdvice: string;
    }>(interaction.output_text, "feedback");

    res.json({
      summary: (parsed.summary || "").trim(),
      whySelected: (parsed.whySelected || "").trim(),
      conceptTip: (parsed.conceptTip || "").trim(),
      nextStepAdvice: (parsed.nextStepAdvice || "").trim(),
    });
  } catch (err) {
    const { status, message } = extractGeminiError(err);
    console.error("[/api/quiz/feedback]", message);
    res.status(status).json({ error: message });
  }
});

app.post("/api/quiz/ask-tutor", async (req: Request, res: Response) => {
  try {
    const topic = sanitizeText(req.body?.topic, 120);
    const concept = sanitizeText(req.body?.concept, 100);
    const question = sanitizeText(req.body?.question, 800);
    const explanation = sanitizeText(req.body?.explanation, 600);
    const learnerQuestion = sanitizeText(req.body?.learnerQuestion, 500);
    const history = Array.isArray(req.body?.history)
      ? req.body.history
          .slice(-6)
          .map((m: { role?: string; text?: string }) => ({
            role: m?.role === "assistant" ? "Tutor" : "Student",
            text: sanitizeText(m?.text, 500),
          }))
      : [];

    if (!learnerQuestion) {
      res.status(400).json({ error: "Please enter a question for the tutor." });
      return;
    }

    const transcript = history
      .map((m: { role: string; text: string }) => `${m.role}: ${m.text}`)
      .join("\n");

    const prompt = [
      `Quiz context — Topic: ${topic} | Concept: ${concept}`,
      `Original question: ${question}`,
      explanation ? `Reference explanation: ${explanation}` : "",
      transcript ? `Earlier conversation:\n${transcript}` : "",
      `Student follow-up: ${learnerQuestion}`,
      `Answer clearly in 2 to 4 concise sentences using plain language and a helpful example if useful.`,
    ]
      .filter(Boolean)
      .join("\n\n");

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: MODEL,
      system_instruction:
        "You are a friendly, clear academic tutor answering a student's follow-up question right after a quiz item. Be concise, accurate, and encouraging. Avoid markdown code fences unless explaining code.",
      input: prompt,
      generation_config: { thinking_level: "low" },
      store: false,
    });

    const answer = (interaction.output_text ?? "").trim();
    if (!answer) {
      throw new Error("The tutor returned an empty answer.");
    }

    res.json({ answer });
  } catch (err) {
    const { status, message } = extractGeminiError(err);
    console.error("[/api/quiz/ask-tutor]", message);
    res.status(status).json({ error: message });
  }
});

app.post("/api/quiz/study-plan", async (req: Request, res: Response) => {
  try {
    const topicStats = Array.isArray(req.body?.topicStats)
      ? req.body.topicStats.slice(0, 12)
      : [];
    const totalAnswered = Number(req.body?.totalAnswered) || 0;
    const recentAccuracy = Number(req.body?.recentAccuracy) || 0;
    const weakConcepts = Array.isArray(req.body?.weakConcepts)
      ? req.body.weakConcepts.slice(0, 10)
      : [];

    if (totalAnswered === 0 || topicStats.length === 0) {
      res.status(400).json({ error: "Complete at least one quiz to generate a study plan." });
      return;
    }

    const prompt = [
      `Learner analytics snapshot:`,
      `Total questions answered: ${totalAnswered}`,
      `Recent accuracy: ${recentAccuracy}%`,
      `Topic performance JSON: ${JSON.stringify(topicStats)}`,
      weakConcepts.length > 0 ? `Concepts needing review: ${weakConcepts.join(", ")}` : "",
      `Create a concise, encouraging personalized study plan. Recommend one specific topic and target starting difficulty (1-5) from the learner's real performance data.`,
    ]
      .filter(Boolean)
      .join("\n\n");

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: MODEL,
      system_instruction:
        "You are an insightful learning coach analyzing a student's real quiz analytics. Give crisp, realistic recommendations grounded only in the provided stats.",
      input: prompt,
      generation_config: { thinking_level: "low" },
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            headline: {
              type: "string",
              description: "Concise 6 to 10 word focus headline.",
            },
            priorityFocus: {
              type: "string",
              description: "2 sentences explaining what the learner should tackle next and why.",
            },
            actionSteps: {
              type: "array",
              items: { type: "string" },
              minItems: 3,
              maxItems: 3,
              description: "Three short concrete study steps.",
            },
            recommendedTopic: {
              type: "string",
              description: "Exact name of the topic to practice next.",
            },
            recommendedDifficulty: {
              type: "integer",
              minimum: 1,
              maximum: 5,
              description: "Ideal starting difficulty level 1 to 5.",
            },
          },
          required: [
            "headline",
            "priorityFocus",
            "actionSteps",
            "recommendedTopic",
            "recommendedDifficulty",
          ],
        },
      },
    });

    const parsed = parseJsonResponse<{
      headline: string;
      priorityFocus: string;
      actionSteps: string[];
      recommendedTopic: string;
      recommendedDifficulty: number;
    }>(interaction.output_text, "study plan");

    res.json({
      headline: (parsed.headline || "Focus on steady progression").trim(),
      priorityFocus: (parsed.priorityFocus || "").trim(),
      actionSteps: Array.isArray(parsed.actionSteps)
        ? parsed.actionSteps.slice(0, 3).map((s) => String(s).trim())
        : [],
      recommendedTopic: (parsed.recommendedTopic || "").trim(),
      recommendedDifficulty: clampDifficulty(parsed.recommendedDifficulty),
    });
  } catch (err) {
    const { status, message } = extractGeminiError(err);
    console.error("[/api/quiz/study-plan]", message);
    res.status(status).json({ error: message });
  }
});

app.post("/api/quiz/generate-topics", async (req: Request, res: Response) => {
  try {
    const subjectInput = sanitizeText(req.body?.subjectInput, 400);
    if (!subjectInput) {
      res.status(400).json({ error: "Enter a subject or learning goal." });
      return;
    }

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: MODEL,
      system_instruction:
        "You help learners organize custom study topics into structured adaptive quiz tracks.",
      input: `Turn this learner request into a concise study track: "${subjectInput}".`,
      generation_config: { thinking_level: "low" },
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            topicName: { type: "string", description: "Clean 2 to 5 word topic title." },
            category: { type: "string", description: "Broad academic domain (1 to 2 words)." },
            overview: { type: "string", description: "One crisp sentence summarizing what the quiz covers." },
            subtopics: {
              type: "array",
              items: { type: "string" },
              minItems: 3,
              maxItems: 5,
            },
            startingDifficulty: { type: "integer", minimum: 1, maximum: 5 },
          },
          required: ["topicName", "category", "overview", "subtopics", "startingDifficulty"],
        },
      },
    });

    const parsed = parseJsonResponse<{
      topicName: string;
      category: string;
      overview: string;
      subtopics: string[];
      startingDifficulty: number;
    }>(interaction.output_text, "topic track");

    res.json({
      topicName: (parsed.topicName || subjectInput).trim(),
      category: (parsed.category || "Custom").trim(),
      overview: (parsed.overview || "").trim(),
      subtopics: Array.isArray(parsed.subtopics) ? parsed.subtopics.slice(0, 5) : [],
      startingDifficulty: clampDifficulty(parsed.startingDifficulty),
    });
  } catch (err) {
    const { status, message } = extractGeminiError(err);
    console.error("[/api/quiz/generate-topics]", message);
    res.status(status).json({ error: message });
  }
});

async function startServer() {
  const isProduction = process.env.NODE_ENV === "production";

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Folio server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
