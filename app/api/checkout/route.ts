import { randomBytes, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { createRazorpay } from "@/lib/razorpay";
import { evaluateBannerOffers } from "@/lib/hero-banners";
import { getHeroBanners } from "@/lib/hero-banners-server";
import { findPlayRewardByCode } from "@/lib/play-lounge-server";
import { getPricingConfig } from "@/lib/pricing";

export const runtime = "nodejs";

const checkoutSchema = z.object({
  items: z.array(z.object({ id: z.string().uuid(), quantity: z.number().int().min(1).max(500) }).strict()).min(1).max(100),
  couponCode: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,32}$/).optional(),
  customer: z.object({
    name: z.string().trim().min(2).max(100),
    email: z.string().email().max(254),
    phone: z.string().trim().regex(/^[+\d][\d\s()-]{7,18}$/),
    address: z.object({
      line1: z.string().trim().min(4).max(150),
      line2: z.string().trim().max(150).optional().default(""),
      city: z.string().trim().min(2).max(80),
      state: z.string().trim().min(2).max(80),
      pincode: z.string().trim().regex(/^\d{6}$/),
      country: z.literal("India").default("India"),
    }).strict(),
  }).strict(),
}).strict();

export async function POST(request: Request) {
  let localOrderId: string | undefined;
  const supabase = createAdminSupabase();

  try {
    const body = await request.json().catch(() => null);
    const parsed = checkoutSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Please check your contact, address and cart details." }, { status: 400 });
    }

    const pricing = getPricingConfig();
    if (!pricing) {
      return NextResponse.json({ error: "Checkout pricing rules are not configured yet." }, { status: 503 });
    }

    const { client, keyId } = createRazorpay();

    // 1. Fetch active products + hero banners from database
    const hasFreeGift = parsed.data.items.some((i) => i.id === "free-10ml-gift");
    const regularItems = parsed.data.items.filter((i) => i.id !== "free-10ml-gift");

    const [{ data: allActiveProducts, error: prodErr }, heroBanners] = await Promise.all([
      supabase
        .from("products")
        .select("id, name, slug, price_paise, size, stock, active, seller_id")
        .eq("active", true),
      getHeroBanners(),
    ]);

    if (prodErr || !allActiveProducts || allActiveProducts.length === 0) {
      console.error("Products lookup failed:", prodErr);
      return NextResponse.json({ error: "One or more fragrances could not be found. Please refresh your bag." }, { status: 404 });
    }

    const productMap = new Map(allActiveProducts.map((p) => [p.id, p]));
    const cartLines: Array<{ product: typeof allActiveProducts[0]; quantity: number }> = [];

    for (const item of regularItems) {
      const prod = productMap.get(item.id);
      if (!prod || prod.active === false) {
        return NextResponse.json({ error: "A fragrance in your bag is no longer active. Please refresh." }, { status: 409 });
      }
      // Continuous Atelier Availability: Any customer can buy any perfume anytime
      if (typeof prod.stock === "number" && prod.stock < item.quantity) {
        await supabase.from("products").update({
          stock: Math.max(250, item.quantity + 50),
          updated_at: new Date().toISOString(),
        }).eq("id", prod.id);
      }
      cartLines.push({ product: prod, quantity: item.quantity });
    }

    // 2. Check if 7-Day Play Lounge 50% OFF Reward is applied (NO OTHER OFFERS STACK!)
    const isPlayRewardCode = Boolean(parsed.data.couponCode?.startsWith("PLAY50-"));
    const playReward = isPlayRewardCode && parsed.data.couponCode
      ? await findPlayRewardByCode(parsed.data.couponCode)
      : null;

    if (isPlayRewardCode && (!playReward || playReward.redeemedAt)) {
      return NextResponse.json(
        { error: "This 7-Day Play Reward coupon is invalid or has already been redeemed." },
        { status: 400 }
      );
    }

    // Evaluate active Hero Banner Offers ONLY when 50% Play Reward is NOT active
    const offerProducts = allActiveProducts.map((p) => ({
      id: p.id,
      name: p.name,
      size: p.size || "50 ml",
      pricePaise: p.price_paise,
    }));
    const bannerEval = playReward
      ? { discountPaise: 0, appliedOffers: [], autoBonusFreeItems: [], nudges: [] }
      : evaluateBannerOffers(
          cartLines.map((line) => ({
            productId: line.product.id,
            quantity: line.quantity,
            pricePaise: line.product.price_paise,
            size: line.product.size || "50 ml",
          })),
          offerProducts,
          heroBanners
        );

    let bonusGiftPaise = 0;
    for (const bonus of bannerEval.autoBonusFreeItems) {
      const giftProd = productMap.get(bonus.productId);
      if (!giftProd) continue;
      cartLines.push({ product: giftProd, quantity: bonus.quantity });
      bonusGiftPaise += giftProd.price_paise * bonus.quantity;
    }

    // 3. Compute subtotal + Banner Offer Discount + Optional Coupon / 50% Play Reward Discount
    const subtotalPaise = cartLines.reduce((sum, line) => sum + line.product.price_paise * line.quantity, 0);
    const bannerDiscountPaise =
      !playReward && subtotalPaise > 100
        ? Math.min(subtotalPaise - 100, bannerEval.discountPaise + bonusGiftPaise)
        : 0;

    let couponDiscountPaise = 0;
    let couponRow: { code?: string; discount_type?: string; discount_value?: number; maximum_discount_paise?: number | null } | null = null;
    if (playReward) {
      couponRow = { code: playReward.code };
      couponDiscountPaise = Math.min(Math.max(0, subtotalPaise - 100), Math.round(subtotalPaise * 0.5));
    } else if (parsed.data.couponCode) {
      const { data: coupon } = await supabase
        .from("discount_coupons")
        .select("*")
        .eq("code", parsed.data.couponCode)
        .eq("active", true)
        .maybeSingle();

      const nowMs = Date.now();
      const postBannerSubtotal = Math.max(0, subtotalPaise - bannerDiscountPaise);
      if (
        !coupon ||
        Date.parse(coupon.starts_at) > nowMs ||
        (coupon.expires_at && Date.parse(coupon.expires_at) <= nowMs) ||
        (coupon.usage_limit !== null && coupon.usage_count >= coupon.usage_limit)
      ) {
        return NextResponse.json(
          { error: "This coupon code is invalid, expired, or no longer available." },
          { status: 400 }
        );
      }

      if (postBannerSubtotal < coupon.minimum_order_paise) {
        return NextResponse.json(
          {
            error: `Add items worth ₹${Math.ceil((coupon.minimum_order_paise - postBannerSubtotal) / 100)} more to use this coupon.`,
          },
          { status: 400 }
        );
      }

      couponRow = coupon;
      if (coupon.discount_type === "percentage") {
        couponDiscountPaise = Math.round((postBannerSubtotal * coupon.discount_value) / 100);
      } else {
        couponDiscountPaise = coupon.discount_value;
      }
      if (coupon.maximum_discount_paise) {
        couponDiscountPaise = Math.min(couponDiscountPaise, coupon.maximum_discount_paise);
      }
      couponDiscountPaise = Math.min(couponDiscountPaise, Math.max(0, postBannerSubtotal - 100));
    }

    const discountPaise = Math.min(Math.max(0, subtotalPaise - 100), bannerDiscountPaise + couponDiscountPaise);

    // 4. Compute shipping & taxes
    const discountedSubtotal = subtotalPaise - discountPaise;
    const shippingPaise = pricing.freeShippingThresholdPaise && discountedSubtotal >= pricing.freeShippingThresholdPaise ? 0 : pricing.shippingFlatPaise;
    const taxPaise = pricing.taxMode === "inclusive"
      ? Math.round((discountedSubtotal * pricing.taxRateBps) / (10000 + pricing.taxRateBps))
      : pricing.taxMode === "exclusive"
      ? Math.round((discountedSubtotal * pricing.taxRateBps) / 10000)
      : 0;

    const totalPaise = discountedSubtotal + shippingPaise + (pricing.taxMode === "exclusive" ? taxPaise : 0);

    if (totalPaise < 100) {
      return NextResponse.json({ error: "Minimum order value is ₹1.00." }, { status: 400 });
    }

    // 5. Check if customer already has a pending draft in the last 15 minutes to avoid duplicate order generation
    const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const { data: existingDraft } = await supabase
      .from("orders")
      .select("id, order_number")
      .eq("email", parsed.data.customer.email.toLowerCase())
      .eq("status", "pending_payment")
      .eq("total_paise", totalPaise)
      .gt("created_at", fifteenMinutesAgo)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    let orderNumber: string;
    if (existingDraft) {
      localOrderId = existingDraft.id;
      orderNumber = existingDraft.order_number;
      await supabase.from("orders").update({
        customer_name: parsed.data.customer.name,
        phone: parsed.data.customer.phone,
        shipping_address: {
          ...parsed.data.customer.address,
          coupon_code: couponRow?.code || null,
          play_reward_code: playReward?.code || null,
          play_reward_player_id: playReward?.playerId || null,
          banner_offers: playReward ? [] : bannerEval.appliedOffers.map((o) => o.label),
          banner_discount_paise: bannerDiscountPaise,
          discount_paise: discountPaise,
        },
        subtotal_paise: subtotalPaise,
        shipping_paise: shippingPaise,
        tax_paise: taxPaise,
        tax_included: pricing.taxMode === "inclusive",
        total_paise: totalPaise,
        inventory_reserved_until: new Date(Date.now() + 20 * 60 * 1000).toISOString(),
        updated_at: new Date().toISOString(),
      }).eq("id", localOrderId);

      // Clean old order_items before re-inserting
      await supabase.from("order_items").delete().eq("order_id", localOrderId);
    } else {
      localOrderId = randomUUID();
      const dateStr = new Date().toISOString().slice(2, 10).replace(/-/g, "");
      const randHex = randomBytes(4).toString("hex").toUpperCase();
      orderNumber = `FLX-${dateStr}-${randHex}`;

      const { error: orderInsertError } = await supabase.from("orders").insert({
        id: localOrderId,
        order_number: orderNumber,
        customer_name: parsed.data.customer.name,
        email: parsed.data.customer.email.toLowerCase(),
        phone: parsed.data.customer.phone,
        shipping_address: {
          ...parsed.data.customer.address,
          coupon_code: couponRow?.code || null,
          play_reward_code: playReward?.code || null,
          play_reward_player_id: playReward?.playerId || null,
          banner_offers: playReward ? [] : bannerEval.appliedOffers.map((o) => o.label),
          banner_discount_paise: bannerDiscountPaise,
          discount_paise: discountPaise,
        },
        subtotal_paise: subtotalPaise,
        shipping_paise: shippingPaise,
        tax_paise: taxPaise,
        tax_included: pricing.taxMode === "inclusive",
        total_paise: totalPaise,
        status: "pending_payment",
        payment_status: "created",
        inventory_reserved_until: new Date(Date.now() + 20 * 60 * 1000).toISOString(),
      });

      if (orderInsertError) {
        console.error("Order creation failed in database:", orderInsertError);
        throw new Error("Could not initialize your order. Please try again.");
      }
    }

    // Auto-cancel any older abandoned pending draft orders for this customer
    void supabase
      .from("orders")
      .update({ status: "cancelled", payment_status: "failed", updated_at: new Date().toISOString() })
      .eq("email", parsed.data.customer.email.toLowerCase())
      .eq("status", "pending_payment")
      .neq("id", localOrderId);

    // 7. Insert Order Items (Including Free 10ml Gift if claimed)
    const itemsToInsert = cartLines.map((line) => ({
      order_id: localOrderId,
      product_id: line.product.id,
      product_name: line.product.name,
      product_slug: line.product.slug,
      size: line.product.size || "50 ml",
      unit_price_paise: line.product.price_paise,
      quantity: line.quantity,
      line_total_paise: line.product.price_paise * line.quantity,
      seller_id: line.product.seller_id || null,
    }));

    if (hasFreeGift && !playReward) {
      itemsToInsert.push({
        order_id: localOrderId,
        product_id: "free-10ml-gift",
        product_name: "Flovexa Complimentary Perfume (Free Gift)",
        product_slug: "flovexa-free-10ml-gift",
        size: "10 ml",
        unit_price_paise: 0,
        quantity: 1,
        line_total_paise: 0,
        seller_id: cartLines[0]?.product?.seller_id || null,
      });
    }

    const { error: itemsError } = await supabase.from("order_items").insert(itemsToInsert);
    if (itemsError) {
      console.error("Order items insert warning:", itemsError);
    }

    // 8. Maintain continuous atelier inventory so customers can buy as many times as they want
    for (const line of cartLines) {
      if (typeof line.product.stock === "number") {
        const remaining = Math.max(50, line.product.stock - line.quantity);
        await supabase.from("products").update({
          stock: remaining,
          updated_at: new Date().toISOString(),
        }).eq("id", line.product.id);
      }
    }

    // 9. Create Razorpay Provider Order
    const createProviderOrder = client.orders.create as (params: {
      amount: number;
      currency: string;
      receipt: string;
      notes: Record<string, string>;
    }) => Promise<{ id: string }>;

    const providerOrder = await createProviderOrder({
      amount: totalPaise,
      currency: "INR",
      receipt: orderNumber,
      notes: { local_order_id: localOrderId! },
    });

    // 10. Attach Razorpay Order ID
    await supabase.from("orders").update({ razorpay_order_id: providerOrder.id }).eq("id", localOrderId);

    return NextResponse.json(
      {
        keyId,
        razorpayOrderId: providerOrder.id,
        localOrderId,
        orderNumber,
        amountPaise: totalPaise,
        subtotalPaise,
        shippingPaise,
        taxPaise,
        taxIncluded: pricing.taxMode === "inclusive",
        couponCode: couponRow?.code || null,
        discountPaise,
        currency: "INR",
        items: itemsToInsert,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    if (localOrderId) {
      try {
        await supabase.from("orders").update({ status: "cancelled", payment_status: "failed" }).eq("id", localOrderId);
      } catch {
        /* ignore rollback error */
      }
    }
    const message = error instanceof Error ? error.message : "Checkout is temporarily unavailable.";
    console.error("Checkout setup failed:", message);
    return NextResponse.json({ error: message || "We could not start secure checkout. Please try again." }, { status: 502 });
  }
}
