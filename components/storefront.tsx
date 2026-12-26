"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, ChevronDown, ChevronLeft, ChevronRight, Menu, Minus, Plus, Search, ShoppingBag, Sparkles, User, X } from "lucide-react";
import AtelierBrandLink from "@/components/atelier-brand-link";
import type { Product } from "@/lib/products";
import {
  doesProductMatchOfferScope,
  evaluateBannerOffers,
  formatBannerOfferSummary,
  isHeroBannerActiveNow,
  normalizeBannerOffer,
  type HeroBanner,
} from "@/lib/hero-banners";
import WishlistButton from "@/components/wishlist-button";
import type { StorefrontSettings } from "@/lib/storefront-content";
import type { ReviewsShowcaseConfig } from "@/lib/reviews-config";
import StoryExperienceCard from "@/components/story-experience-card";
import StorefrontReviews from "@/components/storefront-reviews";
import SiteFooter from "@/components/site-footer";
import {
  getRemainingBagTimeLabel,
  markBagSessionActivity,
  readValidBag,
  writeValidBag,
  type BagCartItem,
} from "@/lib/bag-persistence";

export type FeaturedStoreReview = {
  id?: string;
  author: string;
  city: string;
  product: string;
  productSlug?: string;
  title?: string;
  quote: string;
  rating: number;
  featured?: boolean;
  verifiedPurchase?: boolean;
  date?: string;
};

