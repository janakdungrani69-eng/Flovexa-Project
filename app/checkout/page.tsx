import Link from "next/link";
import AtelierBrandLink from "@/components/atelier-brand-link";
import CheckoutExperience from "@/components/checkout-experience";
import CheckoutBackButton from "@/components/checkout-back-button";
import { getProducts } from "@/lib/catalog";
import { evaluateBannerOffers } from "@/lib/hero-banners";
import { getHeroBanners } from "@/lib/hero-banners-server";
import { calculateOrderPricing, getPricingConfig } from "@/lib/pricing";
import type { Product } from "@/lib/products";
import { getSignedInUser } from "@/lib/supabase/roles";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { noIndexMetadata } from "@/lib/seo";

export const metadata = noIndexMetadata("Checkout");

type CartLine = { productId: string; quantity: number; variantId?: string; size?: string };
function parseCart(value?: string): CartLine[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((raw: unknown): CartLine[] => {
      if (!raw || typeof raw !== "object") return [];
      const line = raw as Record<string, unknown>;
      if (typeof line.productId !== "string" || typeof line.quantity !== "number" || !Number.isInteger(line.quantity)) return [];
      return [{
        productId: line.productId,
        quantity: Math.max(1, Math.min(500, line.quantity)),
        variantId: typeof line.variantId === "string" ? line.variantId : undefined,
        size: typeof line.size === "string" ? line.size : undefined,
      }];
    }).slice(0, 50);
  } catch { return []; }
}

