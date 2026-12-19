import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { DEFAULT_CATEGORIES, DEFAULT_STOREFRONT_SETTINGS } from "@/lib/storefront-content";

async function fetchStorefrontContentRaw() {
  try {
    const supabase = createAdminSupabase();
    const [settingsResult, categoriesResult] = await Promise.all([
      supabase.from("storefront_settings").select("hero_image_url, announcement, eyebrow, title, title_emphasis, description, cta_label, caption_one, caption_two").eq("id", "home").maybeSingle(),
      supabase.from("store_categories").select("id, name").eq("active", true).order("sort_order", { ascending: true }),
    ]);

    const rawCategories = (categoriesResult.data ?? []).map((item) => item.name);
    const blockedOilNames = new Set([
      "fragrance",
      "fragrance oils",
      "fragrance oil",
      "oil",
      "oils",
      "oud & attar",
      "attar",
      "for her",
      "for him",
      "unisex",
      "discovery sets",
    ]);
    const filteredCategories = rawCategories.filter(
      (c) => !blockedOilNames.has(c.trim().toLowerCase())
    );

    const categories = filteredCategories.length > 0 ? filteredCategories : DEFAULT_CATEGORIES;

    return {
      settings: { ...DEFAULT_STOREFRONT_SETTINGS, ...(settingsResult.data ?? {}) },
      categories,
    };
  } catch { return { settings: DEFAULT_STOREFRONT_SETTINGS, categories: DEFAULT_CATEGORIES }; }
}

const getCachedStorefrontContent = unstable_cache(
  fetchStorefrontContentRaw,
  ["flovexa-storefront-content-v2"],
  { revalidate: 60, tags: ["storefront-content"] }
);

export const getStorefrontContent = cache(async () => {
  return getCachedStorefrontContent();
});
