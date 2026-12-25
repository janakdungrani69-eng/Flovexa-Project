"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Crown,
  Flame,
  Gamepad2,
  Grid2x2Check,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Trophy,
  Zap,
} from "lucide-react";
import type { Product } from "@/lib/products";
import {
  createInitialPlayerState,
  DAILY_COIN_TARGETS,
  getDailyTargetForDay,
  getSecondsUntilIstMidnight,
  MIN_DAILY_PLAY_SECONDS,
  PLAY_GAMES,
  TOTAL_CHALLENGE_COINS,
  type PlayGameId,
  type PlayLoungePlayerState,
} from "@/lib/play-lounge";
import {
  BubblePopGame,
  NoteBreakerGame,
  PerfumeCrushGame,
  SkyDashGame,
} from "@/components/play-lounge-games";

type LoungeTab = PlayGameId;

function formatTimerClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

type SnakeDir = "up" | "down" | "left" | "right";
type GridPt = { x: number; y: number };

const SNAKE_COLS = 26;
const SNAKE_ROWS = 16;
const SNAKE_CELL = 22;

const OPPOSITE_DIR: Record<SnakeDir, SnakeDir> = {
  up: "down",
  down: "up",
  left: "right",
  right: "left",
};

function ptKey(p: GridPt): string {
  return `${p.x},${p.y}`;
}

function getSnakeLevelConfig(score: number, mode: "arena" | "classic") {
  if (score >= 320) return { level: 5, tickMs: 112, label: "5 · Master" };
  if (score >= 210) return { level: 4, tickMs: 132, label: "4 · Turbo" };
  if (score >= 120) return { level: 3, tickMs: 158, label: "3 · Steady" };
  if (score >= 50) return { level: 2, tickMs: 185, label: "2 · Smooth" };
  return {
    level: 1,
    tickMs: mode === "arena" ? 215 : 225,
    label: "1 · Warm-Up",
  };
}

function getWallsForLevel(level: number, mode: "arena" | "classic"): GridPt[] {
  if (mode === "classic" || level < 2) return [];
  const walls: GridPt[] = [];

  if (level >= 2) {
    walls.push(
      { x: 5, y: 3 },
      { x: 6, y: 3 },
      { x: 5, y: 4 },
      { x: 20, y: 3 },
      { x: 19, y: 3 },
      { x: 20, y: 4 },
      { x: 5, y: 12 },
      { x: 6, y: 12 },
      { x: 5, y: 11 },
      { x: 20, y: 12 },
      { x: 19, y: 12 },
      { x: 20, y: 11 }
    );
  }

  if (level >= 3) {
    for (let y = 6; y <= 9; y += 1) {
      walls.push({ x: 9, y }, { x: 16, y });
    }
  }

  if (level >= 4) {
    walls.push(
      { x: 12, y: 4 },
      { x: 13, y: 4 },
      { x: 12, y: 11 },
      { x: 13, y: 11 }
    );
  }

  if (level >= 5) {
    walls.push(
      { x: 2, y: 7 },
      { x: 2, y: 8 },
      { x: 23, y: 7 },
      { x: 23, y: 8 }
    );
  }

  return walls;
}

function pickFreeCell(blocked: Set<string>): GridPt {
  const candidates: GridPt[] = [];
  for (let y = 0; y < SNAKE_ROWS; y += 1) {
    for (let x = 0; x < SNAKE_COLS; x += 1) {
      if (!blocked.has(`${x},${y}`)) {
        candidates.push({ x, y });
      }
    }
  }
  if (candidates.length === 0) return { x: 0, y: 0 };
  return candidates[Math.floor(Math.random() * candidates.length)];
}

type MemoryCard = {
  uid: string;
  pairKey: string;
  label: string;
  imageUrl?: string | null;
  emoji: string;
  matched: boolean;
};

type FallingNote = {
  x: number;
  y: number;
  vy: number;
  radius: number;
  kind: "drop" | "star" | "rose" | "smoke";
  points: number;
  symbol: string;
};

type FloatingText = {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
};

const money = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(paise / 100);

