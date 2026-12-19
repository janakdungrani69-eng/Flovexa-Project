import "server-only";
import { createAdminSupabase } from "@/lib/supabase/admin";
import type { HeroBanner } from "@/lib/hero-banners";

const BANNERS_BUCKET = "hero-banners";
const BANNERS_OBJECT_PATH = "hero-banners.json";
const CACHE_TTL_MS = 15_000;

type BannerMemoryCache = {
  banners: HeroBanner[];
  expiresAt: number;
};

const globalCache = globalThis as unknown as {
  __flovexaHeroBannersCache?: BannerMemoryCache | null;
};

export function invalidateHeroBannersCache(nextBanners?: HeroBanner[]) {
  if (nextBanners) {
    globalCache.__flovexaHeroBannersCache = {
      banners: nextBanners,
      expiresAt: Date.now() + CACHE_TTL_MS,
    };
  } else {
    globalCache.__flovexaHeroBannersCache = null;
  }
}

async function ensureBannersBucket() {
  const supabase = createAdminSupabase();
  const { error: createErr } = await supabase.storage.createBucket(BANNERS_BUCKET, {
    public: true,
    allowedMimeTypes: ["application/json", "text/plain", "image/jpeg", "image/png", "image/webp", "image/avif"],
  });
  if (createErr && !/already exists/i.test(createErr.message)) {
    try {
      await supabase.storage.updateBucket(BANNERS_BUCKET, {
        public: true,
        allowedMimeTypes: ["application/json", "text/plain", "image/jpeg", "image/png", "image/webp", "image/avif"],
      });
    } catch {}
  }
  return supabase;
}

function normalizeBannerList(parsed: unknown): HeroBanner[] {
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((item): item is HeroBanner => Boolean(item && typeof item.id === "string" && typeof item.imageUrl === "string"))
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
}

async function fetchBannersDirectNoStore(): Promise<{ ok: boolean; banners: HeroBanner[] }> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) return { ok: false, banners: [] };

  const endpoint = `${url}/storage/v1/object/${BANNERS_BUCKET}/${BANNERS_OBJECT_PATH}?t=${Date.now()}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(endpoint, {
        method: "GET",
        cache: "no-store",
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
        },
        signal: AbortSignal.timeout(6000),
      });

      if (res.status === 404 || res.status === 400) {
        // Object or bucket not yet created -> legitimately empty
        return { ok: true, banners: [] };
      }

      if (!res.ok) {
        continue;
      }

      const parsed = await res.json();
      return { ok: true, banners: normalizeBannerList(parsed) };
    } catch {
      // Retry once on transient network hiccup
    }
  }

  return { ok: false, banners: [] };
}

export async function saveHeroBannersToStorage(banners: HeroBanner[]): Promise<void> {
  const supabase = await ensureBannersBucket();

  const normalized = [...banners]
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
    .map((b, idx) => ({ ...b, sortOrder: (idx + 1) * 10 }));

  const bytes = Buffer.from(JSON.stringify(normalized, null, 2), "utf8");
  let { error } = await supabase.storage.from(BANNERS_BUCKET).upload(BANNERS_OBJECT_PATH, bytes, {
    contentType: "application/json",
    cacheControl: "0",
    upsert: true,
  });

  if (error && /mime type/i.test(error.message)) {
    await supabase.storage.updateBucket(BANNERS_BUCKET, {
      public: true,
      allowedMimeTypes: null,
    });
    const retry = await supabase.storage.from(BANNERS_BUCKET).upload(BANNERS_OBJECT_PATH, bytes, {
      contentType: "application/json",
      cacheControl: "0",
      upsert: true,
    });
    error = retry.error;
  }

  if (error) {
    throw new Error(error.message || "Could not save hero banners.");
  }

  invalidateHeroBannersCache(normalized);
}

export async function getRawHeroBanners(): Promise<HeroBanner[]> {
  const fresh = await fetchBannersDirectNoStore();
  if (fresh.ok) {
    invalidateHeroBannersCache(fresh.banners);
    return fresh.banners;
  }
  return globalCache.__flovexaHeroBannersCache?.banners ?? [];
}

export async function getHeroBanners(): Promise<HeroBanner[]> {
  const cached = globalCache.__flovexaHeroBannersCache;
  if (cached && Date.now() < cached.expiresAt) {
    return cached.banners;
  }

  const fresh = await fetchBannersDirectNoStore();
  if (fresh.ok) {
    invalidateHeroBannersCache(fresh.banners);
    return fresh.banners;
  }

  return cached?.banners ?? [];
}

export async function getHeroBannerSnapshot(): Promise<{ banners: HeroBanner[]; nowMs: number }> {
  const banners = await getHeroBanners();
  return { banners, nowMs: Date.now() };
}