export default async function CheckoutPage({ searchParams }: { searchParams: Promise<{ items?: string; coupon?: string }> }) {
  // Guest and signed-in checkout supported on all devices (mobile, tablet, desktop)
  const [{ items, coupon }, products, heroBanners, user] = await Promise.all([
    searchParams,
    getProducts(),
    getHeroBanners(),
    getSignedInUser(),
  ]);

  let requested = parseCart(items);
  let lines = requested.flatMap((item) => {
    if (item.productId === "free-10ml-gift") {
      const freeGiftProduct: Product = {
        id: "free-10ml-gift",
        name: "Flovexa Complimentary 10ml Perfume (Free Gift)",
        slug: "flovexa-complimentary-10ml-perfume",
        category: "Free Gift",
        size: "10 ml",
        pricePaise: 0,
        compareAtPaise: 8000,
        imageUrl: null,
        accent: "#d4af37",
        concentration: "Eau de Parfum",
        notes: ["Artisanal Scent", "Amber Citrus", "Rare Woody"],
        description: "Official 10ml complimentary artisanal travel spray flacon.",
        active: true,
        featured: false,
        stock: 1000,
        variants: [{ id: "var-gift", size: "10 ml", pricePaise: 0, stock: 1000 }],
      };
      return [{ product: freeGiftProduct, quantity: item.quantity || 1 }];
    }
    const product = products.find((candidate) => candidate.id === item.productId);
    if (!product) return [];
    const variant = product.variants?.find((v) => (item.variantId && v.id === item.variantId) || (item.size && v.size.toLowerCase() === item.size.toLowerCase()));
    const resolvedProduct = variant ? {
      ...product,
      size: variant.size,
      pricePaise: variant.pricePaise,
      compareAtPaise: variant.compareAtPaise ?? product.compareAtPaise,
      imageUrl: variant.imageUrl || product.imageUrl,
    } : product;
    return [{ product: resolvedProduct, quantity: item.quantity }];
  });

  if (lines.length === 0 && products.length > 0) {
    const defaultProduct = products[0];
    lines = [{ product: defaultProduct, quantity: 1 }];
    requested = [{ productId: defaultProduct.id, quantity: 1 }];
  }

  const bannerEval = evaluateBannerOffers(
    lines.map((l) => ({
      productId: l.product.id,
      quantity: l.quantity,
      pricePaise: l.product.pricePaise,
      size: l.product.size,
    })),
    products,
    heroBanners
  );

  const regularSubtotalPaise = lines
    .filter((l) => l.product.id !== "free-10ml-gift" && l.product.pricePaise > 0)
    .reduce((sum, line) => sum + line.product.pricePaise * line.quantity, 0);

  let bonusGiftPaise = 0;
  for (const bonus of bannerEval.autoBonusFreeItems) {
    const giftProd = products.find((p) => p.id === bonus.productId);
    if (!giftProd) continue;
    lines = [...lines, { product: giftProd, quantity: bonus.quantity }];
    bonusGiftPaise += giftProd.pricePaise * bonus.quantity;
  }

  const subtotal = lines.reduce((sum, line) => sum + line.product.pricePaise * line.quantity, 0);
  const bannerDiscountPaise =
    subtotal > 100 ? Math.min(subtotal - 100, bannerEval.discountPaise + bonusGiftPaise) : 0;
  const discountedSubtotal = Math.max(subtotal > 0 ? 100 : 0, subtotal - bannerDiscountPaise);
  const pricingConfig = getPricingConfig();
  const pricing = calculateOrderPricing(discountedSubtotal, pricingConfig);
  const bannerOfferLabels = bannerEval.appliedOffers.map((o) => o.label);
  const checkoutReady = lines.length > 0;
  let initialCustomer: { name: string; email: string; phone: string; line1: string; line2: string; city: string; state: string; pincode: string } | undefined;
  if (user) {
    try {
      const supabase = createAdminSupabase();
      const [profileResult, addressResult, lastOrderResult] = await Promise.all([
        supabase.from("customer_profiles").select("full_name, phone").eq("user_id", user.id).maybeSingle(),
        supabase.from("customer_addresses").select("full_name, phone, line1, line2, city, state, pincode").eq("user_id", user.id).order("is_default", { ascending: false }).order("created_at", { ascending: false }).limit(1).maybeSingle(),
        user.email ? supabase.from("orders").select("customer_name, phone, shipping_address").eq("email", user.email.toLowerCase()).order("created_at", { ascending: false }).limit(1).maybeSingle() : Promise.resolve({ data: null }),
      ]);
      const address = addressResult.data;
      const lastOrder = lastOrderResult?.data;
      const lastShipping = (lastOrder?.shipping_address ?? {}) as Record<string, string | undefined>;
      initialCustomer = {
        name: address?.full_name || lastOrder?.customer_name || profileResult.data?.full_name || user.user_metadata?.full_name || "",
        email: user.email ?? "",
        phone: address?.phone || lastOrder?.phone || profileResult.data?.phone || "",
        line1: address?.line1 || lastShipping?.line1 || "",
        line2: address?.line2 || lastShipping?.line2 || "",
        city: address?.city || lastShipping?.city || "",
        state: address?.state || lastShipping?.state || "",
        pincode: address?.pincode || lastShipping?.pincode || "",
      };
    } catch {
      initialCustomer = { name: user.user_metadata?.full_name ?? "", email: user.email ?? "", phone: "", line1: "", line2: "", city: "", state: "", pincode: "" };
    }
  }

  return <main className="checkout-page">
    <header className="checkout-header"><CheckoutBackButton label="Go back" fallback="/store" /><AtelierBrandLink href="/store" /><span className="secure-label">SECURE CHECKOUT</span></header>
    <CheckoutExperience
      items={requested}
      lines={lines}
      subtotalPaise={subtotal}
      regularSubtotalPaise={regularSubtotalPaise}
      bannerDiscountPaise={bannerDiscountPaise}
      bannerOfferLabels={bannerOfferLabels}
      pricing={pricing}
      enabled={checkoutReady}
      initialCustomer={initialCustomer}
      initialCouponCode={typeof coupon === "string" ? coupon.trim().toUpperCase() : ""}
    />
    <footer className="checkout-footer"><span>© {new Date().getFullYear()} FLOVEXA PERFUMES</span><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/returns">Returns</Link></footer>
  </main>;
}