function buildMemoryDeck(products: Product[], shuffleNow: boolean): MemoryCard[] {
  const fallbackPairs = [
    { key: "bergamot", label: "Bergamot", emoji: "🍋", imageUrl: null as string | null },
    { key: "oud", label: "Royal Oud", emoji: "🪵", imageUrl: null as string | null },
    { key: "rose", label: "Turkish Rose", emoji: "🌹", imageUrl: null as string | null },
    { key: "ocean", label: "Ocean Mist", emoji: "🌊", imageUrl: null as string | null },
    { key: "amber", label: "Warm Amber", emoji: "✨", imageUrl: null as string | null },
    { key: "vanilla", label: "Madagascar", emoji: "🍦", imageUrl: null as string | null },
  ];

  const baseItems: Array<{ key: string; label: string; emoji: string; imageUrl?: string | null }> = [];
  for (let i = 0; i < 6; i++) {
    const prod = products[i];
    if (prod) {
      baseItems.push({
        key: prod.id,
        label: prod.name.split(" ")[0],
        emoji: "✦",
        imageUrl: prod.imageUrl,
      });
    } else {
      baseItems.push(fallbackPairs[i]);
    }
  }

  const doubled: MemoryCard[] = baseItems.flatMap((item, idx) => [
    { uid: `${item.key}-a-${idx}`, pairKey: item.key, label: item.label, emoji: item.emoji, imageUrl: item.imageUrl, matched: false },
    { uid: `${item.key}-b-${idx}`, pairKey: item.key, label: item.label, emoji: item.emoji, imageUrl: item.imageUrl, matched: false },
  ]);

  if (!shuffleNow) {
    // Deterministic interleaved order for clean SSR hydration
    const interleaved: MemoryCard[] = [];
    for (let i = 0; i < 6; i++) {
      interleaved.push(doubled[i * 2]);
    }
    for (let i = 5; i >= 0; i--) {
      interleaved.push(doubled[i * 2 + 1]);
    }
    return interleaved;
  }

  const copy = [...doubled];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function StoryExperienceCard({
  products,
  onAddToBag,
}: {
  products: Product[];
  onAddToBag?: (product: Product) => void;
}) {
  const [tab, setTab] = useState<LoungeTab>("crush");

  // ============================================================================
  // 7-DAY COIN CHALLENGE & UNIFIED SCOREBOARD STATE
  // ============================================================================
  const [playerId, setPlayerId] = useState<string>("");
  const [playerState, setPlayerState] = useState<PlayLoungePlayerState>(() =>
    createInitialPlayerState("local-guest")
  );
  const [secondsUntilReset, setSecondsUntilReset] = useState<number>(() =>
    getSecondsUntilIstMidnight()
  );
  const [challengeNotice, setChallengeNotice] = useState<string>("");
  const [copiedCode, setCopiedCode] = useState(false);
  const [childGameActive, setChildGameActive] = useState(false);
  const [showPlan, setShowPlan] = useState(false);

  const playerIdRef = useRef<string>("");

  const syncPlayProgress = useCallback(
    async (gameId: PlayGameId, scoreVal: number, coinsDelta: number, secondsDelta: number) => {
      const pid = playerIdRef.current;
      if (!pid) return;
      try {
        const res = await fetch("/api/play-lounge", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            playerId: pid,
            gameId,
            score: Math.max(0, Math.round(scoreVal)),
            coinsEarned: Math.max(0, Math.min(20, Math.round(coinsDelta))),
            playSecondsDelta: Math.max(0, Math.min(45, Math.round(secondsDelta))),
          }),
        });
        if (!res.ok) return;
        const data = await res.json();
        if (data?.player) {
          setPlayerState(data.player as PlayLoungePlayerState);
          try {
            localStorage.setItem("flovexa-play-state-cache", JSON.stringify(data.player));
            if (data.player.rewardUnlocked && data.player.rewardCode && !data.player.rewardRedeemedAt) {
              localStorage.setItem("flovexa-play-reward-code", data.player.rewardCode);
            }
          } catch {}
        }
        if (data?.justUnlockedReward) {
          setChallengeNotice("👑 7-Day Challenge Complete! 50% OFF Vault Reward unlocked below!");
        } else if (data?.justCompletedDay) {
          setChallengeNotice("✅ Today's Day goal & 5m timer complete! Come back tomorrow to keep your streak.");
        }
      } catch {}
    },
    []
  );

  // Hydrate persistent Player ID & load server progress (preserves mid-day coins or resets missed days)
  useEffect(() => {
    const t = window.setTimeout(async () => {
      try {
        let pid = localStorage.getItem("flovexa-play-player-id") || "";
        if (!pid || pid.length < 6) {
          pid =
            typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
              ? `flx_${crypto.randomUUID().replace(/-/g, "")}`
              : `flx_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
          localStorage.setItem("flovexa-play-player-id", pid);
        }
        playerIdRef.current = pid;
        setPlayerId(pid);

        const cachedRaw = localStorage.getItem("flovexa-play-state-cache");
        if (cachedRaw) {
          try {
            const parsed = JSON.parse(cachedRaw) as PlayLoungePlayerState;
            if (parsed?.playerId === pid) setPlayerState(parsed);
          } catch {}
        }

        const res = await fetch(`/api/play-lounge?playerId=${encodeURIComponent(pid)}`, {
          cache: "no-store",
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.player) {
            setPlayerState(data.player as PlayLoungePlayerState);
            localStorage.setItem("flovexa-play-state-cache", JSON.stringify(data.player));
            if (data.player.rewardUnlocked && data.player.rewardCode && !data.player.rewardRedeemedAt) {
              localStorage.setItem("flovexa-play-reward-code", data.player.rewardCode);
            } else if (data.player.rewardRedeemedAt) {
              localStorage.removeItem("flovexa-play-reward-code");
            }
          }
          if (typeof data?.secondsUntilReset === "number") {
            setSecondsUntilReset(data.secondsUntilReset);
          }
          if (data?.wasReset) {
            setChallengeNotice("⚠️ Yesterday's daily goal wasn't finished — Streak reset to Day 1 (0 Coins).");
          }
        }
      } catch {}
    }, 0);
    return () => window.clearTimeout(t);
  }, []);

  // Midnight countdown clock ticker (every 1s)
  useEffect(() => {
    const timer = window.setInterval(() => {
      setSecondsUntilReset((prev) => (prev > 0 ? prev - 1 : getSecondsUntilIstMidnight()));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const syncPlayProgressRef = useRef(syncPlayProgress);
  useEffect(() => {
    syncPlayProgressRef.current = syncPlayProgress;
  }, [syncPlayProgress]);

  // ============================================================================
  // GAME 1: SCENT CATCHER ARCADE (30-SECOND CANVAS GAME)
  // ============================================================================
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bottleXRef = useRef<number>(340);
  const keysRef = useRef<{ left: boolean; right: boolean }>({ left: false, right: false });
  const [catcherStatus, setCatcherStatus] = useState<"idle" | "playing" | "ended">("idle");
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(1);
  const [timeLeft, setTimeLeft] = useState(30);
  const [bestScore, setBestScore] = useState(0);

  useEffect(() => {
    const t = window.setTimeout(() => {
      try {
        const saved = Number(localStorage.getItem("flovexa-catcher-best") || "0");
        if (saved > 0) setBestScore(saved);
      } catch {}
    }, 0);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    if (catcherStatus !== "playing") return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const W = 680;
    const H = 330;
    let rafId = 0;
    let lastTs = performance.now();
    let spawnAcc = 0;
    let localScore = 0;
    let localCombo = 1;
    let remainingMs = 30000;
    let lastShownSec = 30;
    const items: FallingNote[] = [];
    const popups: FloatingText[] = [];

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keysRef.current.left = true;
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keysRef.current.right = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keysRef.current.left = false;
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keysRef.current.right = false;
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);

    function spawnNote() {
      const roll = Math.random();
      let kind: FallingNote["kind"] = "drop";
      let points = 10;
      let symbol = "💧";
      let vy = 155 + Math.random() * 85;
      if (roll > 0.84) {
        kind = "smoke";
        points = -15;
        symbol = "💨";
        vy = 185 + Math.random() * 90;
      } else if (roll > 0.66) {
        kind = "star";
        points = 25;
        symbol = "✦";
        vy = 195 + Math.random() * 90;
      } else if (roll > 0.45) {
        kind = "rose";
        points = 15;
        symbol = "🌹";
      }
      items.push({
        x: 34 + Math.random() * (W - 68),
        y: -24,
        vy,
        radius: 20,
        kind,
        points,
        symbol,
      });
    }

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      remainingMs -= dt * 1000;
      const secNow = Math.max(0, Math.ceil(remainingMs / 1000));
      if (secNow !== lastShownSec) {
        lastShownSec = secNow;
        setTimeLeft(secNow);
      }

      if (remainingMs <= 0) {
        setCatcherStatus("ended");
        const earned = localScore >= 220 ? 14 : localScore >= 70 ? 8 : 0;
        void syncPlayProgressRef.current("catcher", localScore, earned, 0);
        setBestScore((prev) => {
          const next = Math.max(prev, localScore);
          try {
            localStorage.setItem("flovexa-catcher-best", String(next));
          } catch {}
          return next;
        });
        return;
      }

      // Move catcher bottle via arrow keys/buttons
      const speed = 440;
      if (keysRef.current.left) bottleXRef.current = Math.max(40, bottleXRef.current - speed * dt);
      if (keysRef.current.right) bottleXRef.current = Math.min(W - 40, bottleXRef.current + speed * dt);

      spawnAcc += dt;
      if (spawnAcc >= 0.48) {
        spawnAcc = 0;
        spawnNote();
      }

      // Clear deep midnight obsidian arena background
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, "#0a0f1a");
      bg.addColorStop(1, "#131b2c");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Ambient gold glow behind catcher
      const bx = bottleXRef.current;
      const by = H - 46;
      const halo = ctx.createRadialGradient(bx, by, 6, bx, by, 68);
      halo.addColorStop(0, "rgba(224, 189, 133, 0.34)");
      halo.addColorStop(1, "rgba(224, 189, 133, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(bx, by, 68, 0, Math.PI * 2);
      ctx.fill();

      // Update & draw falling notes
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        it.y += it.vy * dt;

        // Draw orb
        ctx.save();
        ctx.beginPath();
        ctx.arc(it.x, it.y, it.radius, 0, Math.PI * 2);
        if (it.kind === "smoke") {
          ctx.fillStyle = "rgba(180, 65, 55, 0.28)";
          ctx.strokeStyle = "rgba(240, 120, 110, 0.65)";
        } else if (it.kind === "star") {
          ctx.fillStyle = "rgba(224, 189, 133, 0.34)";
          ctx.strokeStyle = "#f4d498";
        } else {
          ctx.fillStyle = "rgba(215, 178, 121, 0.2)";
          ctx.strokeStyle = "rgba(232, 198, 142, 0.72)";
        }
        ctx.lineWidth = 1.6;
        ctx.fill();
        ctx.stroke();

        ctx.font = it.kind === "star" ? "bold 18px sans-serif" : "18px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#fce6bd";
        ctx.fillText(it.symbol, it.x, it.y + 1);
        ctx.restore();

        // Catch collision
        const hitX = Math.abs(it.x - bx) < 42;
        const hitY = it.y + it.radius >= by - 26 && it.y - it.radius <= by + 26;
        if (hitX && hitY) {
          items.splice(i, 1);
          if (it.kind === "smoke") {
            localScore = Math.max(0, localScore + it.points);
            localCombo = 1;
            popups.push({ x: bx, y: by - 36, text: "-15 Smoke!", color: "#fca5a5", life: 0.9 });
          } else {
            const gained = it.points * localCombo;
            localScore += gained;
            localCombo = Math.min(4, localCombo + 1);
            popups.push({
              x: bx,
              y: by - 36,
              text: `+${gained}${localCombo > 2 ? ` (x${localCombo - 1})` : ""}`,
              color: "#f6d8a2",
              life: 0.9,
            });
          }
          setScore(localScore);
          setCombo(localCombo);
          continue;
        }

        if (it.y > H + 30) {
          if (it.kind !== "smoke") {
            localCombo = 1;
            setCombo(1);
          }
          items.splice(i, 1);
        }
      }

      // Draw Flovexa Luxury Bottle Catcher
      ctx.save();
      // Cap
      ctx.fillStyle = "#110d0a";
      ctx.strokeStyle = "#d9b377";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(bx - 12, by - 30, 24, 13, 3);
      ctx.fill();
      ctx.stroke();

      // Bottle Body
      const bottleGrad = ctx.createLinearGradient(bx - 28, by - 16, bx + 28, by + 26);
      bottleGrad.addColorStop(0, "#f2d39c");
      bottleGrad.addColorStop(0.5, "#c99b57");
      bottleGrad.addColorStop(1, "#8f642c");
      ctx.fillStyle = bottleGrad;
      ctx.beginPath();
      ctx.roundRect(bx - 28, by - 16, 56, 42, 8);
      ctx.fill();
      ctx.strokeStyle = "#fff1d4";
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Label
      ctx.fillStyle = "#1d1711";
      ctx.beginPath();
      ctx.roundRect(bx - 20, by - 4, 40, 18, 3);
      ctx.fill();
      ctx.fillStyle = "#f4d6a0";
      ctx.font = "bold 8px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("FLOVEXA", bx, by + 5);
      ctx.restore();

      // Popups
      for (let i = popups.length - 1; i >= 0; i--) {
        const p = popups[i];
        p.y -= 38 * dt;
        p.life -= dt;
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.font = "bold 14px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(p.text, p.x, p.y);
        ctx.restore();
        if (p.life <= 0) popups.splice(i, 1);
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [catcherStatus]);

  function startCatcherGame() {
    bottleXRef.current = 340;
    setScore(0);
    setCombo(1);
    setTimeLeft(30);
    setCatcherStatus("playing");
  }

  function moveBottleToClientX(clientX: number) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width) return;
    const x = ((clientX - rect.left) / rect.width) * 680;
    bottleXRef.current = Math.max(40, Math.min(640, x));
  }

  const rewardProduct = useMemo(() => {
    if (products.length === 0) return null;
    if (score >= 300) return products[0];
    if (score >= 150) return products[1] ?? products[0];
    return products[2] ?? products[0];
  }, [products, score]);

  const catcherRank =
    score >= 350 ? "👑 Royal Master Perfumer" : score >= 180 ? "✨ Golden Scent Alchemist" : "🌿 Atelier Explorer";

  // ============================================================================
  // GAME 2: LUXURY SCENT MEMORY MATCH (12-CARD 3D FLIP GAME)
  // ============================================================================
  const [deck, setDeck] = useState<MemoryCard[]>(() => buildMemoryDeck(products, false));
  const [flippedIndices, setFlippedIndices] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [lockBoard, setLockBoard] = useState(false);
  const [bestMoves, setBestMoves] = useState<number | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => {
      try {
        const saved = Number(localStorage.getItem("flovexa-memory-best") || "0");
        if (saved > 0) setBestMoves(saved);
      } catch {}
    }, 0);
    return () => window.clearTimeout(t);
  }, []);

  const matchedPairsCount = deck.filter((c) => c.matched).length / 2;
  const memoryWon = deck.length > 0 && matchedPairsCount === deck.length / 2;

  function resetMemoryGame() {
    setDeck(buildMemoryDeck(products, true));
    setFlippedIndices([]);
    setMoves(0);
    setLockBoard(false);
  }

  function handleFlipCard(idx: number) {
    if (lockBoard || deck[idx].matched || flippedIndices.includes(idx)) return;
    const nextFlipped = [...flippedIndices, idx];
    setFlippedIndices(nextFlipped);

    if (nextFlipped.length === 2) {
      const nextMoves = moves + 1;
      setMoves(nextMoves);
      const [firstIdx, secondIdx] = nextFlipped;
      if (deck[firstIdx].pairKey === deck[secondIdx].pairKey) {
        const nextDeck = deck.map((c, i) =>
          i === firstIdx || i === secondIdx ? { ...c, matched: true } : c
        );
        setDeck(nextDeck);
        setFlippedIndices([]);
        if (nextDeck.every((c) => c.matched)) {
          void syncPlayProgressRef.current("memory", Math.max(20, 220 - nextMoves * 10), 8, 0);
          setBestMoves((prev) => {
            const nextBest = prev === null ? nextMoves : Math.min(prev, nextMoves);
            try {
              localStorage.setItem("flovexa-memory-best", String(nextBest));
            } catch {}
            return nextBest;
          });
        }
      } else {
        setLockBoard(true);
        window.setTimeout(() => {
          setFlippedIndices([]);
          setLockBoard(false);
        }, 720);
      }
    }
  }

  // ============================================================================
  // GAME 3: VELVET SNAKE ARENA (SPEED LEVELS, VAULT WALLS & GOLDEN ORBS)
  // ============================================================================
  const snakeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const snakeTouchRef = useRef<{ x: number; y: number } | null>(null);

  const [snakeMode, setSnakeMode] = useState<"arena" | "classic">("arena");
  const [snakeStatus, setSnakeStatus] = useState<"idle" | "playing" | "paused" | "ended">("idle");
  const [snakeHud, setSnakeHud] = useState({
    score: 0,
    best: 0,
    level: 1,
    speedLabel: "1 · Warm-Up",
    length: 4,
    combo: 0,
    endReason: "",
  });

  const snakeRuntimeRef = useRef<{
    body: GridPt[];
    dir: SnakeDir;
    dirQueue: SnakeDir[];
    food: GridPt;
    bonusOrb: { pt: GridPt; expiresAt: number } | null;
    poisonOrb: GridPt | null;
    walls: GridPt[];
    score: number;
    best: number;
    level: number;
    combo: number;
    eatenCount: number;
    nextCoinScore: number;
    particles: Array<{ x: number; y: number; vx: number; vy: number; color: string; life: number }>;
    floats: Array<{ x: number; y: number; text: string; color: string; life: number }>;
  }>({
    body: [
      { x: 10, y: 8 },
      { x: 9, y: 8 },
      { x: 8, y: 8 },
      { x: 7, y: 8 },
    ],
    dir: "right",
    dirQueue: [],
    food: { x: 18, y: 8 },
    bonusOrb: null,
    poisonOrb: null,
    walls: [],
    score: 0,
    best: 0,
    level: 1,
    combo: 0,
    eatenCount: 0,
    nextCoinScore: 30,
    particles: [],
    floats: [],
  });

  useEffect(() => {
    const t = window.setTimeout(() => {
      try {
        const saved = Number(localStorage.getItem("flovexa-snake-best") || "0");
        if (saved > 0) {
          snakeRuntimeRef.current.best = saved;
          setSnakeHud((cur) => ({ ...cur, best: Math.max(cur.best, saved) }));
        }
      } catch {}
    }, 0);
    return () => window.clearTimeout(t);
  }, []);

  function queueSnakeDirection(nextDir: SnakeDir) {
    const rt = snakeRuntimeRef.current;
    const referenceDir = rt.dirQueue.length > 0 ? rt.dirQueue[rt.dirQueue.length - 1] : rt.dir;
    if (nextDir === referenceDir || OPPOSITE_DIR[nextDir] === referenceDir) return;
    if (rt.dirQueue.length < 2) {
      rt.dirQueue.push(nextDir);
    }
  }

  function startSnakeGame(overrideMode?: "arena" | "classic") {
    const activeMode = overrideMode ?? snakeMode;
    const rt = snakeRuntimeRef.current;
    const initialBody: GridPt[] = [
      { x: 10, y: 8 },
      { x: 9, y: 8 },
      { x: 8, y: 8 },
      { x: 7, y: 8 },
    ];
    const blocked = new Set(initialBody.map(ptKey));
    const firstFood = pickFreeCell(blocked);
    const cfg = getSnakeLevelConfig(0, activeMode);

    rt.body = initialBody;
    rt.dir = "right";
    rt.dirQueue = [];
    rt.food = firstFood;
    rt.bonusOrb = null;
    rt.poisonOrb = null;
    rt.walls = getWallsForLevel(1, activeMode);
    rt.score = 0;
    rt.level = 1;
    rt.combo = 0;
    rt.eatenCount = 0;
    rt.nextCoinScore = 30;
    rt.particles = [];
    rt.floats = [];

    setSnakeHud({
      score: 0,
      best: rt.best,
      level: 1,
      speedLabel: cfg.label,
      length: initialBody.length,
      combo: 0,
      endReason: "",
    });
    setSnakeStatus("playing");
  }

  useEffect(() => {
    if (tab !== "snake") return;

    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")
      ) {
        return;
      }

      if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") {
        e.preventDefault();
        queueSnakeDirection("up");
      } else if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") {
        e.preventDefault();
        queueSnakeDirection("down");
      } else if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
        e.preventDefault();
        queueSnakeDirection("left");
      } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
        e.preventDefault();
        queueSnakeDirection("right");
      } else if (e.key === " ") {
        e.preventDefault();
        setSnakeStatus((cur) => {
          if (cur === "playing") return "paused";
          if (cur === "paused") return "playing";
          return cur;
        });
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [tab]);

  useEffect(() => {
    if (tab !== "snake") return;
    const canvas = snakeCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const width = SNAKE_COLS * SNAKE_CELL;
    const height = SNAKE_ROWS * SNAKE_CELL;
    let rafId = 0;
    let lastTime = performance.now();
    let accumulator = 0;

    function drawFrame(now: number) {
      if (!ctx) return;
      const rt = snakeRuntimeRef.current;

      // Background gradient
      const bg = ctx.createRadialGradient(width * 0.5, height * 0.5, 40, width * 0.5, height * 0.5, width * 0.72);
      bg.addColorStop(0, "#141d2e");
      bg.addColorStop(1, "#090d16");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      // Subtle luxury lattice dots
      ctx.fillStyle = "rgba(215, 178, 121, 0.08)";
      for (let gx = 1; gx < SNAKE_COLS; gx += 1) {
        for (let gy = 1; gy < SNAKE_ROWS; gy += 1) {
          ctx.fillRect(gx * SNAKE_CELL - 0.7, gy * SNAKE_CELL - 0.7, 1.4, 1.4);
        }
      }

      // Draw Vault Obstacle Walls
      for (const w of rt.walls) {
        const wx = w.x * SNAKE_CELL;
        const wy = w.y * SNAKE_CELL;
        ctx.fillStyle = "#4b3826";
        ctx.beginPath();
        ctx.roundRect(wx + 2, wy + 2, SNAKE_CELL - 4, SNAKE_CELL - 4, 5);
        ctx.fill();
        ctx.strokeStyle = "#d7b279";
        ctx.lineWidth = 1.2;
        ctx.stroke();

        ctx.fillStyle = "rgba(240, 207, 149, 0.35)";
        ctx.fillRect(wx + 7, wy + 7, SNAKE_CELL - 14, SNAKE_CELL - 14);
      }

      // Draw Golden Essence Food Orb
      {
        const fx = rt.food.x * SNAKE_CELL + SNAKE_CELL / 2;
        const fy = rt.food.y * SNAKE_CELL + SNAKE_CELL / 2;
        const pulse = 7 + Math.sin(now * 0.008) * 1.4;
        const glow = ctx.createRadialGradient(fx, fy, 1, fx, fy, pulse + 6);
        glow.addColorStop(0, "#fff5db");
        glow.addColorStop(0.5, "#f0cf95");
        glow.addColorStop(1, "rgba(215, 178, 121, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(fx, fy, pulse + 6, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#f7dcb0";
        ctx.beginPath();
        ctx.arc(fx, fy, 5.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw Timed Royal Elixir Bonus Orb
      if (rt.bonusOrb) {
        const bx = rt.bonusOrb.pt.x * SNAKE_CELL + SNAKE_CELL / 2;
        const by = rt.bonusOrb.pt.y * SNAKE_CELL + SNAKE_CELL / 2;
        const ratio = Math.max(0, Math.min(1, (rt.bonusOrb.expiresAt - now) / 7000));

        ctx.strokeStyle = "#34d399";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(bx, by, 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
        ctx.stroke();

        ctx.fillStyle = "#6ee7b7";
        ctx.beginPath();
        ctx.moveTo(bx, by - 6);
        ctx.lineTo(bx + 6, by);
        ctx.lineTo(bx, by + 6);
        ctx.lineTo(bx - 6, by);
        ctx.closePath();
        ctx.fill();
      }

      // Draw Cursed Smoke Trap Orb
      if (rt.poisonOrb) {
        const px = rt.poisonOrb.x * SNAKE_CELL + SNAKE_CELL / 2;
        const py = rt.poisonOrb.y * SNAKE_CELL + SNAKE_CELL / 2;
        const pGlow = ctx.createRadialGradient(px, py, 1, px, py, 12);
        pGlow.addColorStop(0, "rgba(248, 113, 113, 0.9)");
        pGlow.addColorStop(1, "rgba(185, 28, 28, 0)");
        ctx.fillStyle = pGlow;
        ctx.beginPath();
        ctx.arc(px, py, 12, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#ef4444";
        ctx.beginPath();
        ctx.arc(px, py, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#fecaca";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(px - 2.5, py - 2.5);
        ctx.lineTo(px + 2.5, py + 2.5);
        ctx.moveTo(px + 2.5, py - 2.5);
        ctx.lineTo(px - 2.5, py + 2.5);
        ctx.stroke();
      }

      // Draw Snake Body (tail -> head)
      const total = rt.body.length;
      for (let i = total - 1; i >= 0; i -= 1) {
        const seg = rt.body[i];
        const sx = seg.x * SNAKE_CELL;
        const sy = seg.y * SNAKE_CELL;
        const isHead = i === 0;
        const inset = isHead ? 1.5 : Math.min(4.2, 2 + (i / Math.max(1, total)) * 2.2);

        if (isHead) {
          ctx.fillStyle = "#f6d99c";
          ctx.shadowColor = "rgba(240, 207, 149, 0.55)";
          ctx.shadowBlur = 10;
        } else {
          const fade = Math.max(0.45, 1 - (i / total) * 0.52);
          ctx.fillStyle = i % 2 === 0 ? `rgba(215, 178, 121, ${fade})` : `rgba(176, 134, 78, ${fade})`;
          ctx.shadowBlur = 0;
        }

        ctx.beginPath();
        ctx.roundRect(sx + inset, sy + inset, SNAKE_CELL - inset * 2, SNAKE_CELL - inset * 2, isHead ? 7 : 5);
        ctx.fill();
        ctx.shadowBlur = 0;

        if (isHead) {
          ctx.fillStyle = "#1c150f";
          const cx = sx + SNAKE_CELL / 2;
          const cy = sy + SNAKE_CELL / 2;
          const eyeOffset = 4;
          const sideOffset = 3.5;
          if (rt.dir === "right") {
            ctx.fillRect(cx + eyeOffset - 1, cy - sideOffset - 1, 2.5, 2.5);
            ctx.fillRect(cx + eyeOffset - 1, cy + sideOffset - 1.5, 2.5, 2.5);
          } else if (rt.dir === "left") {
            ctx.fillRect(cx - eyeOffset - 1.5, cy - sideOffset - 1, 2.5, 2.5);
            ctx.fillRect(cx - eyeOffset - 1.5, cy + sideOffset - 1.5, 2.5, 2.5);
          } else if (rt.dir === "up") {
            ctx.fillRect(cx - sideOffset - 1, cy - eyeOffset - 1.5, 2.5, 2.5);
            ctx.fillRect(cx + sideOffset - 1.5, cy - eyeOffset - 1.5, 2.5, 2.5);
          } else {
            ctx.fillRect(cx - sideOffset - 1, cy + eyeOffset - 1, 2.5, 2.5);
            ctx.fillRect(cx + sideOffset - 1.5, cy + eyeOffset - 1, 2.5, 2.5);
          }
        }
      }

      // Particles & Floating Popups
      rt.particles = rt.particles.filter((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.life -= 0.05;
        if (p.life <= 0) return false;
        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        return true;
      });

      rt.floats = rt.floats.filter((f) => {
        f.y -= 0.8;
        f.life -= 0.035;
        if (f.life <= 0) return false;
        ctx.globalAlpha = f.life;
        ctx.fillStyle = f.color;
        ctx.font = "700 13px sans-serif";
        ctx.fillText(f.text, f.x, f.y);
        ctx.globalAlpha = 1;
        return true;
      });
    }

    function stepSnakeSimulation(now: number) {
      const rt = snakeRuntimeRef.current;

      if (rt.bonusOrb && now >= rt.bonusOrb.expiresAt) {
        rt.bonusOrb = null;
      }

      if (rt.dirQueue.length > 0) {
        rt.dir = rt.dirQueue.shift() as SnakeDir;
      }

      const head = rt.body[0];
      const nextHead: GridPt = {
        x: head.x + (rt.dir === "right" ? 1 : rt.dir === "left" ? -1 : 0),
        y: head.y + (rt.dir === "down" ? 1 : rt.dir === "up" ? -1 : 0),
      };

      // Perimeter Collision
      if (
        nextHead.x < 0 ||
        nextHead.x >= SNAKE_COLS ||
        nextHead.y < 0 ||
        nextHead.y >= SNAKE_ROWS
      ) {
        setSnakeHud((cur) => ({ ...cur, endReason: "Crashed into the outer vault wall!" }));
        setSnakeStatus("ended");
        return;
      }

      // Obstacle Wall Collision
      if (rt.walls.some((w) => w.x === nextHead.x && w.y === nextHead.y)) {
        setSnakeHud((cur) => ({ ...cur, endReason: "Smashed into a Golden Vault Pillar!" }));
        setSnakeStatus("ended");
        return;
      }

      const ateFood = nextHead.x === rt.food.x && nextHead.y === rt.food.y;
      const ateBonus = Boolean(
        rt.bonusOrb && nextHead.x === rt.bonusOrb.pt.x && nextHead.y === rt.bonusOrb.pt.y
      );
      const hitPoison = Boolean(
        rt.poisonOrb && nextHead.x === rt.poisonOrb.x && nextHead.y === rt.poisonOrb.y
      );

      // Self-Collision (ignore tail tip if not growing)
      const bodyToCheck = ateFood || ateBonus ? rt.body : rt.body.slice(0, -1);
      if (bodyToCheck.some((seg) => seg.x === nextHead.x && seg.y === nextHead.y)) {
        setSnakeHud((cur) => ({ ...cur, endReason: "Bit your own trail!" }));
        setSnakeStatus("ended");
        return;
      }

      rt.body.unshift(nextHead);
      if (!ateFood && !ateBonus) {
        rt.body.pop();
      }

      let hudDirty = false;
      const px = nextHead.x * SNAKE_CELL + SNAKE_CELL / 2;
      const py = nextHead.y * SNAKE_CELL + SNAKE_CELL / 2;

      if (ateFood) {
        rt.eatenCount += 1;
        rt.combo = Math.min(4, rt.combo + 1);
        const gained = 10 + (rt.combo - 1) * 5;
        rt.score += gained;
        hudDirty = true;

        for (let k = 0; k < 8; k += 1) {
          const ang = (Math.PI * 2 * k) / 8;
          rt.particles.push({
            x: px,
            y: py,
            vx: Math.cos(ang) * 2,
            vy: Math.sin(ang) * 2,
            color: "#f6d99c",
            life: 1,
          });
        }
        rt.floats.push({
          x: px - 10,
          y: py - 8,
          text: `+${gained}${rt.combo > 1 ? ` x${rt.combo}` : ""}`,
          color: "#fde68a",
          life: 1,
        });
      }

      if (ateBonus) {
        rt.bonusOrb = null;
        const bonusPts = 35;
        rt.score += bonusPts;
        hudDirty = true;
        rt.floats.push({ x: px - 12, y: py - 10, text: "+35 ELIXIR!", color: "#6ee7b7", life: 1 });
      }

      if (hitPoison) {
        rt.poisonOrb = null;
        rt.combo = 0;
        rt.score = Math.max(0, rt.score - 25);
        hudDirty = true;
        rt.floats.push({ x: px - 14, y: py - 10, text: "-25 SMOKE!", color: "#fca5a5", life: 1 });
      }

      // Level Up & Safe Wall Progression
      const nextCfg = getSnakeLevelConfig(rt.score, snakeMode);
      if (nextCfg.level > rt.level) {
        rt.level = nextCfg.level;
        const safeZone = new Set<string>(rt.body.map(ptKey));
        for (let step = 1; step <= 3; step += 1) {
          safeZone.add(
            ptKey({
              x: nextHead.x + (rt.dir === "right" ? step : rt.dir === "left" ? -step : 0),
              y: nextHead.y + (rt.dir === "down" ? step : rt.dir === "up" ? -step : 0),
            })
          );
        }
        safeZone.add(ptKey(rt.food));

        const candidateWalls = getWallsForLevel(nextCfg.level, snakeMode);
        rt.walls = candidateWalls.filter((w) => !safeZone.has(ptKey(w)));
        rt.floats.push({
          x: Math.max(24, px - 24),
          y: Math.max(24, py - 14),
          text: `LEVEL ${nextCfg.level}!`,
          color: "#f0cf95",
          life: 1.2,
        });
        hudDirty = true;
      }

      // Respawn Golden Food / Optional Bonus / Optional Poison after eating
      if (ateFood) {
        const occupied = new Set<string>([
          ...rt.body.map(ptKey),
          ...rt.walls.map(ptKey),
          ...(rt.bonusOrb ? [ptKey(rt.bonusOrb.pt)] : []),
          ...(rt.poisonOrb ? [ptKey(rt.poisonOrb)] : []),
        ]);
        rt.food = pickFreeCell(occupied);
        occupied.add(ptKey(rt.food));

        if (!rt.bonusOrb && rt.eatenCount % 4 === 0) {
          rt.bonusOrb = { pt: pickFreeCell(occupied), expiresAt: now + 7000 };
          occupied.add(ptKey(rt.bonusOrb.pt));
        }

        if (snakeMode === "arena" && rt.level >= 2 && rt.eatenCount % 3 === 0) {
          rt.poisonOrb = pickFreeCell(occupied);
        } else if (rt.eatenCount % 5 === 0) {
          rt.poisonOrb = null;
        }
      }

      if (rt.score > rt.best) {
        rt.best = rt.score;
        try {
          localStorage.setItem("flovexa-snake-best", String(rt.best));
        } catch {}
      }

      if (rt.score >= rt.nextCoinScore) {
        rt.nextCoinScore += 30;
        void syncPlayProgressRef.current("snake", rt.score, 7, 0);
      }

      if (hudDirty) {
        setSnakeHud({
          score: rt.score,
          best: rt.best,
          level: nextCfg.level,
          speedLabel: nextCfg.label,
          length: rt.body.length,
          combo: rt.combo,
          endReason: "",
        });
      }
    }

    function loop(now: number) {
      const dt = Math.min(80, now - lastTime);
      lastTime = now;

      if (snakeStatus === "playing") {
        const cfg = getSnakeLevelConfig(snakeRuntimeRef.current.score, snakeMode);
        accumulator += dt;
        while (accumulator >= cfg.tickMs) {
          accumulator -= cfg.tickMs;
          stepSnakeSimulation(now);
        }
      }

      drawFrame(now);
      rafId = window.requestAnimationFrame(loop);
    }

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [tab, snakeStatus, snakeMode]);

  const snakeRewardProduct = useMemo(() => {
    if (products.length === 0) return null;
    if (snakeHud.score >= 220) return products[0];
    if (snakeHud.score >= 90) return products[1] ?? products[0];
    return products[2] ?? products[0];
  }, [products, snakeHud.score]);

  // Active Gameplay Heartbeat (tracks minimum ~5 min daily play time & saves mid-day progress)
  const isAnyGameActivelyPlaying =
    childGameActive || snakeStatus === "playing" || catcherStatus === "playing";

  useEffect(() => {
    if (!isAnyGameActivelyPlaying || !playerId) return;
    const heartbeat = window.setInterval(() => {
      setPlayerState((cur) => ({
        ...cur,
        todayPlaySeconds: (cur.todayPlaySeconds || 0) + 5,
      }));
      void syncPlayProgressRef.current(tab, 0, 0, 5);
    }, 5000);
    return () => window.clearInterval(heartbeat);
  }, [isAnyGameActivelyPlaying, playerId, tab]);

  const dailyTargetCoins = getDailyTargetForDay(playerState.currentDay);
  const todayProgressPct = Math.min(100, Math.round((playerState.todayCoins / Math.max(1, dailyTargetCoins)) * 100));
  const todayCompleted = Boolean(
    playerState.dayCompletedDate &&
      playerState.todayCoins >= dailyTargetCoins &&
      playerState.todayPlaySeconds >= MIN_DAILY_PLAY_SECONDS
  );

  function getTabIcon(gameId: PlayGameId) {
    if (gameId === "crush") return <Sparkles size={13} />;
    if (gameId === "snake") return <Crown size={13} />;
    if (gameId === "sky") return <Zap size={13} />;
    if (gameId === "breaker") return <Flame size={13} />;
    if (gameId === "puzzle2048") return <Flame size={13} />;
    if (gameId === "catcher") return <Sparkles size={13} />;
    return <Grid2x2Check size={13} />;
  }

  return (
    <div className="vault-shell">
      {/* Luxury Side-by-Side Header + Compact Gold Challenge Scorecard */}
      <div className="vault-header lounge-compact-header">
        <div className="vault-title-block">
          <span className="vault-pill-tag">
            <Gamepad2 size={12} /> 7-DAY PLAY &amp; WIN · 50% OFF
          </span>
          <h2>
            Play &amp; Collect <em>700 Coins.</em>
          </h2>
          <p className="lounge-header-sub">
            Play 5 mins daily &amp; earn <strong>100 coins/day</strong> for 7 days to unlock <strong>50% OFF</strong> any perfume (no other offers stack).
          </p>
        </div>

        <div className="lounge-compact-tracker">
          <div className="lounge-compact-stats">
            <div className="lounge-cs-pill is-gold">
              <span>DAY</span>
              <strong>{playerState.currentDay}/7</strong>
            </div>
            <div className="lounge-cs-pill">
              <span>TODAY</span>
              <strong>🪙 {playerState.todayCoins}/{dailyTargetCoins}</strong>
            </div>
            <div className="lounge-cs-pill">
              <span>TIME</span>
              <strong>
                <Clock size={11} />{" "}
                {playerState.todayPlaySeconds >= MIN_DAILY_PLAY_SECONDS
                  ? "05:00+ ✓"
                  : `${formatTimerClock(playerState.todayPlaySeconds)}/05:00`}
              </strong>
            </div>
            <div className="lounge-cs-pill">
              <span>TOTAL</span>
              <strong>{playerState.totalCoins}/{TOTAL_CHALLENGE_COINS}</strong>
            </div>
            <div className="lounge-cs-pill">
              <span>RESET</span>
              <strong>{formatTimerClock(secondsUntilReset)}</strong>
            </div>
          </div>

          <div className="lounge-tracker-footer">
            <div className="lounge-progress-rail" aria-hidden="true">
              <div className="lounge-progress-fill" style={{ width: `${todayProgressPct}%` }} />
            </div>
            {todayCompleted && !playerState.rewardUnlocked && (
              <span className="lounge-day-saved-chip">
                <Check size={11} /> Day {playerState.currentDay} Saved
              </span>
            )}
            <button
              type="button"
              className={`lounge-plan-toggle${showPlan ? " is-open" : ""}`}
              onClick={() => setShowPlan((prev) => !prev)}
            >
              {showPlan ? "Hide Plan ▴" : "7-Day Plan ▾"}
            </button>
          </div>
        </div>
      </div>

      {/* Expandable 7-Day Roadmap & Rules Drawer (Collapsed by default) */}
      {showPlan && (
        <div className="lounge-challenge-panel">
          <p className="lounge-challenge-rules">
            Play any of the 7 games below for at least <b>5 minutes</b> daily until you hit today&apos;s coin goal (<b>{dailyTargetCoins} coins</b>). Mid-day coins stay saved if you return before midnight IST — missing a day or leaving today unfinished resets your streak back to <b>Day 1 (0 Coins)</b>.
          </p>
          <div className="lounge-streak-days">
            {DAILY_COIN_TARGETS.map((reqCoins, idx) => {
              const dayNum = idx + 1;
              const isDone = playerState.completedDays.includes(dayNum);
              const isCurrent = !isDone && playerState.currentDay === dayNum;
              return (
                <div
                  key={dayNum}
                  className={`lounge-day-pill${isDone ? " is-done" : ""}${isCurrent ? " is-current" : ""}`}
                >
                  <small>DAY {dayNum}</small>
                  <strong>{isDone ? "✓ Done" : `${reqCoins} 🪙`}</strong>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {challengeNotice && (
        <div className="lounge-today-done-note">
          <Sparkles size={14} />
          <span>{challengeNotice}</span>
        </div>
      )}

      {playerState.rewardUnlocked && playerState.rewardCode && !playerState.rewardRedeemedAt && (
        <div className="lounge-reward-unlocked-box">
          <div>
            <span className="lounge-badge">👑 700 COINS · 7-DAY CHALLENGE UNLOCKED</span>
            <h4>Get Any Perfume at Flat 50% OFF!</h4>
            <p>
              Applies <b>50% OFF</b> regular perfume price (removes all other banner/combo offers).
            </p>
          </div>
          <div className="lounge-reward-actions">
            <div className="lounge-reward-code-pill">
              <code>{playerState.rewardCode}</code>
              <button
                type="button"
                onClick={() => {
                  if (!playerState.rewardCode) return;
                  void navigator.clipboard?.writeText(playerState.rewardCode);
                  setCopiedCode(true);
                  window.setTimeout(() => setCopiedCode(false), 2000);
                }}
              >
                {copiedCode ? <Check size={13} /> : <Copy size={13} />}
                <span>{copiedCode ? "Copied" : "Copy"}</span>
              </button>
            </div>
            <a
              href="#collection"
              className="vault-gold-cta"
              onClick={() => {
                try {
                  if (playerState.rewardCode) {
                    localStorage.setItem("flovexa-play-reward-code", playerState.rewardCode);
                  }
                } catch {}
              }}
            >
              <span>Shop Perfume at 50% OFF</span>
              <ArrowRight size={14} />
            </a>
          </div>
        </div>
      )}

      {/* Sleek Single-Row 7-Game Selector */}
      <div className="lounge-7games-tabs" role="tablist" aria-label="7 Interactive Flovexa Games">
        {PLAY_GAMES.map((g) => {
          const stats = playerState.gameStats[g.id];
          const isActive = tab === g.id;
          return (
            <button
              key={g.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`lounge-7tab-btn${isActive ? " is-active" : ""}`}
              onClick={() => setTab(g.id)}
            >
              {getTabIcon(g.id)}
              <span>{g.name}</span>
              {(stats?.bestScore ?? 0) > 0 && <small>{stats.bestScore}</small>}
            </button>
          );
        })}
      </div>

      {tab === "crush" && (
        <PerfumeCrushGame
          bestScore={playerState.gameStats.crush.bestScore}
          todayCoins={playerState.todayCoins}
          dailyTarget={dailyTargetCoins}
          products={products}
          onAddToBag={onAddToBag}
          onActiveChange={setChildGameActive}
          onMilestone={(gameId, s, c) => void syncPlayProgress(gameId, s, c, 0)}
        />
      )}

      {tab === "sky" && (
        <SkyDashGame
          bestScore={playerState.gameStats.sky.bestScore}
          todayCoins={playerState.todayCoins}
          dailyTarget={dailyTargetCoins}
          products={products}
          onAddToBag={onAddToBag}
          onActiveChange={setChildGameActive}
          onMilestone={(gameId, s, c) => void syncPlayProgress(gameId, s, c, 0)}
        />
      )}

      {tab === "breaker" && (
        <NoteBreakerGame
          bestScore={playerState.gameStats.breaker.bestScore}
          todayCoins={playerState.todayCoins}
          dailyTarget={dailyTargetCoins}
          products={products}
          onAddToBag={onAddToBag}
          onActiveChange={setChildGameActive}
          onMilestone={(gameId, s, c) => void syncPlayProgress(gameId, s, c, 0)}
        />
      )}

      {tab === "puzzle2048" && (
        <BubblePopGame
          bestScore={playerState.gameStats.puzzle2048.bestScore}
          todayCoins={playerState.todayCoins}
          dailyTarget={dailyTargetCoins}
          products={products}
          onAddToBag={onAddToBag}
          onActiveChange={setChildGameActive}
          onMilestone={(gameId, s, c) => void syncPlayProgress(gameId, s, c, 0)}
        />
      )}

      {/* ==================================================================== */}
      {/* GAME 1: SCENT CATCHER ARCADE                                         */}
      {/* ==================================================================== */}
      {tab === "catcher" && (
        <div className="lounge-game-wrap">
          <div className="lounge-hud">
            <div className="lounge-hud-stat">
              <span>SCORE</span>
              <b>{score}</b>
            </div>
            <div className="lounge-hud-stat">
              <span>COMBO</span>
              <b>x{combo}</b>
            </div>
            <div className="lounge-hud-stat">
              <span>TIME LEFT</span>
              <b style={{ color: timeLeft <= 7 && catcherStatus === "playing" ? "#dc2626" : "#19140e" }}>
                {timeLeft}s
              </b>
            </div>
            <div className="lounge-hud-stat">
              <span>
                <Trophy size={11} /> BEST
              </span>
              <b>{bestScore}</b>
            </div>
          </div>

          <div className="lounge-arena-box">
            <canvas
              ref={canvasRef}
              width={680}
              height={330}
              className="lounge-canvas"
              onMouseMove={(e) => {
                if (catcherStatus === "playing") moveBottleToClientX(e.clientX);
              }}
              onTouchMove={(e) => {
                if (catcherStatus === "playing" && e.touches[0]) {
                  moveBottleToClientX(e.touches[0].clientX);
                }
              }}
              onTouchStart={(e) => {
                if (catcherStatus === "playing" && e.touches[0]) {
                  moveBottleToClientX(e.touches[0].clientX);
                }
              }}
            />

            {catcherStatus === "idle" && (
              <div className="lounge-overlay-card">
                <span className="lounge-badge">30-SECOND MINI GAME</span>
                <h3>Catch Falling Perfume Notes</h3>
                <p>
                  Move your bottle left &amp; right with mouse, finger, or arrow keys. Catch golden drops (💧+10),
                  roses (🌹+15) &amp; stars (✦+25) — dodge smoke clouds (💨)!
                </p>
                <button type="button" className="vault-gold-cta" onClick={startCatcherGame}>
                  <Play size={15} fill="currentColor" />
                  <span>Start 30s Game</span>
                </button>
              </div>
            )}

            {catcherStatus === "ended" && (
              <div className="lounge-overlay-card">
                <span className="lounge-badge">{catcherRank}</span>
                <h3>Final Score: {score} pts</h3>
                {rewardProduct && (
                  <div className="lounge-win-product">
                    {rewardProduct.imageUrl && (
                      <Image
                        src={rewardProduct.imageUrl}
                        alt={rewardProduct.name}
                        width={54}
                        height={54}
                        unoptimized
                        className="lounge-win-img"
                      />
                    )}
                    <div>
                      <small>YOUR GAME-MATCHED SCENT</small>
                      <strong>
                        {rewardProduct.name} · {money(rewardProduct.pricePaise)}
                      </strong>
                    </div>
                    {onAddToBag && (
                      <button
                        type="button"
                        className="lounge-mini-add"
                        onClick={() => onAddToBag(rewardProduct)}
                      >
                        <Plus size={13} /> Add
                      </button>
                    )}
                  </div>
                )}
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
                  <button type="button" className="vault-gold-cta" onClick={startCatcherGame}>
                    <RotateCcw size={14} />
                    <span>Play Again</span>
                  </button>
                  <button type="button" className="vault-ghost-link" onClick={() => setTab("memory")}>
                    <span>Try Memory Game</span>
                    <ArrowRight size={13} />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Mobile / Quick Touch Controls while playing */}
          {catcherStatus === "playing" && (
            <div className="lounge-touch-pad">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  keysRef.current.left = true;
                }}
                onPointerUp={() => (keysRef.current.left = false)}
                onPointerLeave={() => (keysRef.current.left = false)}
                onPointerCancel={() => (keysRef.current.left = false)}
              >
                <ChevronLeft size={20} /> Move Left
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  keysRef.current.right = true;
                }}
                onPointerUp={() => (keysRef.current.right = false)}
                onPointerLeave={() => (keysRef.current.right = false)}
                onPointerCancel={() => (keysRef.current.right = false)}
              >
                Move Right <ChevronRight size={20} />
              </button>
            </div>
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* GAME 2: MEMORY MATCH 3D CARD FLIP                                    */}
      {/* ==================================================================== */}
      {tab === "memory" && (
        <div className="lounge-game-wrap">
          <div className="lounge-hud">
            <div className="lounge-hud-stat">
              <span>PAIRS FOUND</span>
              <b>
                {matchedPairsCount} / {deck.length / 2}
              </b>
            </div>
            <div className="lounge-hud-stat">
              <span>MOVES</span>
              <b>{moves}</b>
            </div>
            <div className="lounge-hud-stat">
              <span>
                <Trophy size={11} /> BEST MOVES
              </span>
              <b>{bestMoves ?? "—"}</b>
            </div>
            <button type="button" className="lounge-shuffle-btn" onClick={resetMemoryGame}>
              <RotateCcw size={13} />
              <span>Shuffle Cards</span>
            </button>
          </div>

          <div className="lounge-memory-grid">
            {deck.map((card, idx) => {
              const isOpen = card.matched || flippedIndices.includes(idx);
              return (
                <button
                  key={card.uid}
                  type="button"
                  onClick={() => handleFlipCard(idx)}
                  className={`lounge-mem-card${isOpen ? " is-flipped" : ""}${card.matched ? " is-matched" : ""}`}
                  aria-label={isOpen ? card.label : "Hidden scent card"}
                >
                  <div className="lounge-mem-inner">
                    <div className="lounge-mem-front">
                      <span>✦</span>
                      <small>FLOVEXA</small>
                    </div>
                    <div className="lounge-mem-back">
                      {card.imageUrl ? (
                        <Image
                          src={card.imageUrl}
                          alt={card.label}
                          width={74}
                          height={74}
                          unoptimized
                          className="lounge-mem-img"
                        />
                      ) : (
                        <span className="lounge-mem-emoji">{card.emoji}</span>
                      )}
                      <b>{card.label}</b>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {memoryWon && (
            <div className="lounge-win-banner">
              <div>
                <strong>🏆 Brilliant Memory! Completed in {moves} moves!</strong>
                <small>Tap Shuffle Cards to beat your {bestMoves} moves record.</small>
              </div>
              <button type="button" className="vault-gold-cta" onClick={resetMemoryGame}>
                <RotateCcw size={14} /> Play Again
              </button>
            </div>
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* GAME 3: VELVET SNAKE ARENA (SPEED LEVELS, WALLS & GOLDEN ORBS)       */}
      {/* ==================================================================== */}
      {tab === "snake" && (
        <div className="lounge-game-wrap">
          <div className="lounge-hud">
            <div className="lounge-hud-stat">
              <span>SCORE</span>
              <b>{snakeHud.score}</b>
            </div>
            <div className="lounge-hud-stat">
              <span>LEVEL &amp; SPEED</span>
              <b>{snakeHud.speedLabel}</b>
            </div>
            <div className="lounge-hud-stat">
              <span>LENGTH · COMBO</span>
              <b>
                {snakeHud.length} {snakeHud.combo > 1 ? `· x${snakeHud.combo}` : ""}
              </b>
            </div>
            <div className="lounge-hud-stat">
              <span>
                <Trophy size={11} /> BEST
              </span>
              <b>{snakeHud.best}</b>
            </div>
          </div>

          <div className="lounge-snake-stage">
            <div className="lounge-snake-board-wrap">
              <canvas
                ref={snakeCanvasRef}
                width={SNAKE_COLS * SNAKE_CELL}
                height={SNAKE_ROWS * SNAKE_CELL}
                className="lounge-snake-canvas"
                onTouchStart={(e) => {
                  const t = e.touches[0];
                  if (t) snakeTouchRef.current = { x: t.clientX, y: t.clientY };
                }}
                onTouchMove={(e) => {
                  const start = snakeTouchRef.current;
                  const t = e.touches[0];
                  if (!start || !t) return;
                  const dx = t.clientX - start.x;
                  const dy = t.clientY - start.y;
                  if (Math.max(Math.abs(dx), Math.abs(dy)) < 16) return;
                  snakeTouchRef.current = { x: t.clientX, y: t.clientY };
                  if (Math.abs(dx) > Math.abs(dy)) {
                    queueSnakeDirection(dx > 0 ? "right" : "left");
                  } else {
                    queueSnakeDirection(dy > 0 ? "down" : "up");
                  }
                }}
                onTouchEnd={() => {
                  snakeTouchRef.current = null;
                }}
              />

              {snakeStatus === "idle" && (
                <div className="lounge-overlay-card">
                  <span className="lounge-badge">SPEED LEVELS · VAULT OBSTACLES</span>
                  <h3>Velvet Snake Arena</h3>
                  <p>
                    Collect Golden Orbs (<b>+10</b>) &amp; timed Green Elixirs (<b>+35</b>). As your
                    score climbs, speed boosts &amp; Vault Pillars unlock. Avoid Red Smoke traps!
                  </p>
                  <button type="button" className="vault-gold-cta" onClick={() => startSnakeGame()}>
                    <Play size={15} fill="currentColor" />
                    <span>Enter Arena</span>
                  </button>
                </div>
              )}

              {snakeStatus === "paused" && (
                <div className="lounge-overlay-card">
                  <span className="lounge-badge">ARENA PAUSED</span>
                  <h3>Take a Breath</h3>
                  <p>Press Space or tap Resume to continue your run at Level {snakeHud.level}.</p>
                  <div className="lounge-snake-overlay-btns">
                    <button
                      type="button"
                      className="vault-gold-cta"
                      onClick={() => setSnakeStatus("playing")}
                    >
                      <Play size={14} fill="currentColor" />
                      <span>Resume</span>
                    </button>
                    <button
                      type="button"
                      className="lounge-2048-reset-btn"
                      onClick={() => startSnakeGame()}
                    >
                      <RotateCcw size={14} />
                      <span>Restart</span>
                    </button>
                  </div>
                </div>
              )}

              {snakeStatus === "ended" && (
                <div className="lounge-overlay-card">
                  <span className="lounge-badge">
                    {snakeHud.score >= 220
                      ? "👑 Grand Serpent Master"
                      : snakeHud.score >= 90
                        ? "⚡ Arena Viper"
                        : "🐍 Velvet Initiate"}
                  </span>
                  <h3>Score: {snakeHud.score} pts</h3>
                  <p>{snakeHud.endReason || `Reached Level ${snakeHud.level} · Length ${snakeHud.length}`}</p>
                  {snakeRewardProduct && (
                    <div className="lounge-win-product">
                      {snakeRewardProduct.imageUrl && (
                        <Image
                          src={snakeRewardProduct.imageUrl}
                          alt={snakeRewardProduct.name}
                          width={54}
                          height={54}
                          unoptimized
                          className="lounge-win-img"
                        />
                      )}
                      <div>
                        <small>ARENA REWARD PICK</small>
                        <strong>
                          {snakeRewardProduct.name} · {money(snakeRewardProduct.pricePaise)}
                        </strong>
                      </div>
                      {onAddToBag && (
                        <button
                          type="button"
                          className="lounge-mini-add"
                          onClick={() => onAddToBag(snakeRewardProduct)}
                        >
                          <Plus size={13} /> Add
                        </button>
                      )}
                    </div>
                  )}
                  <button type="button" className="vault-gold-cta" onClick={() => startSnakeGame()}>
                    <RotateCcw size={14} />
                    <span>Play Again</span>
                  </button>
                </div>
              )}
            </div>

            <div className="lounge-snake-side">
              <div className="lounge-snake-mode-box">
                <small>ARENA MODE</small>
                <div className="lounge-snake-mode-pills">
                  <button
                    type="button"
                    className={`lounge-snake-mode-btn${snakeMode === "arena" ? " is-active" : ""}`}
                    onClick={() => {
                      setSnakeMode("arena");
                      startSnakeGame("arena");
                    }}
                  >
                    Hardcore Pillars
                  </button>
                  <button
                    type="button"
                    className={`lounge-snake-mode-btn${snakeMode === "classic" ? " is-active" : ""}`}
                    onClick={() => {
                      setSnakeMode("classic");
                      startSnakeGame("classic");
                    }}
                  >
                    Classic Speed
                  </button>
                </div>
              </div>

              <div className="lounge-snake-controls-box">
                <div className="lounge-2048-dpad" aria-label="Snake Direction Pad">
                  <div className="lounge-2048-dpad-row">
                    <button
                      type="button"
                      className="lounge-2048-dir-btn"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        queueSnakeDirection("up");
                      }}
                      aria-label="Turn Up"
                    >
                      <ArrowUp size={20} />
                    </button>
                  </div>
                  <div className="lounge-2048-dpad-row">
                    <button
                      type="button"
                      className="lounge-2048-dir-btn"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        queueSnakeDirection("left");
                      }}
                      aria-label="Turn Left"
                    >
                      <ArrowLeft size={20} />
                    </button>
                    <button
                      type="button"
                      className="lounge-2048-dir-btn"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        queueSnakeDirection("down");
                      }}
                      aria-label="Turn Down"
                    >
                      <ArrowDown size={20} />
                    </button>
                    <button
                      type="button"
                      className="lounge-2048-dir-btn"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        queueSnakeDirection("right");
                      }}
                      aria-label="Turn Right"
                    >
                      <ArrowRight size={20} />
                    </button>
                  </div>
                </div>

                <div className="lounge-snake-action-col">
                  <button
                    type="button"
                    className="lounge-2048-reset-btn"
                    onClick={() =>
                      setSnakeStatus((cur) =>
                        cur === "playing" ? "paused" : cur === "paused" ? "playing" : "playing"
                      )
                    }
                    disabled={snakeStatus === "idle" || snakeStatus === "ended"}
                  >
                    <Pause size={13} />
                    <span>{snakeStatus === "paused" ? "Resume" : "Pause"}</span>
                  </button>
                  <button
                    type="button"
                    className="lounge-2048-reset-btn"
                    onClick={() => startSnakeGame()}
                  >
                    <RotateCcw size={13} />
                    <span>New Run</span>
                  </button>
                </div>
              </div>

              <div className="lounge-snake-legend">
                <small>ARENA ELEMENTS</small>
                <ul>
                  <li>
                    <span className="dot is-gold" /> Golden Orb: <b>+10 pts</b> (Combo up to x4)
                  </li>
                  <li>
                    <span className="dot is-elixir" /> Royal Elixir: <b>+35 pts</b> (7s timer)
                  </li>
                  <li>
                    <span className="dot is-smoke" /> Red Smoke: <b>-25 pts</b> &amp; resets combo
                  </li>
                  <li>
                    <span className="dot is-wall" /> Vault Pillars unlock at Lv 2–5
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
