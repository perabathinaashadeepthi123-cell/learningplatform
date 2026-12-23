import { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  QuizConfig,
  QuizSession,
  StudyPlan,
} from "../types";
import { computeTopicStats } from "../lib/storage";
import { fetchStudyPlan } from "../lib/api";
import { DIFFICULTY_META, clampDifficulty } from "../lib/adaptive";
import { TiltCard3D } from "./TiltCard3D";

interface AnalyticsViewProps {
  sessions: QuizSession[];
  studyPlan: StudyPlan | null;
  onUpdateStudyPlan: (plan: StudyPlan | null) => void;
  onStartQuiz: (config: QuizConfig) => void;
  onLoadSampleData: () => void;
  onClearSampleData: () => void;
}

type RangeFilter = "all" | "7d" | "30d";

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function AnalyticsView({
  sessions,
  studyPlan,
  onUpdateStudyPlan,
  onStartQuiz,
  onLoadSampleData,
  onClearSampleData,
}: AnalyticsViewProps) {
  const [range, setRange] = useState<RangeFilter>("all");
  const [topicFilter, setTopicFilter] = useState<string>("all");
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);

  const hasSampleData = sessions.some((s) => s.isSample);

  const allTopics = useMemo(
    () => Array.from(new Set(sessions.map((s) => s.topic))).sort(),
    [sessions]
  );

  const filteredSessions = useMemo(() => {
    const now = Date.now();
    return sessions
      .filter((s) => {
        if (topicFilter !== "all" && s.topic !== topicFilter) return false;
        if (range === "7d") {
          return now - new Date(s.completedAt).getTime() <= 7 * 86400000;
        }
        if (range === "30d") {
          return now - new Date(s.completedAt).getTime() <= 30 * 86400000;
        }
        return true;
      })
      .sort(
        (a, b) =>
          new Date(a.completedAt).getTime() - new Date(b.completedAt).getTime()
      );
  }, [sessions, range, topicFilter]);

  const topicStats = useMemo(
    () => computeTopicStats(filteredSessions),
    [filteredSessions]
  );

  const totalAnswered = filteredSessions.reduce(
    (sum, s) => sum + s.totalQuestions,
    0
  );
  const totalCorrect = filteredSessions.reduce(
    (sum, s) => sum + s.correctCount,
    0
  );
  const overallAccuracy =
    totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;
  const avgDifficulty =
    filteredSessions.length > 0
      ? Number(
          (
            filteredSessions.reduce((sum, s) => sum + s.avgDifficulty, 0) /
            filteredSessions.length
          ).toFixed(1)
        )
      : 0;
  const avgMastery =
    topicStats.length > 0
      ? Math.round(
          topicStats.reduce((sum, t) => sum + t.masteryScore, 0) /
            topicStats.length
        )
      : 0;

  const trendData = filteredSessions.map((s, idx) => ({
    label: `${formatShortDate(s.completedAt)}`,
    sessionNum: idx + 1,
    topic: s.topic,
    accuracy: s.accuracy,
    difficulty: s.avgDifficulty,
  }));

  const masteryData = topicStats.map((t) => ({
    topic: t.topic.length > 22 ? `${t.topic.slice(0, 20)}…` : t.topic,
    fullTopic: t.topic,
    mastery: t.masteryScore,
    accuracy: t.accuracy,
  }));

  const allWeakConcepts = Array.from(
    new Set(topicStats.flatMap((t) => t.weakConcepts))
  ).slice(0, 8);

  const handleGeneratePlan = async () => {
    if (filteredSessions.length === 0 || loadingPlan) return;
    setLoadingPlan(true);
    setPlanError(null);
    try {
      const next = await fetchStudyPlan({
        topicStats,
        totalAnswered,
        recentAccuracy: overallAccuracy,
        weakConcepts: allWeakConcepts,
      });
      onUpdateStudyPlan(next);
    } catch (err) {
      setPlanError(
        err instanceof Error
          ? err.message
          : "Could not generate a study plan right now."
      );
    } finally {
      setLoadingPlan(false);
    }
  };

  if (sessions.length === 0) {
    return (
      <div className="max-w-3xl mx-auto py-12 sm:py-16">
        <div className="bg-[#FFFFFF] border border-[#E5E9F0] rounded-xl p-8 sm:p-12 text-center space-y-5">
          <div className="w-12 h-12 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center mx-auto">
            <BarChart3 className="w-6 h-6" strokeWidth={1.7} />
          </div>
          <div className="space-y-2 max-w-md mx-auto">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#111827]">
              Your progress dashboard is ready
            </h1>
            <p className="text-sm sm:text-base text-[#4B5563] leading-relaxed">
              Complete your first adaptive quiz to unlock accuracy trends,
              difficulty curves, and personalized AI study recommendations.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() =>
                onStartQuiz({
                  topic: "Mathematics & Calculus",
                  category: "STEM",
                  totalQuestions: 5,
                  startDifficulty: 2,
                })
              }
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors"
            >
              Start First Quiz
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onLoadSampleData}
              className="px-4 py-2.5 text-sm font-medium text-[#374151] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-lg transition-colors"
            >
              Preview sample data
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 py-4 sm:py-8 pb-16">
      {/* Header + Controls */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#111827]">
            Progress analytics
          </h1>
          <p className="text-sm sm:text-base text-[#6B7280]">
            Track accuracy, adaptive difficulty growth, and topic mastery over time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-[#EAEFF5] rounded-lg">
            {(
              [
                { id: "7d", label: "7 Days" },
                { id: "30d", label: "30 Days" },
                { id: "all", label: "All Time" },
              ] as Array<{ id: RangeFilter; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRange(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  range === opt.id
                    ? "bg-[#FFFFFF] text-[#111827] shadow-xs"
                    : "text-[#4B5563] hover:text-[#111827]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by topic"
            value={topicFilter}
            onChange={(e) => setTopicFilter(e.target.value)}
            className="h-9 px-3 text-xs font-medium bg-[#FFFFFF] border border-[#E5E9F0] rounded-lg text-[#111827] focus:border-[#1D4ED8] focus:outline-none"
          >
            <option value="all">All topics</option>
            {allTopics.map((topic) => (
              <option key={topic} value={topic}>
                {topic}
              </option>
            ))}
          </select>
        </div>
      </div>

      {hasSampleData && (
        <div className="px-4 py-3 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-[#1E3A8A]">
          <span>
            Showing sample quiz progress so you can explore the charts. Take a
            real quiz anytime or clear sample entries.
          </span>
          <button
            type="button"
            onClick={onClearSampleData}
            className="font-semibold underline underline-offset-2 hover:text-[#1D4ED8] whitespace-nowrap"
          >
            Clear sample data
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <section className="surface-3d bg-[#FFFFFF] border border-[#E5E9F0] rounded-xl">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#E5E9F0]">
          <div className="p-6">
            <p className="text-xs font-medium text-[#6B7280]">Questions answered</p>
            <p className="mt-2 font-mono text-2xl sm:text-3xl font-semibold text-[#111827] tabular-nums">
              {totalAnswered}
            </p>
            <p className="mt-1 text-xs text-[#6B7280]">
              {filteredSessions.length} quiz{" "}
              {filteredSessions.length === 1 ? "session" : "sessions"}
            </p>
          </div>

          <div className="p-6 border-l border-[#E5E9F0] lg:border-l-0">
            <p className="text-xs font-medium text-[#6B7280]">Accuracy rate</p>
            <p className="mt-2 font-mono text-2xl sm:text-3xl font-semibold text-[#111827] tabular-nums">
              {overallAccuracy}%
            </p>
            <p className="mt-1 text-xs text-[#6B7280]">
              {totalCorrect} of {totalAnswered} correct
            </p>
          </div>

          <div className="p-6">
            <p className="text-xs font-medium text-[#6B7280]">Average mastery</p>
            <p className="mt-2 font-mono text-2xl sm:text-3xl font-semibold text-[#111827] tabular-nums">
              {avgMastery}
              <span className="text-sm font-normal text-[#6B7280]"> / 100</span>
            </p>
            <p className="mt-1 text-xs text-[#6B7280]">
              Across {topicStats.length} active{" "}
              {topicStats.length === 1 ? "topic" : "topics"}
            </p>
          </div>

          <div className="p-6 border-l border-[#E5E9F0] lg:border-l-0">
            <p className="text-xs font-medium text-[#6B7280]">Average difficulty</p>
            <p className="mt-2 font-mono text-2xl sm:text-3xl font-semibold text-[#111827] tabular-nums">
              {avgDifficulty}
              <span className="text-sm font-normal text-[#6B7280]"> / 5</span>
            </p>
            <p className="mt-1 text-xs text-[#6B7280]">
              {avgDifficulty > 0
                ? DIFFICULTY_META[clampDifficulty(avgDifficulty)].label
                : "Not started"}
            </p>
          </div>
        </div>
      </section>

      {/* AI Personalized Study Plan */}
      <TiltCard3D maxTilt={2.5} className="rounded-xl">
      <section className="surface-3d bg-[#FFFFFF] border border-[#E5E9F0] rounded-xl p-6 sm:p-7 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#1D4ED8]">
              Personalized study plan
            </p>
            <h2 className="font-display text-xl font-semibold text-[#111827]">
              {studyPlan
                ? studyPlan.headline
                : "Get an AI recommendation from your results"}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => void handleGeneratePlan()}
            disabled={loadingPlan || filteredSessions.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#111827] bg-[#F1F5F9] hover:bg-[#E2E8F0] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loadingPlan ? "animate-spin" : ""}`}
            />
            {studyPlan ? "Refresh plan" : "Generate plan"}
          </button>
        </div>

        {planError && (
          <p className="text-xs text-[#B91C1C]">{planError}</p>
        )}

        {studyPlan ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 space-y-3">
              <p className="text-sm text-[#4B5563] leading-relaxed">
                {studyPlan.priorityFocus}
              </p>
              <ul className="space-y-1.5 text-sm text-[#1F2937]">
                {studyPlan.actionSteps.map((step, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="font-mono text-xs text-[#1D4ED8] mt-0.5 tabular-nums">
                      0{i + 1}.
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-5 lg:pl-6 lg:border-l border-[#E5E9F0] space-y-3">
              <p className="text-xs text-[#6B7280]">Recommended next quiz</p>
              <p className="font-display text-lg font-semibold text-[#111827]">
                {studyPlan.recommendedTopic}
              </p>
              <p className="text-xs text-[#4B5563]">
                Start at Level {studyPlan.recommendedDifficulty} (
                {DIFFICULTY_META[studyPlan.recommendedDifficulty].label})
              </p>
              <button
                type="button"
                onClick={() => {
                  const matched = topicStats.find(
                    (t) =>
                      t.topic.toLowerCase() ===
                      studyPlan.recommendedTopic.toLowerCase()
                  );
                  onStartQuiz({
                    topic: studyPlan.recommendedTopic,
                    category: matched?.category ?? "General",
                    totalQuestions: 6,
                    startDifficulty: studyPlan.recommendedDifficulty,
                    weakConcepts: matched?.weakConcepts ?? allWeakConcepts,
                  });
                }}
                className="btn-3d inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
              >
                Start Recommended Session
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          <p className="text-sm text-[#6B7280]">
            Click "Generate plan" to analyze your accuracy, difficulty curve,
            and missed concepts for a tailored next session.
          </p>
        )}
      </section>
      </TiltCard3D>

      {/* Two-Column Interactive Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="surface-3d bg-[#FFFFFF] border border-[#E5E9F0] rounded-xl p-6 space-y-4">
          <div className="space-y-0.5">
            <h2 className="font-display text-lg font-semibold text-[#111827]">
              Accuracy & difficulty trend
            </h2>
            <p className="text-xs text-[#6B7280]">
              Blue area shows session accuracy (%); dashed slate line tracks average difficulty (L1–L5)
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={trendData}
                margin={{ top: 10, right: 8, left: -16, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="accuracyFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1D4ED8" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#1D4ED8" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#E5E9F0"
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  stroke="#6B7280"
                  fontSize={12}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="left"
                  domain={[0, 100]}
                  stroke="#6B7280"
                  fontSize={12}
                  tickLine={false}
                  tickFormatter={(v) => `${v}%`}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  domain={[1, 5]}
                  ticks={[1, 2, 3, 4, 5]}
                  stroke="#64748B"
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
                <Area
                  yAxisId="left"
                  type="monotone"
                  dataKey="accuracy"
                  name="Accuracy (%)"
                  stroke="#1D4ED8"
                  strokeWidth={2.2}
                  fill="url(#accuracyFill)"
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="difficulty"
                  name="Avg Difficulty"
                  stroke="#475569"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={{ r: 3, fill: "#475569" }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="surface-3d bg-[#FFFFFF] border border-[#E5E9F0] rounded-xl p-6 space-y-4">
          <div className="space-y-0.5">
            <h2 className="font-display text-lg font-semibold text-[#111827]">
              Mastery by subject
            </h2>
            <p className="text-xs text-[#6B7280]">
              Current adaptive mastery rating on a 0–100 scale
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={masteryData}
                layout="vertical"
                margin={{ top: 6, right: 16, left: 10, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#E5E9F0"
                  horizontal={false}
                />
                <XAxis
                  type="number"
                  domain={[0, 100]}
                  stroke="#6B7280"
                  fontSize={12}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="topic"
                  width={126}
                  stroke="#374151"
                  fontSize={12}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#FFFFFF",
                    borderColor: "#E5E9F0",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Bar
                  dataKey="mastery"
                  name="Mastery Score"
                  fill="#1D4ED8"
                  radius={[0, 6, 6, 0]}
                  barSize={22}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Topic Performance Table */}
      <section className="bg-[#FFFFFF] border border-[#E5E9F0] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E5E9F0]">
          <h2 className="font-display text-lg font-semibold text-[#111827]">
            Subject performance breakdown
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#E5E9F0] text-xs font-medium text-[#6B7280] bg-[#F8FAFC]">
                <th className="text-left px-6 py-3 font-medium">Subject</th>
                <th className="text-left px-4 py-3 font-medium">Status</th>
                <th className="text-right px-4 py-3 font-medium">Questions</th>
                <th className="text-right px-4 py-3 font-medium">Accuracy</th>
                <th className="text-right px-4 py-3 font-medium">Level</th>
                <th className="text-right px-4 py-3 font-medium">Mastery</th>
                <th className="text-right px-6 py-3 font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E9F0]">
              {topicStats.map((stat) => (
                <tr
                  key={stat.topic}
                  className="hover:bg-[#F8FAFC] transition-colors h-12"
                >
                  <td className="px-6 py-3">
                    <div className="font-medium text-[#111827]">
                      {stat.topic}
                    </div>
                    {stat.weakConcepts.length > 0 && (
                      <div className="text-xs text-[#6B7280] truncate max-w-xs">
                        Review: {stat.weakConcepts.slice(0, 2).join(", ")}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {stat.status === "Mastered" && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#047857]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Mastered
                      </span>
                    )}
                    {stat.status === "Building" && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#B45309]">
                        <TrendingUp className="w-3.5 h-3.5" />
                        Building
                      </span>
                    )}
                    {stat.status === "Focus Area" && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#B91C1C]">
                        <AlertCircle className="w-3.5 h-3.5" />
                        Focus Area
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-[#374151]">
                    {stat.totalAnswered}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-[#111827]">
                    {stat.accuracy}%
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-[#4B5563]">
                    L{stat.currentDifficulty}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums font-medium text-[#111827]">
                    {stat.masteryScore}
                  </td>
                  <td className="px-6 py-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() =>
                        onStartQuiz({
                          topic: stat.topic,
                          category: stat.category,
                          totalQuestions: 6,
                          startDifficulty: stat.currentDifficulty,
                          weakConcepts: stat.weakConcepts,
                        })
                      }
                      className="text-xs font-semibold text-[#1D4ED8] hover:text-[#1E40AF]"
                    >
                      Practice
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