type CartItem = BagCartItem;
const money = (paise: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(paise / 100);

export function BottleArt({ product, hero = false }: { product: Product; hero?: boolean }) {
  return (
    <div className={`bottle-art${hero ? " bottle-art--hero" : ""}${product.imageUrl ? " bottle-art--has-image" : ""}`} style={{ "--juice": product.accent } as React.CSSProperties} aria-label={`${product.name} perfume bottle`}>
      {product.imageUrl ? (
        <Image className="product-real-image" src={product.imageUrl} alt={product.name} width={800} height={800} priority={hero} unoptimized />
      ) : (
        <>
      <span className="art-index" style={hero ? undefined : { left: "auto", right: 14, top: 14 }}>{hero ? "F · 01" : product.concentration}</span>
      <span className="bottle-glow" />
      <span className="bottle-shape"><span className="bottle-neck" /><span className="bottle-cap" /><span className="bottle-label"><b>FLOVEXA</b><small>{product.name}</small><i>{product.size}</i></span></span>
      <span className="art-floor" />
        </>
      )}
    </div>
  );
}

export default function Storefront({
  mode = "home",
  products,
  categories: storeCategories,
  settings,
  featuredReviews = [],
  reviewsConfig,
  heroBanners = [],
  initialNowMs = 0,
}: {
  mode?: "home" | "collection";
  products: Product[];
  categories: string[];
  settings: StorefrontSettings;
  featuredReviews?: FeaturedStoreReview[];
  reviewsConfig?: ReviewsShowcaseConfig;
  heroBanners?: HeroBanner[];
  initialNowMs?: number;
}) {
  const categories = useMemo(() => {
    const redundantOrBlocked = new Set([
      "fragrance",
      "fragrance oils",
      "fragrance oil",
      "oil",
      "oils",
      "attar",
      "oud & attar",
      "scents",
      "perfume",
      "perfumes",
    ]);
    const uniqueMap = new Map<string, string>();
    uniqueMap.set("all perfumes", "All perfumes");
    for (const raw of [...storeCategories, ...products.map((p) => p.category)]) {
      const clean = raw?.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (redundantOrBlocked.has(key) || uniqueMap.has(key)) continue;
      uniqueMap.set(key, clean);
    }
    return Array.from(uniqueMap.values());
  }, [storeCategories, products]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [category, setCategory] = useState<string>("All perfumes");
  const [query, setQuery] = useState("");
  const [cartOpen, setCartOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [cartLoaded, setCartLoaded] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [savedProductIds, setSavedProductIds] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<"newest" | "featured" | "price-asc" | "price-desc" | "name">("newest");
  const [sortOpen, setSortOpen] = useState(false);
  const [nowMs, setNowMs] = useState(initialNowMs);
  const [activeBannerIdx, setActiveBannerIdx] = useState(0);
  const bannerTouchStartX = useRef<number | null>(null);

  useEffect(() => {
    const initTimer = initialNowMs ? null : window.setTimeout(() => setNowMs(Date.now()), 0);
    const syncTimer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => {
      if (initTimer) window.clearTimeout(initTimer);
      window.clearInterval(syncTimer);
    };
  }, [initialNowMs]);

  const activeBanners = useMemo(
    () => heroBanners.filter((banner) => isHeroBannerActiveNow(banner, nowMs)),
    [heroBanners, nowMs]
  );
  const safeBannerIdx = activeBanners.length > 0 ? activeBannerIdx % activeBanners.length : 0;
  const currentBanner = activeBanners[safeBannerIdx];

  useEffect(() => {
    if (activeBanners.length <= 1 || !currentBanner) return;
    const durationMs = Math.max(2000, Math.min(120000, (currentBanner.durationSeconds || 5) * 1000));
    const timer = window.setTimeout(() => {
      setActiveBannerIdx((idx) => (idx + 1) % activeBanners.length);
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [activeBanners.length, currentBanner, safeBannerIdx]);
  const filteredProducts = useMemo(() => {
    const list = products.filter((product) => {
      const matchesCategory =
        category === "All perfumes" ||
        product.category?.trim().toLowerCase() === category.trim().toLowerCase();
      const words = `${product.name} ${product.category} ${product.concentration} ${product.notes.join(" ")}`.toLowerCase();
      return matchesCategory && words.includes(query.trim().toLowerCase());
    });

    return [...list].sort((a, b) => {
      if (sortBy === "price-asc") return a.pricePaise - b.pricePaise;
      if (sortBy === "price-desc") return b.pricePaise - a.pricePaise;
      if (sortBy === "name") return a.name.localeCompare(b.name);
      if (sortBy === "featured") {
        const featDiff = (b.featured ? 1 : 0) - (a.featured ? 1 : 0);
        if (featDiff !== 0) return featDiff;
      }
      const aTime = a.createdAt ? Date.parse(a.createdAt) : 0;
      const bTime = b.createdAt ? Date.parse(b.createdAt) : 0;
      if (Number.isFinite(bTime) && Number.isFinite(aTime) && bTime !== aTime) {
        return bTime - aTime;
      }
      return 0;
    });
  }, [products, category, query, sortBy]);
  const cartLines = useMemo(() => cart.map((item) => ({ ...item, product: products.find((product) => product.id === item.productId) })).filter((line): line is CartItem & { product: Product } => Boolean(line.product)), [cart, products]);
  const cartQuantity = cartLines.reduce((sum, line) => sum + line.quantity, 0);
  const cartTotal = cartLines.reduce((sum, line) => sum + line.product.pricePaise * line.quantity, 0);
  const bannerOfferEval = useMemo(
    () => evaluateBannerOffers(cart, products, activeBanners, nowMs),
    [cart, products, activeBanners, nowMs]
  );
  const cartFinalTotal = Math.max(0, cartTotal - bannerOfferEval.discountPaise);
  const [highlightedOfferBannerId, setHighlightedOfferBannerId] = useState<string | null>(null);

  useEffect(() => {
    const hydrateFromStorage = () => {
      setCart(readValidBag().items);
      setCartLoaded(true);
    };
    const timer = window.setTimeout(hydrateFromStorage, 0);
    window.addEventListener("storage", hydrateFromStorage);
    window.addEventListener("flovexa-cart-updated", hydrateFromStorage);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("storage", hydrateFromStorage);
      window.removeEventListener("flovexa-cart-updated", hydrateFromStorage);
    };
  }, []);
  useEffect(() => {
    let active = true;
    const hydrateWishlist = window.setTimeout(() => {
      try {
        const stored = localStorage.getItem("flovexa-wishlist");
        if (stored) {
          const list = JSON.parse(stored);
          if (active && Array.isArray(list)) setSavedProductIds(list);
        }
      } catch {}
    }, 0);

    fetch("/api/account/wishlist", { cache: "no-store" }).then(async (response) => {
      if (!response.ok) return;
      const result = await response.json();
      if (active && Array.isArray(result.productIds)) {
        setSavedProductIds((current) => Array.from(new Set([...current, ...result.productIds])));
      }
    }).catch(() => undefined);
    return () => {
      active = false;
      window.clearTimeout(hydrateWishlist);
    };
  }, []);
  useEffect(() => { if (cartLoaded) writeValidBag(cart); }, [cart, cartLoaded]);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 2300);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function updateQuantity(productId: string, amount: number) {
    if (amount > 0) markBagSessionActivity();
    const matchedProduct = products.find((p) => p.id === productId);
    const now = Date.now();
    setCart((current) => {
      const existing = current.find((item) => item.productId === productId);
      if (!existing) {
        return amount > 0
          ? [
              ...current,
              {
                productId,
                quantity: amount,
                size: matchedProduct?.size,
                name: matchedProduct?.name,
                pricePaise: matchedProduct?.pricePaise,
                imageUrl: matchedProduct?.imageUrl ?? null,
                addedAt: now,
              },
            ]
          : current;
      }
      return current
        .map((item) =>
          item.productId === productId
            ? {
                ...item,
                quantity: item.quantity + amount,
                name: item.name || matchedProduct?.name,
                pricePaise: item.pricePaise || matchedProduct?.pricePaise,
                imageUrl: item.imageUrl ?? matchedProduct?.imageUrl ?? null,
                addedAt: item.addedAt ?? now,
              }
            : item
        )
        .filter((item) => item.quantity > 0);
    });
  }
  function addProduct(product: Product) {
    updateQuantity(product.id, 1);
    setNotice(`${product.name} added to your bag (reserved 7 days)`);
  }

  function handleBannerClick(banner: HeroBanner, e: React.MouseEvent) {
    const offer = normalizeBannerOffer(banner.offer);
    if (offer.type === "none") return;

    const hasLinkedItems =
      offer.scope === "specific" && offer.productIds.length > 0;
    const hasSpecificGift =
      offer.type === "buy_x_get_y" && offer.freeMode === "specific_free_product" && Boolean(offer.freeProductId);

    if (offer.autoAddOnClick && (hasLinkedItems || (offer.scope === "specific" && hasSpecificGift))) {
      e.preventDefault();
      const targetCounts = new Map<string, number>();

      if (hasLinkedItems) {
        if (offer.type === "buy_x_get_y" && offer.productIds.length === 1 && offer.buyQty > 1) {
          targetCounts.set(offer.productIds[0], offer.buyQty);
        } else {
          for (const pid of offer.productIds) {
            targetCounts.set(pid, (targetCounts.get(pid) ?? 0) + 1);
          }
        }
      }

      if (hasSpecificGift && offer.freeProductId) {
        if (!targetCounts.has(offer.freeProductId)) {
          targetCounts.set(offer.freeProductId, offer.freeQty);
        }
      }

      const validIds = new Set(products.map((p) => p.id));
      markBagSessionActivity();
      const clickedAt = new Date().getTime();
      setCart((current) => {
        const next = [...current];
        for (const [pid, reqQty] of targetCounts.entries()) {
          if (!validIds.has(pid)) continue;
          const prod = products.find((p) => p.id === pid);
          const existingIdx = next.findIndex((item) => item.productId === pid);
          if (existingIdx >= 0) {
            next[existingIdx] = {
              ...next[existingIdx],
              quantity: Math.max(next[existingIdx].quantity, reqQty),
              addedAt: next[existingIdx].addedAt ?? clickedAt,
            };
          } else {
            next.push({
              productId: pid,
              quantity: reqQty,
              size: prod?.size,
              name: prod?.name,
              pricePaise: prod?.pricePaise,
              imageUrl: prod?.imageUrl ?? null,
              addedAt: clickedAt,
            });
          }
        }
        return next;
      });

      const summary = formatBannerOfferSummary(offer, products);
      setCartOpen(true);
      setNotice(`🎁 Offer Active: ${summary}`);
      return;
    }

    // Storewide / size-based offer: guide customer smoothly to the matching collection
    e.preventDefault();
    setHighlightedOfferBannerId(banner.id);
    const summary = formatBannerOfferSummary(offer, products);
    setNotice(`🎁 ${summary} — bag mein auto-apply hoga!`);
    document.getElementById("collection")?.scrollIntoView({ behavior: "smooth" });
  }

  // Dynamic Top Seller: top fragrance badge in the collection grid
  const sortedBySales = useMemo(() => {
    return [...products].sort((a, b) => (b.salesCount || 0) - (a.salesCount || 0));
  }, [products]);

  const topSellingProduct = sortedBySales[0];
  const heroSalesCount = topSellingProduct?.salesCount || 384;
  return (
    <main>
      <div className="announcement"><Sparkles size={13} strokeWidth={1.5} /><span>{settings.announcement}</span><ArrowRight size={13} strokeWidth={1.5} /></div>
      <header className="site-header site-header-atelier">
        <button className="mobile-menu icon-button" aria-label={mobileMenuOpen ? "Close menu" : "Open menu"} aria-expanded={mobileMenuOpen} onClick={() => setMobileMenuOpen((open) => !open)}>{mobileMenuOpen ? <X size={21} /> : <Menu size={21} />}</button>

        {/* Left Group: Official Flovexa Emblem + Serif Wordmark */}
        <div className="header-left-group">
          <AtelierBrandLink href="/" />
        </div>

        {/* Center Group: Floating Frosted Navigation Capsule */}
        <nav className="main-nav main-nav-capsule" aria-label="Main navigation">
          <Link href="/collection" className={mode === "collection" ? "is-current" : undefined} prefetch={true}>
            The Collection
          </Link>
          {mode === "collection" ? (
            <Link href="/#ritual">The Ritual</Link>
          ) : (
            <a href="#ritual">The Ritual</a>
          )}
          {mode === "collection" ? (
            <Link href="/#reviews">Reviews</Link>
          ) : (
            <a href="#reviews">Reviews</a>
          )}
          <Link href="/about">Our Story</Link>
          <Link href="/orders">Track Order</Link>
        </nav>

        {/* Right Group: Account + Signature Bag Pill */}
        <div className="header-right-group">
          <Link className="header-action-link account-link account-pill" href="/account" aria-label="Open your account">
            <User size={14} strokeWidth={1.9} />
            <span>My account</span>
          </Link>

          <button className="bag-button bag-button-atelier" onClick={() => setCartOpen(true)} aria-label={`Open bag, ${cartQuantity} items`}>
            <ShoppingBag size={15} strokeWidth={1.8} />
            <span>Bag</span>
            <b>{cartQuantity}</b>
          </button>
        </div>
      </header>

      {/* Mobile & Tablet Quick Navigation Strip (<= 960px) */}
      <nav className="mobile-quick-nav" aria-label="Mobile quick navigation">
        <Link href="/collection" className={mode === "collection" ? "is-current" : undefined} prefetch={true}>
          All Perfumes
        </Link>
        {mode === "collection" ? (
          <Link href="/#ritual">The Ritual</Link>
        ) : (
          <a href="#ritual">The Ritual</a>
        )}
        {mode === "collection" ? (
          <Link href="/#reviews">Reviews</Link>
        ) : (
          <a href="#reviews">Reviews</a>
        )}
        <Link href="/about">Our Story</Link>
        <Link href="/orders">Track Order</Link>
      </nav>

      {mobileMenuOpen && (
        <>
          <div
            className="mobile-nav-scrim"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <nav className="mobile-nav mobile-nav-atelier" aria-label="Mobile navigation">
            <div className="mobile-nav-drawer-head">
              <AtelierBrandLink href="/" />
              <button
                type="button"
                className="mobile-nav-close-btn"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
              >
                <X size={18} />
              </button>
            </div>
            <div className="mobile-nav-drawer-links">
              <Link href="/collection" onClick={() => setMobileMenuOpen(false)}>All Perfumes ({products.length})</Link>
              {mode === "collection" ? (
                <Link href="/#ritual" onClick={() => setMobileMenuOpen(false)}>The Ritual &amp; Play Lounge</Link>
              ) : (
                <a href="#ritual" onClick={() => setMobileMenuOpen(false)}>The Ritual &amp; Play Lounge</a>
              )}
              {mode === "collection" ? (
                <Link href="/#reviews" onClick={() => setMobileMenuOpen(false)}>Customer Reviews</Link>
              ) : (
                <a href="#reviews" onClick={() => setMobileMenuOpen(false)}>Customer Reviews</a>
              )}
              <Link href="/about" onClick={() => setMobileMenuOpen(false)}>Our Story</Link>
              <Link href="/orders" onClick={() => setMobileMenuOpen(false)}>Track Order</Link>
              <Link href="/account" onClick={() => setMobileMenuOpen(false)}>My Account</Link>
            </div>
          </nav>
        </>
      )}

      {mode === "home" ? (
      <section
        className="hero-banner-section"
        id="top"
        aria-label="Featured Flovexa Banners"
        onTouchStart={(e) => {
          bannerTouchStartX.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          const startX = bannerTouchStartX.current;
          const endX = e.changedTouches[0]?.clientX;
          bannerTouchStartX.current = null;
          if (startX === null || endX === undefined) return;
          const diff = startX - endX;
          if (Math.abs(diff) < 40 || activeBanners.length <= 1) return;
          setActiveBannerIdx((idx) =>
            diff > 0
              ? (idx + 1) % activeBanners.length
              : (idx - 1 + activeBanners.length) % activeBanners.length
          );
        }}
      >
        <div className="hero-banner-viewport">
          {activeBanners.length > 0 ? (
            <>
              {activeBanners.map((banner, idx) => {
                const isCurrent = idx === safeBannerIdx;
                const hasOverlayCopy = Boolean(banner.title || banner.subtitle || banner.badge || banner.ctaLabel);
                const href = banner.linkUrl?.trim() || "#collection";
                const isExternal = href.startsWith("http://") || href.startsWith("https://");

                const slideInner = (
                  <>
                    <Image
                      src={banner.imageUrl}
                      alt={banner.title || `Flovexa banner ${idx + 1}`}
                      fill
                      priority={idx === 0}
                      unoptimized
                      className="hero-banner-img"
                    />
                    {hasOverlayCopy && <div className="hero-banner-scrim" />}
                    {hasOverlayCopy && (
                      <div className="hero-banner-overlay">
                        {banner.badge && <span className="hero-banner-badge">{banner.badge}</span>}
                        {banner.title && <h1>{banner.title}</h1>}
                        {banner.subtitle && <p>{banner.subtitle}</p>}
                        {banner.ctaLabel && (
                          <span className="hero-banner-cta">
                            {banner.ctaLabel} <ArrowRight size={15} />
                          </span>
                        )}
                      </div>
                    )}
                  </>
                );

                return (
                  <div
                    key={banner.id}
                    className={`hero-banner-slide${isCurrent ? " is-active" : ""}`}
                    aria-hidden={!isCurrent}
                  >
                    {isExternal ? (
                      <a
                        href={href}
                        className="hero-banner-link"
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => handleBannerClick(banner, e)}
                      >
                        {slideInner}
                      </a>
                    ) : href.startsWith("#") ? (
                      <a
                        href={href}
                        className="hero-banner-link"
                        onClick={(e) => handleBannerClick(banner, e)}
                      >
                        {slideInner}
                      </a>
                    ) : (
                      <Link
                        href={href}
                        className="hero-banner-link"
                        prefetch={true}
                        onClick={(e) => handleBannerClick(banner, e)}
                      >
                        {slideInner}
                      </Link>
                    )}
                  </div>
                );
              })}

              {activeBanners.length > 1 && (
                <>
                  <button
                    type="button"
                    className="hero-banner-arrow prev"
                    aria-label="Previous banner"
                    onClick={() =>
                      setActiveBannerIdx((idx) => (idx - 1 + activeBanners.length) % activeBanners.length)
                    }
                  >
                    <ChevronLeft size={20} />
                  </button>
                  <button
                    type="button"
                    className="hero-banner-arrow next"
                    aria-label="Next banner"
                    onClick={() => setActiveBannerIdx((idx) => (idx + 1) % activeBanners.length)}
                  >
                    <ChevronRight size={20} />
                  </button>

                  <div className="hero-banner-dots" role="tablist" aria-label="Banner slides">
                    {activeBanners.map((banner, idx) => {
                      const isCurrent = idx === safeBannerIdx;
                      return (
                        <button
                          key={banner.id}
                          type="button"
                          role="tab"
                          aria-selected={isCurrent}
                          aria-label={`Show banner ${idx + 1}${banner.title ? `: ${banner.title}` : ""}`}
                          className={`hero-banner-dot${isCurrent ? " is-active" : ""}`}
                          onClick={() => setActiveBannerIdx(idx)}
                        >
                          {isCurrent && (
                            <span
                              key={`${banner.id}-${safeBannerIdx}`}
                              className="hero-banner-dot-fill"
                              style={{ animationDuration: `${Math.max(2, banner.durationSeconds || 5)}s` }}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </>
          ) : (
            <div className="hero-banner-slide is-active">
              <a href="#collection" className="hero-banner-link">
                <div className="hero-banner-fallback-bg" />
                {settings.hero_image_url && (
                  <Image
                    src={settings.hero_image_url}
                    alt="Flovexa Luxury Parfumerie"
                    fill
                    priority
                    unoptimized
                    className="hero-banner-img"
                  />
                )}
                <div className="hero-banner-scrim" />
                <div className="hero-banner-overlay">
                  <span className="hero-banner-badge">FLOVEXA® LUXURY PARFUMERIE</span>
                  <h1>{settings.title || "Signature Perfumes"} {settings.title_emphasis || ""}</h1>
                  <p>Pure European extracts &amp; luxury Eau de Parfums — crafted to linger from morning light to midnight.</p>
                  <span className="hero-banner-cta">
                    Explore Collection <ArrowRight size={15} />
                  </span>
                </div>
              </a>
            </div>
          )}
        </div>
      </section>
      ) : (
        <section className="collection-page-hero" id="top">
          <div className="collection-page-hero-top">
            <Link href="/" className="collection-back-home">
              <ArrowLeft size={14} />
              <span>Back to Home</span>
            </Link>
            <span className="collection-count-pill">
              Showing {filteredProducts.length} of {products.length} Perfumes
            </span>
          </div>
          <div className="collection-page-hero-copy">
            <span className="eyebrow">COMPLETE FRAGRANCE ARCHIVE</span>
            <h1>
              All Signature <em>Perfumes.</em>
            </h1>
            <p>
              Browse our full artisanal collection — filter by mood, search your favorite notes, or discover every pure Eau de Parfum bottle.
            </p>
          </div>
        </section>
      )}

      <section
        className={mode === "collection" ? "collection-section collection-section--archive" : "collection-section"}
        id="collection"
      >
        {mode === "home" && (
          <div className="section-heading">
            <div>
              <span className="eyebrow">THE FLOVEXA COLLECTION</span>
              <h2>Find your <em>signature perfume.</em></h2>
            </div>
            <div className="home-collection-header-right">
              <p>Thoughtfully composed luxury Eau de Parfums &amp; Extrait sprays, crafted to linger in every memory.</p>
              {products.length > 0 && (
                <Link href="/collection" className="home-collection-top-link" prefetch={true}>
                  <span>View All {products.length} Perfumes</span>
                  <ArrowRight size={14} />
                </Link>
              )}
            </div>
          </div>
        )}
        {activeBanners.some((b) => normalizeBannerOffer(b.offer).type !== "none") && (
          <div
            style={{
              marginTop: "14px",
              padding: "10px 14px",
              borderRadius: "10px",
              background: "#edf7ed",
              border: "1px solid #c3e2c3",
              color: "#1e5b27",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "10px",
              flexWrap: "wrap",
              fontSize: "12.5px",
              fontWeight: 700,
            }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              <Sparkles size={14} />
              <span>
                Active Offer:{" "}
                {activeBanners
                  .filter((b) => normalizeBannerOffer(b.offer).type !== "none")
                  .sort((a, b) => (a.id === highlightedOfferBannerId ? -1 : b.id === highlightedOfferBannerId ? 1 : 0))
                  .map((b) => formatBannerOfferSummary(b.offer, products))
                  .join("  •  ")}
              </span>
            </span>
            <small style={{ fontWeight: 600, opacity: 0.85 }}>Bag &amp; Checkout mein khud apply hoga</small>
          </div>
        )}
        {mode === "collection" && (
        <div className="collection-tools">
          <div className="category-tabs" role="tablist" aria-label="Filter fragrances">
            {categories.map((item) => (
              <button
                key={item}
                role="tab"
                aria-selected={category === item}
                className={category === item ? "selected" : ""}
                onClick={() => setCategory(item)}
              >
                {item}
              </button>
            ))}
          </div>

          <div className="collection-search-wrap">
            <Search size={15} strokeWidth={1.8} className="collection-search-icon" />
            <input
              type="text"
              aria-label="Filter collection"
              placeholder="Search by perfume name or note..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button
                type="button"
                className="collection-search-clear"
                onClick={() => setQuery("")}
                aria-label="Clear search"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div className="sort-dropdown-wrap">
            <button
              className={`sort-button${sortOpen ? " is-active" : ""}`}
              onClick={() => setSortOpen((v) => !v)}
              aria-haspopup="listbox"
              aria-expanded={sortOpen}
              type="button"
            >
              <span>
                {sortBy === "newest" && "Newest first"}
                {sortBy === "featured" && "Curated edit"}
                {sortBy === "price-asc" && "Price: Low to High"}
                {sortBy === "price-desc" && "Price: High to Low"}
                {sortBy === "name" && "Alphabetical: A - Z"}
              </span>
              <ChevronDown size={14} className={`sort-chevron${sortOpen ? " is-rotated" : ""}`} />
            </button>

            {sortOpen && (
              <>
                <div className="sort-backdrop" onClick={() => setSortOpen(false)} />
                <div className="sort-menu" role="listbox">
                  <button
                    type="button"
                    className={`sort-option${sortBy === "newest" ? " is-selected" : ""}`}
                    onClick={() => { setSortBy("newest"); setSortOpen(false); }}
                  >
                    <span>Newest First (Latest Added)</span>
                    {sortBy === "newest" && <Check size={13} />}
                  </button>
                  <button
                    type="button"
                    className={`sort-option${sortBy === "featured" ? " is-selected" : ""}`}
                    onClick={() => { setSortBy("featured"); setSortOpen(false); }}
                  >
                    <span>Curated edit (Featured)</span>
                    {sortBy === "featured" && <Check size={13} />}
                  </button>
                  <button
                    type="button"
                    className={`sort-option${sortBy === "price-asc" ? " is-selected" : ""}`}
                    onClick={() => { setSortBy("price-asc"); setSortOpen(false); }}
                  >
                    <span>Price: Low to High</span>
                    {sortBy === "price-asc" && <Check size={13} />}
                  </button>
                  <button
                    type="button"
                    className={`sort-option${sortBy === "price-desc" ? " is-selected" : ""}`}
                    onClick={() => { setSortBy("price-desc"); setSortOpen(false); }}
                  >
                    <span>Price: High to Low</span>
                    {sortBy === "price-desc" && <Check size={13} />}
                  </button>
                  <button
                    type="button"
                    className={`sort-option${sortBy === "name" ? " is-selected" : ""}`}
                    onClick={() => { setSortBy("name"); setSortOpen(false); }}
                  >
                    <span>Alphabetical: A - Z</span>
                    {sortBy === "name" && <Check size={13} />}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
        )}
        {(() => {
          const visibleProducts =
            mode === "collection" ? filteredProducts : products.slice(0, 4);
          return (
            <>
              <div className="product-grid">
                {visibleProducts.map((product, index) => {
                  const isTopSeller = product.id === topSellingProduct?.id;
                  const hasMultiSizes = Boolean(product.variants && product.variants.length > 1);
                  const minPrice = hasMultiSizes
                    ? Math.min(...product.variants!.map((v) => v.pricePaise))
                    : product.pricePaise;
                  const activeProductOffer = activeBanners
                    .map((b) => normalizeBannerOffer(b.offer))
                    .find((off) => off.type !== "none" && doesProductMatchOfferScope(product, off));
                  const displayName =
                    product.name.replace(/(?:[\s–—\-|,-]+)?\s*\d+\s*(?:ml|g|oz)\b/gi, "").trim() ||
                    product.name;
                  const discountPct =
                    !hasMultiSizes && product.compareAtPaise && product.compareAtPaise > product.pricePaise
                      ? Math.round(((product.compareAtPaise - product.pricePaise) / product.compareAtPaise) * 100)
                      : 0;

                  return (
                    <article className="product-card" key={product.id}>
                      <Link
                        href={`/products/${product.slug}`}
                        className="product-art-link"
                        aria-label={`View ${product.name}`}
                        prefetch={true}
                      >
                        <BottleArt product={product} />
                        {isTopSeller && (
                          <span className="product-top-seller-pill">
                            ★ #1 Top Seller · {(product.salesCount || heroSalesCount).toLocaleString("en-IN")} sold
                          </span>
                        )}
                        {activeProductOffer && (
                          <span className="product-offer-corner-badge">
                            {activeProductOffer.type === "percent_off"
                              ? `${activeProductOffer.discountValue}% OFF`
                              : activeProductOffer.type === "flat_off"
                              ? `₹${activeProductOffer.discountValue} OFF`
                              : `Buy ${activeProductOffer.buyQty} Get ${activeProductOffer.freeQty}`}
                          </span>
                        )}
                        <span className="product-number">{String(index + 1).padStart(2, "0")}</span>
                        <span className="quick-view">
                          DISCOVER <ArrowRight size={13} />
                        </span>
                      </Link>

                      <div className="product-info">
                        <div className="product-overline">
                          <span className="product-meta-cat">
                            {product.category} · {hasMultiSizes ? `${product.variants!.length} Sizes` : product.size}
                          </span>
                          {product.salesCount ? (
                            <span className="product-meta-sold">🔥 {product.salesCount}+ sold</span>
                          ) : null}
                        </div>

                        <Link href={`/products/${product.slug}`} className="product-name" prefetch={true}>
                          {displayName}
                        </Link>

                        <div className="product-buy">
                          <div className="product-prices">
                            {hasMultiSizes ? (
                              <div className="product-price-inline">
                                <span className="product-price-from">From</span>
                                <strong>{money(minPrice)}</strong>
                              </div>
                            ) : (
                              <div className="product-price-inline">
                                <strong>{money(product.pricePaise)}</strong>
                                {product.compareAtPaise && product.compareAtPaise > product.pricePaise && (
                                  <del>{money(product.compareAtPaise)}</del>
                                )}
                                {discountPct > 0 && <span className="product-save-chip">-{discountPct}%</span>}
                              </div>
                            )}
                          </div>

                          <div className="product-buy-actions">
                            <WishlistButton
                              key={`${product.id}-${savedProductIds.includes(product.id)}`}
                              productId={product.id}
                              initialSaved={savedProductIds.includes(product.id)}
                              onSavedChange={(saved) =>
                                setSavedProductIds((current) =>
                                  saved ? [...new Set([...current, product.id])] : current.filter((id) => id !== product.id)
                                )
                              }
                            />
                            <button
                              type="button"
                              className="product-add-pill"
                              onClick={() => addProduct(product)}
                              aria-label={`Add ${product.name} to bag`}
                            >
                              <Plus size={14} strokeWidth={2.3} />
                              <span>Add</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
          {visibleProducts.length === 0 && <div className="no-results"><h3>{products.length ? "No perfumes found" : "Our first collection is being prepared."}</h3><p>{products.length ? "Try a different note or browse the full collection." : "The Flovexa storefront is ready. Our perfumes will appear here once the catalogue is connected."}</p>{products.length > 0 && <button onClick={() => { setQuery(""); setCategory("All perfumes"); }}>Clear filters</button>}</div>}
              </div>
              {mode === "home" && products.length > 0 && (
                <div className="collection-expand-wrap">
                  <Link
                    href="/collection"
                    className="collection-view-toggle collection-explore-cta"
                    prefetch={true}
                  >
                    <span>Explore All {products.length} Perfumes</span>
                    <ArrowRight size={14} />
                  </Link>
                </div>
              )}
            </>
          );
        })()}
      </section>

      {mode === "home" && (
        <>
          <section className="vault-studio-section" id="ritual">
            <StoryExperienceCard
              products={products}
              onAddToBag={(product) => {
                addProduct(product);
                setCartOpen(true);
              }}
            />
          </section>

          <section className="home-reviews-section" id="reviews">
            <StorefrontReviews reviews={featuredReviews} products={products} config={reviewsConfig} />
          </section>
        </>
      )}

      <SiteFooter />

      <div className={`drawer-scrim${cartOpen ? " is-visible" : ""}`} onClick={() => setCartOpen(false)} />
      <aside className={`cart-drawer${cartOpen ? " is-open" : ""}`} aria-label="Shopping bag" aria-hidden={!cartOpen}>
        <div className="drawer-heading"><div><span className="eyebrow">YOUR SELECTION</span><h2>Your bag <small>({cartQuantity})</small></h2></div><button className="icon-button" onClick={() => setCartOpen(false)} aria-label="Close bag"><X size={21} /></button></div>
        {cartLines.length ? <><div className="drawer-items">{cartLines.map(({ product, quantity }) => <div className="drawer-item" key={product.id}><div className="drawer-thumb"><BottleArt product={product} /></div><div className="drawer-item-copy"><span>{product.category}</span><h3>{product.name}</h3><small>{product.size} · {product.concentration}</small><div className="quantity-control"><button onClick={() => updateQuantity(product.id, -1)} aria-label={`Remove one ${product.name}`}><Minus size={13} /></button><span>{quantity}</span><button onClick={() => updateQuantity(product.id, 1)} aria-label={`Add one ${product.name}`}><Plus size={13} /></button></div></div><strong>{money(product.pricePaise * quantity)}</strong></div>)}{bannerOfferEval.autoBonusFreeItems.map((gift) => {
          const giftProduct = products.find((p) => p.id === gift.productId);
          if (!giftProduct) return null;
          return (
            <div className="drawer-item" key={`gift-${gift.bannerId}-${gift.productId}`} style={{ background: "#f2faf2", borderRadius: "10px", paddingInline: "10px" }}>
              <div className="drawer-thumb"><BottleArt product={giftProduct} /></div>
              <div className="drawer-item-copy">
                <span style={{ color: "#1e5b27", fontWeight: 700 }}>🎁 FREE OFFER GIFT</span>
                <h3>{giftProduct.name}</h3>
                <small>{giftProduct.size} · Qty {gift.quantity} ({gift.label})</small>
              </div>
              <strong style={{ color: "#1e5b27" }}>FREE</strong>
            </div>
          );
        })}</div><div className="drawer-summary">{nowMs > 0 && (
          <div className="bag-expiry-strip">
            <span>⏱ 7-Day Bag Reserve: {getRemainingBagTimeLabel(cart, nowMs)} (auto-clears after 7 days)</span>
          </div>
        )}{bannerOfferEval.nudges.length > 0 && (
          <div style={{ marginBottom: "10px", padding: "8px 10px", borderRadius: "8px", background: "#fff8eb", border: "1px solid #ecd5a7", color: "#734e1d", fontSize: "11.5px", fontWeight: 600 }}>
            {bannerOfferEval.nudges[0]}
          </div>
        )}<div><span>Subtotal</span><strong>{money(cartTotal)}</strong></div>{bannerOfferEval.discountPaise > 0 && (
          <div style={{ color: "#1e5b27", fontWeight: 700, marginTop: "6px" }}>
            <span>🎁 Offer Applied ({bannerOfferEval.appliedOffers.map((o) => o.label).join(", ")})</span>
            <strong>−{money(bannerOfferEval.discountPaise)}</strong>
          </div>
        )}{bannerOfferEval.discountPaise > 0 && (
          <div style={{ marginTop: "8px", paddingTop: "8px", borderTop: "1px solid rgba(29,26,22,0.1)", fontSize: "14px" }}>
            <span>Payable Total</span>
            <strong>{money(cartFinalTotal)}</strong>
          </div>
        )}<small>Shipping and taxes are calculated at checkout.</small><Link className="primary-button checkout-link" href={`/checkout?items=${encodeURIComponent(JSON.stringify(cart))}`} prefetch={true}>Continue to checkout <ArrowRight size={16} /></Link><button className="continue-shopping" onClick={() => setCartOpen(false)}>Continue exploring</button></div></> : <div className="empty-bag"><span className="empty-bag-icon"><ShoppingBag size={24} /></span><h3>Your bag is waiting</h3><p>Find a fragrance that feels like you.</p><button className="primary-button" onClick={() => setCartOpen(false)}>Explore the collection <ArrowRight size={16} /></button></div>}
      </aside>
      {notice && <div className="toast" role="status"><Check size={16} />{notice}</div>}
    </main>
  );
}
