import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { getAdminUser } from "@/lib/supabase/admin-user";
import {
  getReviewsShowcaseConfig,
  saveReviewsShowcaseConfig,
} from "@/lib/reviews-config-server";

export const runtime = "nodejs";

function revalidateStoreReviews() {
  revalidateTag("reviews", "max");
  revalidatePath("/");
  revalidatePath("/store");
  revalidatePath("/admin");
}

function getErrMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === "object" && err !== null && "message" in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === "string" && msg.trim()) return msg;
  }
  return fallback;
}

const createReviewSchema = z.object({
  productId: z.string().uuid().optional().nullable(),
  productSlug: z.string().trim().max(160).optional().nullable(),
  productName: z.string().trim().min(1, "Please select a perfume").max(160),
  customerName: z.string().trim().min(2, "Customer name is required").max(80),
  customerEmail: z
    .string()
    .trim()
    .email("Valid email required")
    .optional()
    .or(z.literal("")),
  location: z.string().trim().max(80).default("India"),
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().min(2, "Headline is required").max(120),
  comment: z.string().trim().min(5, "Review comment is required").max(1200),
  verifiedPurchase: z.boolean().default(true),
  featured: z.boolean().default(true),
  status: z.enum(["pending", "approved", "rejected"]).default("approved"),
  orderNumber: z.string().trim().max(80).optional().nullable(),
});

const updateReviewSchema = z.object({
  id: z.string().min(1),
  featured: z.boolean().optional(),
  status: z.enum(["pending", "approved", "rejected"]).optional(),
  rating: z.number().int().min(1).max(5).optional(),
  title: z.string().trim().max(120).optional(),
  comment: z.string().trim().max(1200).optional(),
  customer_name: z.string().trim().min(2).max(80).optional(),
  customer_email: z.string().trim().max(120).optional(),
  location: z.string().trim().max(80).optional(),
  verified_purchase: z.boolean().optional(),
  product_id: z.string().uuid().nullable().optional(),
  product_slug: z.string().trim().max(160).nullable().optional(),
  product_name: z.string().trim().min(1).max(160).optional(),
});

const updateConfigSchema = z.object({
  action: z.literal("update_config"),
  config: z.record(z.string(), z.unknown()),
});

export async function GET() {
  const admin = await getAdminUser();
  if (!admin) {
    return NextResponse.json(
      { error: "Administrator access is required." },
      { status: 401 }
    );
  }

  try {
    const supabase = createAdminSupabase();
    const [{ data: reviews, error }, config] = await Promise.all([
      supabase
        .from("product_reviews")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(200),
      getReviewsShowcaseConfig(),
    ]);

    if (error) throw error;
    return NextResponse.json({ reviews: reviews ?? [], config });
  } catch (error: unknown) {
    console.error("GET /api/admin/reviews error:", error);
    return NextResponse.json(
      { error: getErrMessage(error, "Failed to load reviews.") },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const admin = await getAdminUser();
  if (!admin) {
    return NextResponse.json(
      { error: "Administrator access is required." },
      { status: 401 }
    );
  }

  const rawJson = await request.json().catch(() => null);
  const parsed = createReviewSchema.safeParse(rawJson);
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message || "Invalid review payload.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }

  const d = parsed.data;
  try {
    const supabase = createAdminSupabase();
    const payload = {
      order_id: null,
      order_number: d.orderNumber?.trim() || null,
      product_id: d.productId || null,
      product_slug: d.productSlug?.trim() || null,
      product_name: d.productName,
      user_id: null,
      customer_name: d.customerName,
      customer_email:
        d.customerEmail && d.customerEmail.trim().length > 0
          ? d.customerEmail.trim()
          : admin.email || "verified@flovexa.in",
      location: d.location?.trim() || "India",
      rating: d.rating,
      title: d.title,
      comment: d.comment,
      verified_purchase: d.verifiedPurchase,
      featured: d.featured,
      status: d.status,
    };

    const { data: created, error } = await supabase
      .from("product_reviews")
      .insert(payload)
      .select()
      .single();

    if (error) throw error;
    revalidateStoreReviews();
    return NextResponse.json({ success: true, review: created }, { status: 201 });
  } catch (error: unknown) {
    console.error("POST /api/admin/reviews error:", error);
    return NextResponse.json(
      { error: getErrMessage(error, "Could not add customer review.") },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const admin = await getAdminUser();
  if (!admin) {
    return NextResponse.json(
      { error: "Administrator access is required." },
      { status: 401 }
    );
  }

  const rawJson = await request.json().catch(() => null);

  // Branch 1: Save Storefront Showcase & Star Breakdown controls
  const configParsed = updateConfigSchema.safeParse(rawJson);
  if (configParsed.success) {
    try {
      const saved = await saveReviewsShowcaseConfig(configParsed.data.config);
      revalidateStoreReviews();
      return NextResponse.json({ success: true, config: saved });
    } catch (error: unknown) {
      console.error("PATCH /api/admin/reviews config error:", error);
      return NextResponse.json(
        { error: getErrMessage(error, "Could not update review display settings.") },
        { status: 500 }
      );
    }
  }

  // Branch 2: Update individual review fields / status / featured flag
  const parsed = updateReviewSchema.safeParse(rawJson);
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message || "Invalid review update payload.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }

  const {
    id,
    featured,
    status,
    rating,
    title,
    comment,
    customer_name,
    customer_email,
    location,
    verified_purchase,
    product_id,
    product_slug,
    product_name,
  } = parsed.data;

  const updates: Record<string, string | number | boolean | null> = {
    updated_at: new Date().toISOString(),
  };
  if (featured !== undefined) updates.featured = featured;
  if (status !== undefined) updates.status = status;
  if (rating !== undefined) updates.rating = rating;
  if (title !== undefined) updates.title = title;
  if (comment !== undefined) updates.comment = comment;
  if (customer_name !== undefined) updates.customer_name = customer_name;
  if (customer_email !== undefined) updates.customer_email = customer_email;
  if (location !== undefined) updates.location = location;
  if (verified_purchase !== undefined) updates.verified_purchase = verified_purchase;
  if (product_id !== undefined) updates.product_id = product_id;
  if (product_slug !== undefined) updates.product_slug = product_slug;
  if (product_name !== undefined) updates.product_name = product_name;

  try {
    const supabase = createAdminSupabase();
    const { data: updated, error } = await supabase
      .from("product_reviews")
      .update(updates)
      .eq("id", id)
      .select()
      .single();

    if (error) throw error;
    revalidateStoreReviews();
    return NextResponse.json({ success: true, review: updated });
  } catch (error: unknown) {
    console.error("PATCH /api/admin/reviews error:", error);
    return NextResponse.json(
      { error: getErrMessage(error, "Could not update review.") },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const admin = await getAdminUser();
  if (!admin) {
    return NextResponse.json(
      { error: "Administrator access is required." },
      { status: 401 }
    );
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Review ID is required." }, { status: 400 });
  }

  try {
    const supabase = createAdminSupabase();
    const { error } = await supabase.from("product_reviews").delete().eq("id", id);
    if (error) throw error;
    revalidateStoreReviews();
    return NextResponse.json({ success: true, deletedId: id });
  } catch (error: unknown) {
    console.error("DELETE /api/admin/reviews error:", error);
    return NextResponse.json(
      { error: getErrMessage(error, "Could not delete review.") },
      { status: 500 }
    );
  }
}
