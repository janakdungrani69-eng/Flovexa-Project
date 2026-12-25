"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ArrowLeft, ArrowRight, ArrowUp, Play, Plus, RotateCcw, Sparkles, Trophy } from "lucide-react";
import type { Product } from "@/lib/products";
import type { PlayGameId } from "@/lib/play-lounge";

const money = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(paise / 100);

type SharedGameProps = {
  bestScore: number;
  todayCoins: number;
  dailyTarget: number;
  products: Product[];
  onAddToBag?: (product: Product) => void;
  onActiveChange: (active: boolean) => void;
  onMilestone: (gameId: PlayGameId, score: number, coinsEarned: number) => void;
};

// ============================================================================
// GAME A: PERFUME CRUSH (CANDY CRUSH STRICT SAME-COLOR 3/4+ MATCH RULES)
// - Only 3, 4, or 5+ matching SAME-COLOR candies pop & count!
// - Different candies NEVER explode or count.
// - 4 Same Match = Double Points ("Tasty!")
// - 5+ / L-T Same Match = Mega Bonus + +1 Bonus Move ("SUGAR CRUSH!")
// - Frosted Jelly & Color Order Level Objectives + Stars
// ============================================================================
type CrushSpecial = "none";

type CrushTile = {
  uid: number;
  color: number; // 0..5
  special: CrushSpecial;
  popping?: boolean;
};

type LevelConfig = {
  level: number;
  kind: "jelly" | "order";
  moves: number;
  starThresholds: [number, number, number];
  orders?: Array<{ color: number; target: number }>;
};

const CANDY_META = [
  { color: 0, name: "Ruby Berry", cls: "candy-0", short: "Ruby" },
  { color: 1, name: "Tangy Orange", cls: "candy-1", short: "Orange" },
  { color: 2, name: "Golden Lemon", cls: "candy-2", short: "Lemon" },
  { color: 3, name: "Emerald Mint", cls: "candy-3", short: "Mint" },
  { color: 4, name: "Sapphire Mist", cls: "candy-4", short: "Sapphire" },
  { color: 5, name: "Royal Grape", cls: "candy-5", short: "Grape" },
];

const INITIAL_COLOR_MATRIX: number[][] = [
  [0, 1, 2, 3, 4, 5, 0],
  [2, 3, 4, 5, 0, 1, 2],
  [4, 5, 0, 1, 2, 3, 4],
  [1, 0, 3, 2, 5, 4, 1],
  [3, 2, 5, 4, 1, 0, 3],
  [5, 4, 1, 0, 3, 2, 5],
  [0, 2, 4, 1, 3, 5, 2],
];

const INITIAL_CRUSH_GRID: CrushTile[][] = INITIAL_COLOR_MATRIX.map((row, r) =>
  row.map((color, c) => ({
    uid: r * 7 + c + 1,
    color,
    special: "none",
  }))
);

function getLevelConfig(lv: number): LevelConfig {
  const starBase = lv * 700;
  if (lv % 2 === 1) {
    return {
      level: lv,
      kind: "jelly",
      moves: Math.min(28, 20 + Math.floor(lv / 2) * 2),
      starThresholds: [starBase, Math.round(starBase * 1.6), Math.round(starBase * 2.3)],
    };
  }
  const c1 = (lv - 2) % 6;
  const c2 = (c1 + 4) % 6;
  const qty = Math.min(28, 14 + lv * 2);
  return {
    level: lv,
    kind: "order",
    moves: Math.min(28, 22 + Math.floor(lv / 3) * 2),
    starThresholds: [starBase, Math.round(starBase * 1.6), Math.round(starBase * 2.3)],
    orders: [
      { color: c1, target: qty },
      { color: c2, target: qty },
    ],
  };
}

function buildJellyMapForLevel(lv: number): number[][] {
  if (lv % 2 === 0) {
    return Array.from({ length: 7 }, () => Array(7).fill(0));
  }
  const layers = lv >= 3 ? 2 : 1;
  return Array.from({ length: 7 }, (_, r) =>
    Array.from({ length: 7 }, (_, c) => {
      // Frosted jelly on central 5x5 grid or checker pattern on Lv 5+
      if (lv >= 5) {
        return r >= 1 && r <= 5 && c >= 1 && c <= 5 ? 2 : 0;
      }
      const inInner = r >= 1 && r <= 5 && c >= 1 && c <= 5;
      if (!inInner) return 0;
      if (lv >= 3 && r >= 2 && r <= 4 && c >= 2 && c <= 4) return layers;
      return 1;
    })
  );
}

type MatchRun = {
  cells: Array<{ r: number; c: number }>;
  orientation: "h" | "v";
  color: number;
};

function scanCrushRuns(grid: CrushTile[][]): {
  matchedSet: Set<string>;
  runs: MatchRun[];
} {
  const matchedSet = new Set<string>();
  const runs: MatchRun[] = [];
  const size = 7;

  for (let r = 0; r < size; r += 1) {
    let c = 0;
    while (c < size) {
      const colColor = grid[r][c].color;
      if (colColor < 0) {
        c += 1;
        continue;
      }
      let end = c + 1;
      while (end < size && grid[r][end].color === colColor) end += 1;
      const len = end - c;
      if (len >= 3) {
        const cells: Array<{ r: number; c: number }> = [];
        for (let k = c; k < end; k += 1) {
          matchedSet.add(`${r},${k}`);
          cells.push({ r, c: k });
        }
        runs.push({ cells, orientation: "h", color: colColor });
      }
      c = end;
    }
  }

  for (let c = 0; c < size; c += 1) {
    let r = 0;
    while (r < size) {
      const colColor = grid[r][c].color;
      if (colColor < 0) {
        r += 1;
        continue;
      }
      let end = r + 1;
      while (end < size && grid[end][c].color === colColor) end += 1;
      const len = end - r;
      if (len >= 3) {
        const cells: Array<{ r: number; c: number }> = [];
        for (let k = r; k < end; k += 1) {
          matchedSet.add(`${k},${c}`);
          cells.push({ r: k, c });
        }
        runs.push({ cells, orientation: "v", color: colColor });
      }
      r = end;
    }
  }

  return { matchedSet, runs };
}

function findValidHintPair(grid: CrushTile[][]): [{ r: number; c: number }, { r: number; c: number }] | null {
  const trySwapCheck = (r1: number, c1: number, r2: number, c2: number) => {
    const t1 = grid[r1][c1];
    const t2 = grid[r2][c2];
    if (t1.color === t2.color) return false;
    const copy = grid.map((row) => [...row]);
    copy[r1][c1] = t2;
    copy[r2][c2] = t1;
    return scanCrushRuns(copy).matchedSet.size > 0;
  };

  for (let r = 0; r < 7; r += 1) {
    for (let c = 0; c < 7; c += 1) {
      if (c + 1 < 7 && trySwapCheck(r, c, r, c + 1)) {
        return [{ r, c }, { r, c: c + 1 }];
      }
      if (r + 1 < 7 && trySwapCheck(r, c, r + 1, c)) {
        return [{ r, c }, { r: r + 1, c }];
      }
    }
  }
  return null;
}

function buildRandomCandyBoard(uidRef: { current: number }): CrushTile[][] {
  const colors: number[][] = Array.from({ length: 7 }, () => Array(7).fill(0));
  for (let r = 0; r < 7; r += 1) {
    for (let c = 0; c < 7; c += 1) {
      const forbidden = new Set<number>();
      if (c >= 2 && colors[r][c - 1] === colors[r][c - 2]) forbidden.add(colors[r][c - 1]);
      if (r >= 2 && colors[r - 1][c] === colors[r - 2][c]) forbidden.add(colors[r - 1][c]);
      const options = [0, 1, 2, 3, 4, 5].filter((v) => !forbidden.has(v));
      colors[r][c] = options[Math.floor(Math.random() * options.length)];
    }
  }
  const board = colors.map((row) =>
    row.map((color) => {
      uidRef.current += 1;
      return { uid: uidRef.current, color, special: "none" as CrushSpecial };
    })
  );
  if (!findValidHintPair(board)) {
    return buildRandomCandyBoard(uidRef);
  }
  return board;
}

