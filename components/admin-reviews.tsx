"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Check,
  CheckCircle2,
  ExternalLink,
  MessageSquare,
  Pencil,
  Plus,
  Save,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import {
  DEFAULT_REVIEWS_SHOWCASE_CONFIG,
  type ReviewsShowcaseConfig,
} from "@/lib/reviews-config";

export type AdminReview = {
  id: string;
  order_id: string | null;
  order_number: string | null;
  product_id: string | null;
  product_slug: string | null;
  product_name: string;
  user_id: string | null;
  customer_name: string;
  customer_email: string;
  location: string;
  rating: number;
  title: string;
  comment: string;
  verified_purchase: boolean;
  featured: boolean;
  status: "pending" | "approved" | "rejected";
  created_at: string;
};

export type AdminReviewProductOption = {
  id: string;
  slug: string;
  name: string;
};

function getErrorMsg(err: unknown, fallback: string) {
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export default function AdminReviews({
  initialReviews,
  initialConfig,
  products = [],
}: {
  initialReviews: AdminReview[];
  initialConfig?: ReviewsShowcaseConfig;
  products?: AdminReviewProductOption[];
}) {
  const [reviews, setReviews] = useState<AdminReview[]>(initialReviews);
  const [config, setConfig] = useState<ReviewsShowcaseConfig>(
    initialConfig ?? DEFAULT_REVIEWS_SHOWCASE_CONFIG
  );
  const [breakdownScope, setBreakdownScope] = useState<"live" | "all">("live");

  const [filter, setFilter] = useState<
    "all" | "featured" | "approved" | "pending" | "rejected"
  >("all");
  const [starFilter, setStarFilter] = useState<0 | 1 | 2 | 3 | 4 | 5>(0);
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);
  const [message, setMessage] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  // Create review form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const defaultProduct = products[0];
  const [newProductId, setNewProductId] = useState(defaultProduct?.id ?? "");
  const [newCustomProductName, setNewCustomProductName] = useState(
    defaultProduct?.name ?? "Flovexa Perfume"
  );
  const [newCustomerName, setNewCustomerName] = useState("");
  const [newCustomerEmail, setNewCustomerEmail] = useState("");
  const [newLocation, setNewLocation] = useState("Surat, India");
  const [newOrderNumber, setNewOrderNumber] = useState("");
  const [newRating, setNewRating] = useState<number>(5);
  const [newTitle, setNewTitle] = useState("");
  const [newComment, setNewComment] = useState("");
  const [newVerified, setNewVerified] = useState(true);
  const [newFeatured, setNewFeatured] = useState(true);
  const [newStatus, setNewStatus] = useState<"approved" | "pending">("approved");

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editRating, setEditRating] = useState<number>(5);
  const [editCustomerName, setEditCustomerName] = useState("");
  const [editLocation, setEditLocation] = useState("");
  const [editTitle, setEditTitle] = useState("");
  const [editComment, setEditComment] = useState("");
  const [editVerified, setEditVerified] = useState(true);
  const [editProductKey, setEditProductKey] = useState("");

  // Reviews that actually appear on the storefront right now under current config
  const liveVisibleReviews = useMemo(() => {
    const approved = reviews.filter((r) => r.status === "approved");
    return config.featuredOnly ? approved.filter((r) => r.featured) : approved;
  }, [reviews, config.featuredOnly]);

  const breakdownPool = useMemo(
    () => (breakdownScope === "live" ? liveVisibleReviews : reviews),
    [breakdownScope, liveVisibleReviews, reviews]
  );

  const starStats = useMemo(() => {
    const counts: Record<1 | 2 | 3 | 4 | 5, number> = {
      5: 0,
      4: 0,
      3: 0,
      2: 0,
      1: 0,
    };
    let sum = 0;
    for (const r of breakdownPool) {
      const clamped = Math.min(5, Math.max(1, Math.round(r.rating || 5))) as
        | 1
        | 2
        | 3
        | 4
        | 5;
      counts[clamped] += 1;
      sum += clamped;
    }
    const total = breakdownPool.length;
    const avg = total > 0 ? (sum / total).toFixed(1) : "—";
    const rows = ([5, 4, 3, 2, 1] as const).map((star) => ({
      star,
      count: counts[star],
      pct: total > 0 ? Math.round((counts[star] / total) * 100) : 0,
    }));
    return { total, avg, rows };
  }, [breakdownPool]);

  const totalReviews = reviews.length;
  const approvedCount = reviews.filter((r) => r.status === "approved").length;
  const featuredCount = reviews.filter(
    (r) => r.featured && r.status === "approved"
  ).length;
  const verifiedCount = reviews.filter((r) => r.verified_purchase).length;
  const pendingCount = reviews.filter((r) => r.status === "pending").length;

  const filtered = useMemo(() => {
    return reviews.filter((r) => {
      if (filter === "featured" && !r.featured) return false;
      if (filter === "approved" && r.status !== "approved") return false;
      if (filter === "pending" && r.status !== "pending") return false;
      if (filter === "rejected" && r.status !== "rejected") return false;
      if (starFilter !== 0 && Math.round(r.rating) !== starFilter) return false;

      if (query.trim()) {
        const q = query.toLowerCase();
        const match =
          r.product_name.toLowerCase().includes(q) ||
          r.customer_name.toLowerCase().includes(q) ||
          r.customer_email.toLowerCase().includes(q) ||
          r.location.toLowerCase().includes(q) ||
          r.title.toLowerCase().includes(q) ||
          r.comment.toLowerCase().includes(q) ||
          (r.order_number && r.order_number.toLowerCase().includes(q));
        if (!match) return false;
      }
      return true;
    });
  }, [reviews, filter, starFilter, query]);

  function clearBanners() {
    setMessage("");
    setErrorMsg("");
  }

  async function saveShowcaseConfig(nextConfig?: ReviewsShowcaseConfig) {
    const payload = nextConfig ?? config;
    setSavingConfig(true);
    clearBanners();
    try {
      const res = await fetch("/api/admin/reviews", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_config", config: payload }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save display controls.");
      if (data.config) setConfig(data.config);
      setMessage(
        "Storefront Customer Reviews & Star Breakdown controls saved live!"
      );
    } catch (err: unknown) {
      setErrorMsg(getErrorMsg(err, "Failed to update display controls."));
    } finally {
      setSavingConfig(false);
    }
  }

  async function handleCreateReview(e: React.FormEvent) {
    e.preventDefault();
    clearBanners();

    const matchedProduct = products.find((p) => p.id === newProductId);
    const productName =
      matchedProduct?.name || newCustomProductName.trim() || "Flovexa Perfume";

    setCreating(true);
    try {
      const res = await fetch("/api/admin/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: matchedProduct?.id ?? null,
          productSlug: matchedProduct?.slug ?? null,
          productName,
          customerName: newCustomerName.trim(),
          customerEmail: newCustomerEmail.trim(),
          location: newLocation.trim() || "India",
          orderNumber: newOrderNumber.trim() || null,
          rating: newRating,
          title: newTitle.trim(),
          comment: newComment.trim(),
          verifiedPurchase: newVerified,
          featured: newFeatured,
          status: newStatus,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to add review.");

      setReviews((curr) => [data.review as AdminReview, ...curr]);
      setMessage(
        `Added ${newRating}★ review by ${newCustomerName.trim()} for ${productName}.`
      );
      setNewCustomerName("");
      setNewCustomerEmail("");
      setNewOrderNumber("");
      setNewTitle("");
      setNewComment("");
      setNewRating(5);
      setShowAddForm(false);
    } catch (err: unknown) {
      setErrorMsg(getErrorMsg(err, "Could not save review."));
    } finally {
      setCreating(false);
    }
  }

  function startEdit(review: AdminReview) {
    setEditingId(review.id);
    setEditRating(review.rating || 5);
    setEditCustomerName(review.customer_name);
    setEditLocation(review.location || "India");
    setEditTitle(review.title);
    setEditComment(review.comment);
    setEditVerified(review.verified_purchase);
    const matchingProd = products.find(
      (p) =>
        (review.product_id && p.id === review.product_id) ||
        (review.product_slug && p.slug === review.product_slug) ||
        p.name.toLowerCase() === review.product_name.toLowerCase()
    );
    setEditProductKey(matchingProd?.id ?? "");
    clearBanners();
  }

  async function saveEdit(review: AdminReview) {
    setBusyId(review.id);
    clearBanners();
    try {
      const matchedProduct = products.find((p) => p.id === editProductKey);
      const res = await fetch("/api/admin/reviews", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: review.id,
          rating: editRating,
          customer_name: editCustomerName.trim(),
          location: editLocation.trim() || "India",
          title: editTitle.trim(),
          comment: editComment.trim(),
          verified_purchase: editVerified,
          ...(matchedProduct
            ? {
                product_id: matchedProduct.id,
                product_slug: matchedProduct.slug,
                product_name: matchedProduct.name,
              }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update review.");
      setReviews((curr) =>
        curr.map((r) => (r.id === review.id ? (data.review as AdminReview) : r))
      );
      setEditingId(null);
      setMessage(`Updated review by ${editCustomerName.trim()}.`);
    } catch (err: unknown) {
      setErrorMsg(getErrorMsg(err, "Could not update review."));
    } finally {
      setBusyId(null);
    }
  }

  async function toggleFeatured(review: AdminReview) {
    setBusyId(review.id);
    clearBanners();
    try {
      const nextFeatured = !review.featured;
      const res = await fetch("/api/admin/reviews", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: review.id, featured: nextFeatured }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update review.");

      setReviews((curr) =>
        curr.map((r) =>
          r.id === review.id ? { ...r, featured: nextFeatured } : r
        )
      );
      setMessage(
        nextFeatured
          ? `Review by ${review.customer_name} marked Featured on Homepage.`
          : `Review by ${review.customer_name} removed from Featured list.`
      );
    } catch (err: unknown) {
      setErrorMsg(getErrorMsg(err, "Failed to toggle featured status."));
    } finally {
      setBusyId(null);
    }
  }

  async function updateStatus(
    review: AdminReview,
    nextStatus: "approved" | "pending" | "rejected"
  ) {
    setBusyId(review.id);
    clearBanners();
    try {
      const res = await fetch("/api/admin/reviews", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: review.id, status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update status.");

      setReviews((curr) =>
        curr.map((r) =>
          r.id === review.id ? { ...r, status: nextStatus } : r
        )
      );
      setMessage(
        `Review by ${review.customer_name} set to ${nextStatus.toUpperCase()}.`
      );
    } catch (err: unknown) {
      setErrorMsg(getErrorMsg(err, "Failed to update status."));
    } finally {
      setBusyId(null);
    }
  }

  async function deleteReview(review: AdminReview) {
    if (
      typeof window !== "undefined" &&
      !window.confirm(
        `Delete review by ${review.customer_name} (${review.rating}★)?`
      )
    ) {
      return;
    }
    setBusyId(review.id);
    clearBanners();
    try {
      const res = await fetch(
        `/api/admin/reviews?id=${encodeURIComponent(review.id)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete review.");

      setReviews((curr) => curr.filter((r) => r.id !== review.id));
      setMessage("Review permanently deleted.");
    } catch (err: unknown) {
      setErrorMsg(getErrorMsg(err, "Failed to delete review."));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="admin-reviews-layout">
      {/* Metrics Row */}
      <div className="seller-stats" style={{ marginBottom: 20 }}>
        <article className="stat-card">
          <span className="stat-label">LIVE HOMEPAGE REVIEWS</span>
          <strong className="stat-value" style={{ color: "#1f1b16" }}>
            {liveVisibleReviews.length}
          </strong>
          <span className="stat-foot">
            {approvedCount} approved · {pendingCount} pending · {totalReviews} total
          </span>
        </article>

        <article className="stat-card">
          <span className="stat-label">STOREFRONT AVG RATING</span>
          <strong className="stat-value" style={{ color: "#d97706" }}>
            {starStats.avg} ★
          </strong>
          <span className="stat-foot">
            Based on {breakdownPool.length}{" "}
            {breakdownScope === "live" ? "live storefront" : "total"} reviews
          </span>
        </article>

        <article className="stat-card">
          <span className="stat-label">FEATURED REVIEWS</span>
          <strong className="stat-value" style={{ color: "#aa8050" }}>
            {featuredCount}
          </strong>
          <span className="stat-foot">
            {config.featuredOnly
              ? "Homepage showing Featured only"
              : "Homepage showing All Approved"}
          </span>
        </article>

        <article className="stat-card">
          <span className="stat-label">VERIFIED PURCHASES</span>
          <strong className="stat-value" style={{ color: "#059669" }}>
            {verifiedCount}
          </strong>
          <span className="stat-foot">Verified order &amp; admin-curated buyers</span>
        </article>
      </div>

      {message && (
        <div
          className="account-toast-success"
          role="status"
          style={{ marginBottom: 16 }}
        >
          <Check size={16} />
          <span>{message}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          style={{
            marginBottom: 16,
            padding: "11px 16px",
            borderRadius: 10,
            border: "1px solid #fecaca",
            background: "#fef2f2",
            color: "#991b1b",
            fontSize: 13,
            fontWeight: 600,
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
        >
          <XCircle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Control Deck: Star Breakdown + Storefront Display Controls */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
          gap: 16,
          marginBottom: 20,
        }}
      >
        {/* Left Card: Live 5★..1★ Star Breakdown Control */}
        <section
          className="admin-panel"
          style={{ margin: 0, display: "flex", flexDirection: "column", gap: 14 }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              flexWrap: "wrap",
            }}
          >
            <div>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: "#1f1b16" }}>
                Star Breakdown Control
              </h3>
              <span style={{ fontSize: 11.5, color: "#786d5f" }}>
                Click any star bar to filter &amp; manage matching reviews
              </span>
            </div>

            <div className="order-filter-pills">
              <button
                type="button"
                className={`filter-pill ${breakdownScope === "live" ? "active" : ""}`}
                onClick={() => setBreakdownScope("live")}
              >
                Homepage Live ({liveVisibleReviews.length})
              </button>
              <button
                type="button"
                className={`filter-pill ${breakdownScope === "all" ? "active" : ""}`}
                onClick={() => setBreakdownScope("all")}
              >
                All DB ({totalReviews})
              </button>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {starStats.rows.map((row) => {
              const isSelected = starFilter === row.star;
              return (
                <button
                  key={row.star}
                  type="button"
                  onClick={() =>
                    setStarFilter(isSelected ? 0 : row.star)
                  }
                  style={{
                    display: "grid",
                    gridTemplateColumns: "54px 1fr 78px",
                    alignItems: "center",
                    gap: 10,
                    padding: "7px 10px",
                    borderRadius: 9,
                    border: isSelected
                      ? "1.5px solid #c9a356"
                      : "1px solid #ece4d8",
                    background: isSelected ? "#fdf8ec" : "#fcfbf9",
                    cursor: "pointer",
                    textAlign: "left",
                  }}
                >
                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color: "#2d261e",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                    }}
                  >
                    {row.star}
                    <Star size={12} fill="#e5b23d" color="#e5b23d" />
                  </span>

                  <span
                    style={{
                      height: 8,
                      borderRadius: 999,
                      background: "#ede6da",
                      overflow: "hidden",
                      display: "block",
                    }}
                  >
                    <span
                      style={{
                        display: "block",
                        height: "100%",
                        width: `${row.pct}%`,
                        borderRadius: 999,
                        background:
                          "linear-gradient(90deg, #b8893a, #e2ba6a)",
                        transition: "width 200ms ease",
                      }}
                    />
                  </span>

                  <span
                    style={{
                      fontSize: 11.5,
                      fontWeight: 600,
                      color: "#5b5145",
                      textAlign: "right",
                    }}
                  >
                    {row.count} ({row.pct}%)
                  </span>
                </button>
              );
            })}
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              paddingTop: 6,
              borderTop: "1px solid #f0e9de",
              flexWrap: "wrap",
            }}
          >
            {starFilter !== 0 ? (
              <button
                type="button"
                onClick={() => setStarFilter(0)}
                style={{
                  fontSize: 11.5,
                  fontWeight: 600,
                  color: "#8a5f26",
                  background: "#fdf8ec",
                  border: "1px solid #e7d19b",
                  borderRadius: 6,
                  padding: "4px 10px",
                  cursor: "pointer",
                }}
              >
                Filtering {starFilter}★ reviews · Clear filter ×
              </button>
            ) : (
              <span style={{ fontSize: 11.5, color: "#786d5f" }}>
                Tip: Add/Edit/Approve/Reject reviews below to adjust live breakdown.
              </span>
            )}

            <Link
              href="/#reviews"
              target="_blank"
              style={{
                fontSize: 11.5,
                fontWeight: 700,
                color: "#8a5f26",
                textDecoration: "none",
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
              }}
            >
              Preview Live Storefront <ExternalLink size={11} />
            </Link>
          </div>
        </section>

        {/* Right Card: Storefront Showcase Settings */}
        <section
          className="admin-panel"
          style={{ margin: 0, display: "flex", flexDirection: "column", gap: 12 }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
            }}
          >
            <div>
              <h3
                style={{
                  margin: 0,
                  fontSize: 15,
                  fontWeight: 700,
                  color: "#1f1b16",
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <SlidersHorizontal size={15} color="#aa8050" /> Homepage Reviews Settings
              </h3>
              <span style={{ fontSize: 11.5, color: "#786d5f" }}>
                Control exactly what visitors see in the Customer Reviews section
              </span>
            </div>
          </div>

          {/* Mode + Max Cards + Default Star Filter */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
              gap: 10,
            }}
          >
            <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 11.5, fontWeight: 600, color: "#4b4337" }}>
              Reviews Source
              <select
                value={config.featuredOnly ? "featured" : "all_approved"}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    featuredOnly: e.target.value === "featured",
                  }))
                }
                style={{
                  padding: "7px 10px",
                  borderRadius: 8,
                  border: "1px solid #d5cab9",
                  background: "#fff",
                  fontSize: 12,
                }}
              >
                <option value="all_approved">All Approved Reviews</option>
                <option value="featured">Featured Only</option>
              </select>
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 11.5, fontWeight: 600, color: "#4b4337" }}>
              Max Review Cards
              <select
                value={config.maxCards}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    maxCards: Number(e.target.value) || 6,
                  }))
                }
                style={{
                  padding: "7px 10px",
                  borderRadius: 8,
                  border: "1px solid #d5cab9",
                  background: "#fff",
                  fontSize: 12,
                }}
              >
                <option value={2}>2 Cards</option>
                <option value={4}>4 Cards</option>
                <option value={6}>6 Cards</option>
                <option value={8}>8 Cards</option>
                <option value={12}>12 Cards</option>
              </select>
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 11.5, fontWeight: 600, color: "#4b4337" }}>
              Default Star Filter
              <select
                value={config.defaultStarFilter}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    defaultStarFilter: (Number(e.target.value) || 0) as
                      | 0
                      | 1
                      | 2
                      | 3
                      | 4
                      | 5,
                  }))
                }
                style={{
                  padding: "7px 10px",
                  borderRadius: 8,
                  border: "1px solid #d5cab9",
                  background: "#fff",
                  fontSize: 12,
                }}
              >
                <option value={0}>All Stars</option>
                <option value={5}>5 Stars Only</option>
                <option value={4}>4 Stars Only</option>
                <option value={3}>3 Stars Only</option>
                <option value={2}>2 Stars Only</option>
                <option value={1}>1 Star Only</option>
              </select>
            </label>
          </div>

          {/* Toggles */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            <label
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                fontSize: 12,
                fontWeight: 600,
                color: "#2d261e",
                background: "#faf6ef",
                border: "1px solid #e7decb",
                padding: "6px 10px",
                borderRadius: 8,
                cursor: "pointer",
              }}
            >
              <input
                type="checkbox"
                checked={config.showStarBreakdown}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    showStarBreakdown: e.target.checked,
                  }))
                }
              />
              Show 5★..1★ Breakdown
            </label>

            <label
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                fontSize: 12,
                fontWeight: 600,
                color: "#2d261e",
                background: "#faf6ef",
                border: "1px solid #e7decb",
                padding: "6px 10px",
                borderRadius: 8,
                cursor: "pointer",
              }}
            >
              <input
                type="checkbox"
                checked={config.showSummaryScore}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    showSummaryScore: e.target.checked,
                  }))
                }
              />
              Show Big Score Card
            </label>
          </div>

          {/* Section Heading Customization */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 8,
            }}
          >
            <input
              type="text"
              value={config.headingTitle}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, headingTitle: e.target.value }))
              }
              placeholder="Section Heading (e.g. Real Impressions.)"
              style={{
                padding: "7px 10px",
                borderRadius: 8,
                border: "1px solid #d5cab9",
                fontSize: 12,
              }}
            />
            <input
              type="text"
              value={config.headingEmphasis}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  headingEmphasis: e.target.value,
                }))
              }
              placeholder="Gold Accent Text (e.g. Authentic Voices.)"
              style={{
                padding: "7px 10px",
                borderRadius: 8,
                border: "1px solid #d5cab9",
                fontSize: 12,
              }}
            />
          </div>

          <input
            type="text"
            value={config.headingSubtitle}
            onChange={(e) =>
              setConfig((prev) => ({
                ...prev,
                headingSubtitle: e.target.value,
              }))
            }
            placeholder="Subtitle shown below heading"
            style={{
              padding: "7px 10px",
              borderRadius: 8,
              border: "1px solid #d5cab9",
              fontSize: 12,
              width: "100%",
            }}
          />

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-end",
              gap: 8,
              marginTop: 2,
            }}
          >
            <button
              type="button"
              disabled={savingConfig}
              onClick={() => saveShowcaseConfig()}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "8px 16px",
                borderRadius: 8,
                border: "none",
                background: "linear-gradient(135deg, #c9a356, #9d712e)",
                color: "#fff",
                fontSize: 12.5,
                fontWeight: 700,
                cursor: savingConfig ? "wait" : "pointer",
              }}
            >
              <Save size={13} />
              {savingConfig ? "Saving Controls…" : "Save Storefront Controls"}
            </button>
          </div>
        </section>
      </div>

      {/* Main Reviews Management Panel */}
      <section className="admin-panel">
        <div className="admin-panel-tools" style={{ flexWrap: "wrap", gap: 12 }}>
          <div>
            <h2>Customer Reviews &amp; Ratings Manager</h2>
            <span style={{ fontSize: 11, color: "#82796d" }}>
              {filtered.length} of {totalReviews} reviews matching filters
              {starFilter !== 0 ? ` · ${starFilter}★ selected` : ""}
            </span>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              flexWrap: "wrap",
            }}
          >
            {/* + Add Customer Review button */}
            <button
              type="button"
              onClick={() => {
                clearBanners();
                setShowAddForm((prev) => !prev);
              }}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "7px 14px",
                borderRadius: 8,
                border: "none",
                background: showAddForm ? "#3c3227" : "#1f1b16",
                color: "#fff",
                fontSize: 12,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {showAddForm ? <X size={13} /> : <Plus size={13} />}
              {showAddForm ? "Close Form" : "Add Customer Review"}
            </button>

            {/* Filter Pills */}
            <div className="order-filter-pills">
              <button
                type="button"
                className={`filter-pill ${filter === "all" ? "active" : ""}`}
                onClick={() => setFilter("all")}
              >
                All ({totalReviews})
              </button>
              <button
                type="button"
                className={`filter-pill ${filter === "featured" ? "active" : ""}`}
                onClick={() => setFilter("featured")}
              >
                Featured ({featuredCount})
              </button>
              <button
                type="button"
                className={`filter-pill ${filter === "approved" ? "active" : ""}`}
                onClick={() => setFilter("approved")}
              >
                Approved ({approvedCount})
              </button>
              <button
                type="button"
                className={`filter-pill ${filter === "pending" ? "active" : ""}`}
                onClick={() => setFilter("pending")}
              >
                Pending ({pendingCount})
              </button>
            </div>

            {/* Search Input */}
            <div style={{ position: "relative", minWidth: 210 }}>
              <Search
                size={14}
                style={{
                  position: "absolute",
                  left: 10,
                  top: 10,
                  color: "#9ca3af",
                }}
              />
              <input
                type="text"
                placeholder="Search scent, buyer, city…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                style={{
                  padding: "7px 12px 7px 30px",
                  fontSize: 12,
                  border: "1px solid #d1c7b8",
                  borderRadius: 8,
                  width: "100%",
                  background: "#fff",
                }}
              />
            </div>
          </div>
        </div>

        {/* Inline + Add Customer Review Form */}
        {showAddForm && (
          <form
            onSubmit={handleCreateReview}
            style={{
              marginTop: 14,
              marginBottom: 16,
              padding: "16px 18px",
              borderRadius: 12,
              border: "1.5px solid #d9bf82",
              background: "#fdfaf2",
              display: "flex",
              flexDirection: "column",
              gap: 12,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
                flexWrap: "wrap",
              }}
            >
              <strong style={{ fontSize: 14, color: "#1f1b16" }}>
                Add Customer Review (Storefront &amp; Star Breakdown)
              </strong>
              <span style={{ fontSize: 11.5, color: "#786d5f" }}>
                Immediately reflects in live Homepage 5★..1★ breakdown when Approved
              </span>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                gap: 10,
              }}
            >
              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 11.5, fontWeight: 600 }}>
                Perfume
                {products.length > 0 ? (
                  <select
                    value={newProductId}
                    onChange={(e) => {
                      setNewProductId(e.target.value);
                      const found = products.find((p) => p.id === e.target.value);
                      if (found) setNewCustomProductName(found.name);
                    }}
                    style={{
                      padding: "8px 10px",
                      borderRadius: 8,
                      border: "1px solid #d1c7b8",
                      background: "#fff",
                      fontSize: 12.5,
                    }}
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    required
                    value={newCustomProductName}
                    onChange={(e) => setNewCustomProductName(e.target.value)}
                    placeholder="Perfume name"
                    style={{
                      padding: "8px 10px",
                      borderRadius: 8,
                      border: "1px solid #d1c7b8",
                      fontSize: 12.5,
                    }}
                  />
                )}
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 11.5, fontWeight: 600 }}>
                Customer Name *
                <input
                  type="text"
                  required
                  value={newCustomerName}
                  onChange={(e) => setNewCustomerName(e.target.value)}
                  placeholder="e.g. Rohan Patel"
                  style={{
                    padding: "8px 10px",
                    borderRadius: 8,
                    border: "1px solid #d1c7b8",
                    fontSize: 12.5,
                  }}
                />
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 11.5, fontWeight: 600 }}>
                City / Location
                <input
                  type="text"
                  value={newLocation}
                  onChange={(e) => setNewLocation(e.target.value)}
                  placeholder="e.g. Surat, Gujarat"
                  style={{
                    padding: "8px 10px",
                    borderRadius: 8,
                    border: "1px solid #d1c7b8",
                    fontSize: 12.5,
                  }}
                />
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 11.5, fontWeight: 600 }}>
                Order # (optional)
                <input
                  type="text"
                  value={newOrderNumber}
                  onChange={(e) => setNewOrderNumber(e.target.value)}
                  placeholder="e.g. FLX-1042"
                  style={{
                    padding: "8px 10px",
                    borderRadius: 8,
                    border: "1px solid #d1c7b8",
                    fontSize: 12.5,
                  }}
                />
              </label>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: 10,
                alignItems: "center",
              }}
            >
              <div>
                <span style={{ display: "block", fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                  Star Rating *
                </span>
                <div style={{ display: "inline-flex", gap: 6 }}>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setNewRating(star)}
                      style={{
                        padding: "5px 9px",
                        borderRadius: 8,
                        border:
                          newRating === star
                            ? "1.5px solid #c9a356"
                            : "1px solid #ddd3c4",
                        background: newRating >= star ? "#fff9eb" : "#fff",
                        cursor: "pointer",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 3,
                        fontSize: 12,
                        fontWeight: 700,
                      }}
                    >
                      {star}
                      <Star
                        size={13}
                        fill={newRating >= star ? "#e5b23d" : "transparent"}
                        color={newRating >= star ? "#e5b23d" : "#b8afa3"}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 11.5, fontWeight: 600 }}>
                Review Headline *
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Lasted full day in summer heat!"
                  style={{
                    padding: "8px 10px",
                    borderRadius: 8,
                    border: "1px solid #d1c7b8",
                    fontSize: 12.5,
                  }}
                />
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 11.5, fontWeight: 600 }}>
                Customer Email (optional)
                <input
                  type="email"
                  value={newCustomerEmail}
                  onChange={(e) => setNewCustomerEmail(e.target.value)}
                  placeholder="customer@example.com"
                  style={{
                    padding: "8px 10px",
                    borderRadius: 8,
                    border: "1px solid #d1c7b8",
                    fontSize: 12.5,
                  }}
                />
              </label>
            </div>

            <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 11.5, fontWeight: 600 }}>
              Full Review Comment *
              <textarea
                rows={3}
                required
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                placeholder="Write authentic customer feedback..."
                style={{
                  padding: "8px 10px",
                  borderRadius: 8,
                  border: "1px solid #d1c7b8",
                  fontSize: 12.5,
                  resize: "vertical",
                }}
              />
            </label>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                flexWrap: "wrap",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={newVerified}
                    onChange={(e) => setNewVerified(e.target.checked)}
                  />
                  Verified Buyer Badge
                </label>

                <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={newFeatured}
                    onChange={(e) => setNewFeatured(e.target.checked)}
                  />
                  Feature on Homepage
                </label>

                <select
                  value={newStatus}
                  onChange={(e) =>
                    setNewStatus(e.target.value as "approved" | "pending")
                  }
                  style={{
                    padding: "5px 9px",
                    borderRadius: 7,
                    border: "1px solid #d1c7b8",
                    background: "#fff",
                    fontSize: 12,
                  }}
                >
                  <option value="approved">Publish Immediately (Approved)</option>
                  <option value="pending">Save as Pending</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={creating}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "8px 16px",
                  borderRadius: 8,
                  border: "none",
                  background: "linear-gradient(135deg, #c9a356, #9d712e)",
                  color: "#fff",
                  fontSize: 12.5,
                  fontWeight: 700,
                  cursor: creating ? "wait" : "pointer",
                }}
              >
                <Plus size={13} />
                {creating ? "Publishing Review…" : "Publish Customer Review"}
              </button>
            </div>
          </form>
        )}

        {filtered.length === 0 ? (
          <div
            className="admin-empty"
            style={{ padding: "48px 24px", textAlign: "center" }}
          >
            <MessageSquare
              size={32}
              style={{ color: "#aa8050", margin: "0 auto 12px" }}
            />
            <b>No customer reviews match your filter</b>
            <span style={{ fontSize: 12, color: "#82796d" }}>
              Use &ldquo;Add Customer Review&rdquo; above or clear active filters to view reviews.
            </span>
          </div>
        ) : (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 12,
              marginTop: 14,
            }}
          >
            {filtered.map((r) => {
              const isBusy = busyId === r.id;
              const isEditing = editingId === r.id;
              const reviewDate = new Date(r.created_at).toLocaleDateString(
                "en-IN",
                {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                }
              );

              return (
                <article
                  key={r.id}
                  style={{
                    border: r.featured
                      ? "1.5px solid #d4af37"
                      : "1px solid #e5ded4",
                    borderRadius: 12,
                    padding: "16px 20px",
                    background: r.featured ? "#fffdf8" : "#ffffff",
                    display: "flex",
                    flexDirection: "column",
                    gap: 10,
                    boxShadow: r.featured
                      ? "0 2px 10px rgba(212, 175, 55, 0.08)"
                      : "none",
                  }}
                >
                  {/* Card Topbar */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 12,
                      flexWrap: "wrap",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        flexWrap: "wrap",
                      }}
                    >
                      {r.product_slug ? (
                        <Link
                          href={`/products/${r.product_slug}`}
                          target="_blank"
                          style={{
                            fontSize: 12,
                            fontWeight: 700,
                            color: "#aa8050",
                            background: "#f9f6f0",
                            padding: "3px 10px",
                            borderRadius: 6,
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            textDecoration: "none",
                          }}
                        >
                          {r.product_name} <ExternalLink size={10} />
                        </Link>
                      ) : (
                        <strong style={{ fontSize: 13, color: "#2d261e" }}>
                          {r.product_name}
                        </strong>
                      )}

                      <div
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 2,
                        }}
                      >
                        {[...Array(5)].map((_, i) => (
                          <Star
                            key={i}
                            size={14}
                            fill={i < r.rating ? "#e5b23d" : "transparent"}
                            color={i < r.rating ? "#e5b23d" : "#d1d5db"}
                          />
                        ))}
                      </div>

                      {r.featured && (
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 700,
                            letterSpacing: "0.06em",
                            padding: "2px 8px",
                            borderRadius: 999,
                            background:
                              "linear-gradient(135deg, #d4af37, #b8860b)",
                            color: "#fff",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                          }}
                        >
                          <Sparkles size={10} /> FEATURED
                        </span>
                      )}

                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 600,
                          padding: "2px 8px",
                          borderRadius: 999,
                          background:
                            r.status === "approved"
                              ? "#ecfdf5"
                              : r.status === "rejected"
                              ? "#fef2f2"
                              : "#fef3c7",
                          color:
                            r.status === "approved"
                              ? "#065f46"
                              : r.status === "rejected"
                              ? "#991b1b"
                              : "#92400e",
                        }}
                      >
                        {r.status.toUpperCase()}
                      </span>
                    </div>

                    <div style={{ fontSize: 11, color: "#82796d" }}>
                      {reviewDate}
                    </div>
                  </div>

                  {/* Body OR Inline Editor */}
                  {isEditing ? (
                    <div
                      style={{
                        padding: "12px 14px",
                        borderRadius: 10,
                        background: "#faf7f0",
                        border: "1px solid #e4d8c3",
                        display: "flex",
                        flexDirection: "column",
                        gap: 10,
                      }}
                    >
                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns:
                            "repeat(auto-fit, minmax(160px, 1fr))",
                          gap: 8,
                        }}
                      >
                        <input
                          type="text"
                          value={editCustomerName}
                          onChange={(e) => setEditCustomerName(e.target.value)}
                          placeholder="Customer name"
                          style={{
                            padding: "6px 9px",
                            borderRadius: 7,
                            border: "1px solid #d1c7b8",
                            fontSize: 12,
                          }}
                        />
                        <input
                          type="text"
                          value={editLocation}
                          onChange={(e) => setEditLocation(e.target.value)}
                          placeholder="City / Location"
                          style={{
                            padding: "6px 9px",
                            borderRadius: 7,
                            border: "1px solid #d1c7b8",
                            fontSize: 12,
                          }}
                        />
                        {products.length > 0 && (
                          <select
                            value={editProductKey}
                            onChange={(e) => setEditProductKey(e.target.value)}
                            style={{
                              padding: "6px 9px",
                              borderRadius: 7,
                              border: "1px solid #d1c7b8",
                              background: "#fff",
                              fontSize: 12,
                            }}
                          >
                            <option value="">Keep ({r.product_name})</option>
                            {products.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>

                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          flexWrap: "wrap",
                        }}
                      >
                        <span style={{ fontSize: 11.5, fontWeight: 600 }}>
                          Stars:
                        </span>
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setEditRating(star)}
                            style={{
                              padding: "4px 8px",
                              borderRadius: 7,
                              border:
                                editRating === star
                                  ? "1.5px solid #c9a356"
                                  : "1px solid #d5cab9",
                              background: editRating >= star ? "#fff8e8" : "#fff",
                              cursor: "pointer",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 2,
                              fontSize: 11.5,
                              fontWeight: 700,
                            }}
                          >
                            {star}
                            <Star
                              size={12}
                              fill={
                                editRating >= star ? "#e5b23d" : "transparent"
                              }
                              color={editRating >= star ? "#e5b23d" : "#b8afa3"}
                            />
                          </button>
                        ))}
                        <label
                          style={{
                            marginLeft: "auto",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 5,
                            fontSize: 11.5,
                            fontWeight: 600,
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={editVerified}
                            onChange={(e) => setEditVerified(e.target.checked)}
                          />
                          Verified Buyer
                        </label>
                      </div>

                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        placeholder="Headline"
                        style={{
                          padding: "6px 9px",
                          borderRadius: 7,
                          border: "1px solid #d1c7b8",
                          fontSize: 12.5,
                          fontWeight: 600,
                        }}
                      />

                      <textarea
                        rows={2}
                        value={editComment}
                        onChange={(e) => setEditComment(e.target.value)}
                        placeholder="Comment"
                        style={{
                          padding: "6px 9px",
                          borderRadius: 7,
                          border: "1px solid #d1c7b8",
                          fontSize: 12.5,
                          resize: "vertical",
                        }}
                      />

                      <div
                        style={{
                          display: "flex",
                          justifyContent: "flex-end",
                          gap: 8,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          style={{
                            padding: "6px 12px",
                            borderRadius: 7,
                            border: "1px solid #d1c7b8",
                            background: "#fff",
                            fontSize: 12,
                            cursor: "pointer",
                          }}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => saveEdit(r)}
                          style={{
                            padding: "6px 14px",
                            borderRadius: 7,
                            border: "none",
                            background: "#1f1b16",
                            color: "#fff",
                            fontSize: 12,
                            fontWeight: 700,
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 5,
                          }}
                        >
                          <Save size={12} /> Save Changes
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div>
                      {r.title && (
                        <h4
                          style={{
                            margin: "0 0 4px 0",
                            fontSize: 14,
                            fontWeight: 700,
                            color: "#1f1b16",
                          }}
                        >
                          &ldquo;{r.title}&rdquo;
                        </h4>
                      )}
                      <p
                        style={{
                          margin: 0,
                          fontSize: 13,
                          color: "#4b4337",
                          lineHeight: 1.5,
                        }}
                      >
                        {r.comment || `★ ${r.rating}/5 Star-only rating (no written note)`}
                      </p>
                    </div>
                  )}

                  {/* Buyer provenance & Moderation actions */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 12,
                      paddingTop: 10,
                      borderTop: "1px solid #f2ede5",
                      flexWrap: "wrap",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        fontSize: 11,
                        color: "#6b6255",
                        flexWrap: "wrap",
                      }}
                    >
                      <strong style={{ color: "#1f1b16" }}>
                        {r.customer_name}
                      </strong>
                      <span>·</span>
                      <span>{r.customer_email}</span>
                      {r.location && (
                        <>
                          <span>·</span>
                          <span>{r.location}</span>
                        </>
                      )}
                      {r.order_number && (
                        <>
                          <span>·</span>
                          <span style={{ color: "#aa8050" }}>
                            Order #{r.order_number}
                          </span>
                        </>
                      )}
                      {r.verified_purchase && (
                        <span
                          style={{
                            fontSize: 10,
                            color: "#059669",
                            fontWeight: 600,
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 3,
                          }}
                        >
                          <CheckCircle2 size={11} /> Verified Buyer
                        </span>
                      )}
                    </div>

                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        flexWrap: "wrap",
                      }}
                    >
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          isEditing ? setEditingId(null) : startEdit(r)
                        }
                        style={{
                          fontSize: 11,
                          fontWeight: 600,
                          padding: "5px 10px",
                          borderRadius: 6,
                          border: "1px solid #d1c7b8",
                          background: isEditing ? "#f3ede3" : "#fff",
                          color: "#2d261e",
                          cursor: "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                        }}
                      >
                        <Pencil size={11} /> {isEditing ? "Close Edit" : "Edit"}
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => toggleFeatured(r)}
                        style={{
                          fontSize: 11,
                          fontWeight: 600,
                          padding: "5px 12px",
                          borderRadius: 6,
                          border: r.featured
                            ? "1px solid #aa8050"
                            : "1px solid #d1c7b8",
                          background: r.featured ? "#fdfaf3" : "#fff",
                          color: r.featured ? "#aa8050" : "#4b4337",
                          cursor: "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 5,
                        }}
                      >
                        <Sparkles
                          size={12}
                          color={r.featured ? "#aa8050" : "#82796d"}
                        />
                        <span>
                          {r.featured ? "Featured on Home" : "Feature on Home"}
                        </span>
                      </button>

                      {r.status !== "approved" ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => updateStatus(r, "approved")}
                          style={{
                            fontSize: 11,
                            fontWeight: 600,
                            padding: "5px 10px",
                            borderRadius: 6,
                            border: "1px solid #a7f3d0",
                            background: "#ecfdf5",
                            color: "#065f46",
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                          }}
                        >
                          <CheckCircle2 size={12} /> Approve
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => updateStatus(r, "rejected")}
                          style={{
                            fontSize: 11,
                            fontWeight: 500,
                            padding: "5px 10px",
                            borderRadius: 6,
                            border: "1px solid #fed7aa",
                            background: "#fffaf0",
                            color: "#9a3412",
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                          }}
                        >
                          <XCircle size={12} /> Reject
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => deleteReview(r)}
                        style={{
                          fontSize: 11,
                          padding: "5px 8px",
                          borderRadius: 6,
                          border: "1px solid #fecaca",
                          background: "#fff",
                          color: "#dc2626",
                          cursor: "pointer",
                        }}
                        title="Delete review"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
