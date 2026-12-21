"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Sparkles,
  ShieldCheck,
  Droplets,
  Award,
  Clock,
  Flame,
  Check,
  ChevronDown,
  ChevronUp,
  Star,
  Package,
  Feather,
  Leaf,
  ArrowRight,
} from "lucide-react";
import type { Product } from "@/lib/products";

type LuxuryDetailsProps = {
  product: Product;
  relatedProducts: Product[];
  verifiedReviews?: Array<{
    id?: string;
    author: string;
    rating: number;
    date: string;
    title: string;
    body: string;
    location: string;
  }>;
};

function getProductPyramid(product: Product) {
  const rawNotes = Array.isArray(product.notes) ? product.notes.filter(Boolean) : [];
  const cleanedNotes = rawNotes.map((n) => n.trim()).filter((n) => n.length > 0 && n.length < 80);

  const topNotes = cleanedNotes.length > 0
    ? [cleanedNotes[0], "Radiant Bergamot", "Sparkling Citrus"]
    : ["Golden Citrus Accord", "Bergamot", "Sparkling Botanicals"];

  const heartNotes = cleanedNotes.length > 1
    ? [cleanedNotes[1], "Velvet Petals", "Warm Spices"]
    : ["Sensual Floral Heart", "Aromatic Spices", "Cashmere Accord"];

  const baseNotes = cleanedNotes.length > 2
    ? cleanedNotes.slice(2, 5)
    : ["Warm Golden Amber", "Sensory Woods", "White Musk"];

  const isOil = product.category === "Fragrance" || product.concentration.toLowerCase().includes("oil");

  return {
    top: {
      title: "Top Notes",
      phase: "0 – 30 Minutes",
      notes: topNotes.slice(0, 3),
      desc: "The luminous opening accord that greets your senses immediately upon spray, setting a captivating first impression.",
    },
    heart: {
      title: "Heart Notes",
      phase: "1 – 4 Hours",
      notes: heartNotes.slice(0, 3),
      desc: "The true character and opulent heart of the fragrance that blossoms smoothly as the scent warms against your pulse points.",
    },
    base: {
      title: "Base Notes",
      phase: "4 – 16+ Hours",
      notes: baseNotes.slice(0, 3),
      desc: "The rich, enduring foundation that leaves an unforgettable signature sillage on fabric and skin all day and night.",
    },
    metrics: {
      longevity: isOil ? "14 – 16 Hours (Pure Oil)" : "10 – 14 Hours",
      sillage: "Magnetic & Long-Lasting",
      season: "All Season · Daily Elegance & Special Occasions",
      type: product.concentration || "Eau de Parfum",
    },
  };
}