function CandyShapeSvg({ color }: { color: number; special: CrushSpecial }) {
  return (
    <svg viewBox="0 0 44 44" className="candy-svg" aria-hidden="true">
      {color === 0 && (
        <path
          d="M22 36 C12 29 7 22 7 15.5 C7 10.5 11 7 15.5 7 C18.6 7 20.8 8.6 22 10.8 C23.2 8.6 25.4 7 28.5 7 C33 7 37 10.5 37 15.5 C37 22 32 29 22 36 Z"
          fill="currentColor"
          stroke="rgba(255,255,255,0.58)"
          strokeWidth="1.5"
        />
      )}
      {color === 1 && (
        <rect
          x="10"
          y="10"
          width="24"
          height="24"
          rx="7"
          transform="rotate(45 22 22)"
          fill="currentColor"
          stroke="rgba(255,255,255,0.58)"
          strokeWidth="1.5"
        />
      )}
      {color === 2 && (
        <rect
          x="7"
          y="12"
          width="30"
          height="20"
          rx="10"
          transform="rotate(-18 22 22)"
          fill="currentColor"
          stroke="rgba(255,255,255,0.58)"
          strokeWidth="1.5"
        />
      )}
      {color === 3 && (
        <rect
          x="9"
          y="9"
          width="26"
          height="26"
          rx="8"
          fill="currentColor"
          stroke="rgba(255,255,255,0.58)"
          strokeWidth="1.5"
        />
      )}
      {color === 4 && (
        <circle
          cx="22"
          cy="22"
          r="15"
          fill="currentColor"
          stroke="rgba(255,255,255,0.62)"
          strokeWidth="1.5"
        />
      )}
      {color === 5 && (
        <polygon
          points="22,6 26.8,15.5 37.5,17 29.7,24.4 31.6,35 22,29.9 12.4,35 14.3,24.4 6.5,17 17.2,15.5"
          fill="currentColor"
          stroke="rgba(255,255,255,0.62)"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      )}

      {/* Glossy Top Specular Candy Shine */}
      <ellipse
        cx="17"
        cy="14"
        rx="6.2"
        ry="3.1"
        fill="rgba(255,255,255,0.52)"
        transform="rotate(-24 17 14)"
      />
    </svg>
  );
}

const CALLOUTS = ["Sweet!", "Tasty!", "Delicious!", "Divine!", "SUGAR CRUSH!"];

