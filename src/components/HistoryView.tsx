import { useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  History,
  Search,
  Trash2,
  XCircle,
} from "lucide-react";
import type { QuizConfig, QuizSession } from "../types";
import { exportSessionsToCsv } from "../lib/storage";

interface HistoryViewProps {
  sessions: QuizSession[];
  onDeleteSession: (id: string) => void;
  onStartQuiz: (config: QuizConfig) => void;
}

type SortKey = "newest" | "accuracy" | "questions";

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}m ${String(s).padStart(2, "0")}s` : `${s}s`;
}

export function HistoryView({
  sessions,
  onDeleteSession,
  onStartQuiz,
}: HistoryViewProps) {
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("newest");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const visibleSessions = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = sessions.filter((s) => {
      if (!q) return true;
      return (
        s.topic.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        (s.subtopic?.toLowerCase().includes(q) ?? false)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === "accuracy") return b.accuracy - a.accuracy;
      if (sortBy === "questions") return b.totalQuestions - a.totalQuestions;
      return (
        new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()
      );
    });
  }, [sessions, query, sortBy]);

  if (sessions.length === 0) {
    return (
      <div className="max-w-3xl mx-auto py-12 sm:py-16">
        <div className="bg-[#FFFFFF] border border-[#E5E9F0] rounded-xl p-8 sm:p-12 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-[#F1F5F9] text-[#475569] flex items-center justify-center mx-auto">
            <History className="w-6 h-6" strokeWidth={1.7} />
          </div>
          <h1 className="font-display text-2xl font-bold text-[#111827]">
            No quiz sessions yet
          </h1>
          <p className="text-sm text-[#6B7280] max-w-md mx-auto">
            Every adaptive session you complete is saved locally in your browser
            so you can review answers and track improvement over time.
          </p>
          <button
            type="button"
            onClick={() =>
              onStartQuiz({
                topic: "Computer Science",
                category: "Computing",
                totalQuestions: 5,
                startDifficulty: 2,
              })
            }
            className="mt-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors"
          >
            Start a Quiz
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 py-4 sm:py-8 pb-16">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#111827]">
            Session history
          </h1>
          <p className="text-sm text-[#6B7280]">
            Review past answers, explanations, and how difficulty adapted in each
            session.
          </p>
        </div>

        <button
          type="button"
          onClick={() => exportSessionsToCsv(visibleSessions)}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#111827] bg-[#FFFFFF] border border-[#E5E9F0] hover:bg-[#F8FAFC] rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Download className="w-4 h-4 text-[#4B5563]" />
          Export CSV
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by topic or subtopic..."
            className="w-full h-10 pl-9 pr-3 text-sm bg-[#FFFFFF] border border-[#E5E9F0] rounded-lg text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#1D4ED8] focus:outline-none"
          />
        </div>
        <select
          aria-label="Sort sessions"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortKey)}
          className="h-10 px-3 text-sm bg-[#FFFFFF] border border-[#E5E9F0] rounded-lg text-[#111827] focus:border-[#1D4ED8] focus:outline-none"
        >
          <option value="newest">Sort: Newest first</option>
          <option value="accuracy">Sort: Highest accuracy</option>
          <option value="questions">Sort: Most questions</option>
        </select>
      </div>

      {/* Session List */}
      <div className="surface-3d bg-[#FFFFFF] border border-[#E5E9F0] rounded-xl divide-y divide-[#E5E9F0]">
        {visibleSessions.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#6B7280]">
            No sessions match "{query}".
          </div>
        ) : (
          visibleSessions.map((session) => {
            const isExpanded = expandedId === session.id;
            return (
              <div key={session.id}>
                <div className="px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedId(isExpanded ? null : session.id)
                    }
                    className="flex-1 text-left min-w-0 space-y-1"
                  >
                    <p className="text-xs text-[#6B7280]">
                      <span>{formatDate(session.completedAt)}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{session.category}</span>
                      {session.isSample && (
                        <>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span className="text-[#1D4ED8]">Sample</span>
                        </>
                      )}
                    </p>
                    <p className="font-medium text-[#111827] truncate">
                      {session.topic}
                      {session.subtopic ? ` — ${session.subtopic}` : ""}
                    </p>
                  </button>

                  <div className="flex items-center gap-4 sm:gap-6 shrink-0">
                    <div className="text-right">
                      <p className="font-mono text-sm font-semibold text-[#111827] tabular-nums">
                        {session.accuracy}%
                      </p>
                      <p className="font-mono text-[11px] text-[#6B7280] tabular-nums">
                        {session.correctCount}/{session.totalQuestions} · L
                        {session.startDifficulty}→L{session.endDifficulty}
                      </p>
                    </div>
                    <span className="hidden md:inline font-mono text-xs text-[#6B7280] tabular-nums w-14 text-right">
                      {formatDuration(session.totalTimeSeconds)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedId(isExpanded ? null : session.id)
                      }
                      aria-label={isExpanded ? "Collapse session" : "Expand session"}
                      className="p-1.5 text-[#6B7280] hover:text-[#111827] rounded-md hover:bg-[#F1F5F9]"
                    >
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSession(session.id)}
                      aria-label="Delete session"
                      className="p-1.5 text-[#9CA3AF] hover:text-[#B91C1C] rounded-md hover:bg-[#FEF2F2] transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="px-5 sm:px-6 pb-5 pt-2 bg-[#F8FAFC] border-t border-[#E5E9F0] space-y-3">
                    {session.answers.map((ans, idx) => (
                      <div
                        key={ans.id}
                        className="pb-3 border-b border-[#E5E9F0] last:border-b-0 last:pb-0 space-y-1"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-sm font-medium text-[#111827]">
                            <span className="font-mono text-xs text-[#6B7280] mr-2">
                              Q{idx + 1} · L{ans.difficulty}
                            </span>
                            {ans.question}
                          </p>
                          {ans.isCorrect ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#047857] shrink-0">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Correct
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#B91C1C] shrink-0">
                              <XCircle className="w-3.5 h-3.5" />
                              Review
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#4B5563] leading-relaxed">
                          {ans.explanation}
                        </p>
                      </div>
                    ))}
                    <div className="pt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          onStartQuiz({
                            topic: session.topic,
                            category: session.category,
                            subtopic: session.subtopic,
                            totalQuestions: 6,
                            startDifficulty: session.endDifficulty,
                          })
                        }
                        className="text-xs font-semibold text-[#1D4ED8] hover:text-[#1E40AF]"
                      >
                        Retake similar adaptive quiz
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
