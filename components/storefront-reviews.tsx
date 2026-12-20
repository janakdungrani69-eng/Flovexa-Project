"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Award, Check, ShieldCheck, Sparkles, Star } from "lucide-react";
import type { Product } from "@/lib/products";
import type { FeaturedStoreReview } from "@/components/storefront";
import {
  DEFAULT_REVIEWS_SHOWCASE_CONFIG,
  type ReviewsShowcaseConfig,
} from "@/lib/reviews-config";

export default function StorefrontReviews({
  reviews: initialReviews,
  config = DEFAULT_REVIEWS_SHOWCASE_CONFIG,
}: {
  reviews: FeaturedStoreReview[];
  products?: Product[];
  config?: ReviewsShowcaseConfig;
}) {
  const [selectedStar, setSelectedStar] = useState<number | null>(
    config.defaultStarFilter > 0 ? config.defaultStarFilter : null
  );
  const [selectedProduct, setSelectedProduct] = useState<string>("ALL");

  const visiblePool = useMemo(() => {
    return config.featuredOnly
      ? initialReviews.filter((r) => Boolean(r.featured))
      : initialReviews;
  }, [initialReviews, config.featuredOnly]);

  const stats = useMemo(() => {
    const total = visiblePool.length;
    if (total === 0) {
      return {
        total: 0,
        avgText: "—",
        avgNum: 0,
        recommendPct: 0,
        counts: [5, 4, 3, 2, 1].map((stars) => ({ stars, count: 0, pct: 0 })),
      };
    }

    const sum = visiblePool.reduce((acc, r) => acc + (r.rating || 5), 0);
    const avgNum = sum / total;
    const positiveCount = visiblePool.filter((r) => (r.rating || 5) >= 4).length;

    const counts = [5, 4, 3, 2, 1].map((stars) => {
      const count = visiblePool.filter((r) => Math.round(r.rating) === stars).length;
      return {
        stars,
        count,
        pct: Math.round((count / total) * 100),
      };
    });

    return {
      total,
      avgText: avgNum.toFixed(1),
      avgNum,
      recommendPct: Math.round((positiveCount / total) * 100),
      counts,
    };
  }, [visiblePool]);

  const productFilterNames = useMemo(() => {
    const names = new Set<string>();
    for (const r of visiblePool) {
      if (r.product) names.add(r.product);
    }
    return ["ALL", ...Array.from(names)];
  }, [visiblePool]);

  const filteredReviews = useMemo(() => {
    return visiblePool.filter((r) => {
      if (selectedStar !== null && Math.round(r.rating) !== selectedStar) return false;
      if (selectedProduct !== "ALL" && r.product !== selectedProduct) return false;
      return true;
    });
  }, [visiblePool, selectedStar, selectedProduct]);

  const showSummarySidebar = config.showSummaryScore || config.showStarBreakdown;

  return (
    <div className="rev-atelier-shell">
      {/* Header Row */}
      <div className="rev-atelier-top">
        <div className="rev-atelier-heading">
          <span className="rev-eyebrow-pill">
            <ShieldCheck size={12} /> {config.headingBadge}
          </span>
          <h2>
            {config.headingTitle} <em>{config.headingEmphasis}</em>
          </h2>
          <p>{config.headingSubtitle}</p>
        </div>
      </div>

      {/* STATE A: AWAITING FIRST DELIVERED ORDER RATING (Architectural 3-Step Craftsmanship Ledger) */}
      {visiblePool.length === 0 ? (
        <div className="rev-protocol-grid">
          <aside className="rev-jewel-crest">
            <div className="rev-crest-ring" aria-hidden="true">
              <Award size={26} />
            </div>
            <span className="rev-crest-tag">100% AUTHENTICITY SEAL</span>
            <h3>Zero Unverified Reviews</h3>
            <p>
              Unlike open review boards, Flovexa locks ratings until a parcel is officially confirmed delivered.
            </p>
            <div className="rev-crest-stars">
              {[1, 2, 3, 4, 5].map((s) => (
                <Star key={s} size={14} fill="#e8c37e" color="#e8c37e" />
              ))}
              <span>Awaiting First Patron Rating</span>
            </div>
          </aside>

          <div className="rev-steps-trio">
            <article className="rev-step-card">
              <span className="rev-step-index">01</span>
              <h4>Acquire Your Scent</h4>
              <p>
                Order any signature Eau de Parfum and track live courier or hand-delivery progress.
              </p>
            </article>

            <article className="rev-step-card">
              <span className="rev-step-index">02</span>
              <h4>Instant Unlock at Delivery</h4>
              <p>
                Once marked delivered, tap 1–5 stars (plus an optional note) directly inside My Account or Order Tracking.
              </p>
            </article>

            <article className="rev-step-card">
              <span className="rev-step-index">03</span>
              <h4>Live Patron Breakdown</h4>
              <p>
                Every verified rating automatically updates our live star breakdown and patron gallery right here.
              </p>
            </article>
          </div>
        </div>
      ) : (
        /* STATE B: LIVE VERIFIED PATRON REVIEWS + INTERACTIVE JEWEL BREAKDOWN */
        <div
          className="rev-atelier-grid"
          style={!showSummarySidebar ? { gridTemplateColumns: "1fr" } : undefined}
        >
          {showSummarySidebar && (
            <aside className="rev-summary-jewel">
              {config.showSummaryScore && (
                <div className="rev-score-hero">
                  <strong>{stats.avgText}</strong>
                  <div>
                    <div className="rev-stars-row">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          size={16}
                          fill={stats.avgNum >= s - 0.3 ? "#f0cf95" : "transparent"}
                          color="#f0cf95"
                        />
                      ))}
                    </div>
                    <small>
                      {stats.total} Verified Order Review{stats.total === 1 ? "" : "s"}
                    </small>
                  </div>
                </div>
              )}

              {config.showStarBreakdown && (
                <div className="rev-bars-list" role="group" aria-label="Filter reviews by star rating">
                  {stats.counts.map((row) => {
                    const active = selectedStar === row.stars;
                    return (
                      <button
                        key={row.stars}
                        type="button"
                        onClick={() => setSelectedStar((cur) => (cur === row.stars ? null : row.stars))}
                        className={`rev-bar-row${active ? " is-active" : ""}`}
                      >
                        <span>{row.stars} ★</span>
                        <div className="rev-bar-track">
                          <div className="rev-bar-fill" style={{ width: `${row.pct}%` }} />
                        </div>
                        <small>{row.count}</small>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="rev-recommend-foot">
                <Sparkles size={13} />
                <span>{stats.recommendPct}% patrons rated 4★ or 5★</span>
              </div>
            </aside>
          )}

          <div className="rev-cards-column">
            {(productFilterNames.length > 2 || selectedStar !== null) && (
              <div className="rev-filter-pills">
                {productFilterNames.length > 2 &&
                  productFilterNames.map((pname) => (
                    <button
                      key={pname}
                      type="button"
                      className={`rev-filter-btn${selectedProduct === pname ? " is-active" : ""}`}
                      onClick={() => setSelectedProduct(pname)}
                    >
                      {pname === "ALL" ? "All Perfumes" : pname}
                    </button>
                  ))}
                {selectedStar !== null && (
                  <button
                    type="button"
                    className="rev-filter-btn is-clear"
                    onClick={() => setSelectedStar(null)}
                  >
                    {selectedStar}★ Filter ✕
                  </button>
                )}
              </div>
            )}

            {filteredReviews.length === 0 ? (
              <div className="rev-filter-empty">
                <p>No delivered reviews match this filter yet.</p>
                <button
                  type="button"
                  className="rev-reset-filter-btn"
                  onClick={() => {
                    setSelectedStar(null);
                    setSelectedProduct("ALL");
                  }}
                >
                  Show All Verified Reviews
                </button>
              </div>
            ) : (
              <div className="rev-cards-grid">
                {filteredReviews.slice(0, config.maxCards).map((item, idx) => (
                  <article key={item.id ?? idx} className="rev-ivory-card">
                    <span className="rev-quote-ornament" aria-hidden="true">“</span>

                    <div className="rev-card-top">
                      <div className="rev-card-stars">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star
                            key={s}
                            size={13}
                            fill={item.rating >= s ? "#c7933e" : "transparent"}
                            color="#c7933e"
                          />
                        ))}
                      </div>
                      {item.productSlug ? (
                        <Link href={`/products/${item.productSlug}`} className="rev-prod-pill">
                          {item.product}
                        </Link>
                      ) : (
                        <span className="rev-prod-pill">{item.product}</span>
                      )}
                    </div>

                    {item.title && <h4 className="rev-card-title">{item.title}</h4>}
                    {item.quote ? (
                      <p className="rev-card-quote">{item.quote}</p>
                    ) : (
                      <p className="rev-card-quote rev-card-quote--stars-only">
                        Confirmed {item.rating}/5 ★ rating submitted upon parcel delivery
                      </p>
                    )}

                    <div className="rev-card-foot">
                      <div className="rev-avatar">{item.author.charAt(0).toUpperCase()}</div>
                      <div className="rev-author-meta">
                        <strong>{item.author}</strong>
                        <span>
                          <Check size={11} /> Verified Delivery · {item.city || "India"}
                        </span>
                      </div>
                      {item.date && (
                        <small className="rev-date">
                          {new Date(item.date).toLocaleDateString("en-IN", {
                            day: "2-digit",
                            month: "short",
                          })}
                        </small>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