export function PerfumeCrushGame({
  bestScore,
  products,
  onAddToBag,
  onActiveChange,
  onMilestone,
}: SharedGameProps) {
  const [status, setStatus] = useState<"idle" | "playing" | "level_won" | "level_failed">("idle");
  const [grid, setGrid] = useState<CrushTile[][]>(INITIAL_CRUSH_GRID);
  const [jellyGrid, setJellyGrid] = useState<number[][]>(() => buildJellyMapForLevel(1));
  const [collectedColors, setCollectedColors] = useState<Record<number, number>>({});
  const [selected, setSelected] = useState<{ r: number; c: number } | null>(null);
  const [invalidPair, setInvalidPair] = useState<[{ r: number; c: number }, { r: number; c: number }] | null>(null);
  const [score, setScore] = useState(0);
  const [level, setLevel] = useState(1);
  const [movesLeft, setMovesLeft] = useState(20);
  const [isAnimating, setIsAnimating] = useState(false);
  const [callout, setCallout] = useState<{ text: string; sub: string } | null>(null);
  const [hintPair, setHintPair] = useState<[{ r: number; c: number }, { r: number; c: number }] | null>(null);

  const uidCounterRef = useRef(100);
  const nextCoinThresholdRef = useRef(120);
  const dragStartRef = useRef<{ r: number; c: number; x: number; y: number } | null>(null);
  const justSwipedRef = useRef(false);
  const isAnimatingRef = useRef(false);
  const scoreRef = useRef(0);
  const levelRef = useRef(1);
  const movesRef = useRef(20);
  const jellyRef = useRef<number[][]>(buildJellyMapForLevel(1));
  const collectedRef = useRef<Record<number, number>>({});

  useEffect(() => {
    onActiveChange(status === "playing");
    return () => onActiveChange(false);
  }, [status, onActiveChange]);

  // Idle auto-hint pulse after 4.2s without move
  useEffect(() => {
    if (status !== "playing" || isAnimating) return;
    const t = window.setTimeout(() => {
      setHintPair((cur) => cur ?? findValidHintPair(grid));
    }, 4200);
    return () => window.clearTimeout(t);
  }, [status, grid, isAnimating]);

  function startLevel(targetLevel: number, keepScore: boolean) {
    const cfg = getLevelConfig(targetLevel);
    const freshBoard = buildRandomCandyBoard(uidCounterRef);
    const freshJellies = buildJellyMapForLevel(targetLevel);

    jellyRef.current = freshJellies;
    collectedRef.current = {};
    levelRef.current = targetLevel;
    movesRef.current = cfg.moves;
    if (!keepScore) {
      scoreRef.current = 0;
      nextCoinThresholdRef.current = 120;
      setScore(0);
    }

    setLevel(targetLevel);
    setGrid(freshBoard);
    setJellyGrid(freshJellies);
    setCollectedColors({});
    setMovesLeft(cfg.moves);
    setSelected(null);
    setInvalidPair(null);
    isAnimatingRef.current = false;
    setIsAnimating(false);
    setHintPair(null);

    const goalSubtitle =
      cfg.kind === "jelly"
        ? "Clear all Frosted Jellies!"
        : `Collect ${cfg.orders?.map((o) => `${o.target} ${CANDY_META[o.color]?.short}`).join(" + ")}`;
    setCallout({ text: `Level ${targetLevel}`, sub: goalSubtitle });
    window.setTimeout(() => setCallout(null), 1400);
    setStatus("playing");
  }

  function isGoalMet(lv: number, jellies: number[][], collected: Record<number, number>): boolean {
    const cfg = getLevelConfig(lv);
    if (cfg.kind === "jelly") {
      return jellies.every((row) => row.every((cell) => cell <= 0));
    }
    return (cfg.orders ?? []).every((o) => (collected[o.color] ?? 0) >= o.target);
  }

  function runCascadeLoop(
    workingGrid: CrushTile[][],
    comboDepth: number
  ) {
    const { matchedSet, runs } = scanCrushRuns(workingGrid);

    if (matchedSet.size === 0) {
      // Check Candy Crush Level Win before shuffling/ending!
      if (isGoalMet(levelRef.current, jellyRef.current, collectedRef.current)) {
        const bonusPts = movesRef.current * 150;
        if (bonusPts > 0) {
          scoreRef.current += bonusPts;
          setScore(scoreRef.current);
        }
        isAnimatingRef.current = false;
        setIsAnimating(false);
        setCallout({ text: "SUGAR CRUSH!", sub: `+${bonusPts} Remaining Moves Bonus!` });
        onMilestone("crush", scoreRef.current, 12);
        window.setTimeout(() => {
          setCallout(null);
          setStatus("level_won");
        }, 700);
        return;
      }

      if (movesRef.current <= 0) {
        isAnimatingRef.current = false;
        setIsAnimating(false);
        onMilestone("crush", scoreRef.current, 0);
        setStatus("level_failed");
        return;
      }

      // Ensure board always has a valid move
      let finalBoard = workingGrid;
      if (!findValidHintPair(finalBoard)) {
        finalBoard = buildRandomCandyBoard(uidCounterRef);
        setCallout({ text: "No Moves · Reshuffled!", sub: "Candies rearranged" });
        window.setTimeout(() => setCallout(null), 1100);
      }
      setGrid(finalBoard);
      isAnimatingRef.current = false;
      setIsAnimating(false);
      return;
    }

    // Strict Same-Color Match Rule:
    // ONLY matchedSet (3, 4, or 5+ identical candies in a row/col) pop and count!
    const maxRunLen = Math.max(3, ...runs.map((r) => r.cells.length));
    const multiplier = maxRunLen >= 5 ? 2.5 : maxRunLen === 4 ? 1.75 : 1;
    const stepPoints = Math.round(matchedSet.size * 30 * multiplier * Math.max(1, comboDepth));
    scoreRef.current += stepPoints;
    setScore(scoreRef.current);

    let bonusMoveMsg = "";
    if (maxRunLen >= 5) {
      movesRef.current += 1;
      setMovesLeft(movesRef.current);
      bonusMoveMsg = " · +1 Bonus Move!";
    }

    // Crack Frosted Jellies + Count ONLY same-color matched candies!
    const nextJellies = jellyRef.current.map((row) => [...row]);
    const nextCollected = { ...collectedRef.current };
    for (const key of matchedSet) {
      const [rr, cc] = key.split(",").map(Number);
      if (nextJellies[rr]?.[cc] > 0) {
        nextJellies[rr][cc] -= 1;
      }
      const clr = workingGrid[rr]?.[cc]?.color ?? -1;
      if (clr >= 0) {
        nextCollected[clr] = (nextCollected[clr] ?? 0) + 1;
      }
    }
    jellyRef.current = nextJellies;
    collectedRef.current = nextCollected;
    setJellyGrid(nextJellies);
    setCollectedColors(nextCollected);

    const label =
      maxRunLen >= 5
        ? "SUGAR CRUSH!"
        : maxRunLen === 4
          ? "4-MATCH TASTY!"
          : CALLOUTS[Math.min(CALLOUTS.length - 1, Math.max(0, comboDepth - 1))];
    setCallout({
      text: label,
      sub: `+${stepPoints} pts${comboDepth > 1 ? ` · x${comboDepth} Chain` : ""}${bonusMoveMsg}`,
    });

    if (scoreRef.current >= nextCoinThresholdRef.current) {
      nextCoinThresholdRef.current += 120;
      onMilestone("crush", scoreRef.current, 7);
    }

    // Pop ONLY the matched same-color candies
    const poppingGrid = workingGrid.map((row, r) =>
      row.map((tile, c) => (matchedSet.has(`${r},${c}`) ? { ...tile, popping: true } : tile))
    );
    setGrid(poppingGrid);

    window.setTimeout(() => {
      const nextGrid: Array<Array<CrushTile | null>> = poppingGrid.map((row, r) =>
        row.map((tile, c) => (matchedSet.has(`${r},${c}`) ? null : tile))
      );

      // Gravity drop + spawn fresh candies at top
      const settled: CrushTile[][] = Array.from({ length: 7 }, () => []);
      for (let c = 0; c < 7; c += 1) {
        const survivors: CrushTile[] = [];
        for (let r = 6; r >= 0; r -= 1) {
          const cell = nextGrid[r][c];
          if (cell) survivors.push({ ...cell, popping: false });
        }
        for (let r = 6; r >= 0; r -= 1) {
          const existing = survivors[6 - r];
          if (existing) {
            settled[r][c] = existing;
          } else {
            uidCounterRef.current += 1;
            settled[r][c] = {
              uid: uidCounterRef.current,
              color: Math.floor(Math.random() * 6),
              special: "none",
            };
          }
        }
      }

      setGrid(settled);
      window.setTimeout(() => {
        setCallout(null);
        runCascadeLoop(settled, comboDepth + 1);
      }, 170);
    }, 180);
  }

  function attemptSwap(r1: number, c1: number, r2: number, c2: number) {
    if (status !== "playing" || isAnimatingRef.current) return;
    if (r2 < 0 || r2 >= 7 || c2 < 0 || c2 >= 7) return;
    if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) return;

    setSelected(null);
    setHintPair(null);

    const t1 = grid[r1][c1];
    const t2 = grid[r2][c2];
    const swapped = grid.map((row) => [...row]);
    swapped[r1][c1] = t2;
    swapped[r2][c2] = t1;

    const { matchedSet } = scanCrushRuns(swapped);
    if (matchedSet.size === 0) {
      // Different / non-matching candies NEVER pop & cost 0 moves!
      setInvalidPair([{ r: r1, c: c1 }, { r: r2, c: c2 }]);
      window.setTimeout(() => setInvalidPair(null), 320);
      return;
    }

    isAnimatingRef.current = true;
    setIsAnimating(true);
    movesRef.current = Math.max(0, movesRef.current - 1);
    setMovesLeft(movesRef.current);
    runCascadeLoop(swapped, 1);
  }

  function handleCellPointerDown(r: number, c: number, e: React.PointerEvent) {
    if (status !== "playing" || isAnimating) return;
    justSwipedRef.current = false;
    dragStartRef.current = { r, c, x: e.clientX, y: e.clientY };
  }

  function handleCellPointerMove(e: React.PointerEvent) {
    const start = dragStartRef.current;
    if (!start || status !== "playing" || isAnimatingRef.current) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 13) return;

    dragStartRef.current = null;
    justSwipedRef.current = true;
    if (Math.abs(dx) > Math.abs(dy)) {
      attemptSwap(start.r, start.c, start.r, start.c + (dx > 0 ? 1 : -1));
    } else {
      attemptSwap(start.r, start.c, start.r + (dy > 0 ? 1 : -1), start.c);
    }
  }

  function handleCellClick(r: number, c: number) {
    dragStartRef.current = null;
    if (justSwipedRef.current) {
      justSwipedRef.current = false;
      return;
    }
    if (status !== "playing" || isAnimating) return;
    if (!selected) {
      setSelected({ r, c });
      return;
    }
    if (selected.r === r && selected.c === c) {
      setSelected(null);
      return;
    }
    if (Math.abs(selected.r - r) + Math.abs(selected.c - c) === 1) {
      attemptSwap(selected.r, selected.c, r, c);
    } else {
      setSelected({ r, c });
    }
  }

  const rewardProd = products[0] ?? null;
  const levelCfg = getLevelConfig(level);
  const jelliesRemaining = jellyGrid.reduce(
    (sum, row) => sum + row.filter((v) => v > 0).length,
    0
  );
  const starsEarned =
    score >= levelCfg.starThresholds[2]
      ? 3
      : score >= levelCfg.starThresholds[1]
        ? 2
        : score >= levelCfg.starThresholds[0]
          ? 1
          : 0;
  const maxStarPts = levelCfg.starThresholds[2];
  const starBarPct = Math.min(100, Math.round((score / Math.max(1, maxStarPts)) * 100));

  return (
    <div className="lounge-game-wrap">
      <div className="lounge-hud">
        <div className="lounge-hud-stat">
          <span>LEVEL {level} · SCORE</span>
          <b>{score}</b>
        </div>
        <div className="lounge-hud-stat">
          <span>{levelCfg.kind === "jelly" ? "JELLIES LEFT" : "ORDER GOAL"}</span>
          <b>
            {levelCfg.kind === "jelly"
              ? `❄️ ${jelliesRemaining}`
              : (levelCfg.orders ?? [])
                  .map((o) => `${CANDY_META[o.color]?.short} ${Math.min(o.target, collectedColors[o.color] ?? 0)}/${o.target}`)
                  .join(" · ")}
          </b>
        </div>
        <div className="lounge-hud-stat">
          <span>MOVES LEFT</span>
          <b style={{ color: movesLeft <= 5 && status === "playing" ? "#dc2626" : "#19140e" }}>
            {movesLeft}
          </b>
        </div>
        <div className="lounge-hud-stat">
          <span><Trophy size={11} /> BEST</span>
          <b>{Math.max(bestScore, score)}</b>
        </div>
      </div>

      <div className="lounge-crush-stage">
        <div className="lounge-crush-left">
          <div
            className="candy-board"
            role="grid"
            aria-label="Perfume Crush Candy Board"
            onPointerMove={handleCellPointerMove}
            onPointerUp={() => {
              dragStartRef.current = null;
            }}
          >
            {grid.flatMap((row, r) =>
              row.map((tile, c) => {
                const meta = CANDY_META[tile.color] ?? CANDY_META[0];
                const isSel = selected?.r === r && selected?.c === c;
                const isHint = hintPair?.some((hp) => hp.r === r && hp.c === c) ?? false;
                const isInvalid = invalidPair?.some((ip) => ip.r === r && ip.c === c) ?? false;
                const jellyLayer = jellyGrid[r]?.[c] ?? 0;

                return (
                  <button
                    key={tile.uid}
                    type="button"
                    onPointerDown={(e) => handleCellPointerDown(r, c, e)}
                    onClick={() => handleCellClick(r, c)}
                    className={`candy-tile ${meta.cls}${
                      jellyLayer === 2 ? " candy-jelly-2" : jellyLayer === 1 ? " candy-jelly-1" : ""
                    }${isSel ? " is-selected" : ""}${tile.popping ? " is-popping" : ""}${
                      isHint ? " is-hint" : ""
                    }${isInvalid ? " is-invalid" : ""}`}
                    aria-label={`${meta.name} row ${r + 1} col ${c + 1}`}
                  >
                    <CandyShapeSvg color={tile.color} special={tile.special} />
                  </button>
                );
              })
            )}

            {callout && status === "playing" && (
              <div className="candy-callout" aria-live="polite">
                <strong>{callout.text}</strong>
                <span>{callout.sub}</span>
              </div>
            )}

            {status !== "playing" && (
              <div className="lounge-overlay-card">
                <span className="lounge-badge">
                  {status === "level_won"
                    ? `LEVEL ${level} COMPLETE · ${"★".repeat(Math.max(1, starsEarned))}`
                    : status === "level_failed"
                      ? `LEVEL ${level} · OUT OF MOVES`
                      : "OFFICIAL CANDY CRUSH RULES"}
                </span>
                <h3>
                  {status === "level_won"
                    ? `Sweet Victory! (${score} pts)`
                    : status === "level_failed"
                      ? "Out of Moves!"
                      : "Perfume Crush Saga"}
                </h3>
                <p>
                  {status === "level_won"
                    ? "Sugar Crush Bonus awarded +2 Play Coins! Ready for the next level?"
                    : status === "level_failed"
                      ? "Chain 4-match and 5-match same-color combos to clear faster!"
                      : "Only 3, 4 or 5+ matching same-color candies pop & count! Different candies never burst."}
                </p>
                {status !== "idle" && rewardProd && (
                  <div className="lounge-win-product">
                    {rewardProd.imageUrl && (
                      <Image src={rewardProd.imageUrl} alt={rewardProd.name} width={50} height={50} unoptimized className="lounge-win-img" />
                    )}
                    <div>
                      <small>REWARD PERFUME</small>
                      <strong>{rewardProd.name} · {money(rewardProd.pricePaise)}</strong>
                    </div>
                    {onAddToBag && (
                      <button type="button" className="lounge-mini-add" onClick={() => onAddToBag(rewardProd)}>
                        <Plus size={13} /> Add
                      </button>
                    )}
                  </div>
                )}
                {status === "level_won" ? (
                  <button type="button" className="vault-gold-cta" onClick={() => startLevel(level + 1, true)}>
                    <Play size={14} fill="currentColor" />
                    <span>Next Level (Lv {level + 1})</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="vault-gold-cta"
                    onClick={() => startLevel(status === "level_failed" ? level : 1, status === "level_failed")}
                  >
                    {status === "level_failed" ? <RotateCcw size={14} /> : <Play size={14} fill="currentColor" />}
                    <span>{status === "level_failed" ? `Retry Level ${level}` : "Start Level 1"}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="lounge-crush-side">
          <div className="lounge-2048-brief">
            <div className="candy-stars-row">
              <span className="lounge-badge">
                {levelCfg.kind === "jelly" ? `LV ${level} · FROST JELLY` : `LV ${level} · CANDY ORDER`}
              </span>
              <span className="candy-stars-display">
                {[1, 2, 3].map((s) => (
                  <b key={s} className={starsEarned >= s ? "is-lit" : ""}>★</b>
                ))}
              </span>
            </div>
            <h4>
              {levelCfg.kind === "jelly"
                ? `Break All ${jelliesRemaining} Frosted Jellies`
                : `Collect Target Candies`}
            </h4>
            <div className="candy-level-bar">
              <div className="candy-level-fill" style={{ width: `${starBarPct}%` }} />
            </div>
          </div>

          <div className="candy-power-guide">
            <div><span className="dot-s">3</span> <b>3 Same Candies:</b> Pop &amp; Crack Jelly</div>
            <div><span className="dot-w">4</span> <b>4 Same Candies:</b> Double Score (Tasty!)</div>
            <div><span className="dot-b">5</span> <b>5+ Same / L-T:</b> Mega Pts + 1 Bonus Move</div>
            <div><span className="dot-c">✕</span> <b>Different Colors:</b> Never pop (0 Move Lost)</div>
          </div>

          <button type="button" className="lounge-2048-reset-btn" onClick={() => startLevel(1, false)}>
            <RotateCcw size={14} />
            <span>Restart Level 1</span>
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// GAME B: SKY DASH (FRAME-RATE INDEPENDENT GOLDEN BOTTLE FLIGHT + STARS & COINS)
// ============================================================================
const SKY_STARS = Array.from({ length: 24 }, (_, i) => ({
  x: ((i * 97 + 23) % 540) + 10,
  y: ((i * 61 + 17) % 270) + 15,
  r: (i % 3) * 0.6 + 0.9,
}));

export function SkyDashGame({
  bestScore,
  todayCoins,
  dailyTarget,
  onActiveChange,
  onMilestone,
}: SharedGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [status, setStatus] = useState<"idle" | "playing" | "ended">("idle");
  const [score, setScore] = useState(0);

  const simRef = useRef({
    y: 150,
    vy: 0,
    pipes: [
      { x: 380, gapY: 155, gapH: 132, passed: false, coinTaken: false },
      { x: 580, gapY: 175, gapH: 130, passed: false, coinTaken: false },
      { x: 780, gapY: 135, gapH: 130, passed: false, coinTaken: false },
    ],
    trail: [] as Array<{ x: number; y: number; life: number }>,
    score: 0,
    coinsGivenAt: 0,
  });

  useEffect(() => {
    onActiveChange(status === "playing");
    return () => onActiveChange(false);
  }, [status, onActiveChange]);

  function startOrFlap() {
    if (status !== "playing") {
      simRef.current = {
        y: 150,
        vy: -4.1,
        pipes: [
          { x: 380, gapY: 155, gapH: 134, passed: false, coinTaken: false },
          { x: 590, gapY: 175, gapH: 132, passed: false, coinTaken: false },
          { x: 800, gapY: 135, gapH: 132, passed: false, coinTaken: false },
        ],
        trail: [],
        score: 0,
        coinsGivenAt: 0,
      };
      setScore(0);
      setStatus("playing");
      return;
    }
    simRef.current.vy = -4.1;
    simRef.current.trail.push({ x: 96, y: simRef.current.y + 4, life: 1 });
  }

  useEffect(() => {
    if (status !== "playing") return;
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (t && ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName)) return;
      if (e.code === "Space" || e.key === "ArrowUp" || e.key === "w" || e.key === "W") {
        e.preventDefault();
        simRef.current.vy = -4.1;
        simRef.current.trail.push({ x: 96, y: simRef.current.y + 4, life: 1 });
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [status]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const W = 560;
    const H = 320;
    let rafId = 0;
    let lastTime = performance.now();

    function tick(now: number) {
      if (!ctx) return;
      const dt = Math.min(0.04, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;
      const f = dt * 60; // Normalize to 60fps across all screens (60Hz / 120Hz / 144Hz)!

      const sim = simRef.current;

      // Rich Midnight Starlight Sky Gradient
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, "#080c15");
      bg.addColorStop(0.65, "#101828");
      bg.addColorStop(1, "#172236");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Twinkling Luxury Gold Stars
      for (const st of SKY_STARS) {
        const alpha = 0.25 + 0.3 * Math.sin(now * 0.003 + st.x);
        ctx.fillStyle = `rgba(246, 217, 156, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (status === "playing") {
        sim.vy = Math.min(5.2, sim.vy + 0.165 * f);
        sim.y += sim.vy * f;

        const speed = Math.min(3.1, 1.75 + sim.score * 0.025) * f;
        for (const p of sim.pipes) {
          p.x -= speed;

          // Collectible Golden Orb inside the gate
          const orbX = p.x + 22;
          const orbY = p.gapY;
          if (!p.coinTaken && Math.hypot(110 - orbX, sim.y - orbY) < 22) {
            p.coinTaken = true;
            sim.score += 1;
            setScore(sim.score);
          }

          if (!p.passed && p.x + 44 < 110) {
            p.passed = true;
            sim.score += 1;
            setScore(sim.score);
            if (sim.score - sim.coinsGivenAt >= 3) {
              sim.coinsGivenAt = sim.score;
              onMilestone("sky", sim.score, 7);
            }
          }
        }

        if (sim.pipes.length && sim.pipes[0].x < -64) {
          sim.pipes.shift();
          const lastX = sim.pipes[sim.pipes.length - 1]?.x ?? W;
          const nextGapH = Math.max(96, 132 - sim.score * 0.6);
          const nextGapY = 74 + Math.random() * (H - 148);
          sim.pipes.push({
            x: lastX + 205,
            gapY: nextGapY,
            gapH: nextGapH,
            passed: false,
            coinTaken: false,
          });
        }

        // Mist trail update
        sim.trail = sim.trail
          .map((t) => ({ x: t.x - speed * 0.9, y: t.y, life: t.life - 0.04 * f }))
          .filter((t) => t.life > 0);

        // Forgiving hitbox collision
        if (sim.y < 12 || sim.y > H - 12) {
          onMilestone("sky", sim.score, 0);
          setStatus("ended");
        } else {
          for (const p of sim.pipes) {
            const topH = p.gapY - p.gapH / 2;
            const botY = p.gapY + p.gapH / 2;
            if (110 + 10 > p.x && 110 - 10 < p.x + 44) {
              if (sim.y - 10 < topH || sim.y + 10 > botY) {
                onMilestone("sky", sim.score, 0);
                setStatus("ended");
                break;
              }
            }
          }
        }
      }

      // Draw 3D Golden Mist Pillars with Rim Caps
      for (const p of sim.pipes) {
        const topH = Math.max(0, p.gapY - p.gapH / 2);
        const botY = p.gapY + p.gapH / 2;

        const pGrad = ctx.createLinearGradient(p.x, 0, p.x + 44, 0);
        pGrad.addColorStop(0, "#2a1e13");
        pGrad.addColorStop(0.35, "#4c3824");
        pGrad.addColorStop(1, "#221810");

        ctx.fillStyle = pGrad;
        ctx.strokeStyle = "#d7b279";
        ctx.lineWidth = 1.5;

        if (topH > 0) {
          ctx.fillRect(p.x, 0, 44, topH);
          ctx.strokeRect(p.x, -1, 44, topH + 1);
          ctx.fillStyle = "#c99b57";
          ctx.fillRect(p.x - 3, topH - 10, 50, 10);
        }

        ctx.fillStyle = pGrad;
        ctx.fillRect(p.x, botY, 44, H - botY);
        ctx.strokeRect(p.x, botY, 44, H - botY + 1);
        ctx.fillStyle = "#c99b57";
        ctx.fillRect(p.x - 3, botY, 50, 10);

        // Draw floating gold pearl inside gap
        if (!p.coinTaken) {
          const cx = p.x + 22;
          const cy = p.gapY;
          ctx.fillStyle = "rgba(253, 230, 138, 0.25)";
          ctx.beginPath();
          ctx.arc(cx, cy, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#fbbf24";
          ctx.beginPath();
          ctx.arc(cx, cy, 6, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Draw Mist Trail
      for (const t of sim.trail) {
        ctx.fillStyle = `rgba(246, 217, 156, ${(t.life * 0.45).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(t.x, t.y, 6 * t.life, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw Glowing Golden Perfume Flacon
      ctx.save();
      ctx.translate(110, sim.y);
      ctx.rotate(Math.max(-0.35, Math.min(0.42, sim.vy * 0.055)));
      ctx.shadowColor = "rgba(246, 217, 156, 0.5)";
      ctx.shadowBlur = 12;
      ctx.fillStyle = "#f4d498";
      ctx.beginPath();
      ctx.roundRect(-11, -12, 22, 24, 6);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#1c150f";
      ctx.fillRect(-5, -18, 10, 6);
      ctx.fillStyle = "#2b2118";
      ctx.fillRect(-6, -3, 12, 7);
      ctx.restore();

      rafId = window.requestAnimationFrame(tick);
    }

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [status, onMilestone]);

  return (
    <div className="lounge-game-wrap">
      <div className="lounge-hud">
        <div className="lounge-hud-stat">
          <span>POINTS</span>
          <b>{score}</b>
        </div>
        <div className="lounge-hud-stat">
          <span>COIN RATE</span>
          <b>1 / 3 Pts</b>
        </div>
        <div className="lounge-hud-stat">
          <span>TODAY COINS</span>
          <b>🪙 {todayCoins}/{dailyTarget}</b>
        </div>
        <div className="lounge-hud-stat">
          <span><Trophy size={11} /> BEST</span>
          <b>{Math.max(bestScore, score)}</b>
        </div>
      </div>

      <div className="lounge-arcade-stage">
        <div className="lounge-arena-box">
          <canvas
            ref={canvasRef}
            width={560}
            height={320}
            onPointerDown={(e) => {
              e.preventDefault();
              startOrFlap();
            }}
            className="lounge-canvas"
          />
          {status !== "playing" && (
            <div className="lounge-overlay-card">
              <span className="lounge-badge">
                {status === "ended" ? "FLIGHT FINISHED" : "SMOOTH 1-TAP SKY FLIGHT"}
              </span>
              <h3>{status === "ended" ? `Score: ${score} pts` : "Sky Dash"}</h3>
              <p>
                Tap screen, click, or press Space to keep the bottle flying. Collect glowing Gold Orbs &amp; pass gates!
              </p>
              <button
                type="button"
                className="vault-gold-cta"
                onClick={() => startOrFlap()}
              >
                {status === "ended" ? <RotateCcw size={14} /> : <Play size={14} fill="currentColor" />}
                <span>{status === "ended" ? "Fly Again" : "Launch Bottle"}</span>
              </button>
            </div>
          )}
        </div>

        <div className="lounge-arcade-side">
          <div className="lounge-2048-brief">
            <span className="lounge-badge">TOUCH &amp; KEYBOARD READY</span>
            <h4>Tap to Boost Up</h4>
            <p>Press <b>Space / Up Arrow</b> or tap the big button below smoothly on any phone, tablet, or PC.</p>
          </div>
          <button
            type="button"
            className="lounge-big-tap-btn"
            onPointerDown={(e) => {
              e.preventDefault();
              startOrFlap();
            }}
          >
            <ArrowUp size={18} />
            <span>{status === "playing" ? "FLY / BOOST UP" : "START FLIGHT"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// GAME C: NOTE BREAKER (60FPS NORMALIZED CRYSTAL BRICK SMASHER)
// ============================================================================
export function NoteBreakerGame({
  bestScore,
  todayCoins,
  dailyTarget,
  onActiveChange,
  onMilestone,
}: SharedGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const holdKeysRef = useRef<{ left: boolean; right: boolean }>({ left: false, right: false });
  const [status, setStatus] = useState<"idle" | "playing" | "ended">("idle");
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);

  const simRef = useRef({
    paddleX: 230,
    ballX: 280,
    ballY: 250,
    vx: 3.1,
    vy: -3.2,
    score: 0,
    bricksBroken: 0,
    lives: 3,
    bricks: [] as Array<{ x: number; y: number; w: number; h: number; alive: boolean; color: string }>,
  });

  useEffect(() => {
    onActiveChange(status === "playing");
    return () => onActiveChange(false);
  }, [status, onActiveChange]);

  useEffect(() => {
    if (status !== "playing") return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
        e.preventDefault();
        holdKeysRef.current.left = true;
      }
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
        e.preventDefault();
        holdKeysRef.current.right = true;
      }
    }
    function onKeyUp(e: KeyboardEvent) {
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") holdKeysRef.current.left = false;
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") holdKeysRef.current.right = false;
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [status]);

  function initWave() {
    const colors = ["#e0bd85", "#c97b42", "#b84a39", "#6d3d91"];
    const bricks: typeof simRef.current.bricks = [];
    for (let r = 0; r < 4; r += 1) {
      for (let c = 0; c < 9; c += 1) {
        bricks.push({
          x: 20 + c * 58,
          y: 26 + r * 23,
          w: 52,
          h: 16,
          alive: true,
          color: colors[r % colors.length],
        });
      }
    }
    return bricks;
  }

  function startBreaker() {
    simRef.current = {
      paddleX: 230,
      ballX: 280,
      ballY: 245,
      vx: 2.5,
      vy: -2.6,
      score: 0,
      bricksBroken: 0,
      lives: 3,
      bricks: initWave(),
    };
    setScore(0);
    setLives(3);
    setStatus("playing");
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const W = 560;
    const H = 320;
    let rafId = 0;
    let lastTime = performance.now();

    function tick(now: number) {
      if (!ctx) return;
      const dt = Math.min(0.04, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;
      const f = dt * 60;

      const sim = simRef.current;

      ctx.fillStyle = "#0a0f1a";
      ctx.fillRect(0, 0, W, H);

      if (status === "playing") {
        if (holdKeysRef.current.left) {
          sim.paddleX = Math.max(8, sim.paddleX - 6.5 * f);
        }
        if (holdKeysRef.current.right) {
          sim.paddleX = Math.min(W - 108, sim.paddleX + 6.5 * f);
        }

        sim.ballX += sim.vx * f;
        sim.ballY += sim.vy * f;

        if (sim.ballX < 8) {
          sim.ballX = 8;
          sim.vx = Math.abs(sim.vx);
        } else if (sim.ballX > W - 8) {
          sim.ballX = W - 8;
          sim.vx = -Math.abs(sim.vx);
        }
        if (sim.ballY < 8) {
          sim.ballY = 8;
          sim.vy = Math.abs(sim.vy);
        }

        // Paddle collision
        if (
          sim.vy > 0 &&
          sim.ballY >= H - 30 &&
          sim.ballY <= H - 14 &&
          sim.ballX >= sim.paddleX - 6 &&
          sim.ballX <= sim.paddleX + 106
        ) {
          const hitOffset = (sim.ballX - (sim.paddleX + 50)) / 50;
          sim.vx = Math.max(-4.8, Math.min(4.8, hitOffset * 4.2));
          sim.vy = -Math.abs(sim.vy);
        }

        // Bricks collision
        for (const b of sim.bricks) {
          if (!b.alive) continue;
          if (
            sim.ballX > b.x - 6 &&
            sim.ballX < b.x + b.w + 6 &&
            sim.ballY > b.y - 6 &&
            sim.ballY < b.y + b.h + 6
          ) {
            b.alive = false;
            sim.vy *= -1;
            sim.score += 15;
            sim.bricksBroken += 1;
            setScore(sim.score);
            if (sim.bricksBroken % 6 === 0) {
              onMilestone("breaker", sim.score, 7);
            }
            break;
          }
        }

        // Next wave if cleared
        if (sim.bricks.every((b) => !b.alive)) {
          sim.bricks = initWave();
          sim.vy = -Math.min(4.6, Math.abs(sim.vy) + 0.3);
          onMilestone("breaker", sim.score + 50, 10);
        }

        // Bottom miss
        if (sim.ballY > H + 10) {
          sim.lives -= 1;
          setLives(Math.max(0, sim.lives));
          if (sim.lives <= 0) {
            onMilestone("breaker", sim.score, 0);
            setStatus("ended");
          } else {
            sim.ballX = sim.paddleX + 50;
            sim.ballY = 245;
            sim.vy = -3.2;
          }
        }
      }

      // Draw bricks
      for (const b of sim.bricks) {
        if (!b.alive) continue;
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.roundRect(b.x, b.y, b.w, b.h, 5);
        ctx.fill();
      }

      // Draw paddle
      ctx.fillStyle = "#f0cf95";
      ctx.beginPath();
      ctx.roundRect(sim.paddleX, H - 24, 100, 10, 5);
      ctx.fill();

      // Draw golden pearl ball
      ctx.fillStyle = "#fff5db";
      ctx.beginPath();
      ctx.arc(sim.ballX, sim.ballY, 7, 0, Math.PI * 2);
      ctx.fill();

      rafId = window.requestAnimationFrame(tick);
    }

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [status, onMilestone]);

  function movePaddleClient(clientX: number) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 560;
    simRef.current.paddleX = Math.max(8, Math.min(560 - 108, x - 50));
  }

  return (
    <div className="lounge-game-wrap">
      <div className="lounge-hud">
        <div className="lounge-hud-stat">
          <span>SCORE</span>
          <b>{score}</b>
        </div>
        <div className="lounge-hud-stat">
          <span>LIVES</span>
          <b>{"🛡️".repeat(Math.max(0, lives)) || "0"}</b>
        </div>
        <div className="lounge-hud-stat">
          <span>TODAY COINS</span>
          <b>🪙 {todayCoins}/{dailyTarget}</b>
        </div>
        <div className="lounge-hud-stat">
          <span><Trophy size={11} /> BEST</span>
          <b>{Math.max(bestScore, score)}</b>
        </div>
      </div>

      <div className="lounge-arcade-stage">
        <div className="lounge-arena-box">
          <canvas
            ref={canvasRef}
            width={560}
            height={320}
            className="lounge-canvas"
            onPointerMove={(e) => movePaddleClient(e.clientX)}
            onTouchMove={(e) => {
              if (e.touches[0]) movePaddleClient(e.touches[0].clientX);
            }}
          />
          {status !== "playing" && (
            <div className="lounge-overlay-card">
              <span className="lounge-badge">
                {status === "ended" ? "CRYSTAL BREAKER FINISHED" : "ARCADE BRICK BREAKER"}
              </span>
              <h3>{status === "ended" ? `Final Score: ${score} pts` : "Note Breaker"}</h3>
              <p>
                Slide finger, mouse, or use arrow keys to bounce the pearl &amp; break crystal bricks!
              </p>
              <button type="button" className="vault-gold-cta" onClick={startBreaker}>
                <Sparkles size={14} />
                <span>{status === "ended" ? "Play Again" : "Launch Pearl"}</span>
              </button>
            </div>
          )}
        </div>

        <div className="lounge-arcade-side">
          <div className="lounge-2048-brief">
            <span className="lounge-badge">SMOOTH ALL-DEVICE PLAY</span>
            <h4>Move Paddle Left / Right</h4>
            <p>Drag directly inside the arena, press <b>Left / Right Arrows</b>, or hold the touch buttons below.</p>
          </div>
          <div className="lounge-touch-pad">
            <button
              type="button"
              onPointerDown={() => (holdKeysRef.current.left = true)}
              onPointerUp={() => (holdKeysRef.current.left = false)}
              onPointerLeave={() => (holdKeysRef.current.left = false)}
            >
              <ArrowLeft size={16} /> Left
            </button>
            <button
              type="button"
              onPointerDown={() => (holdKeysRef.current.right = true)}
              onPointerUp={() => (holdKeysRef.current.right = false)}
              onPointerLeave={() => (holdKeysRef.current.right = false)}
            >
              Right <ArrowRight size={16} />
            </button>
          </div>
          <button type="button" className="lounge-2048-reset-btn" onClick={startBreaker}>
            <RotateCcw size={14} />
            <span>Restart Breaker</span>
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// GAME D: BUBBLE POP SHOOTER (WALL-BOUNCE AIM, SWAP, RAINBOW & SMART COLORS)
// ============================================================================
const BUBBLE_COLORS = [
  "#ff2e5b", // Ruby
  "#ff7b1c", // Orange
  "#ffd000", // Lemon
  "#19d46e", // Mint
  "#1ea7ff", // Sapphire
  "#b84dff", // Grape
];

const B_ROWS = 9;
const B_COLS = 10;
const B_RAD = 18;
const B_ROW_H = 31;
const B_W = B_COLS * B_RAD * 2 + B_RAD + 20; // 398
const B_H = 342;

function bubbleCenter(r: number, c: number): { x: number; y: number } {
  const offset = r % 2 === 1 ? B_RAD : 0;
  return {
    x: 10 + B_RAD + c * (B_RAD * 2) + offset,
    y: 10 + B_RAD + r * B_ROW_H,
  };
}

function createInitialBubbleGrid(): Array<Array<number | null>> {
  const g: Array<Array<number | null>> = Array.from({ length: B_ROWS }, () =>
    Array<number | null>(B_COLS).fill(null)
  );
  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < B_COLS; c += 1) {
      g[r][c] = Math.floor(Math.random() * BUBBLE_COLORS.length);
    }
  }
  return g;
}

function pickActiveBoardColor(grid: Array<Array<number | null>>): number {
  const present = new Set<number>();
  for (let r = 0; r < B_ROWS; r += 1) {
    for (let c = 0; c < B_COLS; c += 1) {
      const val = grid[r][c];
      if (val !== null && val >= 0) present.add(val);
    }
  }
  const pool = Array.from(present);
  if (pool.length === 0) return Math.floor(Math.random() * BUBBLE_COLORS.length);
  return pool[Math.floor(Math.random() * pool.length)];
}

function getBubbleNeighbors(r: number, c: number): Array<[number, number]> {
  const even = r % 2 === 0;
  const dirs = even
    ? [
        [0, -1],
        [0, 1],
        [-1, -1],
        [-1, 0],
        [1, -1],
        [1, 0],
      ]
    : [
        [0, -1],
        [0, 1],
        [-1, 0],
        [-1, 1],
        [1, 0],
        [1, 1],
      ];
  return dirs
    .map(([dr, dc]) => [r + dr, c + dc] as [number, number])
    .filter(([rr, cc]) => rr >= 0 && rr < B_ROWS && cc >= 0 && cc < B_COLS);
}

export function BubblePopGame({
  bestScore,
  todayCoins,
  dailyTarget,
  onActiveChange,
  onMilestone,
}: SharedGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const touchAimingRef = useRef(false);
  const [status, setStatus] = useState<"idle" | "playing" | "ended">("idle");
  const [score, setScore] = useState(0);
  const [shotsToDrop, setShotsToDrop] = useState(5);
  const [shotsTotal, setShotsTotal] = useState(0);

  const simRef = useRef({
    grid: Array.from({ length: B_ROWS }, (_, r) =>
      Array.from({ length: B_COLS }, (__, c) => (r < 4 ? (r * 3 + c) % 6 : null))
    ) as Array<Array<number | null>>,
    angle: -Math.PI / 2,
    curColor: 0, // -1 = Rainbow Wildcard
    nextColor: 2,
    shot: null as { x: number; y: number; vx: number; vy: number; color: number } | null,
    score: 0,
    shotsLeft: 5,
    totalShots: 0,
    coinsGivenAt: 0,
    particles: [] as Array<{ x: number; y: number; vx: number; vy: number; color: string; life: number }>,
    floats: [] as Array<{ x: number; y: number; text: string; color: string; life: number }>,
  });

  useEffect(() => {
    onActiveChange(status === "playing");
    return () => onActiveChange(false);
  }, [status, onActiveChange]);

  function startBubbleGame() {
    const fresh = createInitialBubbleGrid();
    simRef.current = {
      grid: fresh,
      angle: -Math.PI / 2,
      curColor: pickActiveBoardColor(fresh),
      nextColor: pickActiveBoardColor(fresh),
      shot: null,
      score: 0,
      shotsLeft: 5,
      totalShots: 0,
      coinsGivenAt: 0,
      particles: [],
      floats: [],
    };
    setScore(0);
    setShotsToDrop(5);
    setShotsTotal(0);
    setStatus("playing");
  }

  function swapShooterBubbles() {
    if (status !== "playing") return;
    const sim = simRef.current;
    if (sim.shot) return;
    const tmp = sim.curColor;
    sim.curColor = sim.nextColor;
    sim.nextColor = tmp;
  }

  useEffect(() => {
    if (status !== "playing") return;
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (t && ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName)) return;
      if (e.code === "Space") {
        e.preventDefault();
        const sim = simRef.current;
        if (!sim.shot) {
          const tmp = sim.curColor;
          sim.curColor = sim.nextColor;
          sim.nextColor = tmp;
        }
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        simRef.current.angle = Math.max(-Math.PI + 0.18, simRef.current.angle - 0.08);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        simRef.current.angle = Math.min(-0.18, simRef.current.angle + 0.08);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [status]);

  function aimFromClient(clientX: number, clientY: number) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * B_W;
    const y = ((clientY - rect.top) / rect.height) * B_H;
    const sx = B_W / 2;
    const sy = B_H - 24;
    const rawAngle = Math.atan2(y - sy, x - sx);
    simRef.current.angle = Math.max(-Math.PI + 0.18, Math.min(-0.18, rawAngle));
  }

  function handleCanvasTap(clientX: number, clientY: number) {
    if (status !== "playing") return;
    const sim = simRef.current;
    if (sim.shot) return;

    // Tapping bottom-left Next Bubble area swaps current & next bubble!
    const canvas = canvasRef.current;
    if (canvas) {
      const rect = canvas.getBoundingClientRect();
      const cx = ((clientX - rect.left) / rect.width) * B_W;
      const cy = ((clientY - rect.top) / rect.height) * B_H;
      if (cx < 86 && cy > B_H - 48) {
        swapShooterBubbles();
        return;
      }
    }

    aimFromClient(clientX, clientY);
    const speed = 8.4;
    sim.shot = {
      x: B_W / 2,
      y: B_H - 24,
      vx: Math.cos(sim.angle) * speed,
      vy: Math.sin(sim.angle) * speed,
      color: sim.curColor,
    };
    sim.totalShots += 1;
    setShotsTotal(sim.totalShots);

    sim.curColor = sim.nextColor;
    // Every 10th shot rewards a Rainbow Wildcard Bubble!
    sim.nextColor = sim.totalShots % 10 === 9 ? -1 : pickActiveBoardColor(sim.grid);
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();

    function snapAndResolve(hitX: number, hitY: number, color: number) {
      const sim = simRef.current;

      let bestCell: { r: number; c: number; d: number } | null = null;
      for (let r = 0; r < B_ROWS; r += 1) {
        for (let c = 0; c < B_COLS; c += 1) {
          if (sim.grid[r][c] !== null) continue;
          const pt = bubbleCenter(r, c);
          const d = Math.hypot(pt.x - hitX, pt.y - hitY);
          if (!bestCell || d < bestCell.d) {
            bestCell = { r, c, d };
          }
        }
      }
      if (!bestCell) return;

      let gained = 0;
      let poppedCount = 0;

      if (color === -1) {
        // Rainbow Wildcard Bubble: blasts ALL matching clusters it touches!
        const hitColors = new Set<number>();
        for (const [nr, nc] of getBubbleNeighbors(bestCell.r, bestCell.c)) {
          const v = sim.grid[nr][nc];
          if (v !== null && v >= 0) hitColors.add(v);
        }
        const popSet = new Set<string>();
        for (const targetColor of hitColors) {
          const q: Array<[number, number]> = [];
          for (const [nr, nc] of getBubbleNeighbors(bestCell.r, bestCell.c)) {
            if (sim.grid[nr][nc] === targetColor) {
              q.push([nr, nc]);
              popSet.add(`${nr},${nc}`);
            }
          }
          let qi = 0;
          while (qi < q.length) {
            const [cr, cc] = q[qi];
            qi += 1;
            for (const [ar, ac] of getBubbleNeighbors(cr, cc)) {
              const k = `${ar},${ac}`;
              if (!popSet.has(k) && sim.grid[ar][ac] === targetColor) {
                popSet.add(k);
                q.push([ar, ac]);
              }
            }
          }
        }
        for (const key of popSet) {
          const [pr, pc] = key.split(",").map(Number);
          const pt = bubbleCenter(pr, pc);
          const cIdx = sim.grid[pr][pc] ?? 0;
          for (let k = 0; k < 5; k += 1) {
            const ang = (Math.PI * 2 * k) / 5;
            sim.particles.push({
              x: pt.x,
              y: pt.y,
              vx: Math.cos(ang) * 2.5,
              vy: Math.sin(ang) * 2.5,
              color: BUBBLE_COLORS[cIdx],
              life: 1,
            });
          }
          sim.grid[pr][pc] = null;
          poppedCount += 1;
        }
        gained += poppedCount * 35 + 40;
        const centerPt = bubbleCenter(bestCell.r, bestCell.c);
        sim.floats.push({ x: centerPt.x, y: centerPt.y, text: `RAINBOW +${gained}!`, color: "#fde68a", life: 1.2 });
      } else {
        sim.grid[bestCell.r][bestCell.c] = color;

        const cluster: Array<[number, number]> = [[bestCell.r, bestCell.c]];
        const visited = new Set<string>([`${bestCell.r},${bestCell.c}`]);
        let head = 0;
        while (head < cluster.length) {
          const [cr, cc] = cluster[head];
          head += 1;
          for (const [nr, nc] of getBubbleNeighbors(cr, cc)) {
            const key = `${nr},${nc}`;
            if (!visited.has(key) && sim.grid[nr][nc] === color) {
              visited.add(key);
              cluster.push([nr, nc]);
            }
          }
        }

        if (cluster.length >= 3) {
          for (const [pr, pc] of cluster) {
            const pt = bubbleCenter(pr, pc);
            for (let k = 0; k < 5; k += 1) {
              const ang = (Math.PI * 2 * k) / 5;
              sim.particles.push({
                x: pt.x,
                y: pt.y,
                vx: Math.cos(ang) * 2.4,
                vy: Math.sin(ang) * 2.4,
                color: BUBBLE_COLORS[color],
                life: 1,
              });
            }
            sim.grid[pr][pc] = null;
            poppedCount += 1;
          }
          const popGain = poppedCount * 30;
          gained += popGain;
          const centerPt = bubbleCenter(bestCell.r, bestCell.c);
          sim.floats.push({ x: centerPt.x, y: centerPt.y, text: `+${popGain}`, color: "#fde68a", life: 1 });
        }
      }

      // Drop floating islands disconnected from row 0 whenever anything popped!
      if (poppedCount > 0) {
        const anchored = new Set<string>();
        const q: Array<[number, number]> = [];
        for (let c = 0; c < B_COLS; c += 1) {
          if (sim.grid[0][c] !== null) {
            anchored.add(`0,${c}`);
            q.push([0, c]);
          }
        }
        let qi = 0;
        while (qi < q.length) {
          const [ar, ac] = q[qi];
          qi += 1;
          for (const [nr, nc] of getBubbleNeighbors(ar, ac)) {
            const k = `${nr},${nc}`;
            if (!anchored.has(k) && sim.grid[nr][nc] !== null) {
              anchored.add(k);
              q.push([nr, nc]);
            }
          }
        }
        let droppedCount = 0;
        for (let r = 0; r < B_ROWS; r += 1) {
          for (let c = 0; c < B_COLS; c += 1) {
            if (sim.grid[r][c] !== null && !anchored.has(`${r},${c}`)) {
              const pt = bubbleCenter(r, c);
              sim.particles.push({
                x: pt.x,
                y: pt.y,
                vx: 0,
                vy: 3.1,
                color: BUBBLE_COLORS[sim.grid[r][c] ?? 0],
                life: 1,
              });
              sim.grid[r][c] = null;
              droppedCount += 1;
              gained += 45;
            }
          }
        }
        if (droppedCount > 0) {
          sim.floats.push({
            x: B_W / 2,
            y: B_H / 2,
            text: `DROP +${droppedCount * 45}!`,
            color: "#6ee7b7",
            life: 1.25,
          });
        }
      }

      if (gained > 0) {
        sim.score += gained;
        setScore(sim.score);
        if (sim.score - sim.coinsGivenAt >= 120) {
          sim.coinsGivenAt = sim.score;
          onMilestone("puzzle2048", sim.score, 7);
        }
      }

      // Ensure shooter colors remain valid for remaining board colors
      if (sim.curColor >= 0) sim.curColor = pickActiveBoardColor(sim.grid);
      if (sim.nextColor >= 0) sim.nextColor = pickActiveBoardColor(sim.grid);

      // Wave Clear -> Fresh Board + Bonus Coin!
      if (sim.grid.every((row) => row.every((cell) => cell === null))) {
        sim.grid = createInitialBubbleGrid();
        sim.curColor = pickActiveBoardColor(sim.grid);
        sim.nextColor = pickActiveBoardColor(sim.grid);
        sim.score += 180;
        setScore(sim.score);
        sim.floats.push({ x: B_W / 2, y: B_H / 2 - 20, text: "BOARD CLEAR +180!", color: "#f6d99c", life: 1.4 });
        onMilestone("puzzle2048", sim.score, 10);
      } else if (poppedCount === 0) {
        sim.shotsLeft -= 1;
        if (sim.shotsLeft <= 0) {
          sim.shotsLeft = 5;
          for (let r = B_ROWS - 1; r >= 1; r -= 1) {
            sim.grid[r] = [...sim.grid[r - 1]];
          }
          sim.grid[0] = Array.from({ length: B_COLS }, () => Math.floor(Math.random() * 6));
        }
        setShotsToDrop(sim.shotsLeft);
      }

      if (sim.grid[B_ROWS - 1].some((cell) => cell !== null)) {
        onMilestone("puzzle2048", sim.score, 0);
        setStatus("ended");
      }
    }

    function drawGlossyBubble(x: number, y: number, colorIdx: number, radius = B_RAD - 1.5) {
      if (!ctx) return;

      if (colorIdx === -1) {
        // Rainbow Wildcard Pearl
        const rb = ctx.createRadialGradient(x - radius * 0.28, y - radius * 0.28, 2, x, y, radius);
        rb.addColorStop(0, "#ffffff");
        rb.addColorStop(0.35, "#fde047");
        rb.addColorStop(0.65, "#ec4899");
        rb.addColorStop(1, "#3b82f6");
        ctx.fillStyle = rb;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#fff7ed";
        ctx.lineWidth = 1.8;
        ctx.stroke();
        return;
      }

      const base = BUBBLE_COLORS[colorIdx] ?? BUBBLE_COLORS[0];
      const grad = ctx.createRadialGradient(
        x - radius * 0.3,
        y - radius * 0.32,
        radius * 0.12,
        x,
        y,
        radius
      );
      grad.addColorStop(0, "#ffffff");
      grad.addColorStop(0.26, base);
      grad.addColorStop(1, base);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "rgba(255,255,255,0.42)";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = "rgba(255,255,255,0.48)";
      ctx.beginPath();
      ctx.ellipse(x - radius * 0.3, y - radius * 0.34, radius * 0.3, radius * 0.16, -0.5, 0, Math.PI * 2);
      ctx.fill();
    }

    function computeAimRay(angle: number) {
      const sim = simRef.current;
      let rx = B_W / 2;
      let ry = B_H - 24;
      let vx = Math.cos(angle) * 6;
      const vy = Math.sin(angle) * 6;
      const pts: Array<{ x: number; y: number }> = [{ x: rx, y: ry }];

      for (let step = 0; step < 85; step += 1) {
        rx += vx;
        ry += vy;
        if (rx <= B_RAD + 4) {
          rx = B_RAD + 4;
          vx = Math.abs(vx);
          pts.push({ x: rx, y: ry });
        } else if (rx >= B_W - B_RAD - 4) {
          rx = B_W - B_RAD - 4;
          vx = -Math.abs(vx);
          pts.push({ x: rx, y: ry });
        }
        if (ry <= 10 + B_RAD) {
          pts.push({ x: rx, y: ry });
          return { pts, hitX: rx, hitY: ry };
        }
        for (let r = 0; r < B_ROWS; r += 1) {
          for (let c = 0; c < B_COLS; c += 1) {
            if (sim.grid[r][c] === null) continue;
            const pt = bubbleCenter(r, c);
            if (Math.hypot(pt.x - rx, pt.y - ry) <= B_RAD * 1.85) {
              pts.push({ x: rx, y: ry });
              return { pts, hitX: rx, hitY: ry };
            }
          }
        }
      }
      pts.push({ x: rx, y: ry });
      return { pts, hitX: rx, hitY: ry };
    }

    function tick(now: number) {
      if (!ctx) return;
      const dt = Math.min(0.04, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;
      const f = dt * 60;
      const sim = simRef.current;

      const bg = ctx.createLinearGradient(0, 0, 0, B_H);
      bg.addColorStop(0, "#0a0f1a");
      bg.addColorStop(1, "#131b2c");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, B_W, B_H);

      // Subtle danger threshold line
      const dangerY = B_H - 48;
      ctx.strokeStyle = "rgba(248, 113, 113, 0.35)";
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(8, dangerY);
      ctx.lineTo(B_W - 8, dangerY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Update active shot
      if (status === "playing" && sim.shot) {
        const s = sim.shot;
        s.x += s.vx * f;
        s.y += s.vy * f;

        if (s.x <= B_RAD + 4) {
          s.x = B_RAD + 4;
          s.vx = Math.abs(s.vx);
        } else if (s.x >= B_W - B_RAD - 4) {
          s.x = B_W - B_RAD - 4;
          s.vx = -Math.abs(s.vx);
        }

        let collided = s.y <= 10 + B_RAD;
        if (!collided) {
          outer: for (let r = 0; r < B_ROWS; r += 1) {
            for (let c = 0; c < B_COLS; c += 1) {
              if (sim.grid[r][c] === null) continue;
              const pt = bubbleCenter(r, c);
              if (Math.hypot(pt.x - s.x, pt.y - s.y) <= B_RAD * 1.88) {
                collided = true;
                break outer;
              }
            }
          }
        }

        if (collided) {
          const hitX = s.x;
          const hitY = s.y;
          const col = s.color;
          sim.shot = null;
          snapAndResolve(hitX, hitY, col);
        }
      }

      // Draw Grid Bubbles
      for (let r = 0; r < B_ROWS; r += 1) {
        for (let c = 0; c < B_COLS; c += 1) {
          const clr = sim.grid[r][c];
          if (clr === null) continue;
          const pt = bubbleCenter(r, c);
          drawGlossyBubble(pt.x, pt.y, clr);
        }
      }

      // Full Wall-Bounce Predictive Aim Ray + Reticle
      if (status === "playing" && !sim.shot) {
        const ray = computeAimRay(sim.angle);
        ctx.strokeStyle =
          sim.curColor === -1 ? "rgba(253, 224, 71, 0.72)" : BUBBLE_COLORS[sim.curColor];
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ray.pts.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.beginPath();
        ctx.arc(ray.hitX, ray.hitY, 9, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Rotating Golden Cannon Launcher Base
      ctx.save();
      ctx.translate(B_W / 2, B_H - 24);
      ctx.rotate(sim.angle + Math.PI / 2);
      ctx.fillStyle = "rgba(224, 189, 133, 0.25)";
      ctx.strokeStyle = "#f0cf95";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-8, -32, 16, 22, 6);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Next Bubble Swap Ring + Current Bubble
      ctx.fillStyle = "rgba(255, 248, 236, 0.08)";
      ctx.strokeStyle = "rgba(224, 189, 133, 0.45)";
      ctx.beginPath();
      ctx.roundRect(12, B_H - 38, 66, 30, 15);
      ctx.fill();
      ctx.stroke();
      drawGlossyBubble(29, B_H - 23, sim.nextColor, 11);
      ctx.fillStyle = "#e9c993";
      ctx.font = "bold 9px sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("SWAP", 44, B_H - 20);

      if (sim.shot) {
        drawGlossyBubble(sim.shot.x, sim.shot.y, sim.shot.color);
      }
      drawGlossyBubble(B_W / 2, B_H - 24, sim.curColor, B_RAD - 2);

      // Popping Particles & Floating Score Popups
      sim.particles = sim.particles.filter((p) => {
        p.x += p.vx * f;
        p.y += p.vy * f;
        p.life -= 0.05 * f;
        if (p.life <= 0) return false;
        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        return true;
      });

      sim.floats = sim.floats.filter((fl) => {
        fl.y -= 0.65 * f;
        fl.life -= 0.025 * f;
        if (fl.life <= 0) return false;
        ctx.globalAlpha = Math.min(1, fl.life);
        ctx.fillStyle = fl.color;
        ctx.font = "bold 13px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(fl.text, fl.x, fl.y);
        ctx.globalAlpha = 1;
        return true;
      });

      rafId = window.requestAnimationFrame(tick);
    }

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [status, onMilestone]);

  return (
    <div className="lounge-game-wrap">
      <div className="lounge-hud">
        <div className="lounge-hud-stat">
          <span>SCORE</span>
          <b>{score}</b>
        </div>
        <div className="lounge-hud-stat">
          <span>NEXT ROW IN</span>
          <b>{shotsToDrop} shots</b>
        </div>
        <div className="lounge-hud-stat">
          <span>RAINBOW IN</span>
          <b>🌈 {10 - (shotsTotal % 10)} shots</b>
        </div>
        <div className="lounge-hud-stat">
          <span>TODAY COINS · BEST</span>
          <b>🪙 {todayCoins}/{dailyTarget} · 🏆 {Math.max(bestScore, score)}</b>
        </div>
      </div>

      <div className="lounge-arcade-stage">
        <div className="lounge-arena-box lounge-bubble-box">
          <canvas
            ref={canvasRef}
            width={B_W}
            height={B_H}
            className="lounge-canvas lounge-bubble-canvas"
            onPointerDown={(e) => {
              if (e.pointerType === "touch") {
                touchAimingRef.current = true;
                aimFromClient(e.clientX, e.clientY);
              } else {
                handleCanvasTap(e.clientX, e.clientY);
              }
            }}
            onPointerMove={(e) => {
              if (e.pointerType !== "touch" || touchAimingRef.current) {
                aimFromClient(e.clientX, e.clientY);
              }
            }}
            onPointerUp={(e) => {
              if (e.pointerType === "touch" && touchAimingRef.current) {
                touchAimingRef.current = false;
                handleCanvasTap(e.clientX, e.clientY);
              }
            }}
            onPointerCancel={() => {
              touchAimingRef.current = false;
            }}
          />
          {status !== "playing" && (
            <div className="lounge-overlay-card">
              <span className="lounge-badge">
                {status === "ended" ? "BUBBLES OVERFLOWED" : "BANK-SHOT BUBBLE SHOOTER"}
              </span>
              <h3>{status === "ended" ? `Final Score: ${score} pts` : "Bubble Pop"}</h3>
              <p>
                Bounce off walls, swap bubbles with <b>Space / SWAP</b>, and unlock a <b>🌈 Rainbow Wildcard</b> every 10 shots!
              </p>
              <button type="button" className="vault-gold-cta" onClick={startBubbleGame}>
                {status === "ended" ? <RotateCcw size={14} /> : <Play size={14} fill="currentColor" />}
                <span>{status === "ended" ? "Play Again" : "Start Shooting"}</span>
              </button>
            </div>
          )}
        </div>

        <div className="lounge-arcade-side">
          <div className="lounge-2048-brief">
            <span className="lounge-badge">PRO CONTROLS</span>
            <h4>Bank Shots &amp; Rainbows</h4>
            <p>
              Aim off side walls using the full targeting ray. Only <b>3+ matching colors</b> pop, dropping hanging islands for <b>+45/bubble</b> bonus!
            </p>
          </div>
          <button type="button" className="lounge-big-tap-btn" onClick={swapShooterBubbles} disabled={status !== "playing"}>
            <Sparkles size={16} />
            <span>Swap Current / Next (Space)</span>
          </button>
          <button type="button" className="lounge-2048-reset-btn" onClick={startBubbleGame}>
            <RotateCcw size={14} />
            <span>New Bubble Board</span>
          </button>
        </div>
      </div>
    </div>
  );
}
