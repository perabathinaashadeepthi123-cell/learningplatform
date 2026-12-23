import type { AppView } from "../types";

interface HeaderProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  onStartNewQuiz: () => void;
}

const NAV_ITEMS: Array<{ id: AppView; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "practice", label: "Practice" },
  { id: "analytics", label: "Analytics" },
  { id: "history", label: "History" },
];

export function Header({ activeView, onNavigate, onStartNewQuiz }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-[#FFFFFF]/95 backdrop-blur-sm border-b border-[#E5E9F0]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 sm:gap-8">
        <button
          type="button"
          onClick={() => onNavigate("overview")}
          className="font-display text-xl font-bold tracking-tight text-[#111827] whitespace-nowrap shrink-0 focus-visible:rounded-sm"
        >
          Folio
        </button>

        <nav
          aria-label="Primary navigation"
          className="hidden sm:flex items-center gap-6 lg:gap-8"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 ${
                  isActive
                    ? "text-[#111827]"
                    : "text-[#6B7280] hover:text-[#111827]"
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 -bottom-[13px] h-[2px] bg-[#1D4ED8]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onStartNewQuiz}
            className="btn-3d px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg whitespace-nowrap shrink-0"
          >
            New Quiz
          </button>
        </div>
      </div>

      {/* Compact single-row mobile navigation keeping sticky height compact */}
      <nav
        aria-label="Mobile navigation"
        className="sm:hidden flex items-center justify-between border-t border-[#E5E9F0] px-4 h-10 bg-[#FFFFFF]"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`text-xs font-medium whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-colors ${
                isActive
                  ? "text-[#1D4ED8] border-[#1D4ED8]"
                  : "text-[#6B7280] border-transparent"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