export default function ProductLuxuryDetails({ product, relatedProducts, verifiedReviews }: LuxuryDetailsProps) {
  const isFragrance = product.category === "Fragrance" || product.concentration.includes("Oil");
  const notesPyramid = getProductPyramid(product);

  const reviews = useMemo(() => {
    return verifiedReviews || [];
  }, [verifiedReviews]);

  const [reviewsFilter, setReviewsFilter] = useState<"all" | number>("all");
  const [visibleReviewsCount, setVisibleReviewsCount] = useState<number>(3);

  const filteredReviews = useMemo(() => {
    if (reviewsFilter === "all") return reviews;
    return reviews.filter((r) => r.rating === reviewsFilter);
  }, [reviews, reviewsFilter]);

  const displayedReviews = useMemo(() => {
    return filteredReviews.slice(0, visibleReviewsCount);
  }, [filteredReviews, visibleReviewsCount]);

  const avgRating = reviews.length > 0 ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length : 0;
  const positivePct = reviews.length > 0
    ? Math.round((reviews.filter((r) => r.rating >= 4).length / reviews.length) * 100)
    : 0;

  return (
    <div className="luxury-details-container">
      {/* PRIORITY 1: Olfactory Pyramid (Notes & Longevity) */}
      <section className="luxe-notes-section">
        <div className="luxe-section-header">
          <span className="luxe-eyebrow">THE OLFACTORY PYRAMID</span>
          <h2>The Anatomy of {product.name}</h2>
          <p>
            Composed like fine music in three harmonious movements, unveiling its soul as the hours unfold upon your skin.
          </p>
        </div>

        <div className="luxe-pyramid-grid">
          {/* Top Notes */}
          <div className="luxe-note-card">
            <div className="luxe-note-icon-wrap">
              <Sparkles className="luxe-note-icon" />
              <span className="luxe-note-phase">{notesPyramid.top.phase}</span>
            </div>
            <h3>{notesPyramid.top.title}</h3>
            <div className="luxe-note-tags">
              {notesPyramid.top.notes.map((note) => (
                <span key={note} className="luxe-tag">
                  {note}
                </span>
              ))}
            </div>
            <p>{notesPyramid.top.desc}</p>
          </div>

          {/* Heart Notes */}
          <div className="luxe-note-card highlight">
            <div className="luxe-note-icon-wrap">
              <Flame className="luxe-note-icon" />
              <span className="luxe-note-phase">{notesPyramid.heart.phase}</span>
            </div>
            <h3>{notesPyramid.heart.title}</h3>
            <div className="luxe-note-tags">
              {notesPyramid.heart.notes.map((note) => (
                <span key={note} className="luxe-tag highlight">
                  {note}
                </span>
              ))}
            </div>
            <p>{notesPyramid.heart.desc}</p>
          </div>

          {/* Base Notes */}
          <div className="luxe-note-card">
            <div className="luxe-note-icon-wrap">
              <Droplets className="luxe-note-icon" />
              <span className="luxe-note-phase">{notesPyramid.base.phase}</span>
            </div>
            <h3>{notesPyramid.base.title}</h3>
            <div className="luxe-note-tags">
              {notesPyramid.base.notes.map((note) => (
                <span key={note} className="luxe-tag">
                  {note}
                </span>
              ))}
            </div>
            <p>{notesPyramid.base.desc}</p>
          </div>
        </div>

        {/* Performance Strip */}
        <div className="luxe-performance-strip">
          <div className="perf-item">
            <Clock className="perf-icon" />
            <div>
              <small>LONGEVITY</small>
              <strong>{notesPyramid.metrics.longevity}</strong>
            </div>
          </div>
          <div className="perf-item">
            <Feather className="perf-icon" />
            <div>
              <small>SILLAGE & PROJECTION</small>
              <strong>{notesPyramid.metrics.sillage}</strong>
            </div>
          </div>
          <div className="perf-item">
            <Leaf className="perf-icon" />
            <div>
              <small>IDEAL SEASON & VIBE</small>
              <strong>{notesPyramid.metrics.season}</strong>
            </div>
          </div>
          <div className="perf-item">
            <Award className="perf-icon" />
            <div>
              <small>CONCENTRATION</small>
              <strong>{notesPyramid.metrics.type}</strong>
            </div>
          </div>
        </div>
      </section>

      {/* PRIORITY 2: You May Also Adore (Cross-Sell / Other Scents immediately visible upon scrolling) */}
      {relatedProducts.length > 0 && (
        <section className="luxe-related-section">
          <div className="luxe-section-header">
            <span className="luxe-eyebrow">CURATED PAIRINGS & SIGNATURE CREATIONS</span>
            <h2>You May Also Adore</h2>
            <p>Explore another masterpiece from Flovexa to layer, gift, or add to your personal collection.</p>
          </div>

          <div className="luxe-related-grid">
            {relatedProducts.slice(0, 3).map((item) => (
              <Link key={item.id} href={`/products/${item.slug}`} className="related-card">
                <div className="related-image-box" style={{ "--juice": item.accent } as React.CSSProperties}>
                  {item.imageUrl ? (
                    <Image
                      src={item.imageUrl}
                      alt={item.name}
                      width={300}
                      height={300}
                      className="related-real-image"
                      unoptimized
                    />
                  ) : (
                    <div className="related-placeholder-bottle">
                      <span>FLOVEXA</span>
                      <b>{item.name}</b>
                    </div>
                  )}
                  <span className="related-cat-badge">{item.category}</span>
                </div>
                <div className="related-info">
                  <h3>{item.name}</h3>
                  <p className="related-notes">{item.notes.slice(0, 2).join(" · ")}</p>
                  <div className="related-bottom">
                    <strong>₹{(item.pricePaise / 100).toLocaleString("en-IN")}</strong>
                    <span className="explore-link">
                      View scent <ArrowRight size={13} />
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* PRIORITY 3: Customer Reviews (shown automatically once customer ratings exist) */}
      {reviews.length > 0 && (
        <section className="luxe-reviews-section">
          <div className="luxe-reviews-header">
            <div>
              <span className="luxe-eyebrow">CUSTOMER REVIEWS</span>
              <h2>What Customers Say About {product.name}</h2>
            </div>
            <div className="luxe-rating-summary">
              <div className="rating-score-big">
                <span>{avgRating.toFixed(1)}</span>
                <div className="stars-row">
                  {[...Array(5)].map((_, i) => (
                    <Star
                      key={i}
                      className={avgRating >= i + 0.5 ? "star-filled" : ""}
                      size={18}
                      color="#c9a36f"
                      fill={avgRating >= i + 0.5 ? "#c9a36f" : "transparent"}
                    />
                  ))}
                </div>
              </div>
              <div className="rating-meta-text">
                <strong>{positivePct}% Recommended</strong>
                <span>
                  Based on {reviews.length} customer review{reviews.length === 1 ? "" : "s"}
                </span>
              </div>
            </div>
          </div>

          {/* Rating Filter Pills */}
            <div className="reviews-filter-pills">
              <button
                type="button"
                className={`review-pill ${reviewsFilter === "all" ? "active" : ""}`}
                onClick={() => {
                  setReviewsFilter("all");
                  setVisibleReviewsCount(3);
                }}
              >
                All Reviews ({reviews.length})
              </button>
              <button
                type="button"
                className={`review-pill ${reviewsFilter === 5 ? "active" : ""}`}
                onClick={() => {
                  setReviewsFilter(5);
                  setVisibleReviewsCount(3);
                }}
              >
                5 Stars ({reviews.filter((r) => r.rating === 5).length})
              </button>
              {reviews.filter((r) => r.rating === 4).length > 0 && (
                <button
                  type="button"
                  className={`review-pill ${reviewsFilter === 4 ? "active" : ""}`}
                  onClick={() => {
                    setReviewsFilter(4);
                    setVisibleReviewsCount(3);
                  }}
                >
                  4 Stars ({reviews.filter((r) => r.rating === 4).length})
                </button>
              )}
            </div>

            <div className="luxe-reviews-grid">
              {displayedReviews.map((rev, index) => (
                <div key={index} className="luxe-review-card">
                  <div className="review-top">
                    <div className="review-stars">
                      {[...Array(rev.rating)].map((_, i) => (
                        <Star key={i} className="star-filled" size={14} />
                      ))}
                    </div>
                    <span className="review-date">{rev.date}</span>
                  </div>
                  {rev.title && <h4 className="review-title">“{rev.title}”</h4>}
                  <p className="review-body">{rev.body || `Rated ${rev.rating}/5 ★`}</p>
                  <div className="review-author">
                    <div className="author-avatar">{rev.author.charAt(0)}</div>
                    <div>
                      <strong>{rev.author}</strong>
                      <span className="verified-buyer-tag">
                        <Check size={11} /> Verified Buyer · {rev.location}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* View More / Show Less Accordion Button */}
            {filteredReviews.length > 3 && (
              <div className="luxe-reviews-actions-bar">
                {visibleReviewsCount < filteredReviews.length ? (
                  <button
                    type="button"
                    className="luxe-view-more-reviews-btn"
                    onClick={() => setVisibleReviewsCount(filteredReviews.length)}
                  >
                    View All {filteredReviews.length} Reviews ({filteredReviews.length - 3} More) <ChevronDown size={15} />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="luxe-view-more-reviews-btn"
                    onClick={() => setVisibleReviewsCount(3)}
                  >
                    Show Less <ChevronUp size={15} />
                  </button>
                )}
              </div>
            )}
        </section>
      )}

      {/* PRIORITY 3: The Flovexa Quality Standard (4-Pillars Grid) */}
      <section className="luxe-pillars-section">
        <div className="luxe-section-header">
          <span className="luxe-eyebrow">THE FLOVEXA STANDARD</span>
          <h2>Crafted Without Compromise</h2>
          <p>Every bottle is a culmination of European fragrance oils, ethical sourcing, and artisanal bottling.</p>
        </div>

        <div className="luxe-pillars-grid">
          <div className="pillar-box">
            <div className="pillar-icon-box">
              <Award className="pillar-icon" />
            </div>
            <h3>High Oil Concentration</h3>
            <p>
              Formulated with up to 30% pure perfume oil extract, delivering rich sillage and superior staying power compared to conventional mists.
            </p>
          </div>

          <div className="pillar-box">
            <div className="pillar-icon-box">
              <ShieldCheck className="pillar-icon" />
            </div>
            <h3>IFRA Certified & Clean</h3>
            <p>
              Free from harsh parabens, toxic sulfates, and prohibited allergens. Dermatologically gentle and safe for daily wear on warm skin.
            </p>
          </div>

          <div className="pillar-box">
            <div className="pillar-icon-box">
              <Package className="pillar-icon" />
            </div>
            <h3>Collector&apos;s Packaging</h3>
            <p>
              Housed in heavy custom glassware and delivered in Flovexa&apos;s gold-foiled, velvet-padded magnetic presentation box.
            </p>
          </div>

          <div className="pillar-box">
            <div className="pillar-icon-box">
              <Sparkles className="pillar-icon" />
            </div>
            <h3>Complimentary Discovery Vial</h3>
            <p>
              Every order arrives with a complimentary discovery vial of another Flovexa creation so you can explore your next signature scent.
            </p>
          </div>
        </div>
      </section>

      {/* PRIORITY 4: The 3-Step Application Ritual (How to Wear) */}
      <section className="luxe-ritual-section">
        <div className="luxe-section-header">
          <span className="luxe-eyebrow">MASTER PERFUMER SECRETS</span>
          <h2>The 3-Step Longevity Ritual</h2>
          <p>Maximize scent projection and longevity with the proper application technique.</p>
        </div>

        <div className="luxe-ritual-grid">
          <div className="ritual-step-card">
            <div className="step-number">01</div>
            <h4>Target Your Pulse Points</h4>
            <p>
              {isFragrance
                ? "Dab 1–2 drops directly on pulse points where blood vessels are closest to the skin: inner wrists, base of throat, and behind ears."
                : "Spray 6 inches away directly onto warm skin areas: collarbones, neck, and inner elbows where natural body heat amplifies the scent."}
            </p>
          </div>

          <div className="ritual-step-card">
            <div className="step-number">02</div>
            <h4>Never Rub Your Wrists</h4>
            <p>
              Friction generates heat that fractures delicate top note molecules, causing the scent to evolve prematurely. Allow the liquid to dry down naturally.
            </p>
          </div>

          <div className="ritual-step-card">
            <div className="step-number">03</div>
            <h4>Anchor With Moisture</h4>
            <p>
              Fragrance clings best to hydrated skin. Apply directly after a warm shower or on moisturized skin to lock in the scent molecules for 12+ hours.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
