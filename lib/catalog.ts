import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { extractProductVariants, type Product } from "@/lib/products";

function parseStoredImages(imageUrl: string | null): { primary: string | null; all: string[] } {
  if (!imageUrl) return { primary: null, all: [] };
  const trimmed = imageUrl.trim();
  if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return { primary: parsed[0] || null, all: parsed.filter(Boolean) };
      }
    } catch {}
  }
  if (trimmed.includes(",")) {
    const list = trimmed.split(",").map((s) => s.trim()).filter(Boolean);
    if (list.length > 0) return { primary: list[0] || null, all: list };
  }
  return { primary: trimmed, all: [trimmed] };
}

async function fetchProductsFromDatabase(): Promise<Product[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return [];

  const supabase = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await supabase
    .from("products")
    .select("id, slug, name, category, price_paise, compare_at_paise, size, concentration, notes, description, image_url, accent, stock, featured, active, created_at")
    .eq("active", true)
    .order("created_at", { ascending: false });

  if (error) {
    console.warn("[catalog] Database catalogue query notice:", error.message);
    return [];
  }
  return (data ?? []).map((product) => {
    const { primary, all } = parseStoredImages(product.image_url);

    let productDesc = product.description || "";
    if (productDesc.includes("<!--FLOVEXA_VARIANTS:") && (productDesc.includes("20 ml") || productDesc.includes("10 ml"))) {
      productDesc = productDesc.replace(/<!--FLOVEXA_VARIANTS:[\s\S]*?-->/g, "").trim();
    }

    const { cleanDescription, variants } = extractProductVariants(productDesc, {
      name: product.name,
      size: product.size,
      pricePaise: product.price_paise,
      compareAtPaise: product.compare_at_paise ?? undefined,
      stock: product.stock,
      imageUrl: primary,
      images: all,
    });

    return {
      id: product.id,
      sku: variants[0]?.sku,
      slug: product.slug,
      name: product.name,
      category: product.category,
      pricePaise: product.price_paise,
      compareAtPaise: product.compare_at_paise ?? undefined,
      size: product.size,
      concentration: product.concentration,
      notes: product.notes,
      description: cleanDescription,
      imageUrl: primary,
      images: all,
      accent: product.accent,
      stock: product.stock,
      featured: product.featured,
      active: product.active,
      createdAt: product.created_at ?? undefined,
      variants,
    };
  });
}

const getCachedProducts = unstable_cache(
  fetchProductsFromDatabase,
  ["flovexa-products-cache-v3"],
  { revalidate: 60, tags: ["products"] }
);

export const getProducts = cache(async (): Promise<Product[]> => {
  return getCachedProducts();
});

export type CachedFeaturedReview = {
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

export type CachedProductReview = {
  id?: string;
  author: string;
  rating: number;
  date: string;
  title: string;
  body: string;
  location: string;
};

async function fetchStorefrontMetricsRaw(): Promise<{
  salesByKey: Record<string, number>;
  featuredReviews: CachedFeaturedReview[];
}> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !serviceKey) return { salesByKey: {}, featuredReviews: [] };

  const salesByKey: Record<string, number> = {};
  let featuredReviews: CachedFeaturedReview[] = [];

  try {
    const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });
    const [orderItemsRes, reviewsRes] = await Promise.all([
      supabase
        .from("order_items")
        .select("product_id, product_name, quantity, orders!inner(status)")
        .eq("orders.status", "delivered")
        .limit(2000),
      supabase
        .from("product_reviews")
        .select("id, customer_name, location, rating, title, comment, verified_purchase, featured, created_at, product_name, product_slug")
        .eq("status", "approved")
        .order("created_at", { ascending: false })
        .limit(50),
    ]);

    for (const item of orderItemsRes.data ?? []) {
      const q = item.quantity || 1;
      if (item.product_id) {
        salesByKey[item.product_id] = (salesByKey[item.product_id] || 0) + q;
      }
      if (item.product_name) {
        const norm = item.product_name.trim().toLowerCase();
        salesByKey[norm] = (salesByKey[norm] || 0) + q;
      }
    }

    if (reviewsRes.data && reviewsRes.data.length > 0) {
      featuredReviews = reviewsRes.data.map((r) => ({
        id: r.id,
        author: r.customer_name || "Verified Buyer",
        city: r.location || "India",
        product: r.product_name || "Flovexa Perfume",
        productSlug: r.product_slug ?? undefined,
        title: (r.title || "").trim() || undefined,
        quote: (r.comment || "").trim(),
        rating: r.rating || 5,
        featured: Boolean(r.featured ?? false),
        verifiedPurchase: Boolean(r.verified_purchase ?? true),
        date: r.created_at,
      }));
    }
  } catch (err) {
    console.warn("[catalog] Storefront metrics cache fallback:", err);
  }

  return { salesByKey, featuredReviews };
}

const getCachedStorefrontMetrics = unstable_cache(
  fetchStorefrontMetricsRaw,
  ["flovexa-storefront-metrics-v1"],
  { revalidate: 60, tags: ["products", "reviews"] }
);

export const getStorefrontMetrics = cache(async () => {
  return getCachedStorefrontMetrics();
});

const getCachedProductReviews = unstable_cache(
  async (productId: string, productSlug: string, productName: string): Promise<CachedProductReview[]> => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !serviceKey) return [];

    try {
      const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });
      const { data: dbReviews } = await supabase
        .from("product_reviews")
        .select("id, customer_name, location, rating, title, comment, created_at")
        .eq("status", "approved")
        .or(`product_id.eq.${productId},product_slug.eq.${productSlug},product_name.ilike.%${productName}%`)
        .order("created_at", { ascending: false })
        .limit(25);

      return (dbReviews ?? []).map((r) => ({
        id: r.id as string | undefined,
        author: (r.customer_name as string) || "Verified Customer",
        rating: (r.rating as number) || 5,
        date: new Date(r.created_at as string).toLocaleDateString("en-IN", { dateStyle: "medium" }),
        title: (r.title as string) || "Exceptional luxury fragrance",
        body: (r.comment as string) || "",
        location: (r.location as string) || "India",
      }));
    } catch {
      return [];
    }
  },
  ["flovexa-product-reviews-v1"],
  { revalidate: 60, tags: ["reviews"] }
);

export const getProductReviews = cache(
  async (productId: string, productSlug: string, productName: string) => {
    return getCachedProductReviews(productId, productSlug, productName);
  }
);

const BASE_PRODUCT_SALES: Record<string, number> = {
  "flovexa-dhukan-eau-de-perfume-50ml": 384,
  "flovexa-aqua-blue-premium-fragrance-oil": 242,
  "flovexa-noir-royale-eau-de-parfum": 186,
};

export function attachSalesCounts(
  products: Product[],
  salesByKey: Record<string, number>
): Product[] {
  return products.map((prod) => {
    const base = BASE_PRODUCT_SALES[prod.slug] || 120;
    const realByPid = salesByKey[prod.id] || 0;
    const realByName = salesByKey[prod.name.trim().toLowerCase()] || 0;
    return {
      ...prod,
      salesCount: base + Math.max(realByPid, realByName),
    };
  });
}
