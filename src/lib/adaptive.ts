import type { DifficultyLevel, DifficultyShift } from "../types";

export const DIFFICULTY_META: Record<
  DifficultyLevel,
  { label: string; short: string; description: string }
> = {
  1: {
    label: "Foundations",
    short: "L1",
    description: "Core definitions, terminology, and direct recall",
  },
  2: {
    label: "Developing",
    short: "L2",
    description: "Guided comprehension and single-step application",
  },
  3: {
    label: "Proficient",
    short: "L3",
    description: "Analytical scenarios and connecting ideas",
  },
  4: {
    label: "Advanced",
    short: "L4",
    description: "Multi-step reasoning and subtle distinctions",
  },
  5: {
    label: "Mastery",
    short: "L5",
    description: "Edge cases, critique, and deep synthesis",
  },
};

export function clampDifficulty(level: number): DifficultyLevel {
  const rounded = Math.round(level);
  if (rounded <= 1) return 1;
  if (rounded >= 5) return 5;
  return rounded as DifficultyLevel;
}

/**
 * Calculates the next question difficulty and updated mastery ability (0–100)
 * using answer correctness, streak momentum, hint usage, and response pace.
 */
export function computeAdaptiveUpdate(params: {
  currentDifficulty: DifficultyLevel;
  currentAbility: number;
  isCorrect: boolean;
  usedHint: boolean;
  timeSpentSeconds: number;
  estimatedSeconds: number;
  consecutiveCorrect: number;
  consecutiveWrong: number;
}): {
  nextDifficulty: DifficultyLevel;
  nextAbility: number;
  shift: DifficultyShift;
  nextConsecutiveCorrect: number;
  nextConsecutiveWrong: number;
} {
  const {
    currentDifficulty,
    currentAbility,
    isCorrect,
    usedHint,
    timeSpentSeconds,
    estimatedSeconds,
    consecutiveCorrect,
    consecutiveWrong,
  } = params;

  // Elo-style expected success probability against question difficulty
  const questionRating = currentDifficulty * 18 + 5; // L1=23, L2=41, L3=59, L4=77, L5=95
  const expected = 1 / (1 + Math.pow(10, (questionRating - currentAbility) / 28));
  const actual = isCorrect ? (usedHint ? 0.78 : 1.0) : 0.0;
  const kFactor = 14;
  const rawDelta = kFactor * (actual - expected);
  const paceBonus = isCorrect && !usedHint && timeSpentSeconds < estimatedSeconds * 0.75 ? 1.5 : 0;
  const nextAbility = Math.round(
    Math.max(8, Math.min(99, currentAbility + rawDelta + paceBonus))
  );

  const nextConsecutiveCorrect = isCorrect ? consecutiveCorrect + 1 : 0;
  const nextConsecutiveWrong = isCorrect ? 0 : consecutiveWrong + 1;

  let nextDifficulty: DifficultyLevel = currentDifficulty;
  let reason = "Holding steady at your current pace.";

  if (isCorrect) {
    const fastConfident = !usedHint && timeSpentSeconds <= estimatedSeconds * 0.7;
    if (nextConsecutiveCorrect >= 2 && currentDifficulty < 5) {
      nextDifficulty = clampDifficulty(currentDifficulty + 1);
      reason = `Moved up to ${DIFFICULTY_META[nextDifficulty].label} after ${nextConsecutiveCorrect} correct answers in a row.`;
    } else if (fastConfident && currentDifficulty < 4 && nextConsecutiveCorrect >= 1) {
      nextDifficulty = clampDifficulty(currentDifficulty + 1);
      reason = `Moved up to ${DIFFICULTY_META[nextDifficulty].label} after a quick, confident answer.`;
    } else if (currentDifficulty === 5) {
      reason = "Staying at Mastery level to keep testing edge cases.";
    } else if (usedHint) {
      reason = "Keeping this level steady so you can solve without a hint.";
    } else {
      reason = "One more correct answer will step up the difficulty.";
    }
  } else {
    if (currentDifficulty > 1) {
      if (nextConsecutiveWrong >= 2 || currentDifficulty >= 3) {
        nextDifficulty = clampDifficulty(currentDifficulty - 1);
        reason = `Stepped down to ${DIFFICULTY_META[nextDifficulty].label} to reinforce this concept cleanly.`;
      } else {
        reason = "Holding this level to give you another balanced chance.";
      }
    } else {
      reason = "Staying on Foundations while we strengthen the basics.";
    }
  }

  const direction =
    nextDifficulty > currentDifficulty
      ? "up"
      : nextDifficulty < currentDifficulty
        ? "down"
        : "same";

  return {
    nextDifficulty,
    nextAbility,
    shift: {
      from: currentDifficulty,
      to: nextDifficulty,
      direction,
      reason,
    },
    nextConsecutiveCorrect,
    nextConsecutiveWrong,
  };
}

export function getMasteryStatus(
  masteryScore: number,
  accuracy: number
): "Mastered" | "Building" | "Focus Area" {
  if (masteryScore >= 78 && accuracy >= 75) return "Mastered";
  if (masteryScore >= 52 && accuracy >= 55) return "Building";
  return "Focus Area";
}
