export type BannerOfferType = "none" | "percent_off" | "flat_off" | "buy_x_get_y";
export type BannerOfferScope = "all" | "specific" | "size";
export type BannerFreeMode = "cheapest_qualifying" | "specific_free_product";

export type BannerOffer = {
  type: BannerOfferType;
  scope: BannerOfferScope;
  productIds: string[];
  sizeFilter: string;
  discountValue: number; // % (1-95) for percent_off, ₹ rupees for flat_off
  buyQty: number; // e.g. 3
  freeQty: number; // e.g. 1
  freeMode: BannerFreeMode;
  freeProductId: string;
  autoAddOnClick: boolean;
};

export const DEFAULT_BANNER_OFFER: BannerOffer = {
  type: "none",
  scope: "all",
  productIds: [],
  sizeFilter: "50 ml",
  discountValue: 10,
  buyQty: 3,
  freeQty: 1,
  freeMode: "cheapest_qualifying",
  freeProductId: "",
  autoAddOnClick: true,
};

export type HeroBanner = {
  id: string;
  imageUrl: string;
  title: string;
  subtitle: string;
  badge: string;
  ctaLabel: string;
  linkUrl: string;
  durationSeconds: number;
  startsAt: string | null;
  endsAt: string | null;
  active: boolean;
  sortOrder: number;
  offer?: BannerOffer;
  createdAt: string;
  updatedAt: string;
};

export function normalizeBannerOffer(raw?: Partial<BannerOffer> | null): BannerOffer {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_BANNER_OFFER };
  const type: BannerOfferType =
    raw.type === "percent_off" || raw.type === "flat_off" || raw.type === "buy_x_get_y"
      ? raw.type
      : "none";
  const scope: BannerOfferScope =
    raw.scope === "specific" || raw.scope === "size" ? raw.scope : "all";
  const freeMode: BannerFreeMode =
    raw.freeMode === "specific_free_product" ? "specific_free_product" : "cheapest_qualifying";
  return {
    type,
    scope,
    productIds: Array.isArray(raw.productIds)
      ? raw.productIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
      : [],
    sizeFilter: typeof raw.sizeFilter === "string" && raw.sizeFilter.trim() ? raw.sizeFilter.trim() : "50 ml",
    discountValue: Math.max(0, Number(raw.discountValue) || 0),
    buyQty: Math.max(1, Math.min(20, Math.round(Number(raw.buyQty) || 3))),
    freeQty: Math.max(1, Math.min(10, Math.round(Number(raw.freeQty) || 1))),
    freeMode,
    freeProductId: typeof raw.freeProductId === "string" ? raw.freeProductId.trim() : "",
    autoAddOnClick: raw.autoAddOnClick !== false,
  };
}

export function isHeroBannerActiveNow(banner: HeroBanner, nowMs: number = Date.now()): boolean {
  if (!banner.active || !banner.imageUrl?.trim()) return false;
  if (banner.startsAt) {
    const startMs = Date.parse(banner.startsAt);
    if (!Number.isNaN(startMs) && nowMs < startMs) return false;
  }
  if (banner.endsAt) {
    const endMs = Date.parse(banner.endsAt);
    if (!Number.isNaN(endMs) && nowMs > endMs) return false;
  }
  return true;
}

export function getHeroBannerScheduleState(
  banner: HeroBanner,
  nowMs: number = Date.now()
): "live" | "scheduled" | "expired" | "paused" {
  if (!banner.active) return "paused";
  if (banner.startsAt) {
    const startMs = Date.parse(banner.startsAt);
    if (!Number.isNaN(startMs) && nowMs < startMs) return "scheduled";
  }
  if (banner.endsAt) {
    const endMs = Date.parse(banner.endsAt);
    if (!Number.isNaN(endMs) && nowMs > endMs) return "expired";
  }
  return "live";
}

export type OfferProductLike = {
  id: string;
  name: string;
  size: string;
  pricePaise: number;
};

export type OfferCartLine = {
  productId: string;
  quantity: number;
  pricePaise?: number;
  size?: string;
};

