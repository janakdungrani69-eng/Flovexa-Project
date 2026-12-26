import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSeller } from "@/lib/supabase/seller-user";
import { getAdminUser } from "@/lib/supabase/admin-user";
import { normalizeBannerOffer, type HeroBanner } from "@/lib/hero-banners";
import {
  getRawHeroBanners,
  invalidateHeroBannersCache,
  saveHeroBannersToStorage,
} from "@/lib/hero-banners-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function requireMerchantAccess() {
  const seller = await getActiveSeller();
  if (seller) return seller.user;
  const admin = await getAdminUser();
  return admin;
}

function revalidateBannerCaches(nextBanners?: HeroBanner[]) {
  invalidateHeroBannersCache(nextBanners);
  try {
    revalidatePath("/", "page");
    revalidatePath("/collection", "page");
    revalidatePath("/store", "page");
  } catch {}
}

function normalizeOptionalDate(raw?: string | null): string | null {
  if (!raw || !raw.trim()) return null;
  const parsed = new Date(raw.trim());
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

const bannerOfferSchema = z.object({
  type: z.enum(["none", "percent_off", "flat_off", "buy_x_get_y"]).default("none"),
  scope: z.enum(["all", "specific", "size"]).default("all"),
  productIds: z.array(z.string().min(1)).max(50).optional().default([]),
  sizeFilter: z.string().trim().max(30).optional().default("50 ml"),
  discountValue: z.coerce.number().min(0).max(50000).optional().default(10),
  buyQty: z.coerce.number().int().min(1).max(20).optional().default(3),
  freeQty: z.coerce.number().int().min(1).max(10).optional().default(1),
  freeMode: z.enum(["cheapest_qualifying", "specific_free_product"]).optional().default("cheapest_qualifying"),
  freeProductId: z.string().trim().max(100).optional().default(""),
  autoAddOnClick: z.boolean().optional().default(true),
}).optional();

const bannerFieldsSchema = z.object({
  imageUrl: z
    .string()
    .trim()
    .min(1, "Banner image is required.")
    .max(2_000_000)
    .refine(
      (val) => val.startsWith("/") || val.startsWith("https://") || val.startsWith("http://") || val.startsWith("data:image/"),
      "Provide a valid image upload or HTTPS image URL."
    ),
  title: z.string().trim().max(90).optional().default(""),
  subtitle: z.string().trim().max(200).optional().default(""),
  badge: z.string().trim().max(40).optional().default(""),
  ctaLabel: z.string().trim().max(40).optional().default(""),
  linkUrl: z.string().trim().max(500).optional().default(""),
  durationSeconds: z.coerce.number().int().min(2, "Duration must be at least 2 seconds.").max(120, "Max 120 seconds per slide.").default(5),
  startsAt: z.string().nullable().optional().default(null),
  endsAt: z.string().nullable().optional().default(null),
  active: z.boolean().default(true),
  offer: bannerOfferSchema,
}).strict().superRefine((val, ctx) => {
  const start = normalizeOptionalDate(val.startsAt);
  const end = normalizeOptionalDate(val.endsAt);
  if (start && end && Date.parse(end) <= Date.parse(start)) {
    ctx.addIssue({
      code: "custom",
      path: ["endsAt"],
      message: "End time must be after Start time.",
    });
  }
});

const patchSchema = z.union([
  z.object({
    id: z.string().min(1),
    active: z.boolean(),
  }).strict(),
  z.object({
    id: z.string().min(1),
    moveDirection: z.enum(["up", "down"]),
  }).strict(),
  bannerFieldsSchema.safeExtend({
    id: z.string().min(1),
  }).strict(),
]);

export async function GET() {
  const user = await requireMerchantAccess();
  if (!user) return NextResponse.json({ error: "Active seller access is required." }, { status: 403 });

  const banners = await getRawHeroBanners();
  return NextResponse.json({ banners });
}

export async function POST(request: Request) {
  const user = await requireMerchantAccess();
  if (!user) return NextResponse.json({ error: "Active seller access is required." }, { status: 403 });

  try {
    const raw = await request.json().catch(() => null);
    const parsed = bannerFieldsSchema.safeParse(raw);
    if (!parsed.success) {
      console.warn("[seller/banners] POST 400 validation failed:", JSON.stringify(parsed.error.issues));
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Please check banner details." },
        { status: 400 }
      );
    }

    const existing = await getRawHeroBanners();
    const now = new Date().toISOString();
    const nextBanner: HeroBanner = {
      id: randomUUID(),
      imageUrl: parsed.data.imageUrl,
      title: parsed.data.title,
      subtitle: parsed.data.subtitle,
      badge: parsed.data.badge,
      ctaLabel: parsed.data.ctaLabel,
      linkUrl: parsed.data.linkUrl,
      durationSeconds: parsed.data.durationSeconds,
      startsAt: normalizeOptionalDate(parsed.data.startsAt),
      endsAt: normalizeOptionalDate(parsed.data.endsAt),
      active: parsed.data.active,
      sortOrder: (existing.length + 1) * 10,
      offer: normalizeBannerOffer(parsed.data.offer),
      createdAt: now,
      updatedAt: now,
    };

    const nextList = [...existing, nextBanner];
    await saveHeroBannersToStorage(nextList);
    revalidateBannerCaches(nextList);

    return NextResponse.json({ banner: nextBanner, banners: nextList }, { status: 201 });
  } catch (error) {
    console.error("[seller/banners] POST error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not save banner." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const user = await requireMerchantAccess();
  if (!user) return NextResponse.json({ error: "Active seller access is required." }, { status: 403 });

  try {
    const raw = await request.json().catch(() => null);
    const parsed = patchSchema.safeParse(raw);
    if (!parsed.success) {
      console.warn("[seller/banners] PATCH 400 validation failed:", JSON.stringify(parsed.error.issues));
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid banner update payload." },
        { status: 400 }
      );
    }

    const existing = await getRawHeroBanners();
    const idx = existing.findIndex((b) => b.id === parsed.data.id);
    if (idx === -1) {
      return NextResponse.json({ error: "Banner not found." }, { status: 404 });
    }

    const nextList = [...existing];
    const now = new Date().toISOString();

    if ("moveDirection" in parsed.data) {
      const targetIdx = parsed.data.moveDirection === "up" ? idx - 1 : idx + 1;
      if (targetIdx >= 0 && targetIdx < nextList.length) {
        const temp = nextList[idx];
        nextList[idx] = nextList[targetIdx];
        nextList[targetIdx] = temp;
      }
    } else if ("active" in parsed.data && !("imageUrl" in parsed.data)) {
      nextList[idx] = { ...nextList[idx], active: parsed.data.active, updatedAt: now };
    } else if ("imageUrl" in parsed.data) {
      nextList[idx] = {
        ...nextList[idx],
        imageUrl: parsed.data.imageUrl,
        title: parsed.data.title,
        subtitle: parsed.data.subtitle,
        badge: parsed.data.badge,
        ctaLabel: parsed.data.ctaLabel,
        linkUrl: parsed.data.linkUrl,
        durationSeconds: parsed.data.durationSeconds,
        startsAt: normalizeOptionalDate(parsed.data.startsAt),
        endsAt: normalizeOptionalDate(parsed.data.endsAt),
        active: parsed.data.active,
        offer: normalizeBannerOffer(parsed.data.offer),
        updatedAt: now,
      };
    }

    const normalized = nextList.map((b, i) => ({ ...b, sortOrder: (i + 1) * 10 }));
    await saveHeroBannersToStorage(normalized);
    revalidateBannerCaches(normalized);

    const updatedBanner = normalized.find((b) => b.id === parsed.data.id);
    return NextResponse.json({ banner: updatedBanner, banners: normalized });
  } catch (error) {
    console.error("[seller/banners] PATCH error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not update banner." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const user = await requireMerchantAccess();
  if (!user) return NextResponse.json({ error: "Active seller access is required." }, { status: 403 });

  try {
    const raw = await request.json().catch(() => null);
    const id = typeof raw?.id === "string" ? raw.id : null;
    if (!id) return NextResponse.json({ error: "Banner ID is required." }, { status: 400 });

    const existing = await getRawHeroBanners();
    const filtered = existing
      .filter((b) => b.id !== id)
      .map((b, i) => ({ ...b, sortOrder: (i + 1) * 10 }));

    await saveHeroBannersToStorage(filtered);
    revalidateBannerCaches(filtered);

    return NextResponse.json({ ok: true, banners: filtered });
  } catch (error) {
    console.error("[seller/banners] DELETE error:", error);
    return NextResponse.json({ error: "Could not delete banner." }, { status: 500 });
  }
}
