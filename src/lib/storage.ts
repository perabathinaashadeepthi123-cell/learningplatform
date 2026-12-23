import type {
  DifficultyLevel,
  QuizSession,
  StudyPlan,
  TopicStat,
} from "../types";
import { clampDifficulty, getMasteryStatus } from "./adaptive";

const SESSIONS_KEY = "folio_quiz_sessions_v1";
const STUDY_PLAN_KEY = "folio_study_plan_v1";

export function loadSessions(): QuizSession[] {
  try {
    const raw = localStorage.getItem(SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QuizSession[]) : [];
  } catch {
    return [];
  }
}

export function saveSessions(sessions: QuizSession[]): void {
  try {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions.slice(0, 100)));
  } catch {
    // ignore storage quota failures
  }
}

export function loadStudyPlan(): StudyPlan | null {
  try {
    const raw = localStorage.getItem(STUDY_PLAN_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StudyPlan;
  } catch {
    return null;
  }
}

export function saveStudyPlan(plan: StudyPlan | null): void {
  try {
    if (!plan) {
      localStorage.removeItem(STUDY_PLAN_KEY);
      return;
    }
    localStorage.setItem(STUDY_PLAN_KEY, JSON.stringify(plan));
  } catch {
    // ignore storage errors
  }
}

export function computeTopicStats(sessions: QuizSession[]): TopicStat[] {
  const byTopic = new Map<string, QuizSession[]>();
  for (const s of sessions) {
    const key = s.topic.trim();
    const list = byTopic.get(key) ?? [];
    list.push(s);
    byTopic.set(key, list);
  }

  const stats: TopicStat[] = [];

  for (const [topic, topicSessions] of byTopic.entries()) {
    const sorted = [...topicSessions].sort(
      (a, b) => new Date(a.completedAt).getTime() - new Date(b.completedAt).getTime()
    );
    const latest = sorted[sorted.length - 1];
    let totalAnswered = 0;
    let correctCount = 0;
    let diffSum = 0;
    const conceptScore = new Map<string, { right: number; total: number }>();

    for (const s of sorted) {
      totalAnswered += s.totalQuestions;
      correctCount += s.correctCount;
      for (const a of s.answers) {
        diffSum += a.difficulty;
        const c = a.concept || s.topic;
        const entry = conceptScore.get(c) ?? { right: 0, total: 0 };
        entry.total += 1;
        if (a.isCorrect) entry.right += 1;
        conceptScore.set(c, entry);
      }
    }

    const accuracy = totalAnswered > 0 ? Math.round((correctCount / totalAnswered) * 100) : 0;
    const avgDifficulty =
      totalAnswered > 0 ? Number((diffSum / totalAnswered).toFixed(1)) : latest.endDifficulty;
    const masteryScore = Math.round(latest.abilityAfter);

    const weakConcepts: string[] = [];
    const strongConcepts: string[] = [];
    for (const [concept, score] of conceptScore.entries()) {
      const rate = score.right / score.total;
      if (rate < 0.6) weakConcepts.push(concept);
      else if (rate >= 0.8) strongConcepts.push(concept);
    }

    stats.push({
      topic,
      category: latest.category || "General",
      sessionsCount: sorted.length,
      totalAnswered,
      correctCount,
      accuracy,
      masteryScore,
      currentDifficulty: clampDifficulty(latest.endDifficulty),
      avgDifficulty,
      lastPracticedAt: latest.completedAt,
      weakConcepts: weakConcepts.slice(0, 6),
      strongConcepts: strongConcepts.slice(0, 6),
      status: getMasteryStatus(masteryScore, accuracy),
    });
  }

  return stats.sort(
    (a, b) => new Date(b.lastPracticedAt).getTime() - new Date(a.lastPracticedAt).getTime()
  );
}

export function getTopicAbility(sessions: QuizSession[], topic: string): number {
  const matching = sessions
    .filter((s) => s.topic.toLowerCase() === topic.toLowerCase())
    .sort((a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime());
  if (matching.length === 0) return 45;
  return matching[0].abilityAfter;
}

export function computeStudyStreak(sessions: QuizSession[]): number {
  if (sessions.length === 0) return 0;
  const dayKeys = new Set(
    sessions.map((s) => {
      const d = new Date(s.completedAt);
      return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    })
  );

  let streak = 0;
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);

  const todayKey = `${cursor.getFullYear()}-${cursor.getMonth()}-${cursor.getDate()}`;
  if (!dayKeys.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
  }

  while (true) {
    const key = `${cursor.getFullYear()}-${cursor.getMonth()}-${cursor.getDate()}`;
    if (dayKeys.has(key)) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

export function createSampleSessions(): QuizSession[] {
  const now = Date.now();
  const day = 86400000;

  const makeAnswer = (
    idx: number,
    concept: string,
    isCorrect: boolean,
    difficulty: DifficultyLevel,
    abilityAfter: number
  ) => ({
    id: `sample-a-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    question: `Sample practice item on ${concept} (Level ${difficulty}).`,
    concept,
    options: ["Option A", "Option B", "Option C", "Option D"],
    selectedIndex: isCorrect ? 1 : 0,
    correctIndex: 1,
    isCorrect,
    difficulty,
    difficultyLabel: ["", "Foundations", "Developing", "Proficient", "Advanced", "Mastery"][
      difficulty
    ],
    usedHint: false,
    timeSpentSeconds: isCorrect ? 22 + idx * 2 : 39,
    explanation: `Reviewing ${concept} helps strengthen recall under Level ${difficulty} scenarios.`,
    keyTakeaway: `Master the core principle behind ${concept} before moving up.`,
    abilityAfter,
  });

  return [
    {
      id: "sample-1",
      topic: "Cell Biology & Genetics",
      category: "Sciences",
      subtopic: "Cellular Respiration",
      startedAt: new Date(now - 6 * day).toISOString(),
      completedAt: new Date(now - 6 * day + 420000).toISOString(),
      totalQuestions: 5,
      correctCount: 3,
      accuracy: 60,
      avgDifficulty: 2.2,
      startDifficulty: 2,
      endDifficulty: 2,
      totalTimeSeconds: 184,
      abilityBefore: 45,
      abilityAfter: 51,
      isSample: true,
      answers: [
        makeAnswer(1, "Glycolysis", true, 2, 48),
        makeAnswer(2, "ATP Synthase", false, 3, 44),
        makeAnswer(3, "Krebs Cycle", true, 2, 48),
        makeAnswer(4, "Electron Transport", false, 2, 46),
        makeAnswer(5, "Mitochondrial Matrix", true, 2, 51),
      ],
    },
    {
      id: "sample-2",
      topic: "Mathematics & Calculus",
      category: "STEM",
      subtopic: "Derivatives & Chain Rule",
      startedAt: new Date(now - 4 * day).toISOString(),
      completedAt: new Date(now - 4 * day + 510000).toISOString(),
      totalQuestions: 6,
      correctCount: 5,
      accuracy: 83,
      avgDifficulty: 2.8,
      startDifficulty: 2,
      endDifficulty: 4,
      totalTimeSeconds: 226,
      abilityBefore: 48,
      abilityAfter: 69,
      isSample: true,
      answers: [
        makeAnswer(1, "Power Rule", true, 2, 52),
        makeAnswer(2, "Product Rule", true, 2, 57),
        makeAnswer(3, "Chain Rule", true, 3, 62),
        makeAnswer(4, "Implicit Differentiation", false, 4, 59),
        makeAnswer(5, "Related Rates", true, 3, 64),
        makeAnswer(6, "Local Extrema", true, 4, 69),
      ],
    },
    {
      id: "sample-3",
      topic: "Computer Science",
      category: "Computing",
      subtopic: "Algorithms & Big-O",
      startedAt: new Date(now - 2 * day).toISOString(),
      completedAt: new Date(now - 2 * day + 600000).toISOString(),
      totalQuestions: 6,
      correctCount: 5,
      accuracy: 83,
      avgDifficulty: 3.7,
      startDifficulty: 3,
      endDifficulty: 4,
      totalTimeSeconds: 248,
      abilityBefore: 56,
      abilityAfter: 81,
      isSample: true,
      answers: [
        makeAnswer(1, "Binary Search", true, 3, 62),
        makeAnswer(2, "Hash Collisions", true, 3, 67),
        makeAnswer(3, "Merge Sort", true, 4, 73),
        makeAnswer(4, "Dynamic Programming", false, 5, 70),
        makeAnswer(5, "BFS vs DFS", true, 4, 76),
        makeAnswer(6, "Amortized Analysis", true, 4, 81),
      ],
    },
    {
      id: "sample-4",
      topic: "World History & Civics",
      category: "Humanities",
      subtopic: "Industrial Era",
      startedAt: new Date(now - 1 * day).toISOString(),
      completedAt: new Date(now - 1 * day + 450000).toISOString(),
      totalQuestions: 5,
      correctCount: 2,
      accuracy: 40,
      avgDifficulty: 2.2,
      startDifficulty: 2,
      endDifficulty: 1,
      totalTimeSeconds: 175,
      abilityBefore: 45,
      abilityAfter: 39,
      isSample: true,
      answers: [
        makeAnswer(1, "Steam Power Shifts", true, 2, 49),
        makeAnswer(2, "Mercantilism", false, 3, 44),
        makeAnswer(3, "Treaty of Westphalia", false, 2, 40),
        makeAnswer(4, "Enlightenment Ideas", true, 1, 43),
        makeAnswer(5, "Urban Labor Reform", false, 2, 39),
      ],
    },
    {
      id: "sample-5",
      topic: "Mathematics & Calculus",
      category: "STEM",
      subtopic: "Integrals",
      startedAt: new Date(now - 3600000 * 3).toISOString(),
      completedAt: new Date(now - 3600000 * 2.8).toISOString(),
      totalQuestions: 6,
      correctCount: 5,
      accuracy: 83,
      avgDifficulty: 3.8,
      startDifficulty: 3,
      endDifficulty: 5,
      totalTimeSeconds: 215,
      abilityBefore: 69,
      abilityAfter: 84,
      isSample: true,
      answers: [
        makeAnswer(1, "Riemann Sums", true, 3, 72),
        makeAnswer(2, "U-Substitution", true, 3, 75),
        makeAnswer(3, "Integration by Parts", true, 4, 79),
        makeAnswer(4, "Definite Integrals", true, 4, 83),
        makeAnswer(5, "Improper Integrals", false, 5, 80),
        makeAnswer(6, "Fundamental Theorem", true, 4, 84),
      ],
    },
  ];
}

export function exportSessionsToCsv(sessions: QuizSession[]): void {
  const headers = [
    "Date",
    "Topic",
    "Category",
    "Questions",
    "Correct",
    "Accuracy (%)",
    "Start Difficulty",
    "End Difficulty",
    "Avg Difficulty",
    "Time (s)",
    "Mastery Score",
  ];
  const rows = sessions.map((s) => [
    new Date(s.completedAt).toISOString().split("T")[0],
    `"${s.topic.replace(/"/g, '""')}"`,
    `"${s.category.replace(/"/g, '""')}"`,
    s.totalQuestions,
    s.correctCount,
    s.accuracy,
    s.startDifficulty,
    s.endDifficulty,
    s.avgDifficulty,
    s.totalTimeSeconds,
    s.abilityAfter,
  ]);
  const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `folio-study-history-${new Date().toISOString().split("T")[0]}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
