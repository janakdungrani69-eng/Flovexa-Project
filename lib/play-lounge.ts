export type PlayGameId =
  | "crush"
  | "snake"
  | "sky"
  | "breaker"
  | "puzzle2048"
  | "catcher"
  | "memory";

export type PlayGameMeta = {
  id: PlayGameId;
  name: string;
  tagline: string;
  badge: string;
};

export const PLAY_GAMES: PlayGameMeta[] = [
  { id: "crush", name: "Perfume Crush", tagline: "Match-3 crystal swaps & cascades", badge: "MATCH-3" },
  { id: "snake", name: "Velvet Snake", tagline: "Speed levels, pillars & elixirs", badge: "ARENA" },
  { id: "sky", name: "Sky Dash", tagline: "Dodge golden pillars mid-flight", badge: "RUNNER" },
  { id: "breaker", name: "Note Breaker", tagline: "Smash crystal bricks with pearl", badge: "ARCADE" },
  { id: "puzzle2048", name: "Bubble Pop", tagline: "Aim & pop 3+ matching bubbles", badge: "SHOOTER" },
  { id: "catcher", name: "Scent Catcher", tagline: "30s falling essence drop rush", badge: "REFLEX" },
  { id: "memory", name: "Memory Match", tagline: "12-card 3D perfume pair flip", badge: "MEMORY" },
];

// 14 coins on Days 1–6 + 16 coins on Day 7 = 100 Coins Total
export const DAILY_COIN_TARGETS = [14, 14, 14, 14, 14, 14, 16] as const;
export const TOTAL_CHALLENGE_COINS = 100;
export const MIN_DAILY_PLAY_SECONDS = 300; // 5 minutes minimum active play per day

export type PlayerGameStats = {
  bestScore: number;
  plays: number;
  coinsEarned: number;
};

