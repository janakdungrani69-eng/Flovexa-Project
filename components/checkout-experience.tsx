"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Check, Crown, Sparkles, X } from "lucide-react";
import CheckoutForm from "@/components/checkout-form";
import type { Product } from "@/lib/products";
import type { OrderPricing } from "@/lib/pricing";

type CartLine = { productId: string; quantity: number };
type SummaryLine = { product: Product; quantity: number };
type CouponQuote = OrderPricing & {
  code: string;
  discountPaise: number;
  isPlayReward?: boolean;
};
type CustomerPrefill = { name: string; email: string; phone: string; line1: string; line2: string; city: string; state: string; pincode: string };
const money = (paise: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(paise / 100);

export default function CheckoutExperience({
  items,
  lines,
  subtotalPaise,
  regularSubtotalPaise,
  bannerDiscountPaise = 0,
  bannerOfferLabels = [],
  pricing,
  enabled,
  initialCustomer,
  initialCouponCode = "",
}: {
  items: CartLine[];
  lines: SummaryLine[];
  subtotalPaise: number;
  regularSubtotalPaise?: number;
  bannerDiscountPaise?: number;
  bannerOfferLabels?: string[];
  pricing: OrderPricing | null;
  enabled: boolean;
  initialCustomer?: CustomerPrefill;
  initialCouponCode?: string;
}) {
  const [couponCode, setCouponCode] = useState(initialCouponCode);
  const [coupon, setCoupon] = useState<CouponQuote | null>(null);
  const [couponError, setCouponError] = useState("");
  const [checkingCoupon, setCheckingCoupon] = useState(false);
  const [savedPlayRewardCode, setSavedPlayRewardCode] = useState<string>("");

  async function submitCouponCode(rawCode: string) {
    const cleanCode = rawCode.trim().toUpperCase();
    if (!cleanCode) return;
    setCouponError("");
    setCoupon(null);
    setCheckingCoupon(true);
    try {
      const response = await fetch("/api/checkout/coupon", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: cleanCode, items }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not apply this coupon.");
      setCoupon({
        code: result.code,
        isPlayReward: Boolean(result.isPlayReward),
        subtotalPaise: result.subtotalPaise,
        discountPaise: result.discountPaise,
        shippingPaise: result.shippingPaise,
        taxPaise: result.taxPaise,
        totalPaise: result.totalPaise,
        taxIncluded: result.taxIncluded,
      });
    } catch (error) {
      setCouponError(error instanceof Error ? error.message : "Could not apply this coupon.");
    } finally {
      setCheckingCoupon(false);
    }
  }

  useEffect(() => {
    const t = window.setTimeout(() => {
      try {
        const stored = (localStorage.getItem("flovexa-play-reward-code") || "").trim().toUpperCase();
        if (stored && stored.startsWith("PLAY50-")) {
          setSavedPlayRewardCode(stored);
        }
        if (initialCouponCode && initialCouponCode.trim()) {
          void submitCouponCode(initialCouponCode);
        }
      } catch {}
    }, 0);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function applyCoupon(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submitCouponCode(couponCode);
  }

  const isPlayRewardActive = Boolean(coupon?.isPlayReward);
  const effectiveBannerDiscount = isPlayRewardActive ? 0 : bannerDiscountPaise;
  const shownSubtotalPaise = isPlayRewardActive
    ? coupon?.subtotalPaise ?? regularSubtotalPaise ?? subtotalPaise
    : subtotalPaise;
  const visibleLines = isPlayRewardActive
    ? lines.filter((l) => l.product.id !== "free-10ml-gift" && l.product.pricePaise > 0)
    : lines;

  const safePricing: OrderPricing = pricing || {
    subtotalPaise: shownSubtotalPaise,
    shippingPaise: 0,
    taxPaise: Math.round((shownSubtotalPaise * 1800) / 11800),
    totalPaise: shownSubtotalPaise,
    taxIncluded: true,
  };
  const shownPricing = coupon ?? safePricing;
  const totalItemCount = visibleLines.reduce((s, l) => s + l.quantity, 0);

  return <div className="checkout-layout">
    <section className="checkout-main"><span className="eyebrow">ALMOST YOURS</span><h1>Delivery details</h1><p className="checkout-lede">Tell us where to send your fragrance.</p>
      <CheckoutForm items={items} enabled={enabled} initialCustomer={initialCustomer} couponCode={coupon?.code} />
    </section>
    <aside className="order-summary"><span className="eyebrow">YOUR SELECTION</span><h2>Order summary</h2>
      {totalItemCount > 1 && (
        <div className="checkout-combo-banner">
          <div className="checkout-combo-badge">
            <Sparkles size={13} />
            <span>Multi-Perfume Combo Active ({totalItemCount} Items)</span>
          </div>
          <p>
            All fragrances will be consolidated in 1 signature Flovexa luxury box with <strong>1 single parcel label</strong> for your delivery address.
          </p>
        </div>
      )}
      {visibleLines.length ? (
        <div className="summary-lines">
          {visibleLines.map(({ product, quantity }, idx) => (
            <div className="summary-product" key={`${product.id}-${idx}`}>
              <div className="summary-product-visual" style={{ "--juice": product.accent } as React.CSSProperties}>
                <span>{product.id === "free-10ml-gift" ? "🎁" : "F"}</span>
              </div>
              <div>
                <b>{product.name}</b>
                <small>
                  {product.size} · Qty {quantity}
                  {product.pricePaise === 0 && (
                    <span style={{ marginLeft: 6, color: "#257a3e", fontWeight: 700, fontSize: "10px" }}>
                      · COMPLIMENTARY
                    </span>
                  )}
                </small>
              </div>
              {product.pricePaise === 0 ? (
                <strong style={{ color: "#257a3e", fontWeight: 800 }}>FREE</strong>
              ) : (
                <strong>{money(product.pricePaise * quantity)}</strong>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="summary-empty">Your bag is empty. <Link href="/#collection">Explore fragrances</Link></div>
      )}

      {savedPlayRewardCode && !isPlayRewardActive && (
        <div
          style={{
            marginBottom: "14px",
            padding: "11px 12px",
            borderRadius: "12px",
            background: "linear-gradient(135deg, #251c14, #17110c)",
            border: "1px solid rgba(224, 189, 133, 0.55)",
            color: "#f7e5c6",
            display: "flex",
            flexDirection: "column",
            gap: "6px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
            <span style={{ fontSize: "11px", fontWeight: 800, letterSpacing: "0.06em", color: "#f0cf95", display: "inline-flex", alignItems: "center", gap: "5px" }}>
              <Crown size={13} /> 7-DAY PLAY REWARD UNLOCKED
            </span>
            <code style={{ fontSize: "11px", background: "rgba(255,255,255,0.1)", padding: "2px 6px", borderRadius: "6px" }}>
              {savedPlayRewardCode}
            </code>
          </div>
          <p style={{ margin: 0, fontSize: "11.5px", lineHeight: 1.4, color: "rgba(247, 229, 198, 0.85)" }}>
            Get <strong>50% OFF regular perfume price</strong> (removes any banner/combo offers).
          </p>
          <button
            type="button"
            disabled={!enabled || checkingCoupon}
            onClick={() => {
              setCouponCode(savedPlayRewardCode);
              void submitCouponCode(savedPlayRewardCode);
            }}
            style={{
              alignSelf: "flex-start",
              padding: "6px 12px",
              borderRadius: "999px",
              border: 0,
              background: "#f0cf95",
              color: "#1c150f",
              fontSize: "11px",
              fontWeight: 800,
              cursor: "pointer",
            }}
          >
            {checkingCoupon ? "Applying…" : "Apply 50% OFF Now"}
          </button>
        </div>
      )}

      <form className="coupon-entry" onSubmit={applyCoupon}>
        <label htmlFor="checkout-coupon">Discount code</label>
        <div><input id="checkout-coupon" value={couponCode} disabled={!enabled || checkingCoupon} onChange={(event) => { setCouponCode(event.target.value.toUpperCase()); setCoupon(null); setCouponError(""); }} placeholder="Enter code" maxLength={32} /><button type="submit" disabled={!enabled || checkingCoupon || !couponCode.trim()}>{checkingCoupon ? "Checking…" : "Apply"}</button></div>
        {coupon && (
          <p className="coupon-applied" role="status">
            <Check size={14}/> {coupon.code} applied {coupon.isPlayReward ? "(50% OFF · Other Offers Removed)" : ""}
            <button type="button" onClick={() => { setCoupon(null); setCouponCode(""); }} aria-label="Remove coupon"><X size={14}/></button>
          </p>
        )}
        {couponError && <p className="coupon-error" role="alert">{couponError}</p>}
      </form>
      <div className="summary-costs">
        <div>
          <span>{isPlayRewardActive ? "Regular Perfume Price (No Offers)" : "Subtotal"}</span>
          <strong>{money(shownSubtotalPaise)}</strong>
        </div>
        {effectiveBannerDiscount > 0 && (
          <div className="summary-discount">
            <span>🎁 Banner Offer{bannerOfferLabels.length ? ` · ${bannerOfferLabels.join(", ")}` : ""}</span>
            <strong>−{money(effectiveBannerDiscount)}</strong>
          </div>
        )}
        {isPlayRewardActive && bannerDiscountPaise > 0 && (
          <div style={{ fontSize: "11.5px", color: "#8a6d46" }}>
            <span>Other Banner Offers</span>
            <strong>Removed (50% Rule)</strong>
          </div>
        )}
        {coupon && (
          <div className="summary-discount">
            <span>{coupon.isPlayReward ? `👑 50% Play Reward · ${coupon.code}` : `Discount · ${coupon.code}`}</span>
            <strong>−{money(coupon.discountPaise)}</strong>
          </div>
        )}
        {shownPricing ? <><div><span>Shipping</span><strong>{shownPricing.shippingPaise ? money(shownPricing.shippingPaise) : "Complimentary"}</strong></div>{shownPricing.taxPaise > 0 && <div><span>{shownPricing.taxIncluded ? "Included taxes" : "Taxes"}</span><strong>{money(shownPricing.taxPaise)}</strong></div>}<div className="summary-total"><span>Total</span><strong>{money(shownPricing.totalPaise)}</strong></div></> : <p className="summary-note">Shipping and tax settings are being configured. The payment button stays disabled until the total can be confirmed.</p>}
      </div>
    </aside>
  </div>;
}