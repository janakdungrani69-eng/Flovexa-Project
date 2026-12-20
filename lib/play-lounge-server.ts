import "server-only";
import { randomBytes } from "node:crypto";
import { createAdminSupabase } from "@/lib/supabase/admin";
import {
  createInitialPlayerState,
  getDailyTargetForDay,
  getIstDateString,
  MIN_DAILY_PLAY_SECONDS,
  normalizePlayerDayRollover,
  TOTAL_CHALLENGE_COINS,
  type PlayGameId,
  type PlayLoungePlayerState,
} from "@/lib/play-lounge";

const PLAY_BUCKET = "play-lounge-data";
const PLAYERS_PREFIX = "players";
const REWARDS_PREFIX = "rewards";

async function ensurePlayBucket() {
  const supabase = createAdminSupabase();
  const { error } = await supabase.storage.createBucket(PLAY_BUCKET, {
    public: false,
    allowedMimeTypes: ["application/json"],
  });
  if (error && !/already exists/i.test(error.message)) {
    try {
      await supabase.storage.updateBucket(PLAY_BUCKET, {
        public: false,
        allowedMimeTypes: ["application/json"],
      });
    } catch {}
  }
  return supabase;
}

async function readJsonFromPlayBucket<T>(path: string): Promise<T | null> {
  const supabase = createAdminSupabase();
  const { data, error } = await supabase.storage.from(PLAY_BUCKET).download(path);
  if (error || !data) return null;
  try {
    const text = await data.text();
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

async function writeJsonToPlayBucket(path: string, payload: unknown): Promise<void> {
  const supabase = await ensurePlayBucket();
  const bytes = Buffer.from(JSON.stringify(payload, null, 2), "utf8");
  const { error } = await supabase.storage.from(PLAY_BUCKET).upload(path, bytes, {
    contentType: "application/json",
    cacheControl: "0",
    upsert: true,
  });
  if (error) {
    throw new Error(error.message || "Could not persist Play Lounge progress.");
  }
}

function sanitizePlayerId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
}

export async function getOrInitPlayLoungePlayer(
  rawPlayerId: string,
  userInfo?: { userId?: string | null; email?: string | null; displayName?: string | null }
): Promise<{ player: PlayLoungePlayerState; wasReset: boolean }> {
  const playerId = sanitizePlayerId(rawPlayerId);
  if (!playerId) {
    throw new Error("Invalid player identifier");
  }

  const existing = await readJsonFromPlayBucket<PlayLoungePlayerState>(
    `${PLAYERS_PREFIX}/${playerId}.json`
  );

  if (!existing) {
    const fresh = createInitialPlayerState(playerId);
    if (userInfo?.userId) fresh.userId = userInfo.userId;
    if (userInfo?.email) fresh.email = userInfo.email;
    if (userInfo?.displayName) fresh.displayName = userInfo.displayName;
    await writeJsonToPlayBucket(`${PLAYERS_PREFIX}/${playerId}.json`, fresh);
    return { player: fresh, wasReset: false };
  }

  const { nextState, wasReset } = normalizePlayerDayRollover(existing);
  let changed = wasReset || nextState.lastActiveDate !== existing.lastActiveDate;

  if (userInfo?.userId && !nextState.userId) {
    nextState.userId = userInfo.userId;
    changed = true;
  }
  if (userInfo?.email && !nextState.email) {
    nextState.email = userInfo.email;
    changed = true;
  }
  if (userInfo?.displayName && !nextState.displayName) {
    nextState.displayName = userInfo.displayName;
    changed = true;
  }

  if (changed) {
    nextState.updatedAt = new Date().toISOString();
    await writeJsonToPlayBucket(`${PLAYERS_PREFIX}/${playerId}.json`, nextState);
  }

  return { player: nextState, wasReset };
}

export async function recordPlayProgress(params: {
  playerId: string;
  gameId: PlayGameId;
  coinsEarned: number;
  playSecondsDelta: number;
  score: number;
  userInfo?: { userId?: string | null; email?: string | null; displayName?: string | null };
}): Promise<{ player: PlayLoungePlayerState; justUnlockedReward: boolean; justCompletedDay: boolean }> {
  const { player } = await getOrInitPlayLoungePlayer(params.playerId, params.userInfo);
  const now = new Date();
  const nowIso = now.toISOString();
  const today = getIstDateString(now);

  // If reward already unlocked & not redeemed yet, track best score & playtime only
  const prevStats = player.gameStats[params.gameId] ?? { bestScore: 0, plays: 0, coinsEarned: 0 };
  const safeScore = Math.max(0, Math.min(1_000_000, Math.round(params.score || 0)));
  const safeSeconds = Math.max(0, Math.min(45, Math.round(params.playSecondsDelta || 0)));

  // Server guard on burst playtime using lastHeartbeatAt
  let verifiedSeconds = safeSeconds;
  if (player.lastHeartbeatAt) {
    const elapsedMs = Math.max(0, now.getTime() - Date.parse(player.lastHeartbeatAt));
    const maxAllowed = Math.max(5, Math.ceil(elapsedMs / 1000) + 5);
    verifiedSeconds = Math.min(safeSeconds, maxAllowed);
  }

  const nextTodaySeconds = Math.min(86400, (player.todayPlaySeconds || 0) + verifiedSeconds);
  const dailyTarget = getDailyTargetForDay(player.currentDay);
  const alreadyCompletedToday = player.dayCompletedDate === today;

  // Award coins up to today's daily limit (and cap per call so 1 call cannot grant 14 coins instantly)
  const clampedCoins = Math.max(0, Math.min(5, Math.round(params.coinsEarned || 0)));
  let coinsAdded = 0;
  if (!player.rewardUnlocked && !alreadyCompletedToday && player.todayCoins < dailyTarget) {
    coinsAdded = Math.min(clampedCoins, dailyTarget - player.todayCoins);
  }

  const nextTodayCoins = player.todayCoins + coinsAdded;
  const nextTotalCoins = Math.min(TOTAL_CHALLENGE_COINS, player.totalCoins + coinsAdded);

  player.gameStats[params.gameId] = {
    bestScore: Math.max(prevStats.bestScore, safeScore),
    plays: prevStats.plays + (safeScore > 0 || coinsAdded > 0 ? 1 : 0),
    coinsEarned: prevStats.coinsEarned + coinsAdded,
  };
  player.favoriteGame = params.gameId;
  player.todayCoins = nextTodayCoins;
  player.totalCoins = nextTotalCoins;
  player.todayPlaySeconds = nextTodaySeconds;
  player.totalPlaySeconds = (player.totalPlaySeconds || 0) + verifiedSeconds;
  player.lastHeartbeatAt = nowIso;
  player.lastActiveDate = today;
  player.updatedAt = nowIso;

  let justCompletedDay = false;
  let justUnlockedReward = false;

  // Both today's coin target AND minimum 5 minutes active playtime required!
  if (
    !alreadyCompletedToday &&
    nextTodayCoins >= dailyTarget &&
    nextTodaySeconds >= MIN_DAILY_PLAY_SECONDS
  ) {
    player.dayCompletedDate = today;
    if (!player.completedDays.includes(player.currentDay)) {
      player.completedDays = [...player.completedDays, player.currentDay].sort((a, b) => a - b);
    }
    justCompletedDay = true;

    if (player.currentDay >= 7 && !player.rewardUnlocked) {
      const code = `PLAY50-${randomBytes(3).toString("hex").toUpperCase()}`;
      player.totalCoins = TOTAL_CHALLENGE_COINS;
      player.rewardUnlocked = true;
      player.rewardCode = code;
      player.rewardUnlockedAt = nowIso;
      justUnlockedReward = true;

      await writeJsonToPlayBucket(`${REWARDS_PREFIX}/${code}.json`, {
        code,
        playerId: player.playerId,
        email: player.email ?? null,
        unlockedAt: nowIso,
        redeemedAt: null,
        redeemedOrderNumber: null,
        redeemedOrderTotalPaise: null,
      });
    }
  }

  await writeJsonToPlayBucket(`${PLAYERS_PREFIX}/${player.playerId}.json`, player);
  return { player, justUnlockedReward, justCompletedDay };
}

export type StoredPlayRewardRecord = {
  code: string;
  playerId: string;
  email: string | null;
  unlockedAt: string;
  redeemedAt: string | null;
  redeemedOrderNumber: string | null;
  redeemedOrderTotalPaise: number | null;
};

export async function findPlayRewardByCode(rawCode: string): Promise<StoredPlayRewardRecord | null> {
  const code = rawCode.trim().toUpperCase();
  if (!/^PLAY50-[A-Z0-9]{4,12}$/.test(code)) return null;
  return readJsonFromPlayBucket<StoredPlayRewardRecord>(`${REWARDS_PREFIX}/${code}.json`);
}

export async function markPlayRewardRedeemed(
  rawCode: string,
  orderNumber: string,
  totalPaise: number
): Promise<void> {
  const record = await findPlayRewardByCode(rawCode);
  if (!record || record.redeemedAt) return;
  const nowIso = new Date().toISOString();

  await writeJsonToPlayBucket(`${REWARDS_PREFIX}/${record.code}.json`, {
    ...record,
    redeemedAt: nowIso,
    redeemedOrderNumber: orderNumber,
    redeemedOrderTotalPaise: totalPaise,
  });

  const player = await readJsonFromPlayBucket<PlayLoungePlayerState>(
    `${PLAYERS_PREFIX}/${record.playerId}.json`
  );
  if (player) {
    player.rewardRedeemedAt = nowIso;
    player.redeemedOrderNumber = orderNumber;
    player.redeemedOrderTotalPaise = totalPaise;
    player.updatedAt = nowIso;
    await writeJsonToPlayBucket(`${PLAYERS_PREFIX}/${record.playerId}.json`, player);
  }
}

export async function listAllPlayLoungePlayers(): Promise<PlayLoungePlayerState[]> {
  try {
    const supabase = await ensurePlayBucket();
    const { data: files, error } = await supabase.storage
      .from(PLAY_BUCKET)
      .list(PLAYERS_PREFIX, { limit: 1000, sortBy: { column: "updated_at", order: "desc" } });

    if (error || !files || files.length === 0) return [];

    const jsonFiles = files.filter((f) => f.name.endsWith(".json")).slice(0, 500);
    const loaded = await Promise.all(
      jsonFiles.map(async (file) => {
        const rec = await readJsonFromPlayBucket<PlayLoungePlayerState>(
          `${PLAYERS_PREFIX}/${file.name}`
        );
        if (!rec) return null;
        return normalizePlayerDayRollover(rec).nextState;
      })
    );

    return loaded
      .filter((p): p is PlayLoungePlayerState => p !== null)
      .sort((a, b) => Date.parse(b.updatedAt || b.createdAt) - Date.parse(a.updatedAt || a.createdAt));
  } catch (err) {
    console.warn("listAllPlayLoungePlayers warning:", err instanceof Error ? err.message : "unknown");
    return [];
  }
}