export type PlayLoungePlayerState = {
  playerId: string;
  userId?: string | null;
  email?: string | null;
  displayName?: string | null;
  currentDay: number; // 1..7
  todayCoins: number;
  totalCoins: number; // 0..100
  todayPlaySeconds: number;
  totalPlaySeconds: number;
  lastActiveDate: string | null; // YYYY-MM-DD in IST
  dayCompletedDate: string | null; // YYYY-MM-DD in IST when currentDay was finished
  completedDays: number[]; // e.g. [1, 2, 3]
  rewardUnlocked: boolean;
  rewardCode: string | null;
  rewardUnlockedAt: string | null;
  rewardRedeemedAt: string | null;
  redeemedOrderNumber: string | null;
  redeemedOrderTotalPaise: number | null;
  streakResetCount: number;
  favoriteGame: PlayGameId;
  gameStats: Record<PlayGameId, PlayerGameStats>;
  lastHeartbeatAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export function getIstDateString(date: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(date); // YYYY-MM-DD
}

export function getYesterdayIstDateString(date: Date = new Date()): string {
  return getIstDateString(new Date(date.getTime() - 24 * 60 * 60 * 1000));
}

export function getSecondsUntilIstMidnight(date: Date = new Date()): number {
  const istString = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(date);
  const [hh, mm, ss] = istString.split(":").map((n) => Number(n) || 0);
  const elapsed = hh * 3600 + mm * 60 + ss;
  return Math.max(0, 86400 - elapsed);
}

export function getDailyTargetForDay(day: number): number {
  const idx = Math.max(0, Math.min(DAILY_COIN_TARGETS.length - 1, day - 1));
  return DAILY_COIN_TARGETS[idx];
}

export function createEmptyGameStats(): Record<PlayGameId, PlayerGameStats> {
  return {
    crush: { bestScore: 0, plays: 0, coinsEarned: 0 },
    snake: { bestScore: 0, plays: 0, coinsEarned: 0 },
    sky: { bestScore: 0, plays: 0, coinsEarned: 0 },
    breaker: { bestScore: 0, plays: 0, coinsEarned: 0 },
    puzzle2048: { bestScore: 0, plays: 0, coinsEarned: 0 },
    catcher: { bestScore: 0, plays: 0, coinsEarned: 0 },
    memory: { bestScore: 0, plays: 0, coinsEarned: 0 },
  };
}

export function createInitialPlayerState(playerId: string, nowIso: string = new Date().toISOString()): PlayLoungePlayerState {
  const today = getIstDateString();
  return {
    playerId,
    userId: null,
    email: null,
    displayName: null,
    currentDay: 1,
    todayCoins: 0,
    totalCoins: 0,
    todayPlaySeconds: 0,
    totalPlaySeconds: 0,
    lastActiveDate: today,
    dayCompletedDate: null,
    completedDays: [],
    rewardUnlocked: false,
    rewardCode: null,
    rewardUnlockedAt: null,
    rewardRedeemedAt: null,
    redeemedOrderNumber: null,
    redeemedOrderTotalPaise: null,
    streakResetCount: 0,
    favoriteGame: "crush",
    gameStats: createEmptyGameStats(),
    lastHeartbeatAt: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

/**
 * Evaluates IST calendar rollover rules:
 * - Same calendar day: preserves mid-day saved coins & playtime!
 * - Previous calendar day was COMPLETED: advances to next Day (up to Day 7).
 * - Missed a day OR played previous day without finishing both coins + 5m: RESETS to Day 1 & 0 coins!
 */
export function normalizePlayerDayRollover(
  state: PlayLoungePlayerState,
  now: Date = new Date()
): { nextState: PlayLoungePlayerState; wasReset: boolean } {
  const today = getIstDateString(now);
  const yesterday = getYesterdayIstDateString(now);

  // Ensure all gameStats keys exist
  const mergedGameStats = {
    ...createEmptyGameStats(),
    ...(state.gameStats || {}),
  };

  if (state.lastActiveDate === today) {
    return { nextState: { ...state, gameStats: mergedGameStats }, wasReset: false };
  }

  // If user already unlocked their 50% reward & hasn't redeemed yet, keep the reward safe!
  if (state.rewardUnlocked && !state.rewardRedeemedAt) {
    return {
      nextState: {
        ...state,
        gameStats: mergedGameStats,
        lastActiveDate: today,
        todayCoins: 0,
        todayPlaySeconds: 0,
      },
      wasReset: false,
    };
  }

  // If previous active day was yesterday AND they actually completed yesterday's challenge
  if (state.lastActiveDate === yesterday && state.dayCompletedDate === yesterday) {
    if (state.currentDay < 7) {
      return {
        nextState: {
          ...state,
          gameStats: mergedGameStats,
          currentDay: state.currentDay + 1,
          todayCoins: 0,
          todayPlaySeconds: 0,
          lastActiveDate: today,
        },
        wasReset: false,
      };
    }

    // Completed Day 7 yesterday and already redeemed -> allow fresh Season 2!
    if (state.rewardRedeemedAt) {
      return {
        nextState: {
          ...createInitialPlayerState(state.playerId, now.toISOString()),
          userId: state.userId,
          email: state.email,
          displayName: state.displayName,
          totalPlaySeconds: state.totalPlaySeconds,
          streakResetCount: state.streakResetCount,
          gameStats: mergedGameStats,
        },
        wasReset: false,
      };
    }
  }

  // Otherwise: they skipped a day OR didn't complete yesterday before midnight -> HARD RESET to Day 1 & 0 coins!
  return {
    nextState: {
      ...state,
      gameStats: mergedGameStats,
      currentDay: 1,
      todayCoins: 0,
      totalCoins: 0,
      todayPlaySeconds: 0,
      lastActiveDate: today,
      dayCompletedDate: null,
      completedDays: [],
      rewardUnlocked: false,
      rewardCode: null,
      rewardUnlockedAt: null,
      rewardRedeemedAt: null,
      redeemedOrderNumber: null,
      redeemedOrderTotalPaise: null,
      streakResetCount: (state.streakResetCount || 0) + (state.totalCoins > 0 || state.todayCoins > 0 ? 1 : 0),
      updatedAt: now.toISOString(),
    },
    wasReset: state.totalCoins > 0 || state.todayCoins > 0,
  };
}
