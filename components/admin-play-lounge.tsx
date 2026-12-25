"use client";

import { useMemo } from "react";
import { Award, Clock, Coins, Crown, Flame, Gamepad2, ShoppingBag, Users } from "lucide-react";
import {
  getDailyTargetForDay,
  getIstDateString,
  PLAY_GAMES,
  type PlayLoungePlayerState,
} from "@/lib/play-lounge";
import type { AdminReportOrder } from "@/components/admin-reports";

const money = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(paise / 100);

function formatDuration(totalSecs: number): string {
  const s = Math.max(0, Math.floor(totalSecs || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}m ${String(rem).padStart(2, "0")}s`;
}

export default function AdminPlayLounge({
  players,
  orders,
}: {
  players: PlayLoungePlayerState[];
  orders: AdminReportOrder[];
}) {
  const todayIst = getIstDateString();

  const stats = useMemo(() => {
    const playOrders = orders.filter((o) => {
      const code = (o.coupon_code || "").toUpperCase();
      return code.startsWith("PLAY50-");
    });

    const playOrderRevenue = playOrders.reduce((s, o) => s + (o.total_paise || 0), 0);
    const playOrderDiscount = playOrders.reduce((s, o) => s + (o.discount_paise || 0), 0);
    const playBottlesSold = playOrders.reduce(
      (s, o) => s + (o.items ?? []).reduce((is, it) => is + (it.quantity || 0), 0),
      0
    );

    const activeToday = players.filter((p) => p.lastActiveDate === todayIst).length;
    const completedToday = players.filter((p) => p.dayCompletedDate === todayIst).length;
    const unlockedCount = players.filter((p) => p.rewardUnlocked).length;
    const redeemedCount = Math.max(
      playOrders.length,
      players.filter((p) => Boolean(p.rewardRedeemedAt)).length
    );
    const totalResets = players.reduce((s, p) => s + (p.streakResetCount || 0), 0);

    const dayBuckets = [1, 2, 3, 4, 5, 6, 7].map((d) => ({
      day: d,
      count: players.filter((p) => p.currentDay === d).length,
    }));

    const gamePopularity = PLAY_GAMES.map((g) => {
      const plays = players.reduce((s, p) => s + (p.gameStats?.[g.id]?.plays ?? 0), 0);
      const coins = players.reduce((s, p) => s + (p.gameStats?.[g.id]?.coinsEarned ?? 0), 0);
      return { id: g.id, name: g.name, plays, coins };
    }).sort((a, b) => b.plays - a.plays);

    return {
      totalPlayers: players.length,
      activeToday,
      completedToday,
      unlockedCount,
      redeemedCount,
      playOrders,
      playOrderRevenue,
      playOrderDiscount,
      playBottlesSold,
      totalResets,
      dayBuckets,
      gamePopularity,
    };
  }, [players, orders, todayIst]);

  const maxDayBucket = Math.max(1, ...stats.dayBuckets.map((d) => d.count));
  const maxGamePlays = Math.max(1, ...stats.gamePopularity.map((g) => g.plays));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* KPI GRID */}
      <div className="admin-stats admin-stats-4">
        <div>
          <span>
            <Users size={15} /> TOTAL PLAYERS
          </span>
          <b>{stats.totalPlayers}</b>
          <small>{stats.activeToday} playing today · {stats.completedToday} completed today</small>
        </div>

        <div>
          <span>
            <Crown size={15} /> 50% REWARD UNLOCKED
          </span>
          <b>{stats.unlockedCount}</b>
          <small>{stats.totalResets} missed-day streak resets recorded</small>
        </div>

        <div>
          <span>
            <ShoppingBag size={15} /> 50% OFFER ORDERS
          </span>
          <b>{stats.redeemedCount}</b>
          <small>{stats.playBottlesSold} perfume bottles bought at 50% OFF</small>
        </div>

        <div>
          <span>
            <Coins size={15} /> 50% OFFER REVENUE
          </span>
          <b>{money(stats.playOrderRevenue)}</b>
          <small>Total 50% discount given: {money(stats.playOrderDiscount)}</small>
        </div>
      </div>

      {/* CHARTS ROW */}
      <div className="admin-overview-grid">
        <div className="admin-panel">
          <div className="admin-panel-tools">
            <h2>
              <Flame size={16} style={{ marginRight: 6, color: "#aa8050" }} />
              7-Day Streak Distribution
            </h2>
            <span style={{ fontSize: 11, color: "#82796d" }}>Players by current challenge day</span>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {stats.dayBuckets.map((b) => {
              const pct = Math.round((b.count / maxDayBucket) * 100);
              return (
                <div key={b.day} style={{ display: "grid", gridTemplateColumns: "68px 1fr 44px", alignItems: "center", gap: 10 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: "#3d3428" }}>Day {b.day}</span>
                  <div style={{ height: 12, borderRadius: 999, background: "#efe8dc", overflow: "hidden" }}>
                    <div
                      style={{
                        width: `${pct}%`,
                        height: "100%",
                        borderRadius: 999,
                        background: b.day === 7 ? "linear-gradient(90deg, #b45309, #d7b279)" : "#aa8050",
                      }}
                    />
                  </div>
                  <strong style={{ fontSize: 12, textAlign: "right" }}>{b.count}</strong>
                </div>
              );
            })}
          </div>
        </div>

        <div className="admin-panel">
          <div className="admin-panel-tools">
            <h2>
              <Gamepad2 size={16} style={{ marginRight: 6, color: "#aa8050" }} />
              Most Played Lounge Games
            </h2>
            <span style={{ fontSize: 11, color: "#82796d" }}>Plays &amp; Coins Earned across 7 games</span>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {stats.gamePopularity.map((g) => {
              const pct = Math.round((g.plays / maxGamePlays) * 100);
              return (
                <div key={g.id} style={{ display: "grid", gridTemplateColumns: "118px 1fr 78px", alignItems: "center", gap: 10 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: "#3d3428" }}>{g.name}</span>
                  <div style={{ height: 12, borderRadius: 999, background: "#efe8dc", overflow: "hidden" }}>
                    <div
                      style={{
                        width: `${pct}%`,
                        height: "100%",
                        borderRadius: 999,
                        background: "linear-gradient(90deg, #3d2e20, #c89b5d)",
                      }}
                    />
                  </div>
                  <span style={{ fontSize: 11, textAlign: "right", color: "#54463a" }}>
                    <b>{g.plays}</b> · {g.coins}🪙
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ORDERS BOUGHT WITH 50% OFFER */}
      <div className="admin-panel">
        <div className="admin-panel-tools">
          <h2>
            <Award size={16} style={{ marginRight: 6, color: "#15803d" }} />
            Perfumes Purchased Using 50% OFF Play Reward ({stats.playOrders.length})
          </h2>
          <span style={{ fontSize: 11, color: "#82796d" }}>No other offers stacked on these orders</span>
        </div>

        {stats.playOrders.length === 0 ? (
          <div className="admin-empty" style={{ padding: "24px 10px" }}>
            <ShoppingBag size={22} />
            <b>No 50% Play Challenge orders yet</b>
            <span>Once players complete Day 7 (700 coins) and place an order with PLAY50-*, their orders appear here.</span>
          </div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Order No</th>
                  <th>Reward Code</th>
                  <th>Perfumes</th>
                  <th>50% Discount</th>
                  <th>Paid Total</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {stats.playOrders.map((ord, idx) => (
                  <tr key={ord.id ?? idx}>
                    <td><strong>{ord.order_number || "Order"}</strong></td>
                    <td><code>{ord.coupon_code}</code></td>
                    <td>
                      {(ord.items ?? [])
                        .map((i) => `${i.product_name} (${i.size}) × ${i.quantity}`)
                        .join(", ")}
                    </td>
                    <td style={{ color: "#15803d", fontWeight: 700 }}>
                      -{money(ord.discount_paise || 0)}
                    </td>
                    <td><strong>{money(ord.total_paise)}</strong></td>
                    <td>
                      {new Date(ord.created_at).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* LIVE PLAYERS TRACKER TABLE */}
      <div className="admin-panel">
        <div className="admin-panel-tools">
          <h2>
            <Clock size={16} style={{ marginRight: 6, color: "#aa8050" }} />
            Active Play Lounge Players ({players.length})
          </h2>
          <span style={{ fontSize: 11, color: "#82796d" }}>
            Tracks mid-day saved coins, 5m minimum play timer &amp; streak status
          </span>
        </div>

        {players.length === 0 ? (
          <div className="admin-empty" style={{ padding: "24px 10px" }}>
            <Users size={22} />
            <b>No players recorded yet</b>
            <span>Players appear live as soon as visitors play any of the 7 games on the storefront.</span>
          </div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Player</th>
                  <th>Streak Day</th>
                  <th>Today Coins</th>
                  <th>Today Time</th>
                  <th>Total Coins</th>
                  <th>Resets</th>
                  <th>Reward Status</th>
                </tr>
              </thead>
              <tbody>
                {players.slice(0, 100).map((p) => {
                  const target = getDailyTargetForDay(p.currentDay);
                  const statusText = p.rewardRedeemedAt
                    ? `Redeemed (${p.redeemedOrderNumber || "Paid"})`
                    : p.rewardUnlocked
                      ? `Unlocked (${p.rewardCode})`
                      : p.dayCompletedDate === todayIst
                        ? `Day ${p.currentDay} Done`
                        : p.lastActiveDate === todayIst
                          ? "Playing Today"
                          : "Waiting";

                  return (
                    <tr key={p.playerId}>
                      <td>
                        <strong>{p.displayName || p.email || p.playerId.slice(0, 14)}</strong>
                        {p.email && <div style={{ fontSize: 11, color: "#82796d" }}>{p.email}</div>}
                      </td>
                      <td>Day {p.currentDay} / 7</td>
                      <td>{p.todayCoins} / {target} 🪙</td>
                      <td>{formatDuration(p.todayPlaySeconds)}</td>
                      <td><strong>{p.totalCoins} / 700</strong></td>
                      <td>{p.streakResetCount || 0}</td>
                      <td>
                        <span
                          className={`order-status ${
                            p.rewardRedeemedAt || p.rewardUnlocked ? "status-delivered" : "status-processing"
                          }`}
                        >
                          {statusText}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
