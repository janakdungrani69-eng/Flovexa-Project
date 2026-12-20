import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { evaluateBannerOffers } from "@/lib/hero-banners";
import { getHeroBanners } from "@/lib/hero-banners-server";
import { findPlayRewardByCode } from "@/lib/play-lounge-server";
import { calculateOrderPricing, getPricingConfig } from "@/lib/pricing";

export const runtime = "nodejs";

const quoteSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,32}$/),
  items: z.array(z.object({ id: z.string().min(1).max(64), quantity: z.number().int().min(1).max(20) }).strict()).min(1).max(20),
}).strict();

export async function POST(request: Request) {
  const parsed = quoteSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid coupon code and refresh your bag." }, { status: 400 });
  const pricing = getPricingConfig();
  if (!pricing) return NextResponse.json({ error: "Checkout pricing is not configured yet." }, { status: 503 });

  try {
    const quantities = new Map<string, number>();
    for (const item of parsed.data.items) {
      if (item.id === "free-10ml-gift") continue;
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(item.id)) {
        return NextResponse.json({ error: "Refresh your bag and try again." }, { status: 400 });
      }
      const quantity = (quantities.get(item.id) ?? 0) + item.quantity;
      if (quantity > 20) return NextResponse.json({ error: "A fragrance quantity cannot exceed 20." }, { status: 400 });
      quantities.set(item.id, quantity);
    }

    if (quantities.size === 0) {
      return NextResponse.json({ error: "Add a fragrance to your bag to apply a coupon." }, { status: 400 });
    }

    const supabase = createAdminSupabase();
    const isPlayRewardCode = parsed.data.code.startsWith("PLAY50-");

    const [playReward, couponResult, productsResult, heroBanners] = await Promise.all([
      isPlayRewardCode ? findPlayRewardByCode(parsed.data.code) : Promise.resolve(null),
      isPlayRewardCode
        ? Promise.resolve({ data: null, error: null })
        : supabase.from("discount_coupons").select("id, code, discount_type, discount_value, minimum_order_paise, maximum_discount_paise, starts_at, expires_at, usage_limit, usage_count, active").eq("code", parsed.data.code).maybeSingle(),
      supabase.from("products").select("id, name, size, price_paise, stock").eq("active", true),
      getHeroBanners(),
    ]);
    if (couponResult.error || productsResult.error) throw couponResult.error ?? productsResult.error;

    const allProducts = productsResult.data ?? [];
    const requestedProducts = allProducts.filter((product) => quantities.has(product.id));
    if (requestedProducts.length !== quantities.size) {
      return NextResponse.json({ error: "One or more fragrances in your bag are unavailable." }, { status: 409 });
    }

    const prices = new Map(allProducts.map((product) => [product.id, product.price_paise]));
    const regularBaseSubtotal = [...quantities].reduce((sum, [id, quantity]) => sum + (prices.get(id) ?? 0) * quantity, 0);

    // 7-Day Play Challenge 50% OFF Reward: NO other offers stack; calculated purely on regular non-offer price!
    if (isPlayRewardCode) {
      if (!playReward) {
        return NextResponse.json({ error: "This 7-Day Play Reward coupon was not found." }, { status: 400 });
      }
      if (playReward.redeemedAt) {
        return NextResponse.json({ error: "This 7-Day Play Reward coupon has already been redeemed." }, { status: 400 });
      }

      const discountPaise = Math.min(Math.max(0, regularBaseSubtotal - 100), Math.round(regularBaseSubtotal * 0.5));
      if (discountPaise <= 0) {
        return NextResponse.json({ error: "This reward cannot be applied to the current bag." }, { status: 400 });
      }

      const finalSubtotal = regularBaseSubtotal - discountPaise;
      const basePricing = calculateOrderPricing(finalSubtotal, pricing);
      return NextResponse.json({
        code: playReward.code,
        isPlayReward: true,
        subtotalPaise: regularBaseSubtotal,
        discountPaise,
        shippingPaise: basePricing.shippingPaise,
        taxPaise: basePricing.taxPaise,
        taxIncluded: basePricing.taxIncluded,
        totalPaise: basePricing.totalPaise,
      }, { headers: { "Cache-Control": "no-store" } });
    }

    const coupon = couponResult.data;
    if (!coupon || !coupon.active || Date.parse(coupon.starts_at) > Date.now() || (coupon.expires_at && Date.parse(coupon.expires_at) <= Date.now()) || (coupon.usage_limit !== null && coupon.usage_count >= coupon.usage_limit)) {
      return NextResponse.json({ error: "This coupon is invalid, expired, or no longer available." }, { status: 400 });
    }

    const offerProducts = allProducts.map((p) => ({
      id: p.id,
      name: p.name,
      size: p.size || "50 ml",
      pricePaise: p.price_paise,
    }));
    const cartLines = [...quantities].map(([id, quantity]) => ({ productId: id, quantity }));
    const bannerEval = evaluateBannerOffers(cartLines, offerProducts, heroBanners);
    const productMap = new Map(allProducts.map((p) => [p.id, p]));
    const bonusGiftPaise = bannerEval.autoBonusFreeItems.reduce((sum, gift) => {
      const p = productMap.get(gift.productId);
      return sum + (p ? p.price_paise * gift.quantity : 0);
    }, 0);

    const baseSubtotal = regularBaseSubtotal + bonusGiftPaise;
    const bannerDiscountPaise = baseSubtotal > 100 ? Math.min(baseSubtotal - 100, bannerEval.discountPaise + bonusGiftPaise) : 0;
    const subtotalPaise = Math.max(0, baseSubtotal - bannerDiscountPaise);
    if (!Number.isSafeInteger(subtotalPaise) || subtotalPaise <= 0) return NextResponse.json({ error: "Your bag total could not be confirmed." }, { status: 400 });
    if (subtotalPaise < coupon.minimum_order_paise) return NextResponse.json({ error: `Add items worth ${Math.ceil((coupon.minimum_order_paise - subtotalPaise) / 100)} more to use this coupon.` }, { status: 400 });

    let discountPaise = coupon.discount_type === "percentage"
      ? Math.round(subtotalPaise * coupon.discount_value / 100)
      : coupon.discount_value;
    if (coupon.maximum_discount_paise !== null) discountPaise = Math.min(discountPaise, coupon.maximum_discount_paise);
    discountPaise = Math.min(discountPaise, Math.max(0, subtotalPaise - 100));
    const basePricing = calculateOrderPricing(subtotalPaise, pricing);
    const discountedPricing = calculateOrderPricing(subtotalPaise - discountPaise, {
      ...pricing,
      shippingFlatPaise: 0,
      freeShippingThresholdPaise: null,
    });
    const totalPaise = subtotalPaise - discountPaise + basePricing.shippingPaise + (discountedPricing.taxIncluded ? 0 : discountedPricing.taxPaise);
    if (discountPaise <= 0 || totalPaise <= 0) return NextResponse.json({ error: "This coupon cannot be applied to the current order." }, { status: 400 });

    return NextResponse.json({
      code: coupon.code,
      isPlayReward: false,
      subtotalPaise,
      discountPaise,
      shippingPaise: basePricing.shippingPaise,
      taxPaise: discountedPricing.taxPaise,
      taxIncluded: discountedPricing.taxIncluded,
      totalPaise,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Coupon validation failed", error instanceof Error ? error.message : "Unknown error");
    return NextResponse.json({ error: "Could not validate this coupon right now." }, { status: 503 });
  }
}