export function normalizeSizeToken(size?: string | null): string {
  return (size || "").toLowerCase().replace(/\s+/g, "").trim();
}

export function doesProductMatchOfferScope(product: OfferProductLike, offer: BannerOffer): boolean {
  if (offer.scope === "all") return true;
  if (offer.scope === "size") {
    const target = normalizeSizeToken(offer.sizeFilter);
    return target.length > 0 && normalizeSizeToken(product.size) === target;
  }
  if (offer.scope === "specific") {
    return offer.productIds.includes(product.id);
  }
  return false;
}

export function formatBannerOfferSummary(
  rawOffer?: Partial<BannerOffer> | null,
  products: OfferProductLike[] = []
): string {
  const offer = normalizeBannerOffer(rawOffer);
  if (offer.type === "none") return "";

  const scopeText =
    offer.scope === "all"
      ? "All Perfumes"
      : offer.scope === "size"
      ? `All ${offer.sizeFilter} Perfumes`
      : `${offer.productIds.length} Selected Perfume${offer.productIds.length === 1 ? "" : "s"}`;

  if (offer.type === "percent_off") {
    return `${offer.discountValue}% OFF (${scopeText})`;
  }
  if (offer.type === "flat_off") {
    return `₹${offer.discountValue} OFF (${scopeText})`;
  }

  const freeProduct = offer.freeProductId
    ? products.find((p) => p.id === offer.freeProductId)
    : undefined;
  const freeTarget =
    offer.freeMode === "specific_free_product" && freeProduct
      ? `${freeProduct.name} FREE`
      : `${offer.freeQty} FREE`;
  return `Buy ${offer.buyQty} (${scopeText}) · Get ${freeTarget}`;
}

export type AppliedBannerOfferDetail = {
  bannerId: string;
  label: string;
  discountPaise: number;
};

export type BannerOfferEvaluation = {
  discountPaise: number;
  appliedOffers: AppliedBannerOfferDetail[];
  /** Auto-unlocked free units if freeMode === "specific_free_product" and customer qualified without adding gift manually */
  autoBonusFreeItems: Array<{ productId: string; quantity: number; bannerId: string; label: string }>;
  /** Helpful nudges e.g. "Add 1 more 50 ml perfume to get 1 FREE!" */
  nudges: string[];
};

