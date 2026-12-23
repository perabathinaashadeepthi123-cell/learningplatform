import type {
  DifficultyLevel,
  GeneratedQuestion,
  RealtimeFeedback,
  StudyPlan,
  TopicStat,
  TutorMessage,
} from "../types";

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new Error(`Request failed (${response.status})`);
  }

  if (!response.ok) {
    const errMsg =
      typeof data === "object" && data !== null && "error" in data
        ? String((data as { error: unknown }).error)
        : `Request failed (${response.status})`;
    throw new Error(errMsg);
  }

  return data as T;
}

export function fetchAdaptiveQuestion(params: {
  topic: string;
  subtopic?: string;
  difficulty: DifficultyLevel;
  questionIndex: number;
  totalQuestions: number;
  recentQuestions: string[];
  weakConcepts: string[];
  learnerNotes?: string;
}): Promise<GeneratedQuestion> {
  return postJson<GeneratedQuestion>("/api/quiz/generate-question", params);
}

export function fetchRealtimeFeedback(params: {
  topic: string;
  concept: string;
  question: string;
  options: string[];
  selectedIndex: number;
  correctIndex: number;
  difficulty: DifficultyLevel;
  timeSpentSeconds: number;
  streak: number;
}): Promise<RealtimeFeedback> {
  return postJson<RealtimeFeedback>("/api/quiz/feedback", params);
}

export function fetchTutorAnswer(params: {
  topic: string;
  concept: string;
  question: string;
  explanation: string;
  learnerQuestion: string;
  history: TutorMessage[];
}): Promise<{ answer: string }> {
  return postJson<{ answer: string }>("/api/quiz/ask-tutor", params);
}

export async function fetchStudyPlan(params: {
  topicStats: TopicStat[];
  totalAnswered: number;
  recentAccuracy: number;
  weakConcepts: string[];
}): Promise<StudyPlan> {
  const data = await postJson<Omit<StudyPlan, "generatedAt">>("/api/quiz/study-plan", params);
  return {
    ...data,
    generatedAt: new Date().toISOString(),
  };
}

export function fetchCustomTopicTrack(subjectInput: string): Promise<{
  topicName: string;
  category: string;
  overview: string;
  subtopics: string[];
  startingDifficulty: DifficultyLevel;
}> {
  return postJson("/api/quiz/generate-topics", { subjectInput });
}
