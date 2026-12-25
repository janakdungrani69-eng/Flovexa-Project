import { NextResponse } from "next/server";
import { z } from "zod";
import { getSignedInUser } from "@/lib/supabase/roles";
import { getOrInitPlayLoungePlayer, recordPlayProgress } from "@/lib/play-lounge-server";
import { getSecondsUntilIstMidnight, MIN_DAILY_PLAY_SECONDS, type PlayGameId } from "@/lib/play-lounge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const GAME_IDS = ["crush", "snake", "sky", "breaker", "puzzle2048", "catcher", "memory"] as const;

const postSchema = z.object({
  playerId: z.string().trim().min(6).max(64),
  gameId: z.enum(GAME_IDS),
  coinsEarned: z.number().int().min(0).max(20).default(0),
  playSecondsDelta: z.number().int().min(0).max(45).default(0),
  score: z.number().int().min(0).max(1_000_000).default(0),
}).strict();

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const playerId = (searchParams.get("playerId") || "").trim();
    if (!playerId || playerId.length < 6) {
      return NextResponse.json({ error: "Missing playerId" }, { status: 400 });
    }

    const user = await getSignedInUser();
    const { player, wasReset } = await getOrInitPlayLoungePlayer(playerId, user ? {
      userId: user.id,
      email: user.email ?? null,
      displayName: (user.user_metadata?.full_name as string | undefined) ?? null,
    } : undefined);

    return NextResponse.json(
      {
        player,
        wasReset,
        minDailyPlaySeconds: MIN_DAILY_PLAY_SECONDS,
        secondsUntilReset: getSecondsUntilIstMidnight(),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Play Lounge GET error:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Could not load Play Lounge progress." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = postSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid play telemetry payload." }, { status: 400 });
    }

    const user = await getSignedInUser();
    const result = await recordPlayProgress({
      playerId: parsed.data.playerId,
      gameId: parsed.data.gameId as PlayGameId,
      coinsEarned: parsed.data.coinsEarned,
      playSecondsDelta: parsed.data.playSecondsDelta,
      score: parsed.data.score,
      userInfo: user
        ? {
            userId: user.id,
            email: user.email ?? null,
            displayName: (user.user_metadata?.full_name as string | undefined) ?? null,
          }
        : undefined,
    });

    return NextResponse.json(
      {
        player: result.player,
        justUnlockedReward: result.justUnlockedReward,
        justCompletedDay: result.justCompletedDay,
        minDailyPlaySeconds: MIN_DAILY_PLAY_SECONDS,
        secondsUntilReset: getSecondsUntilIstMidnight(),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Play Lounge POST error:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Could not save game coins right now." }, { status: 500 });
  }
}
