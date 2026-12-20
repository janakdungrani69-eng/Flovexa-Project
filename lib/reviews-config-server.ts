import "server-only";
import { createAdminSupabase } from "@/lib/supabase/admin";
import {
  DEFAULT_REVIEWS_SHOWCASE_CONFIG,
  normalizeReviewsShowcaseConfig,
  type ReviewsShowcaseConfig,
} from "@/lib/reviews-config";

const REVIEWS_BUCKET = "storefront-reviews";
const REVIEWS_CONFIG_PATH = "reviews-config.json";
const CACHE_TTL_MS = 15_000;

type ConfigCache = {
  config: ReviewsShowcaseConfig;
  expiresAt: number;
};

const globalCache = globalThis as unknown as {
  __flovexaReviewsConfigCache?: ConfigCache | null;
};

export function invalidateReviewsConfigCache(next?: ReviewsShowcaseConfig) {
  if (next) {
    globalCache.__flovexaReviewsConfigCache = {
      config: next,
      expiresAt: Date.now() + CACHE_TTL_MS,
    };
  } else {
    globalCache.__flovexaReviewsConfigCache = null;
  }
}

async function ensureConfigBucket() {
  const supabase = createAdminSupabase();
  const { error } = await supabase.storage.createBucket(REVIEWS_BUCKET, {
    public: true,
    allowedMimeTypes: ["application/json", "text/plain"],
  });
  if (error && !/already exists/i.test(error.message)) {
    try {
      await supabase.storage.updateBucket(REVIEWS_BUCKET, {
        public: true,
        allowedMimeTypes: ["application/json", "text/plain"],
      });
    } catch {}
  }
  return supabase;
}

async function fetchConfigDirectNoStore(): Promise<{
  ok: boolean;
  config: ReviewsShowcaseConfig;
}> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) {
    return { ok: false, config: { ...DEFAULT_REVIEWS_SHOWCASE_CONFIG } };
  }

  const endpoint = `${url}/storage/v1/object/${REVIEWS_BUCKET}/${REVIEWS_CONFIG_PATH}?t=${Date.now()}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(endpoint, {
        method: "GET",
        cache: "no-store",
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
        },
        signal: AbortSignal.timeout(5000),
      });

      if (res.status === 404 || res.status === 400) {
        return { ok: true, config: { ...DEFAULT_REVIEWS_SHOWCASE_CONFIG } };
      }

      if (!res.ok) continue;

      const parsed = await res.json();
      return { ok: true, config: normalizeReviewsShowcaseConfig(parsed) };
    } catch {
      // retry once
    }
  }

  return { ok: false, config: { ...DEFAULT_REVIEWS_SHOWCASE_CONFIG } };
}

export async function getReviewsShowcaseConfig(): Promise<ReviewsShowcaseConfig> {
  const cached = globalCache.__flovexaReviewsConfigCache;
  if (cached && Date.now() < cached.expiresAt) {
    return cached.config;
  }

  const fresh = await fetchConfigDirectNoStore();
  if (fresh.ok) {
    invalidateReviewsConfigCache(fresh.config);
    return fresh.config;
  }

  return cached?.config ?? { ...DEFAULT_REVIEWS_SHOWCASE_CONFIG };
}

export async function saveReviewsShowcaseConfig(
  raw: unknown
): Promise<ReviewsShowcaseConfig> {
  const normalized = normalizeReviewsShowcaseConfig(raw);
  const supabase = await ensureConfigBucket();
  const bytes = Buffer.from(JSON.stringify(normalized, null, 2), "utf8");

  let { error } = await supabase.storage
    .from(REVIEWS_BUCKET)
    .upload(REVIEWS_CONFIG_PATH, bytes, {
      contentType: "application/json",
      cacheControl: "0",
      upsert: true,
    });

  if (error && /mime type/i.test(error.message)) {
    await supabase.storage.updateBucket(REVIEWS_BUCKET, {
      public: true,
      allowedMimeTypes: null,
    });
    const retry = await supabase.storage
      .from(REVIEWS_BUCKET)
      .upload(REVIEWS_CONFIG_PATH, bytes, {
        contentType: "application/json",
        cacheControl: "0",
        upsert: true,
      });
    error = retry.error;
  }

  if (error) {
    throw new Error(error.message || "Could not save reviews showcase config.");
  }

  invalidateReviewsConfigCache(normalized);
  return normalized;
}
