"use client";

import { useMemo, useState } from "react";
import { Award, ChartNoAxesCombined, FileSpreadsheet, Gift, Percent, ShoppingBag, TrendingUp } from "lucide-react";
import { downloadCsvFile } from "@/lib/excel-export";

export type AdminReportOrderItem = {
  product_id: string | null;
  product_name: string;
  size: string;
  quantity: number;
  line_total_paise: number;
};

export type AdminReportOrder = {
  id?: string;
  order_number?: string;
  total_paise: number;
  payment_status: string;
  status?: string;
  created_at: string;
  banner_offers?: string[];
  coupon_code?: string | null;
  discount_paise?: number;
  items?: AdminReportOrderItem[];
};

const money = (paise: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(paise / 100);

function getOrderOfferLabels(order: AdminReportOrder): { hasOffer: boolean; labels: string[] } {
  const labels: string[] = [];
  if (Array.isArray(order.banner_offers)) {
    for (const label of order.banner_offers) {
      if (typeof label === "string" && label.trim()) {
        labels.push(label.trim());
      }
    }
  }
  if (order.coupon_code && order.coupon_code.trim()) {
    labels.push(`Coupon: ${order.coupon_code.trim()}`);
  }
  if (labels.length === 0 && (order.discount_paise ?? 0) > 0) {
    labels.push("Special Discount Offer");
  }
  const unique = Array.from(new Set(labels));
  return { hasOffer: unique.length > 0, labels: unique };
}

export default function AdminReports({ orders, now }: { orders: AdminReportOrder[]; now: string }) {
  const [range, setRange] = useState<number>(30); // 0 = All time

  const analytics = useMemo(() => {
    const nowMs = new Date(now).getTime();
    const since = range > 0 ? nowMs - range * 24 * 60 * 60 * 1000 : 0;

    const validOrders = orders.filter((order) => {
      const createdMs = new Date(order.created_at).getTime();
      if (range > 0 && createdMs < since) return false;
      const isCancelled = ["cancelled", "refunded"].includes(order.status ?? "");
      const isPaid =
        order.payment_status === "captured" ||
        ["paid", "processing", "shipped", "delivered"].includes(order.status ?? "");
      return isPaid && !isCancelled;
    });

    let totalRevenuePaise = 0;
    let totalDiscountPaise = 0;
    let totalBottles = 0;
    let withOfferBottles = 0;
    let withoutOfferBottles = 0;
    let withOfferOrders = 0;
    let withoutOfferOrders = 0;
    let withOfferRevenuePaise = 0;
    let withoutOfferRevenuePaise = 0;

    type PerfumeAgg = {
      key: string;
      name: string;
      size: string;
      totalUnits: number;
      withOfferUnits: number;
      withoutOfferUnits: number;
      revenuePaise: number;
      offerUnitMap: Map<string, number>;
    };

    type OfferAgg = {
      label: string;
      isOffer: boolean;
      unitsSold: number;
      ordersCount: number;
      revenuePaise: number;
      discountPaise: number;
    };

    type TimelineAgg = {
      key: string;
      label: string;
      sortMs: number;
      withOfferUnits: number;
      withoutOfferUnits: number;
      revenuePaise: number;
    };

    const perfumeMap = new Map<string, PerfumeAgg>();
    const offerMap = new Map<string, OfferAgg>();
    const timelineMap = new Map<string, TimelineAgg>();

    const useDailyBuckets = range > 0 && range <= 30;

    for (const order of validOrders) {
      const { hasOffer, labels } = getOrderOfferLabels(order);
      const orderItems = order.items ?? [];
      const orderDiscount = order.discount_paise ?? 0;

      totalRevenuePaise += order.total_paise;
      totalDiscountPaise += orderDiscount;

      if (hasOffer) {
        withOfferOrders += 1;
        withOfferRevenuePaise += order.total_paise;
      } else {
        withoutOfferOrders += 1;
        withoutOfferRevenuePaise += order.total_paise;
      }

      let orderBottles = 0;
      for (const item of orderItems) {
        if (!item.product_name || item.product_id === "free-10ml-gift") continue;
        const qty = Math.max(0, item.quantity || 0);
        if (qty === 0) continue;

        orderBottles += qty;
        totalBottles += qty;
        if (hasOffer) {
          withOfferBottles += qty;
        } else {
          withoutOfferBottles += qty;
        }

        const pKey = (item.product_id || item.product_name).toLowerCase();
        const existingP = perfumeMap.get(pKey) ?? {
          key: pKey,
          name: item.product_name,
          size: item.size || "50 ml",
          totalUnits: 0,
          withOfferUnits: 0,
          withoutOfferUnits: 0,
          revenuePaise: 0,
          offerUnitMap: new Map<string, number>(),
        };

        existingP.totalUnits += qty;
        existingP.revenuePaise += item.line_total_paise ?? 0;
        if (hasOffer) {
          existingP.withOfferUnits += qty;
          for (const lbl of labels) {
            existingP.offerUnitMap.set(lbl, (existingP.offerUnitMap.get(lbl) ?? 0) + qty);
          }
        } else {
          existingP.withoutOfferUnits += qty;
        }
        perfumeMap.set(pKey, existingP);
      }

      // If an order somehow had 0 order_items rows in legacy data, still preserve order timeline & offer row
      const offerKeys = hasOffer ? labels : ["Without Offer (Regular Price)"];
      for (const lbl of offerKeys) {
        const curr = offerMap.get(lbl) ?? {
          label: lbl,
          isOffer: hasOffer,
          unitsSold: 0,
          ordersCount: 0,
          revenuePaise: 0,
          discountPaise: 0,
        };
        curr.unitsSold += orderBottles;
        curr.ordersCount += 1;
        curr.revenuePaise += order.total_paise;
        curr.discountPaise += orderDiscount;
        offerMap.set(lbl, curr);
      }

      const d = new Date(order.created_at);
      const tKey = useDailyBuckets
        ? d.toISOString().slice(0, 10)
        : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const tLabel = useDailyBuckets
        ? d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" })
        : d.toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
      const tCurr = timelineMap.get(tKey) ?? {
        key: tKey,
        label: tLabel,
        sortMs: new Date(tKey).getTime(),
        withOfferUnits: 0,
        withoutOfferUnits: 0,
        revenuePaise: 0,
      };
      if (hasOffer) {
        tCurr.withOfferUnits += orderBottles;
      } else {
        tCurr.withoutOfferUnits += orderBottles;
      }
      tCurr.revenuePaise += order.total_paise;
      timelineMap.set(tKey, tCurr);
    }

    const perfumesList = [...perfumeMap.values()]
      .map((p) => {
        let bestOfferLabel = "Without Offer";
        let bestOfferQty = 0;
        for (const [lbl, qty] of p.offerUnitMap.entries()) {
          if (qty > bestOfferQty) {
            bestOfferQty = qty;
            bestOfferLabel = lbl;
          }
        }
        return {
          ...p,
          bestOfferLabel: bestOfferQty > 0 ? bestOfferLabel : "—",
          bestOfferQty,
        };
      })
      .sort((a, b) => b.totalUnits - a.totalUnits);

    const offersRanked = [...offerMap.values()].sort((a, b) => {
      if (b.unitsSold !== a.unitsSold) return b.unitsSold - a.unitsSold;
      return b.ordersCount - a.ordersCount;
    });

    const promotionalOffersOnly = offersRanked.filter((o) => o.isOffer);
    const topWinningOffer = promotionalOffersOnly[0] ?? null;

    const timeline = [...timelineMap.values()].sort((a, b) => a.sortMs - b.sortMs);

    return {
      validOrders,
      totalRevenuePaise,
      totalDiscountPaise,
      totalBottles,
      withOfferBottles,
      withoutOfferBottles,
      withOfferOrders,
      withoutOfferOrders,
      withOfferRevenuePaise,
      withoutOfferRevenuePaise,
      perfumesList,
      offersRanked,
      promotionalOffersOnly,
      topWinningOffer,
      timeline,
    };
  }, [orders, now, range]);

  function handleExportReport() {
    const headers = [
      "Perfume Name",
      "Bottle Size",
      "Total Bottles Sold",
      "Sold With Offer",
      "Sold Without Offer",
      "Top Offer",
      "Gross Item Value (INR)",
    ];
    const rows = analytics.perfumesList.map((p) => [
      p.name,
      p.size,
      p.totalUnits,
      p.withOfferUnits,
      p.withoutOfferUnits,
      p.bestOfferLabel,
      (p.revenuePaise / 100).toFixed(2),
    ]);
    downloadCsvFile(
      `Flovexa_Perfume_Offer_Report_${range === 0 ? "all" : `${range}days`}_${new Date().toISOString().split("T")[0]}.csv`,
      headers,
      rows
    );
  }

  const offerPct =
    analytics.totalBottles > 0
      ? Math.round((analytics.withOfferBottles / analytics.totalBottles) * 100)
      : 0;
  const regularPct = analytics.totalBottles > 0 ? 100 - offerPct : 0;

  // SVG Donut geometry
  const donutRadius = 54;
  const donutCirc = 2 * Math.PI * donutRadius;
  const offerArc = (offerPct / 100) * donutCirc;

  const maxOfferUnits = Math.max(1, ...analytics.offersRanked.map((o) => o.unitsSold));
  const maxPerfumeUnits = Math.max(1, ...analytics.perfumesList.map((p) => p.totalUnits));
  const maxTimelineUnits = Math.max(
    1,
    ...analytics.timeline.map((t) => t.withOfferUnits + t.withoutOfferUnits)
  );

  return (
    <div className="admin-panel admin-analytics-shell">
      {/* Header & Controls */}
      <div className="admin-panel-tools">
        <div>
          <h2>Perfume &amp; Offer Sales Analytics</h2>
          <span style={{ fontSize: 12, color: "#786e62" }}>
            Har perfume ki total sales, offer vs bina offer comparison, aur sabse zyada chalne wali offers ka live graph
          </span>
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <label className="admin-filter">
            Period
            <select value={range} onChange={(event) => setRange(Number(event.target.value))}>
              <option value={7}>Last 7 days</option>
              <option value={30}>Last 30 days</option>
              <option value={90}>Last 90 days</option>
              <option value={365}>Last 12 months</option>
              <option value={0}>All Time</option>
            </select>
          </label>
          <button
            type="button"
            onClick={handleExportReport}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "8px 13px",
              background: "#f0fdf4",
              color: "#166534",
              border: "1px solid #bbf7d0",
              borderRadius: 7,
              fontSize: 11.5,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            <FileSpreadsheet size={14} />
            <span>Export Excel / CSV</span>
          </button>
        </div>
      </div>

      {/* 4 Primary KPI Cards */}
      <div className="admin-analytics-kpis">
        <div className="admin-kpi-box">
          <div className="admin-kpi-label">
            <ShoppingBag size={14} /> TOTAL PERFUMES SOLD
          </div>
          <strong>{analytics.totalBottles} Bottles</strong>
          <small>
            {analytics.validOrders.length} paid orders · {money(analytics.totalRevenuePaise)} net revenue
          </small>
        </div>

        <div className="admin-kpi-box is-offer">
          <div className="admin-kpi-label">
            <Gift size={14} /> OFFER MEIN BIKE (WITH OFFER)
          </div>
          <strong>
            {analytics.withOfferBottles} Bottles <span className="admin-kpi-pct">({offerPct}%)</span>
          </strong>
          <small>
            {analytics.withOfferOrders} orders · Total discount {money(analytics.totalDiscountPaise)}
          </small>
        </div>

        <div className="admin-kpi-box is-regular">
          <div className="admin-kpi-label">
            <TrendingUp size={14} /> BINA OFFER BIKE (REGULAR)
          </div>
          <strong>
            {analytics.withoutOfferBottles} Bottles <span className="admin-kpi-pct">({regularPct}%)</span>
          </strong>
          <small>
            {analytics.withoutOfferOrders} orders · {money(analytics.withoutOfferRevenuePaise)} revenue
          </small>
        </div>

        <div className="admin-kpi-box is-winner">
          <div className="admin-kpi-label">
            <Award size={14} /> SABSE ZYADA CHALNE WALI OFFER
          </div>
          <strong style={{ fontSize: analytics.topWinningOffer ? "17px" : "22px", lineHeight: 1.25 }}>
            {analytics.topWinningOffer ? analytics.topWinningOffer.label : "No Offer Sales Yet"}
          </strong>
          <small>
            {analytics.topWinningOffer
              ? `${analytics.topWinningOffer.unitsSold} bottles sold across ${analytics.topWinningOffer.ordersCount} orders`
              : "Jab offer par order aayega tab #1 winner dikhega"}
          </small>
        </div>
      </div>

      {analytics.validOrders.length === 0 ? (
        <div className="admin-empty">
          <ChartNoAxesCombined size={26} />
          <b>Is period mein koi paid order nahi hai</b>
          <span>Period dropdown ko &quot;All Time&quot; par set karein ya naye customer orders aane par graphs dekhein.</span>
        </div>
      ) : (
        <>
          {/* ROW 1: DONUT SPLIT + OFFER RANKING BAR GRAPH */}
          <div className="admin-charts-grid">
            {/* Graph 1: Offer vs Without Offer Donut */}
            <div className="admin-chart-card">
              <div className="admin-chart-head">
                <h3>Offer vs Bina Offer Share</h3>
                <span>Total {analytics.totalBottles} bottles sold</span>
              </div>

              <div className="admin-donut-wrap">
                <svg viewBox="0 0 140 140" className="admin-donut-svg" role="img" aria-label="Offer vs Without Offer Chart">
                  <circle
                    cx="70"
                    cy="70"
                    r={donutRadius}
                    fill="none"
                    stroke="#d9c6aa"
                    strokeWidth="20"
                  />
                  {offerPct > 0 && (
                    <circle
                      cx="70"
                      cy="70"
                      r={donutRadius}
                      fill="none"
                      stroke="#1b7a3d"
                      strokeWidth="20"
                      strokeDasharray={`${offerArc} ${donutCirc}`}
                      transform="rotate(-90 70 70)"
                      strokeLinecap={offerPct < 100 ? "butt" : "round"}
                    />
                  )}
                  <text x="70" y="67" textAnchor="middle" className="admin-donut-center-num">
                    {offerPct}%
                  </text>
                  <text x="70" y="83" textAnchor="middle" className="admin-donut-center-sub">
                    With Offer
                  </text>
                </svg>

                <div className="admin-donut-legend">
                  <div className="admin-legend-row">
                    <span className="admin-legend-dot is-offer" />
                    <div>
                      <strong>Offer ke Saath ({offerPct}%)</strong>
                      <small>
                        {analytics.withOfferBottles} bottles · {analytics.withOfferOrders} orders ·{" "}
                        {money(analytics.withOfferRevenuePaise)}
                      </small>
                    </div>
                  </div>
                  <div className="admin-legend-row">
                    <span className="admin-legend-dot is-regular" />
                    <div>
                      <strong>Bina Offer / Regular ({regularPct}%)</strong>
                      <small>
                        {analytics.withoutOfferBottles} bottles · {analytics.withoutOfferOrders} orders ·{" "}
                        {money(analytics.withoutOfferRevenuePaise)}
                      </small>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Graph 2: Offer Ranking Bar Graph */}
            <div className="admin-chart-card">
              <div className="admin-chart-head">
                <h3>Konsi Offer Mein Kitne Perfumes Bike</h3>
                <span>Ranked by bottles sold</span>
              </div>

              <div className="admin-bar-list">
                {analytics.offersRanked.map((off, idx) => {
                  const pct = Math.max(4, Math.round((off.unitsSold / maxOfferUnits) * 100));
                  const isTopPromo = off.isOffer && analytics.topWinningOffer?.label === off.label;
                  return (
                    <div className="admin-bar-item" key={off.label}>
                      <div className="admin-bar-meta">
                        <span className="admin-bar-name">
                          {isTopPromo && <span className="admin-top-pill">🏆 #1 TOP OFFER</span>}
                          {!off.isOffer ? "📦 " : <Percent size={12} style={{ verticalAlign: "middle", marginRight: 4 }} />}
                          <strong>{off.label}</strong>
                          {idx === 0 && !off.isOffer ? " (Highest Volume)" : ""}
                        </span>
                        <span className="admin-bar-stats">
                          <b>{off.unitsSold} bottles</b> · {off.ordersCount} orders · {money(off.revenuePaise)}
                          {off.discountPaise > 0 ? ` (Discount: ${money(off.discountPaise)})` : ""}
                        </span>
                      </div>
                      <div className="admin-bar-track">
                        <div
                          className={`admin-bar-fill ${off.isOffer ? "is-offer" : "is-regular"}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* ROW 2: DAILY / MONTHLY VERTICAL TREND GRAPH */}
          {analytics.timeline.length > 0 && (
            <div className="admin-chart-card" style={{ marginTop: 18 }}>
              <div className="admin-chart-head">
                <h3>Sales Timeline Graph (Offer vs Bina Offer)</h3>
                <span>Har bar hover karke exact bottles dekhein</span>
              </div>

              <div className="admin-timeline-chart">
                {analytics.timeline.map((bucket) => {
                  const total = bucket.withOfferUnits + bucket.withoutOfferUnits;
                  const totalHeightPct = Math.max(6, Math.round((total / maxTimelineUnits) * 100));
                  const offerPartPct = total > 0 ? Math.round((bucket.withOfferUnits / total) * 100) : 0;
                  const regularPartPct = 100 - offerPartPct;
                  return (
                    <div
                      className="admin-timeline-col"
                      key={bucket.key}
                      title={`${bucket.label}: ${total} bottles (${bucket.withOfferUnits} with offer, ${bucket.withoutOfferUnits} regular) · ${money(bucket.revenuePaise)}`}
                    >
                      <span className="admin-timeline-val">{total}</span>
                      <div className="admin-timeline-track">
                        <div className="admin-timeline-stack" style={{ height: `${totalHeightPct}%` }}>
                          {bucket.withoutOfferUnits > 0 && (
                            <div
                              className="admin-timeline-seg is-regular"
                              style={{ height: `${regularPartPct}%` }}
                            />
                          )}
                          {bucket.withOfferUnits > 0 && (
                            <div
                              className="admin-timeline-seg is-offer"
                              style={{ height: `${offerPartPct}%` }}
                            />
                          )}
                        </div>
                      </div>
                      <span className="admin-timeline-label">{bucket.label}</span>
                    </div>
                  );
                })}
              </div>
              <div className="admin-timeline-legend">
                <span><i className="is-offer" /> Offer ke saath bike</span>
                <span><i className="is-regular" /> Bina offer (Regular)</span>
              </div>
            </div>
          )}

          {/* ROW 3: PERFUME-WISE BAR GRAPH + TABLE */}
          <div className="admin-chart-card" style={{ marginTop: 18 }}>
            <div className="admin-chart-head">
              <h3>Har Perfume Ki Sales (Offer vs Bina Offer)</h3>
              <span>{analytics.perfumesList.length} perfumes sold in this period</span>
            </div>

            <div className="admin-perfume-table">
              <div className="admin-perfume-row is-head">
                <span>PERFUME</span>
                <span>OFFER VS REGULAR GRAPH</span>
                <span>TOTAL SOLD</span>
                <span>WITH OFFER</span>
                <span>NO OFFER</span>
                <span>TOP OFFER</span>
                <span>REVENUE</span>
              </div>

              {analytics.perfumesList.map((p) => {
                const barWidth = Math.max(6, Math.round((p.totalUnits / maxPerfumeUnits) * 100));
                const offerShare = p.totalUnits > 0 ? Math.round((p.withOfferUnits / p.totalUnits) * 100) : 0;
                return (
                  <div className="admin-perfume-row" key={p.key}>
                    <div>
                      <strong>{p.name}</strong>
                      <small style={{ display: "block", color: "#82786a", fontSize: 11 }}>{p.size}</small>
                    </div>
                    <div>
                      <div className="admin-stacked-track" title={`${p.withOfferUnits} with offer / ${p.withoutOfferUnits} without offer`}>
                        <div className="admin-stacked-fill" style={{ width: `${barWidth}%` }}>
                          {p.withOfferUnits > 0 && (
                            <span className="seg-offer" style={{ width: `${offerShare}%` }} />
                          )}
                          {p.withoutOfferUnits > 0 && (
                            <span className="seg-regular" style={{ width: `${100 - offerShare}%` }} />
                          )}
                        </div>
                      </div>
                    </div>
                    <b>{p.totalUnits}</b>
                    <span style={{ color: "#15803d", fontWeight: 700 }}>{p.withOfferUnits}</span>
                    <span style={{ color: "#8a6639", fontWeight: 700 }}>{p.withoutOfferUnits}</span>
                    <span style={{ fontSize: 11.5 }}>{p.bestOfferLabel}</span>
                    <strong>{money(p.revenuePaise)}</strong>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
