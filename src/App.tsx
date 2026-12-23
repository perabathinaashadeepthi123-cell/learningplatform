/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo, useState } from "react";
import type {
  AppView,
  QuizConfig,
  QuizSession,
  StudyPlan,
} from "./types";
import {
  computeStudyStreak,
  computeTopicStats,
  createSampleSessions,
  loadSessions,
  loadStudyPlan,
  saveSessions,
  saveStudyPlan,
} from "./lib/storage";
import { Header } from "./components/Header";
import { OverviewView } from "./components/OverviewView";
import { PracticeView } from "./components/PracticeView";
import { AnalyticsView } from "./components/AnalyticsView";
import { HistoryView } from "./components/HistoryView";

export default function App() {
  const [activeView, setActiveView] = useState<AppView>("overview");
  const [sessions, setSessions] = useState<QuizSession[]>(() => loadSessions());
  const [studyPlan, setStudyPlan] = useState<StudyPlan | null>(() =>
    loadStudyPlan()
  );
  const [activeConfig, setActiveConfig] = useState<QuizConfig | null>(null);
  const [quizKey, setQuizKey] = useState<number>(0);

  const topicStats = useMemo(() => computeTopicStats(sessions), [sessions]);
  const streak = useMemo(() => computeStudyStreak(sessions), [sessions]);

  const handleNavigate = (view: AppView) => {
    setActiveView(view);
    if (view !== "practice") {
      setActiveConfig(null);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleStartQuiz = (config: QuizConfig) => {
    setActiveConfig(config);
    setQuizKey((k) => k + 1);
    setActiveView("practice");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSessionComplete = (session: QuizSession) => {
    setSessions((prev) => {
      const next = [session, ...prev];
      saveSessions(next);
      return next;
    });
  };

  const handleDeleteSession = (id: string) => {
    setSessions((prev) => {
      const next = prev.filter((s) => s.id !== id);
      saveSessions(next);
      return next;
    });
  };

  const handleLoadSampleData = () => {
    const sample = createSampleSessions();
    setSessions((prev) => {
      const withoutSample = prev.filter((s) => !s.isSample);
      const next = [...sample, ...withoutSample];
      saveSessions(next);
      return next;
    });
  };

  const handleClearSampleData = () => {
    setSessions((prev) => {
      const next = prev.filter((s) => !s.isSample);
      saveSessions(next);
      return next;
    });
    setStudyPlan(null);
    saveStudyPlan(null);
  };

  const handleUpdateStudyPlan = (plan: StudyPlan | null) => {
    setStudyPlan(plan);
    saveStudyPlan(plan);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F9FC] text-[#111827]">
      <Header
        activeView={activeView}
        onNavigate={handleNavigate}
        onStartNewQuiz={() => {
          setActiveConfig(null);
          setActiveView("practice");
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        {activeView === "overview" && (
          <OverviewView
            sessions={sessions}
            topicStats={topicStats}
            streak={streak}
            onStartQuiz={handleStartQuiz}
            onNavigate={handleNavigate}
          />
        )}

        {activeView === "practice" && (
          <PracticeView
            sessions={sessions}
            topicStats={topicStats}
            activeConfig={activeConfig}
            quizKey={quizKey}
            onStartQuiz={handleStartQuiz}
            onExitQuiz={() => setActiveConfig(null)}
            onSessionComplete={handleSessionComplete}
            onOpenAnalytics={() => handleNavigate("analytics")}
          />
        )}

        {activeView === "analytics" && (
          <AnalyticsView
            sessions={sessions}
            studyPlan={studyPlan}
            onUpdateStudyPlan={handleUpdateStudyPlan}
            onStartQuiz={handleStartQuiz}
            onLoadSampleData={handleLoadSampleData}
            onClearSampleData={handleClearSampleData}
          />
        )}

        {activeView === "history" && (
          <HistoryView
            sessions={sessions}
            onDeleteSession={handleDeleteSession}
            onStartQuiz={handleStartQuiz}
          />
        )}
      </main>

      <footer className="border-t border-[#E5E9F0] bg-[#FFFFFF]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#6B7280]">
          <span>Folio — Adaptive AI study & quiz platform</span>
          <span>Progress is saved locally in this browser.</span>
        </div>
      </footer>
    </div>
  );
}
