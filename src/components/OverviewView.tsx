import { useState } from "react";
import { ArrowRight, ChevronRight } from "lucide-react";
import type {
  AppView,
  DifficultyLevel,
  QuizConfig,
  QuizSession,
  TopicStat,
} from "../types";
import { CURATED_TOPICS } from "../lib/topics";
import { DIFFICULTY_META } from "../lib/adaptive";
import { SafeImage } from "./SafeImage";
import { KnowledgeSculpture3D } from "./KnowledgeSculpture3D";
import { TiltCard3D } from "./TiltCard3D";

interface OverviewViewProps {
  sessions: QuizSession[];
  topicStats: TopicStat[];
  streak: number;
  onStartQuiz: (config: QuizConfig) => void;
  onNavigate: (view: AppView) => void;
}

export function OverviewView({
  sessions,
  topicStats,
  streak,
  onStartQuiz,
  onNavigate,
}: OverviewViewProps) {
  const [customTopic, setCustomTopic] = useState("");
  const [questionCount, setQuestionCount] = useState(8);
  const [startDifficulty, setStartDifficulty] = useState<DifficultyLevel>(2);

  const featuredTopics = CURATED_TOPICS.filter((t) => t.featured);
  const additionalTopics = CURATED_TOPICS.filter((t) => !t.featured);

  const totalAnswered = sessions.reduce((sum, s) => sum + s.totalQuestions, 0);
  const totalCorrect = sessions.reduce((sum, s) => sum + s.correctCount, 0);
  const overallAccuracy =
    totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : null;
  const avgLevel =
    sessions.length > 0
      ? (
          sessions.reduce((sum, s) => sum + s.avgDifficulty, 0) / sessions.length
        ).toFixed(1)
      : null;

  const statByTopic = new Map(topicStats.map((s) => [s.topic.toLowerCase(), s]));

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customTopic.trim();
    if (!cleaned) return;
    onStartQuiz({
      topic: cleaned,
      category: "Custom",
      totalQuestions: questionCount,
      startDifficulty,
    });
  };

  return (
    <div className="space-y-14 sm:space-y-16 pb-16">
      {/* Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch pt-4 sm:pt-8">
        <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
          <div className="space-y-4">
            <p className="text-sm font-medium text-[#1D4ED8]">
              Adaptive AI study workspace
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-[#111827] leading-[1.08] max-w-xl">
              Master any subject at the right pace.
            </h1>
            <p className="text-base sm:text-lg text-[#4B5563] leading-relaxed max-w-lg">
              Folio writes tailored quiz questions in real time, adjusts
              difficulty after every answer, and turns your mistakes into clear
              explanations you remember.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <button
              type="button"
              onClick={() => onNavigate("practice")}
              className="btn-3d inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg whitespace-nowrap shrink-0"
            >
              Start Adaptive Quiz
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate("analytics")}
              className="px-2 py-3 text-sm font-medium text-[#374151] hover:text-[#111827] underline underline-offset-4 decoration-[#CBD5E1] hover:decoration-[#111827] transition-colors whitespace-nowrap shrink-0"
            >
              View Progress Analytics
            </button>
          </div>
        </div>

        <div className="lg:col-span-6">
          <KnowledgeSculpture3D
            level={avgLevel !== null ? Number(avgLevel) : 2.5}
            accuracy={overallAccuracy}
            className="w-full h-[320px] sm:h-[380px] lg:h-[400px]"
          />
        </div>
      </section>

      {/* Full-Width 4-Column Summary Strip */}
      <section aria-label="Study snapshot" className="surface-3d bg-[#FFFFFF] rounded-xl border border-[#E5E9F0]">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#E5E9F0]">
          <div className="p-6">
            <p className="text-xs font-medium text-[#6B7280]">Questions answered</p>
            <p className="mt-2 font-mono text-2xl sm:text-3xl font-semibold text-[#111827] tabular-nums">
              {totalAnswered}
            </p>
            <p className="mt-1 text-xs text-[#6B7280]">
              {sessions.length === 1
                ? "Across 1 session"
                : `Across ${sessions.length} sessions`}
            </p>
          </div>

          <div className="p-6 border-l border-[#E5E9F0] lg:border-l-0">
            <p className="text-xs font-medium text-[#6B7280]">Overall accuracy</p>
            <p className="mt-2 font-mono text-2xl sm:text-3xl font-semibold text-[#111827] tabular-nums">
              {overallAccuracy !== null ? `${overallAccuracy}%` : "—"}
            </p>
            <p className="mt-1 text-xs text-[#6B7280]">
              {overallAccuracy !== null
                ? `${totalCorrect} correct answers`
                : "Complete a quiz to track"}
            </p>
          </div>

          <div className="p-6">
            <p className="text-xs font-medium text-[#6B7280]">Average difficulty</p>
            <p className="mt-2 font-mono text-2xl sm:text-3xl font-semibold text-[#111827] tabular-nums">
              {avgLevel !== null ? `${avgLevel} / 5` : "Auto"}
            </p>
            <p className="mt-1 text-xs text-[#6B7280]">
              {avgLevel !== null
                ? "Adapts question by question"
                : "Calibrates on your first quiz"}
            </p>
          </div>

          <div className="p-6 border-l border-[#E5E9F0] lg:border-l-0">
            <p className="text-xs font-medium text-[#6B7280]">Active study streak</p>
            <p className="mt-2 font-mono text-2xl sm:text-3xl font-semibold text-[#111827] tabular-nums">
              {streak} {streak === 1 ? "day" : "days"}
            </p>
            <p className="mt-1 text-xs text-[#6B7280]">
              {streak > 0 ? "Keep your momentum going" : "Study today to start a streak"}
            </p>
          </div>
        </div>
      </section>

      {/* Custom Topic Quick Launch */}
      <section className="surface-3d bg-[#FFFFFF] border border-[#E5E9F0] rounded-xl p-6 sm:p-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
          <div className="space-y-1">
            <h2 className="font-display text-2xl font-semibold text-[#111827]">
              Study any custom topic
            </h2>
            <p className="text-sm text-[#6B7280]">
              Type a chapter, concept, or exam subject and Folio will build an
              adaptive quiz instantly.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleCustomSubmit}
          className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end"
        >
          <div className="md:col-span-5">
            <label
              htmlFor="overview-custom-topic"
              className="block text-xs font-medium text-[#374151] mb-1.5"
            >
              Topic or concept
            </label>
            <input
              id="overview-custom-topic"
              type="text"
              value={customTopic}
              onChange={(e) => setCustomTopic(e.target.value)}
              placeholder="e.g., Organic chemistry stereochemistry, Python async"
              className="w-full h-11 px-3.5 text-sm bg-[#F9FAFB] border border-[#D1D5DB] rounded-lg text-[#111827] placeholder:text-[#9CA3AF] focus:bg-white focus:border-[#1D4ED8] focus:outline-none transition-colors"
            />
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="overview-q-count"
              className="block text-xs font-medium text-[#374151] mb-1.5"
            >
              Questions
            </label>
            <select
              id="overview-q-count"
              value={questionCount}
              onChange={(e) => setQuestionCount(Number(e.target.value))}
              className="w-full h-11 px-3 text-sm bg-[#F9FAFB] border border-[#D1D5DB] rounded-lg text-[#111827] focus:bg-white focus:border-[#1D4ED8] focus:outline-none"
            >
              <option value={5}>5 questions</option>
              <option value={8}>8 questions</option>
              <option value={12}>12 questions</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <label
              htmlFor="overview-difficulty"
              className="block text-xs font-medium text-[#374151] mb-1.5"
            >
              Starting difficulty
            </label>
            <select
              id="overview-difficulty"
              value={startDifficulty}
              onChange={(e) =>
                setStartDifficulty(Number(e.target.value) as DifficultyLevel)
              }
              className="w-full h-11 px-3 text-sm bg-[#F9FAFB] border border-[#D1D5DB] rounded-lg text-[#111827] focus:bg-white focus:border-[#1D4ED8] focus:outline-none"
            >
              {([1, 2, 3, 4, 5] as DifficultyLevel[]).map((level) => (
                <option key={level} value={level}>
                  Level {level} — {DIFFICULTY_META[level].label}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={!customTopic.trim()}
              className="btn-3d w-full h-11 px-4 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-[#CBD5E1] disabled:text-[#64748B] disabled:shadow-none rounded-lg whitespace-nowrap"
            >
              Begin Quiz
            </button>
          </div>
        </form>
      </section>

      {/* Featured Visual Study Tracks */}
      <section className="space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#111827]">
              Featured study tracks
            </h2>
            <p className="text-sm text-[#6B7280]">
              Choose a core subject and start right at your calibrated level.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("practice")}
            className="text-sm font-medium text-[#1D4ED8] hover:text-[#1E40AF] whitespace-nowrap shrink-0"
          >
            All tracks
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {featuredTopics.map((topic) => {
            const stat = statByTopic.get(topic.name.toLowerCase());
            const nextDiff = stat ? stat.currentDifficulty : topic.defaultDifficulty;
            return (
              <TiltCard3D key={topic.id} maxTilt={5} className="rounded-xl flex">
                <button
                  type="button"
                  onClick={() =>
                    onStartQuiz({
                      topic: topic.name,
                      category: topic.category,
                      totalQuestions: 8,
                      startDifficulty: nextDiff,
                      weakConcepts: stat?.weakConcepts ?? [],
                    })
                  }
                  className="group surface-3d w-full text-left bg-[#FFFFFF] border border-[#E5E9F0] hover:border-[#93C5FD] rounded-xl overflow-hidden transition-colors duration-150 flex flex-col"
                >
                  <div className="aspect-[4/3] overflow-hidden bg-[#F1F5F9]">
                    <SafeImage
                      src={topic.image ?? ""}
                      alt={topic.imageAlt ?? topic.name}
                      fallbackLabel={topic.name}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                    />
                  </div>
                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-1.5">
                      <p className="text-xs text-[#6B7280]">
                        <span>{topic.category}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>
                          Level {nextDiff} {DIFFICULTY_META[nextDiff].label}
                        </span>
                        {stat && (
                          <>
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums text-[#1D4ED8]">
                              {stat.masteryScore}% mastery
                            </span>
                          </>
                        )}
                      </p>
                      <h3 className="font-display text-lg font-semibold text-[#111827] group-hover:text-[#1D4ED8] transition-colors">
                        {topic.name}
                      </h3>
                      <p className="text-sm text-[#4B5563] leading-relaxed">
                        {topic.description}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-sm font-medium text-[#1D4ED8]">
                      {stat ? "Continue track" : "Start track"}
                      <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </button>
              </TiltCard3D>
            );
          })}
        </div>
      </section>

      {/* Additional Subjects — Clean Typographic List */}
      <section className="space-y-4">
        <h2 className="font-display text-xl font-semibold text-[#111827]">
          More subjects
        </h2>
        <div className="bg-[#FFFFFF] border border-[#E5E9F0] rounded-xl divide-y divide-[#E5E9F0]">
          {additionalTopics.map((topic) => {
            const stat = statByTopic.get(topic.name.toLowerCase());
            const nextDiff = stat ? stat.currentDifficulty : topic.defaultDifficulty;
            return (
              <button
                key={topic.id}
                type="button"
                onClick={() =>
                  onStartQuiz({
                    topic: topic.name,
                    category: topic.category,
                    totalQuestions: 8,
                    startDifficulty: nextDiff,
                    weakConcepts: stat?.weakConcepts ?? [],
                  })
                }
                className="w-full px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-left hover:bg-[#F8FAFC] transition-colors duration-150"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-medium text-[#111827]">{topic.name}</span>
                    <span className="text-xs text-[#6B7280]">
                      {topic.category}
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      {topic.subtopics.slice(0, 2).join(", ")}
                    </span>
                  </div>
                  <p className="text-sm text-[#6B7280] truncate">{topic.description}</p>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <span className="text-xs font-mono tabular-nums text-[#4B5563]">
                    {stat
                      ? `${stat.accuracy}% acc · L${nextDiff}`
                      : `Start L${nextDiff}`}
                  </span>
                  <span className="text-sm font-medium text-[#1D4ED8] whitespace-nowrap">
                    Practice
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
