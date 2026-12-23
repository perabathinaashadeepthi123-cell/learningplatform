export type DifficultyLevel = 1 | 2 | 3 | 4 | 5;

export type AppView = "overview" | "practice" | "analytics" | "history";

export interface TopicDefinition {
  id: string;
  name: string;
  category: string;
  description: string;
  subtopics: string[];
  defaultDifficulty: DifficultyLevel;
  image?: string;
  imageAlt?: string;
  featured?: boolean;
}

export interface GeneratedQuestion {
  question: string;
  concept: string;
  options: string[];
  correctIndex: number;
  hint: string;
  explanation: string;
  keyTakeaway: string;
  difficulty: DifficultyLevel;
  difficultyLabel: string;
  estimatedSeconds: number;
}

export interface RealtimeFeedback {
  summary: string;
  whySelected: string;
  conceptTip: string;
  nextStepAdvice: string;
}

export interface TutorMessage {
  role: "user" | "assistant";
  text: string;
}

export interface AnsweredQuestion {
  id: string;
  question: string;
  concept: string;
  options: string[];
  selectedIndex: number;
  correctIndex: number;
  isCorrect: boolean;
  difficulty: DifficultyLevel;
  difficultyLabel: string;
  usedHint: boolean;
  timeSpentSeconds: number;
  explanation: string;
  keyTakeaway: string;
  feedback?: RealtimeFeedback;
  abilityAfter: number;
}

export interface QuizSession {
  id: string;
  topic: string;
  category: string;
  subtopic?: string;
  startedAt: string;
  completedAt: string;
  totalQuestions: number;
  correctCount: number;
  accuracy: number;
  avgDifficulty: number;
  startDifficulty: DifficultyLevel;
  endDifficulty: DifficultyLevel;
  totalTimeSeconds: number;
  abilityBefore: number;
  abilityAfter: number;
  answers: AnsweredQuestion[];
  isSample?: boolean;
}

export interface TopicStat {
  topic: string;
  category: string;
  sessionsCount: number;
  totalAnswered: number;
  correctCount: number;
  accuracy: number;
  masteryScore: number;
  currentDifficulty: DifficultyLevel;
  avgDifficulty: number;
  lastPracticedAt: string;
  weakConcepts: string[];
  strongConcepts: string[];
  status: "Mastered" | "Building" | "Focus Area";
}

export interface StudyPlan {
  headline: string;
  priorityFocus: string;
  actionSteps: string[];
  recommendedTopic: string;
  recommendedDifficulty: DifficultyLevel;
  generatedAt: string;
}

export interface QuizConfig {
  topic: string;
  category: string;
  subtopic?: string;
  totalQuestions: number;
  startDifficulty: DifficultyLevel;
  learnerNotes?: string;
  weakConcepts?: string[];
}

export interface DifficultyShift {
  from: DifficultyLevel;
  to: DifficultyLevel;
  direction: "up" | "down" | "same";
  reason: string;
}
