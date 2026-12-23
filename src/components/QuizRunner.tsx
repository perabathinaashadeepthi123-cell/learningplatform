import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Minus,
  RotateCcw,
  Send,
  XCircle,
} from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  AnsweredQuestion,
  DifficultyLevel,
  DifficultyShift,
  GeneratedQuestion,
  QuizConfig,
  QuizSession,
  RealtimeFeedback,
  TutorMessage,
} from "../types";
import {
  DIFFICULTY_META,
  computeAdaptiveUpdate,
} from "../lib/adaptive";
import {
  fetchAdaptiveQuestion,
  fetchRealtimeFeedback,
  fetchTutorAnswer,
} from "../lib/api";

interface QuizRunnerProps {
  config: QuizConfig;
  initialAbility: number;
  onSessionComplete: (session: QuizSession) => void;
  onExit: () => void;
  onOpenAnalytics: () => void;
  onRetryConfig: (config: QuizConfig) => void;
}

const OPTION_KEYS = ["A", "B", "C", "D"];

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}m ${String(s).padStart(2, "0")}s` : `${s}s`;
}

export function QuizRunner({
  config,
  initialAbility,
  onSessionComplete,
  onExit,
  onOpenAnalytics,
  onRetryConfig,
}: QuizRunnerProps) {
  const [startedAt] = useState(() => new Date().toISOString());
  const [questionIndex, setQuestionIndex] = useState(1);
  const [currentDifficulty, setCurrentDifficulty] = useState<DifficultyLevel>(
    config.startDifficulty
  );
  const [ability, setAbility] = useState(initialAbility);
  const [consecutiveCorrect, setConsecutiveCorrect] = useState(0);
  const [consecutiveWrong, setConsecutiveWrong] = useState(0);

  const [question, setQuestion] = useState<GeneratedQuestion | null>(null);
  const [loadingQuestion, setLoadingQuestion] = useState(true);
  const [questionError, setQuestionError] = useState<string | null>(null);

  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [feedback, setFeedback] = useState<RealtimeFeedback | null>(null);
  const [loadingFeedback, setLoadingFeedback] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [lastShift, setLastShift] = useState<DifficultyShift | null>(null);
  const [nextDifficultyPending, setNextDifficultyPending] =
    useState<DifficultyLevel>(config.startDifficulty);

  const [tutorInput, setTutorInput] = useState("");
  const [tutorMessages, setTutorMessages] = useState<TutorMessage[]>([]);
  const [loadingTutor, setLoadingTutor] = useState(false);
  const [tutorError, setTutorError] = useState<string | null>(null);

  const [answers, setAnswers] = useState<AnsweredQuestion[]>([]);
  const [recentPrompts, setRecentPrompts] = useState<string[]>([]);
  const [weakConcepts, setWeakConcepts] = useState<string[]>(
    config.weakConcepts ?? []
  );

  const [completedSession, setCompletedSession] = useState<QuizSession | null>(
    null
  );
  const [expandedAnswerId, setExpandedAnswerId] = useState<string | null>(null);

  const loadTokenRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  const loadQuestion = async (
    targetIndex: number,
    targetDifficulty: DifficultyLevel,
    askedSoFar: string[],
    weakSoFar: string[]
  ) => {
    const token = ++loadTokenRef.current;
    setLoadingQuestion(true);
    setQuestionError(null);
    setSelectedIndex(null);
    setShowHint(false);
    setFeedback(null);
    setFeedbackError(null);
    setTutorMessages([]);
    setTutorInput("");
    setTutorError(null);
    setElapsedSeconds(0);

    try {
      const q = await fetchAdaptiveQuestion({
        topic: config.topic,
        subtopic: config.subtopic,
        difficulty: targetDifficulty,
        questionIndex: targetIndex,
        totalQuestions: config.totalQuestions,
        recentQuestions: askedSoFar,
        weakConcepts: weakSoFar,
        learnerNotes: config.learnerNotes,
      });
      if (loadTokenRef.current !== token) return;
      setQuestion(q);
      setCurrentDifficulty(q.difficulty);
    } catch (err) {
      if (loadTokenRef.current !== token) return;
      setQuestionError(
        err instanceof Error
          ? err.message
          : "Unable to generate the next question."
      );
    } finally {
      if (loadTokenRef.current === token) {
        setLoadingQuestion(false);
      }
    }
  };

  useEffect(() => {
    void loadQuestion(1, config.startDifficulty, [], config.weakConcepts ?? []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Quiet per-question elapsed timer
  useEffect(() => {
    if (loadingQuestion || questionError || selectedIndex !== null || completedSession) {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }
    timerRef.current = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [loadingQuestion, questionError, selectedIndex, completedSession]);

  const handleSelectOption = async (optIdx: number) => {
    if (!question || selectedIndex !== null || loadingQuestion) return;

    const timeSpent = Math.max(1, elapsedSeconds);
    const isCorrect = optIdx === question.correctIndex;
    setSelectedIndex(optIdx);

    const adaptive = computeAdaptiveUpdate({
      currentDifficulty,
      currentAbility: ability,
      isCorrect,
      usedHint: showHint,
      timeSpentSeconds: timeSpent,
      estimatedSeconds: question.estimatedSeconds,
      consecutiveCorrect,
      consecutiveWrong,
    });

    setAbility(adaptive.nextAbility);
    setConsecutiveCorrect(adaptive.nextConsecutiveCorrect);
    setConsecutiveWrong(adaptive.nextConsecutiveWrong);
    setNextDifficultyPending(adaptive.nextDifficulty);
    setLastShift(adaptive.shift);

    const updatedWeak = isCorrect
      ? weakConcepts.filter((c) => c !== question.concept)
      : Array.from(new Set([...weakConcepts, question.concept])).slice(-6);
    setWeakConcepts(updatedWeak);

    const answeredRecord: AnsweredQuestion = {
      id: `${Date.now()}-${questionIndex}`,
      question: question.question,
      concept: question.concept,
      options: question.options,
      selectedIndex: optIdx,
      correctIndex: question.correctIndex,
      isCorrect,
      difficulty: question.difficulty,
      difficultyLabel: question.difficultyLabel,
      usedHint: showHint,
      timeSpentSeconds: timeSpent,
      explanation: question.explanation,
      keyTakeaway: question.keyTakeaway,
      abilityAfter: adaptive.nextAbility,
    };

    setAnswers((prev) => [...prev, answeredRecord]);
    setRecentPrompts((prev) => [...prev, question.question]);

    // Fetch tailored real-time AI feedback
    setLoadingFeedback(true);
    setFeedbackError(null);
    try {
      const aiFeedback = await fetchRealtimeFeedback({
        topic: config.topic,
        concept: question.concept,
        question: question.question,
        options: question.options,
        selectedIndex: optIdx,
        correctIndex: question.correctIndex,
        difficulty: question.difficulty,
        timeSpentSeconds: timeSpent,
        streak: adaptive.nextConsecutiveCorrect,
      });
      setFeedback(aiFeedback);
      setAnswers((prev) =>
        prev.map((item) =>
          item.id === answeredRecord.id ? { ...item, feedback: aiFeedback } : item
        )
      );
    } catch (err) {
      setFeedbackError(
        err instanceof Error
          ? err.message
          : "Live feedback could not load. See the standard explanation below."
      );
    } finally {
      setLoadingFeedback(false);
    }
  };

  const handleNext = () => {
    if (selectedIndex === null) return;

    if (questionIndex >= config.totalQuestions) {
      const correctCount = answers.filter((a) => a.isCorrect).length;
      const totalTimeSeconds = answers.reduce(
        (sum, a) => sum + a.timeSpentSeconds,
        0
      );
      const avgDiff =
        answers.length > 0
          ? Number(
              (
                answers.reduce((sum, a) => sum + a.difficulty, 0) /
                answers.length
              ).toFixed(1)
            )
          : config.startDifficulty;

      const session: QuizSession = {
        id: `session-${Date.now()}`,
        topic: config.topic,
        category: config.category,
        subtopic: config.subtopic,
        startedAt,
        completedAt: new Date().toISOString(),
        totalQuestions: answers.length,
        correctCount,
        accuracy:
          answers.length > 0
            ? Math.round((correctCount / answers.length) * 100)
            : 0,
        avgDifficulty: avgDiff,
        startDifficulty: config.startDifficulty,
        endDifficulty: nextDifficultyPending,
        totalTimeSeconds,
        abilityBefore: initialAbility,
        abilityAfter: ability,
        answers,
      };
      setCompletedSession(session);
      onSessionComplete(session);
      return;
    }

    const nextIdx = questionIndex + 1;
    setQuestionIndex(nextIdx);
    setCurrentDifficulty(nextDifficultyPending);
    void loadQuestion(nextIdx, nextDifficultyPending, recentPrompts, weakConcepts);
  };

  const handleAskTutor = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = tutorInput.trim();
    if (!cleaned || !question || loadingTutor) return;

    const userMsg: TutorMessage = { role: "user", text: cleaned };
    const nextHistory = [...tutorMessages, userMsg];
    setTutorMessages(nextHistory);
    setTutorInput("");
    setLoadingTutor(true);
    setTutorError(null);

    try {
      const { answer } = await fetchTutorAnswer({
        topic: config.topic,
        concept: question.concept,
        question: question.question,
        explanation: question.explanation,
        learnerQuestion: cleaned,
        history: tutorMessages,
      });
      setTutorMessages((prev) => [...prev, { role: "assistant", text: answer }]);
    } catch (err) {
      setTutorError(
        err instanceof Error ? err.message : "Could not reach tutor right now."
      );
    } finally {
      setLoadingTutor(false);
    }
  };

  // Keyboard shortcuts (1-4 / A-D to answer, H for hint, Enter to continue)
  useEffect(() => {
    if (completedSession) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (loadingQuestion || !question) return;

      if (selectedIndex === null) {
        const key = e.key.toLowerCase();
        const keyMap: Record<string, number> = {
          "1": 0,
          a: 0,
          "2": 1,
          b: 1,
          "3": 2,
          c: 2,
          "4": 3,
          d: 3,
        };
        if (key in keyMap) {
          e.preventDefault();
          void handleSelectOption(keyMap[key]);
        } else if (key === "h") {
          e.preventDefault();
          setShowHint(true);
        }
      } else if (e.key === "Enter") {
        e.preventDefault();
        handleNext();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  // Completed Summary View
  if (completedSession) {
    const chartData = completedSession.answers.map((a, i) => ({
      step: `Q${i + 1}`,
      difficulty: a.difficulty,
      ability: a.abilityAfter,
      result: a.isCorrect ? "Correct" : "Review",
    }));

    const missedConcepts = Array.from(
      new Set(
        completedSession.answers
          .filter((a) => !a.isCorrect)
          .map((a) => a.concept)
      )
    );
    const strongConcepts = Array.from(
      new Set(
        completedSession.answers
          .filter((a) => a.isCorrect)
          .map((a) => a.concept)
      )
    ).filter((c) => !missedConcepts.includes(c));

    const abilityDelta = completedSession.abilityAfter - completedSession.abilityBefore;

    return (
      <div className="max-w-4xl mx-auto py-4 sm:py-8 space-y-8 animate-rise">
        <div className="bg-[#FFFFFF] border border-[#E5E9F0] rounded-xl p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <p className="text-xs font-medium text-[#1D4ED8]">
              Session complete · {completedSession.topic}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#111827]">
              You scored {completedSession.correctCount} out of{" "}
              {completedSession.totalQuestions} ({completedSession.accuracy}%)
            </h1>
            <p className="text-sm text-[#6B7280]">
              Difficulty moved from Level {completedSession.startDifficulty} to Level{" "}
              {completedSession.endDifficulty} (
              {DIFFICULTY_META[completedSession.endDifficulty].label}) in{" "}
              {formatSeconds(completedSession.totalTimeSeconds)}.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 border-t border-[#E5E9F0] pt-6 gap-6">
            <div>
              <p className="text-xs text-[#6B7280]">Accuracy</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[#111827] tabular-nums">
                {completedSession.accuracy}%
              </p>
            </div>
            <div>
              <p className="text-xs text-[#6B7280]">Mastery score</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[#111827] tabular-nums">
                {completedSession.abilityAfter}
                <span
                  className={`ml-1.5 text-xs font-medium ${
                    abilityDelta >= 0 ? "text-[#047857]" : "text-[#B45309]"
                  }`}
                >
                  {abilityDelta >= 0 ? `+${abilityDelta}` : abilityDelta}
                </span>
              </p>
            </div>
            <div>
              <p className="text-xs text-[#6B7280]">Avg difficulty</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[#111827] tabular-nums">
                {completedSession.avgDifficulty} / 5
              </p>
            </div>
            <div>
              <p className="text-xs text-[#6B7280]">Total time</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[#111827] tabular-nums">
                {formatSeconds(completedSession.totalTimeSeconds)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            {missedConcepts.length > 0 ? (
              <button
                type="button"
                onClick={() =>
                  onRetryConfig({
                    ...config,
                    weakConcepts: missedConcepts,
                    startDifficulty: completedSession.endDifficulty,
                    totalQuestions: Math.min(8, Math.max(5, missedConcepts.length * 2)),
                  })
                }
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                Practice Weak Concepts
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  onRetryConfig({
                    ...config,
                    startDifficulty: completedSession.endDifficulty,
                  })
                }
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors"
              >
                <ArrowRight className="w-4 h-4" />
                Start Next Adaptive Set
              </button>
            )}
            <button
              type="button"
              onClick={onOpenAnalytics}
              className="px-4 py-2.5 text-sm font-medium text-[#111827] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-lg transition-colors"
            >
              View Progress Analytics
            </button>
            <button
              type="button"
              onClick={onExit}
              className="px-3 py-2.5 text-sm font-medium text-[#6B7280] hover:text-[#111827] transition-colors"
            >
              Choose Another Topic
            </button>
          </div>
        </div>

        {/* Difficulty Progression Chart */}
        <div className="bg-[#FFFFFF] border border-[#E5E9F0] rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-lg font-semibold text-[#111827]">
              Difficulty adaptation curve
            </h2>
            <p className="text-xs text-[#6B7280]">
              Shows how question difficulty scaled across this session (Levels 1–5)
            </p>
          </div>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E9F0" vertical={false} />
                <XAxis dataKey="step" stroke="#6B7280" fontSize={12} tickLine={false} />
                <YAxis
                  domain={[1, 5]}
                  ticks={[1, 2, 3, 4, 5]}
                  stroke="#6B7280"
                  fontSize={12}
                  tickLine={false}
                  tickFormatter={(v) => `L${v}`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#FFFFFF",
                    borderColor: "#E5E9F0",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="difficulty"
                  name="Difficulty"
                  stroke="#1D4ED8"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: "#1D4ED8", strokeWidth: 0 }}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Concepts Overview */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-[#FFFFFF] border border-[#E5E9F0] rounded-xl p-6 space-y-3">
            <h3 className="font-display text-base font-semibold text-[#111827] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#047857]" />
              Strengths demonstrated
            </h3>
            {strongConcepts.length > 0 ? (
              <ul className="space-y-1.5 text-sm text-[#374151]">
                {strongConcepts.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-[#6B7280]">
                Keep going — mastered concepts will appear here once you hit them
                cleanly.
              </p>
            )}
          </div>

          <div className="bg-[#FFFFFF] border border-[#E5E9F0] rounded-xl p-6 space-y-3">
            <h3 className="font-display text-base font-semibold text-[#111827] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[#B45309]" />
              Concepts to revisit
            </h3>
            {missedConcepts.length > 0 ? (
              <ul className="space-y-1.5 text-sm text-[#374151]">
                {missedConcepts.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-[#6B7280]">
                Clean sweep — you answered every concept correctly in this session.
              </p>
            )}
          </div>
        </div>

        {/* Question-by-Question Review */}
        <div className="bg-[#FFFFFF] border border-[#E5E9F0] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E5E9F0]">
            <h2 className="font-display text-lg font-semibold text-[#111827]">
              Question review
            </h2>
          </div>
          <div className="divide-y divide-[#E5E9F0]">
            {completedSession.answers.map((ans, idx) => {
              const isOpen = expandedAnswerId === ans.id;
              return (
                <div key={ans.id}>
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedAnswerId(isOpen ? null : ans.id)
                    }
                    className="w-full px-6 py-4 flex items-start justify-between gap-4 text-left hover:bg-[#F8FAFC] transition-colors"
                  >
                    <div className="space-y-1 min-w-0">
                      <p className="text-xs text-[#6B7280]">
                        <span>Question {idx + 1}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{ans.concept}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span className="font-mono">
                          Level {ans.difficulty}
                        </span>
                      </p>
                      <p className="text-sm font-medium text-[#111827]">
                        {ans.question}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 pt-1">
                      {ans.isCorrect ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#047857]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Correct
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#B91C1C]">
                          <XCircle className="w-3.5 h-3.5" />
                          Review
                        </span>
                      )}
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 text-[#6B7280]" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[#6B7280]" />
                      )}
                    </div>
                  </button>
                  {isOpen && (
                    <div className="px-6 pb-5 pt-1 space-y-2 text-sm text-[#374151] bg-[#F8FAFC]">
                      <p>
                        <span className="font-medium text-[#111827]">
                          Your answer:
                        </span>{" "}
                        {OPTION_KEYS[ans.selectedIndex]}. {ans.options[ans.selectedIndex]}
                      </p>
                      {!ans.isCorrect && (
                        <p>
                          <span className="font-medium text-[#047857]">
                            Correct answer:
                          </span>{" "}
                          {OPTION_KEYS[ans.correctIndex]}. {ans.options[ans.correctIndex]}
                        </p>
                      )}
                      <p className="leading-relaxed text-[#4B5563]">
                        {ans.explanation}
                      </p>
                      {ans.keyTakeaway && (
                        <p className="text-xs font-medium text-[#1D4ED8]">
                          Takeaway: {ans.keyTakeaway}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  const progressPct =
    ((questionIndex - (selectedIndex !== null ? 0 : 1)) /
      config.totalQuestions) *
    100;

  return (
    <div className="max-w-3xl mx-auto py-4 sm:py-8 space-y-6">
      {/* Quiet Session Header & Progress Bar */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-[#4B5563]">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
            <span className="font-medium text-[#111827] truncate max-w-[200px] sm:max-w-none">
              {config.topic}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Q{questionIndex} / {config.totalQuestions}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-[#1D4ED8] font-medium">
              Level {currentDifficulty} {DIFFICULTY_META[currentDifficulty].label}
            </span>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div
              aria-label={`Difficulty ${currentDifficulty} of 5`}
              className="hidden sm:flex items-end gap-1 h-4"
            >
              {[1, 2, 3, 4, 5].map((lvl) => (
                <span
                  key={lvl}
                  style={{ height: `${6 + lvl * 2}px` }}
                  className={`w-1.5 rounded-[2px] transition-all duration-200 ${
                    lvl <= currentDifficulty
                      ? "bg-[#1D4ED8] shadow-[0_1px_0_#1e3a8a]"
                      : "bg-[#E2E8F0]"
                  }`}
                />
              ))}
            </div>
            <span className="font-mono text-xs tabular-nums text-[#6B7280]">
              {formatSeconds(elapsedSeconds)}
            </span>
            <button
              type="button"
              onClick={onExit}
              className="text-xs font-medium text-[#6B7280] hover:text-[#111827] transition-colors whitespace-nowrap"
            >
              End session
            </button>
          </div>
        </div>

        <div
          role="progressbar"
          aria-valuenow={Math.round(progressPct)}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-1.5 w-full bg-[#E5E9F0] rounded-full overflow-hidden"
        >
          <div
            className="h-full bg-[#1D4ED8] transition-all duration-300 ease-out"
            style={{ width: `${Math.max(4, progressPct)}%` }}
          />
        </div>
      </div>

      {/* Main Question Surface */}
      <div
        key={`qcard-${questionIndex}`}
        className="surface-3d animate-card-3d bg-[#FFFFFF] border border-[#E5E9F0] rounded-xl p-6 sm:p-8 space-y-6"
      >
        {loadingQuestion ? (
          <div className="space-y-5 py-4" aria-busy="true" aria-live="polite">
            <p className="text-xs font-medium text-[#1D4ED8]">
              Preparing a Level {currentDifficulty} ({DIFFICULTY_META[currentDifficulty].label}) question for {config.topic}...
            </p>
            <div className="h-6 bg-[#F1F5F9] rounded-md w-4/5 animate-pulse" />
            <div className="h-6 bg-[#F1F5F9] rounded-md w-2/3 animate-pulse" />
            <div className="space-y-3 pt-3">
              {[0, 1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-14 bg-[#F8FAFC] border border-[#E5E9F0] rounded-lg animate-pulse"
                />
              ))}
            </div>
          </div>
        ) : questionError ? (
          <div className="py-8 text-center space-y-4">
            <AlertCircle className="w-8 h-8 text-[#B91C1C] mx-auto" />
            <div className="space-y-1 max-w-md mx-auto">
              <h2 className="font-display text-lg font-semibold text-[#111827]">
                Couldn't load this question
              </h2>
              <p className="text-sm text-[#4B5563]">{questionError}</p>
            </div>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() =>
                  void loadQuestion(
                    questionIndex,
                    currentDifficulty,
                    recentPrompts,
                    weakConcepts
                  )
                }
                className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors"
              >
                Try Again
              </button>
              <button
                type="button"
                onClick={onExit}
                className="px-4 py-2 text-sm font-medium text-[#4B5563] hover:text-[#111827]"
              >
                Back to Practice
              </button>
            </div>
          </div>
        ) : question ? (
          <>
            {/* Concept Metadata + Hint Trigger */}
            <div className="flex items-start justify-between gap-4">
              <p className="text-xs font-medium text-[#6B7280]">
                <span>Concept</span>
                <span className="mx-1.5" aria-hidden="true">·</span>
                <span className="text-[#111827]">{question.concept}</span>
              </p>
              {selectedIndex === null && (
                <button
                  type="button"
                  onClick={() => setShowHint((h) => !h)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4B5563] hover:text-[#1D4ED8] transition-colors shrink-0"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  {showHint ? "Hide hint" : "Show hint"}
                </button>
              )}
            </div>

            {/* Question Prompt */}
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#111827] leading-snug">
              {question.question}
            </h2>

            {/* Optional Hint */}
            {showHint && (
              <div className="p-4 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-sm text-[#1E3A8A] leading-relaxed">
                <span className="font-semibold">Hint: </span>
                {question.hint}
              </div>
            )}

            {/* Answer Choices */}
            <div className="space-y-3" role="radiogroup" aria-label="Answer options">
              {question.options.map((opt, idx) => {
                const isSelected = selectedIndex === idx;
                const isCorrectOpt = idx === question.correctIndex;
                const answered = selectedIndex !== null;

                let stateClass =
                  "border-[#E5E9F0] bg-[#FFFFFF] hover:border-[#93C5FD] hover:bg-[#F8FAFC] text-[#111827]";
                let labelBadge: React.ReactNode = null;

                if (answered) {
                  if (isCorrectOpt) {
                    stateClass =
                      "border-[#059669] bg-[#ECFDF5] text-[#064E3B]";
                    labelBadge = (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#047857] shrink-0">
                        <CheckCircle2 className="w-4 h-4" />
                        Correct
                      </span>
                    );
                  } else if (isSelected && !isCorrectOpt) {
                    stateClass =
                      "border-[#DC2626] bg-[#FEF2F2] text-[#7F1D1D]";
                    labelBadge = (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B91C1C] shrink-0">
                        <XCircle className="w-4 h-4" />
                        Your choice
                      </span>
                    );
                  } else {
                    stateClass =
                      "border-[#E5E9F0] bg-[#F9FAFB] text-[#6B7280] opacity-80";
                  }
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={answered}
                    onClick={() => void handleSelectOption(idx)}
                    className={`w-full min-h-[56px] px-4 py-3.5 rounded-lg border text-left flex items-center justify-between gap-4 ${stateClass} ${
                      answered ? "cursor-default" : "option-3d"
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="font-mono text-xs font-semibold mt-0.5 w-6 h-6 rounded-md bg-[#F1F5F9] text-[#334155] flex items-center justify-center shrink-0">
                        {OPTION_KEYS[idx]}
                      </span>
                      <span className="text-sm sm:text-[15px] leading-snug">
                        {opt}
                      </span>
                    </div>
                    {labelBadge}
                  </button>
                );
              })}
            </div>

            {selectedIndex === null && (
              <p className="text-xs text-[#9CA3AF]">
                Tip: press keys A–D (or 1–4) to answer, H for a hint.
              </p>
            )}
          </>
        ) : null}
      </div>

      {/* Real-Time AI Feedback Panel */}
      {selectedIndex !== null && question && (
        <div className="surface-3d bg-[#FFFFFF] border border-[#E5E9F0] rounded-xl p-6 sm:p-8 space-y-5 animate-card-3d">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {selectedIndex === question.correctIndex ? (
                <>
                  <CheckCircle2 className="w-5 h-5 text-[#047857]" />
                  <h3 className="font-display text-lg font-semibold text-[#065F46]">
                    Correct answer
                  </h3>
                </>
              ) : (
                <>
                  <XCircle className="w-5 h-5 text-[#B91C1C]" />
                  <h3 className="font-display text-lg font-semibold text-[#991B1B]">
                    Not quite — let's unpack it
                  </h3>
                </>
              )}
            </div>

            {lastShift && (
              <div
                className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                  lastShift.direction === "up"
                    ? "text-[#047857]"
                    : lastShift.direction === "down"
                      ? "text-[#B45309]"
                      : "text-[#4B5563]"
                }`}
              >
                {lastShift.direction === "up" && (
                  <ArrowUpRight className="w-4 h-4" />
                )}
                {lastShift.direction === "down" && (
                  <ArrowDownRight className="w-4 h-4" />
                )}
                {lastShift.direction === "same" && <Minus className="w-4 h-4" />}
                <span>
                  Next: Level {lastShift.to}{" "}
                  {DIFFICULTY_META[lastShift.to].label}
                </span>
              </div>
            )}
          </div>

          {loadingFeedback ? (
            <div className="space-y-2.5">
              <div className="h-4 bg-[#F1F5F9] rounded w-3/4 animate-pulse" />
              <div className="h-4 bg-[#F1F5F9] rounded w-full animate-pulse" />
              <div className="h-4 bg-[#F1F5F9] rounded w-5/6 animate-pulse" />
            </div>
          ) : (
            <div className="space-y-4 text-sm text-[#374151] leading-relaxed">
              {feedback ? (
                <>
                  <p className="font-medium text-[#111827]">
                    {feedback.summary}
                  </p>
                  <p>{feedback.whySelected}</p>
                  <div className="pt-3 border-t border-[#E5E9F0] grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <p className="text-xs font-semibold text-[#1D4ED8] mb-1">
                        Memory tip
                      </p>
                      <p className="text-sm text-[#4B5563]">
                        {feedback.conceptTip}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[#374151] mb-1">
                        Next step
                      </p>
                      <p className="text-sm text-[#4B5563]">
                        {feedback.nextStepAdvice}
                      </p>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <p>{question.explanation}</p>
                  {question.keyTakeaway && (
                    <p className="text-[#1D4ED8] font-medium">
                      Key takeaway: {question.keyTakeaway}
                    </p>
                  )}
                  {feedbackError && (
                    <p className="text-xs text-[#B45309]">{feedbackError}</p>
                  )}
                </>
              )}

              {lastShift && (
                <p className="text-xs text-[#6B7280] pt-1">
                  Adaptive pacing: {lastShift.reason}
                </p>
              )}
            </div>
          )}

          {/* Inline Follow-Up AI Tutor */}
          <div className="pt-4 border-t border-[#E5E9F0] space-y-3">
            <p className="text-xs font-medium text-[#6B7280]">
              Have a question about this answer? Ask the tutor directly.
            </p>

            {tutorMessages.length > 0 && (
              <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                {tutorMessages.map((msg, i) => (
                  <div
                    key={i}
                    className={`text-sm leading-relaxed rounded-lg px-3.5 py-2.5 ${
                      msg.role === "user"
                        ? "bg-[#EFF6FF] text-[#1E3A8A] ml-6"
                        : "bg-[#F8FAFC] text-[#1F2937] mr-6 border border-[#E5E9F0]"
                    }`}
                  >
                    <span className="block text-[11px] font-medium opacity-70 mb-0.5">
                      {msg.role === "user" ? "You" : "Tutor"}
                    </span>
                    {msg.text}
                  </div>
                ))}
              </div>
            )}

            {tutorError && (
              <p className="text-xs text-[#B91C1C]">{tutorError}</p>
            )}

            <form onSubmit={handleAskTutor} className="flex items-center gap-2">
              <input
                type="text"
                value={tutorInput}
                onChange={(e) => setTutorInput(e.target.value)}
                placeholder="e.g., Give me a simpler analogy or explain option B"
                className="flex-1 h-10 px-3 text-sm bg-[#F9FAFB] border border-[#D1D5DB] rounded-lg text-[#111827] placeholder:text-[#9CA3AF] focus:bg-white focus:border-[#1D4ED8] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!tutorInput.trim() || loadingTutor}
                className="h-10 px-3.5 inline-flex items-center gap-1.5 text-sm font-medium text-[#111827] bg-[#F1F5F9] hover:bg-[#E2E8F0] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                {loadingTutor ? "Thinking..." : "Ask"}
              </button>
            </form>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="button"
              onClick={handleNext}
              className="btn-3d inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
            >
              {questionIndex >= config.totalQuestions
                ? "View Results"
                : "Next Question"}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
