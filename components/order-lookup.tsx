"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight, CheckCircle2, Handshake, PackageCheck, Sparkles, Star, Truck } from "lucide-react";
import { money } from "@/lib/money";
import { generateDefaultSku } from "@/lib/products";
import { DEFAULT_COURIER, isSelfDeliveryCarrier } from "@/lib/delivery";

type Result = {
  id: string;
  email: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  totalPaise: number;
  discountPaise: number;
  couponCode: string | null;
  createdAt: string;
  trackingCarrier: string | null;
  trackingNumber: string | null;
  trackingUrl: string | null;
  items: { product_id?: string | null; product_name: string; size: string; quantity: number }[];
  shipments: {
    status: string;
    trackingCarrier: string | null;
    trackingNumber: string | null;
    trackingUrl: string | null;
    storeName: string;
  }[];
};

export default function OrderLookup() {
  const [orderNumber, setOrderNumber] = useState("");
  const [email, setEmail] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Delivered instant star + optional comment state
  const [selectedItemName, setSelectedItemName] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const [reviewSaved, setReviewSaved] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setResult(null);
    setReviewSaved(false);
    setReviewError("");
    setComment("");
    setRating(5);
    setLoading(true);
    try {
      const response = await fetch("/api/orders/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber, email }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not find your order.");
      setResult(data.order);
      setSelectedItemName(data.order?.items?.[0]?.product_name || "Flovexa Perfume");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Order lookup failed.");
    } finally {
      setLoading(false);
    }
  }

  async function submitDeliveredReview(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!result) return;
    const itemObj =
      result.items.find((i) => i.product_name === selectedItemName) ||
      result.items[0];
    setSubmittingReview(true);
    setReviewError("");
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: result.id,
          customerEmail: result.email,
          productId: itemObj?.product_id ?? null,
          productName: itemObj?.product_name || "Flovexa Perfume",
          rating,
          title: "",
          comment: comment.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not submit review.");
      setReviewSaved(true);
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : "Could not submit rating.");
    } finally {
      setSubmittingReview(false);
    }
  }

  return (
    <div className="order-lookup">
      <form onSubmit={submit}>
        <label>
          Order number
          <input
            required
            value={orderNumber}
            onChange={(event) => setOrderNumber(event.target.value.toUpperCase())}
            placeholder="FLX-260926-12AB34CD56EF"
          />
        </label>
        <label>
          Checkout email
          <input
            required
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
          />
        </label>
        {error && (
          <p className="checkout-message" role="alert">
            {error}
          </p>
        )}
        <button className="primary-button" disabled={loading}>
          {loading ? "Looking up order…" : "Find my order"}
          <ArrowRight size={16} />
        </button>
      </form>

      {result && (
        <section className="order-lookup-result">
          <div className="order-result-head">
            <div>
              <span className="eyebrow">ORDER {result.orderNumber}</span>
              <h2>{result.status.replaceAll("_", " ")}</h2>
            </div>
            <PackageCheck size={25} />
          </div>

          {/* Instant Delivered Order Rating & Optional Review */}
          {result.status === "delivered" && (
            <div
              style={{
                margin: "16px 0",
                padding: "16px 18px",
                background: "#fdfbf7",
                border: "1px solid #ebd9bf",
                borderRadius: "8px",
              }}
            >
              {reviewSaved ? (
                <div style={{ display: "flex", alignItems: "center", gap: "10px", color: "#2d5a27", fontSize: "13px", fontWeight: 700 }}>
                  <CheckCircle2 size={18} />
                  <span>Thank you! Aapki {rating}★ verified rating homepage par live ho gayi hai.</span>
                </div>
              ) : (
                <form onSubmit={submitDeliveredReview} style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  <strong style={{ display: "flex", alignItems: "center", gap: "6px", color: "#8a6639", fontSize: "13px" }}>
                    <Sparkles size={15} color="#aa8050" /> Order Delivered! Rate Your Perfume
                  </strong>

                  {result.items.length > 1 && (
                    <select
                      value={selectedItemName}
                      onChange={(e) => setSelectedItemName(e.target.value)}
                      style={{ padding: "7px 10px", borderRadius: "6px", border: "1px solid #d5cab9", background: "#fff", fontSize: "12.5px" }}
                    >
                      {result.items.map((it, idx) => (
                        <option key={`${it.product_name}-${idx}`} value={it.product_name}>
                          {it.product_name}
                        </option>
                      ))}
                    </select>
                  )}

                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRating(star)}
                        aria-label={`${star} star rating`}
                        style={{ background: "transparent", border: "none", padding: "2px", cursor: "pointer" }}
                      >
                        <Star
                          size={24}
                          fill={star <= rating ? "#e5b23d" : "transparent"}
                          color={star <= rating ? "#e5b23d" : "#bfb29f"}
                        />
                      </button>
                    ))}
                    <span style={{ fontSize: "12px", fontWeight: 700, color: "#7d5b2d", marginLeft: "4px" }}>
                      {rating}/5 Stars
                    </span>
                  </div>

                  <textarea
                    rows={2}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Kuch likhna chahen toh yahan likhein (optional)..."
                    style={{ width: "100%", padding: "8px 10px", borderRadius: "6px", border: "1px solid #dcd1c2", fontSize: "12.5px", resize: "vertical" }}
                  />

                  {reviewError && <p style={{ color: "#a82b2b", fontSize: "12px", margin: 0 }}>{reviewError}</p>}

                  <button
                    type="submit"
                    disabled={submittingReview}
                    style={{
                      alignSelf: "flex-start",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px",
                      background: "#aa8050",
                      color: "#fff",
                      border: "none",
                      padding: "8px 16px",
                      borderRadius: "6px",
                      fontSize: "12px",
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    <Star size={13} fill="#fff" color="#fff" />
                    <span>{submittingReview ? "Saving Rating…" : "Submit Rating"}</span>
                  </button>
                </form>
              )}
            </div>
          )}

          <div className="order-result-items">
            {result.items.map((item, index) => (
              <div key={`${item.product_name}-${index}`}>
                <span>
                  {item.product_name} · {item.size} × {item.quantity} ·{" "}
                  <code style={{ fontSize: "10px", background: "#ded8cc", padding: "1px 5px", borderRadius: "3px" }}>
                    SKU: {generateDefaultSku(item.product_name, item.size, index)}
                  </code>
                </span>
              </div>
            ))}
          </div>

          {result.discountPaise > 0 && (
            <div className="order-result-total">
              <span>Discount{result.couponCode ? ` · ${result.couponCode}` : ""}</span>
              <b>−{money(result.discountPaise)}</b>
            </div>
          )}

          <div className="order-result-total">
            <span>Order total</span>
            <b>{money(result.totalPaise)}</b>
          </div>

          {result.shipments?.length
            ? result.shipments.map((shipment, index) => {
                const isSelf = isSelfDeliveryCarrier(shipment.trackingCarrier);
                return (
                  <div className="seller-tracking-row" key={`${result.orderNumber}-${index}`}>
                    <span>
                      {shipment.storeName} · {shipment.status.replaceAll("_", " ")}
                    </span>
                    {isSelf ? (
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "#7a5329", fontWeight: 600 }}>
                        <Handshake size={14} /> Hand Delivery (Self)
                      </span>
                    ) : (shipment.trackingUrl || shipment.trackingNumber) ? (
                      <a href={shipment.trackingUrl || "https://shreemahavircourier.com/"} target="_blank" rel="noreferrer">
                        {shipment.trackingCarrier || DEFAULT_COURIER}
                        {shipment.trackingNumber ? ` · ${shipment.trackingNumber}` : ""}
                        <ArrowRight size={14} />
                      </a>
                    ) : null}
                  </div>
                );
              })
            : isSelfDeliveryCarrier(result.trackingCarrier) ? (
                <div className="seller-tracking-row">
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "#7a5329", fontWeight: 600 }}>
                    <Handshake size={15} />
                    Hand Delivery (Self) · {result.status === "delivered" ? "Hand-Delivered directly" : "Out for Hand Delivery"}
                  </span>
                </div>
              ) : (result.trackingUrl || result.trackingNumber) && (
                <a className="tracking-link" href={result.trackingUrl || "https://shreemahavircourier.com/"} target="_blank" rel="noreferrer">
                  <Truck size={15} />
                  {result.trackingCarrier || DEFAULT_COURIER} · Consignment #{result.trackingNumber}
                  <ArrowRight size={15} />
                </a>
              )}

          <p className="order-result-date">
            Placed {new Date(result.createdAt).toLocaleDateString("en-IN", { dateStyle: "long" })}
          </p>
        </section>
      )}
    </div>
  );
}