export function evaluateBannerOffers(
  cartItems: OfferCartLine[],
  products: OfferProductLike[],
  banners: HeroBanner[],
  nowMs: number = Date.now()
): BannerOfferEvaluation {
  const activeBanners = banners.filter((b) => isHeroBannerActiveNow(b, nowMs));
  const productMap = new Map(products.map((p) => [p.id, p]));

  type Unit = { productId: string; size: string; unitPricePaise: number; remainingPaise: number; bogoConsumed: boolean };
  const units: Unit[] = [];

  for (const line of cartItems) {
    const product = productMap.get(line.productId);
    if (!product || line.quantity <= 0) continue;
    const pricePaise = Math.max(0, line.pricePaise ?? product.pricePaise);
    const size = line.size ?? product.size;
    for (let i = 0; i < line.quantity; i++) {
      units.push({
        productId: product.id,
        size,
        unitPricePaise: pricePaise,
        remainingPaise: pricePaise,
        bogoConsumed: false,
      });
    }
  }

  if (units.length === 0 || activeBanners.length === 0) {
    return { discountPaise: 0, appliedOffers: [], autoBonusFreeItems: [], nudges: [] };
  }

  const appliedOffers: AppliedBannerOfferDetail[] = [];
  const autoBonusFreeItems: BannerOfferEvaluation["autoBonusFreeItems"] = [];
  const nudges: string[] = [];
  let totalDiscountPaise = 0;

  // Phase 1: Buy X Get Y Free offers (each unit can participate in at most one BOGO bundle)
  for (const banner of activeBanners) {
    const offer = normalizeBannerOffer(banner.offer);
    if (offer.type !== "buy_x_get_y") continue;
    const label = formatBannerOfferSummary(offer, products);

    if (offer.freeMode === "specific_free_product" && offer.freeProductId) {
      const freeProd = productMap.get(offer.freeProductId);
      if (!freeProd) continue;

      const matchingPaidPool = units.filter((u) => {
        if (u.bogoConsumed) return false;
        const p = productMap.get(u.productId);
        if (!p) return false;
        return doesProductMatchOfferScope({ ...p, size: u.size }, offer);
      });

      const freeInCartPool = units.filter(
        (u) => !u.bogoConsumed && u.productId === offer.freeProductId
      );

      // If seller picked the free product inside the qualifying pool or it matches scope:
      // Each bundle needs `buyQty` paid items + `freeQty` free items.
      // First check if the free product is already in cart in addition to `buyQty` other qualifying items:
      const nonFreeMatching = matchingPaidPool.filter((u) => u.productId !== offer.freeProductId);
      const freeMatchesScope = doesProductMatchOfferScope(freeProd, offer);

      let earnedFreeQty = 0;
      let offerDiscount = 0;

      if (!freeMatchesScope || nonFreeMatching.length >= offer.buyQty) {
        const setsFromNonFree = Math.floor(nonFreeMatching.length / offer.buyQty);
        if (setsFromNonFree > 0) {
          for (let i = 0; i < setsFromNonFree * offer.buyQty; i++) {
            nonFreeMatching[i].bogoConsumed = true;
          }
          earnedFreeQty = setsFromNonFree * offer.freeQty;
        } else if (matchingPaidPool.length > 0 && matchingPaidPool.length < offer.buyQty) {
          const need = offer.buyQty - matchingPaidPool.length;
          nudges.push(`🎁 ${label}: ${need} aur perfume bag mein daalein aur ${freeProd.name} FREE paayein!`);
        }
      } else {
        // Free product is itself part of the same scope (e.g. "All 50ml" and free gift is also 50ml)
        const groupSize = offer.buyQty + offer.freeQty;
        if (matchingPaidPool.length >= groupSize && freeInCartPool.length > 0) {
          const sets = Math.min(
            Math.floor(matchingPaidPool.length / groupSize),
            Math.floor(freeInCartPool.length / offer.freeQty)
          );
          earnedFreeQty = sets * offer.freeQty;
          // Consume `buyQty * sets` non-gift (or remaining) units + `earnedFreeQty` gift units
          const toConsumeFree = freeInCartPool.slice(0, earnedFreeQty);
          toConsumeFree.forEach((u) => {
            u.bogoConsumed = true;
          });
          const remainingEligible = matchingPaidPool.filter((u) => !u.bogoConsumed);
          remainingEligible.slice(0, sets * offer.buyQty).forEach((u) => {
            u.bogoConsumed = true;
          });
        } else {
          // If customer added `buyQty` items (even including freeProd or not), grant bonus if >= buyQty non-free or nudge
          const sets = Math.floor(matchingPaidPool.length / offer.buyQty);
          if (sets > 0 && freeInCartPool.length === 0) {
            earnedFreeQty = sets * offer.freeQty;
            matchingPaidPool.slice(0, sets * offer.buyQty).forEach((u) => {
              u.bogoConsumed = true;
            });
          } else if (matchingPaidPool.length > 0 && matchingPaidPool.length < offer.buyQty) {
            const need = offer.buyQty - matchingPaidPool.length;
            nudges.push(`🎁 ${label}: ${need} aur perfume bag mein daalein aur ${freeProd.name} FREE paayein!`);
          }
        }
      }

      if (earnedFreeQty > 0) {
        const discountableUnits = units
          .filter((u) => u.productId === offer.freeProductId && u.remainingPaise > 0)
          .slice(0, earnedFreeQty);

        for (const u of discountableUnits) {
          offerDiscount += u.remainingPaise;
          u.remainingPaise = 0;
          u.bogoConsumed = true;
        }

        const missingBonusQty = earnedFreeQty - discountableUnits.length;
        if (missingBonusQty > 0) {
          autoBonusFreeItems.push({
            productId: freeProd.id,
            quantity: missingBonusQty,
            bannerId: banner.id,
            label,
          });
          // Free item added dynamically has net ₹0 cost (its price in subtotal minus full price in discountPaise)
        }

        if (offerDiscount > 0 || missingBonusQty > 0) {
          totalDiscountPaise += offerDiscount;
          appliedOffers.push({ bannerId: banner.id, label, discountPaise: offerDiscount });
        }
      }
    } else {
      // freeMode === "cheapest_qualifying"
      const matchingUnits = units
        .filter((u) => {
          if (u.bogoConsumed) return false;
          const p = productMap.get(u.productId);
          if (!p) return false;
          return doesProductMatchOfferScope({ ...p, size: u.size }, offer);
        })
        .sort((a, b) => a.remainingPaise - b.remainingPaise);

      const groupSize = offer.buyQty + offer.freeQty;
      const sets = Math.floor(matchingUnits.length / groupSize);
      if (sets > 0) {
        const freeCount = sets * offer.freeQty;
        let offerDiscount = 0;
        for (let i = 0; i < freeCount; i++) {
          const freeUnit = matchingUnits[i];
          offerDiscount += freeUnit.remainingPaise;
          freeUnit.remainingPaise = 0;
          freeUnit.bogoConsumed = true;
        }
        // Mark the paid units of the bundle consumed so another BOGO doesn't double-use them
        for (let i = freeCount; i < sets * groupSize; i++) {
          matchingUnits[i].bogoConsumed = true;
        }
        if (offerDiscount > 0) {
          totalDiscountPaise += offerDiscount;
          appliedOffers.push({ bannerId: banner.id, label, discountPaise: offerDiscount });
        }
      } else if (matchingUnits.length > 0) {
        const needed = groupSize - matchingUnits.length;
        nudges.push(
          `🎁 ${label}: ${needed} aur ${offer.scope === "size" ? offer.sizeFilter : ""} perfume bag mein daalein aur ${offer.freeQty} FREE paayein!`
        );
      }
    }
  }

  // Phase 2: Percentage & Flat ₹ OFF offers (evaluated on remaining unit prices)
  for (const banner of activeBanners) {
    const offer = normalizeBannerOffer(banner.offer);
    if (offer.type !== "percent_off" && offer.type !== "flat_off") continue;
    if (offer.discountValue <= 0) continue;

    const label = formatBannerOfferSummary(offer, products);
    const matchingUnits = units.filter((u) => {
      if (u.remainingPaise <= 0) return false;
      const p = productMap.get(u.productId);
      if (!p) return false;
      return doesProductMatchOfferScope({ ...p, size: u.size }, offer);
    });

    if (matchingUnits.length === 0) continue;

    let offerDiscount = 0;
    if (offer.type === "percent_off") {
      const pct = Math.min(95, Math.max(1, offer.discountValue));
      for (const u of matchingUnits) {
        const disc = Math.round((u.remainingPaise * pct) / 100);
        const applied = Math.min(u.remainingPaise, disc);
        u.remainingPaise -= applied;
        offerDiscount += applied;
      }
    } else {
      // flat_off: rupee amount across qualifying total
      const flatPaise = Math.round(offer.discountValue * 100);
      const eligibleSubtotal = matchingUnits.reduce((sum, u) => sum + u.remainingPaise, 0);
      let remainingFlat = Math.min(flatPaise, eligibleSubtotal);
      offerDiscount = remainingFlat;
      for (const u of matchingUnits) {
        if (remainingFlat <= 0) break;
        const take = Math.min(u.remainingPaise, remainingFlat);
        u.remainingPaise -= take;
        remainingFlat -= take;
      }
    }

    if (offerDiscount > 0) {
      totalDiscountPaise += offerDiscount;
      appliedOffers.push({ bannerId: banner.id, label, discountPaise: offerDiscount });
    }
  }

  return {
    discountPaise: totalDiscountPaise,
    appliedOffers,
    autoBonusFreeItems,
    nudges: Array.from(new Set(nudges)),
  };
}
