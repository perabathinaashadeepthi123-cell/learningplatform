import { useState } from "react";
import { ArrowRight, BookOpen } from "lucide-react";
import type {
  DifficultyLevel,
  QuizConfig,
  QuizSession,
  TopicStat,
} from "../types";
import { CURATED_TOPICS } from "../lib/topics";
import { DIFFICULTY_META } from "../lib/adaptive";
import { fetchCustomTopicTrack } from "../lib/api";
import { getTopicAbility } from "../lib/storage";
import { QuizRunner } from "./QuizRunner";

interface PracticeViewProps {
  sessions: QuizSession[];
  topicStats: TopicStat[];
  activeConfig: QuizConfig | null;
  quizKey: number;
  onStartQuiz: (config: QuizConfig) => void;
  onExitQuiz: () => void;
  onSessionComplete: (session: QuizSession) => void;
  onOpenAnalytics: () => void;
}

export function PracticeView({
  sessions,
  topicStats,
  activeConfig,
  quizKey,
  onStartQuiz,
  onExitQuiz,
  onSessionComplete,
  onOpenAnalytics,
}: PracticeViewProps) {
  const [selectedTopicId, setSelectedTopicId] = useState<string>(
    CURATED_TOPICS[0].id
  );
  const [selectedSubtopic, setSelectedSubtopic] = useState<string>("");
  const [mode, setMode] = useState<"curated" | "custom">("curated");

  const [customTopic, setCustomTopic] = useState("");
  const [customNotes, setCustomNotes] = useState("");
  const [suggestedSubtopics, setSuggestedSubtopics] = useState<string[]>([]);
  const [buildingOutline, setBuildingOutline] = useState(false);
  const [outlineError, setOutlineError] = useState<string | null>(null);

  const [totalQuestions, setTotalQuestions] = useState<number>(8);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(2);
  const [useRecommendedDiff, setUseRecommendedDiff] = useState(true);

  if (activeConfig) {
    return (
      <QuizRunner
        key={quizKey}
        config={activeConfig}
        initialAbility={getTopicAbility(sessions, activeConfig.topic)}
        onSessionComplete={onSessionComplete}
        onExit={onExitQuiz}
        onOpenAnalytics={onOpenAnalytics}
        onRetryConfig={(next) => onStartQuiz(next)}
      />
    );
  }

  const chosenTopic =
    CURATED_TOPICS.find((t) => t.id === selectedTopicId) ?? CURATED_TOPICS[0];
  const existingStat = topicStats.find(
    (s) => s.topic.toLowerCase() === chosenTopic.name.toLowerCase()
  );
  const effectiveDiff =
    mode === "curated" && useRecommendedDiff
      ? existingStat
        ? existingStat.currentDifficulty
        : chosenTopic.defaultDifficulty
      : difficulty;

  const handleGenerateOutline = async () => {
    const cleaned = customTopic.trim();
    if (!cleaned || buildingOutline) return;
    setBuildingOutline(true);
    setOutlineError(null);
    try {
      const outline = await fetchCustomTopicTrack(cleaned);
      setCustomTopic(outline.topicName);
      setSuggestedSubtopics(outline.subtopics);
      setDifficulty(outline.startingDifficulty);
      setUseRecommendedDiff(false);
    } catch (err) {
      setOutlineError(
        err instanceof Error
          ? err.message
          : "Could not suggest subtopics right now."
      );
    } finally {
      setBuildingOutline(false);
    }
  };

  const handleLaunch = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "curated") {
      onStartQuiz({
        topic: chosenTopic.name,
        category: chosenTopic.category,
        subtopic: selectedSubtopic || undefined,
        totalQuestions,
        startDifficulty: effectiveDiff,
        weakConcepts: existingStat?.weakConcepts ?? [],
      });
    } else {
      const cleaned = customTopic.trim();
      if (!cleaned) return;
      onStartQuiz({
        topic: cleaned,
        category: "Custom",
        subtopic: selectedSubtopic || undefined,
        totalQuestions,
        startDifficulty: difficulty,
        learnerNotes: customNotes.trim() || undefined,
      });
    }
  };

  return (
    <div className="max-w-4xl mx-auto py-4 sm:py-8 space-y-8 pb-16">
      <div className="space-y-2">
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#111827]">
          Configure an adaptive quiz
        </h1>
        <p className="text-base text-[#4B5563]">
          Pick a subject or paste your own study notes. Questions adjust
          difficulty automatically as you respond.
        </p>
      </div>

      {/* Mode Switch */}
      <div className="inline-flex items-center gap-1 p-1 bg-[#EAEFF5] rounded-lg">
        <button
          type="button"
          onClick={() => {
            setMode("curated");
            setSelectedSubtopic("");
          }}
          className={`px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
            mode === "curated"
              ? "bg-[#FFFFFF] text-[#111827] shadow-xs"
              : "text-[#4B5563] hover:text-[#111827]"
          }`}
        >
          Study Tracks
        </button>
        <button
          type="button"
          onClick={() => {
            setMode("custom");
            setSelectedSubtopic("");
          }}
          className={`px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
            mode === "custom"
              ? "bg-[#FFFFFF] text-[#111827] shadow-xs"
              : "text-[#4B5563] hover:text-[#111827]"
          }`}
        >
          Custom Topic & Notes
        </button>
      </div>

      <form
        onSubmit={handleLaunch}
        className="surface-3d bg-[#FFFFFF] border border-[#E5E9F0] rounded-xl p-6 sm:p-8 space-y-8"
      >
        {mode === "curated" ? (
          <div className="space-y-6">
            <div className="space-y-2">
              <label className="block text-sm font-semibold text-[#111827]">
                1. Choose a subject
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {CURATED_TOPICS.map((t) => {
                  const isSelected = t.id === selectedTopicId;
                  const stat = topicStats.find(
                    (s) => s.topic.toLowerCase() === t.name.toLowerCase()
                  );
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setSelectedTopicId(t.id);
                        setSelectedSubtopic("");
                        setUseRecommendedDiff(true);
                      }}
                      className={`p-4 rounded-lg border text-left transition-colors duration-150 ${
                        isSelected
                          ? "border-[#1D4ED8] bg-[#EFF6FF]"
                          : "border-[#E5E9F0] hover:border-[#CBD5E1] bg-[#FFFFFF]"
                      }`}
                    >
                      <p className="text-xs text-[#6B7280]">
                        {t.category}
                        {stat && (
                          <>
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums text-[#1D4ED8]">
                              {stat.masteryScore}% mastery
                            </span>
                          </>
                        )}
                      </p>
                      <p className="mt-0.5 text-sm font-semibold text-[#111827]">
                        {t.name}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-sm font-semibold text-[#111827]">
                2. Focus subtopic (optional)
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedSubtopic("")}
                  className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors ${
                    selectedSubtopic === ""
                      ? "border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]"
                      : "border-[#E5E9F0] text-[#4B5563] hover:text-[#111827]"
                  }`}
                >
                  Mixed review
                </button>
                {chosenTopic.subtopics.map((sub) => (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => setSelectedSubtopic(sub)}
                    className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors ${
                      selectedSubtopic === sub
                        ? "border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]"
                        : "border-[#E5E9F0] text-[#4B5563] hover:text-[#111827]"
                    }`}
                  >
                    {sub}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="space-y-1.5">
              <label
                htmlFor="custom-topic-input"
                className="block text-sm font-semibold text-[#111827]"
              >
                Topic or exam goal
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  id="custom-topic-input"
                  type="text"
                  value={customTopic}
                  onChange={(e) => setCustomTopic(e.target.value)}
                  placeholder="e.g., Microeconomics elasticity, SQL window functions, French Revolution"
                  className="flex-1 h-11 px-3.5 text-sm bg-[#F9FAFB] border border-[#D1D5DB] rounded-lg text-[#111827] placeholder:text-[#9CA3AF] focus:bg-white focus:border-[#1D4ED8] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleGenerateOutline()}
                  disabled={!customTopic.trim() || buildingOutline}
                  className="h-11 px-4 text-sm font-medium text-[#111827] bg-[#F1F5F9] hover:bg-[#E2E8F0] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  {buildingOutline ? "Suggesting..." : "Suggest subtopics"}
                </button>
              </div>
              {outlineError && (
                <p className="text-xs text-[#B91C1C]">{outlineError}</p>
              )}
            </div>

            {suggestedSubtopics.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#6B7280]">
                  Suggested focus areas (optional)
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedSubtopic("")}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      selectedSubtopic === ""
                        ? "border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]"
                        : "border-[#E5E9F0] text-[#4B5563]"
                    }`}
                  >
                    All subtopics
                  </button>
                  {suggestedSubtopics.map((sub) => (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => setSelectedSubtopic(sub)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                        selectedSubtopic === sub
                          ? "border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]"
                          : "border-[#E5E9F0] text-[#4B5563]"
                      }`}
                    >
                      {sub}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="custom-notes-input"
                className="block text-sm font-semibold text-[#111827]"
              >
                Paste study notes (optional)
              </label>
              <textarea
                id="custom-notes-input"
                rows={4}
                value={customNotes}
                onChange={(e) => setCustomNotes(e.target.value)}
                maxLength={2500}
                placeholder="Paste key definitions, lecture bullet points, or a textbook paragraph so questions test your exact material."
                className="w-full p-3.5 text-sm bg-[#F9FAFB] border border-[#D1D5DB] rounded-lg text-[#111827] placeholder:text-[#9CA3AF] focus:bg-white focus:border-[#1D4ED8] focus:outline-none resize-y"
              />
              <p className="text-xs text-[#6B7280] font-mono tabular-nums text-right">
                {customNotes.length} / 2500 chars
              </p>
            </div>
          </div>
        )}

        {/* Session Length & Starting Difficulty */}
        <div className="pt-6 border-t border-[#E5E9F0] grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div className="space-y-2">
            <p className="text-sm font-semibold text-[#111827]">
              Session length
            </p>
            <div className="grid grid-cols-3 gap-2">
              {[5, 8, 12].map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => setTotalQuestions(count)}
                  className={`h-10 rounded-lg border text-sm font-medium transition-colors font-mono tabular-nums ${
                    totalQuestions === count
                      ? "border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]"
                      : "border-[#E5E9F0] text-[#4B5563] hover:text-[#111827]"
                  }`}
                >
                  {count} Qs
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-[#111827]">
                Starting difficulty
              </p>
              {mode === "curated" && (
                <button
                  type="button"
                  onClick={() => setUseRecommendedDiff((v) => !v)}
                  className="text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF]"
                >
                  {useRecommendedDiff ? "Pick manually" : "Use recommended"}
                </button>
              )}
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {([1, 2, 3, 4, 5] as DifficultyLevel[]).map((level) => {
                const isActive = effectiveDiff === level;
                return (
                  <button
                    key={level}
                    type="button"
                    onClick={() => {
                      setUseRecommendedDiff(false);
                      setDifficulty(level);
                    }}
                    title={DIFFICULTY_META[level].description}
                    className={`h-10 rounded-lg border text-xs font-mono font-medium transition-colors ${
                      isActive
                        ? "border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]"
                        : "border-[#E5E9F0] text-[#4B5563] hover:text-[#111827]"
                    }`}
                  >
                    L{level}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-[#6B7280]">
              Level {effectiveDiff} — {DIFFICULTY_META[effectiveDiff].label}:{" "}
              {DIFFICULTY_META[effectiveDiff].description}
            </p>
          </div>
        </div>

        <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-[#6B7280]">
            <BookOpen className="w-4 h-4 text-[#1D4ED8] shrink-0" />
            <span>
              Questions adapt upward after strong streaks and gently step down
              when you need reinforcement.
            </span>
          </div>
          <button
            type="submit"
            disabled={mode === "custom" && !customTopic.trim()}
            className="btn-3d inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-[#CBD5E1] disabled:text-[#64748B] disabled:shadow-none rounded-lg whitespace-nowrap shrink-0"
          >
            Start Adaptive Quiz
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
}
