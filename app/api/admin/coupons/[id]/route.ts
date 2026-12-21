import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { getAdminUser } from "@/lib/supabase/admin-user";

export const runtime = "nodejs";

const updateSchema = z
  .object({
    active: z.boolean().optional(),
    discountType: z.enum(["percentage", "fixed_amount"]).optional(),
    discountValue: z.coerce.number().int().min(1).max(1000000).optional(),
    minimumOrder: z.coerce.number().min(0).max(1000000).optional(),
    usageLimit: z.union([z.coerce.number().int().positive().max(10000000), z.null()]).optional(),
  })
  .strict();

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getAdminUser())) {
    return NextResponse.json({ error: "Administrator access is required." }, { status: 401 });
  }
  const [{ id }, body] = await Promise.all([params, request.json().catch(() => null)]);
  const parsedId = z.string().uuid().safeParse(id);
  const parsedBody = updateSchema.safeParse(body);
  if (!parsedId.success || !parsedBody.success) {
    return NextResponse.json({ error: "Choose a valid coupon and values." }, { status: 400 });
  }

  const supabase = createAdminSupabase();
  const payload = parsedBody.data;
  const updates: Record<string, string | number | boolean | null> = {};

  if (payload.active !== undefined) updates.active = payload.active;
  if (payload.minimumOrder !== undefined) {
    updates.minimum_order_paise = Math.round(payload.minimumOrder * 100);
  }
  if (payload.usageLimit !== undefined) updates.usage_limit = payload.usageLimit;

  if (payload.discountValue !== undefined) {
    let resolvedType = payload.discountType;
    if (!resolvedType) {
      const { data: existing } = await supabase
        .from("discount_coupons")
        .select("discount_type")
        .eq("id", id)
        .maybeSingle();
      resolvedType = (existing?.discount_type as "percentage" | "fixed_amount") || "fixed_amount";
    }
    if (resolvedType === "percentage" && payload.discountValue > 90) {
      return NextResponse.json({ error: "Percentage discounts cannot exceed 90%." }, { status: 400 });
    }
    updates.discount_type = resolvedType;
    updates.discount_value =
      resolvedType === "fixed_amount"
        ? Math.round(payload.discountValue * 100)
        : payload.discountValue;
  } else if (payload.discountType !== undefined) {
    updates.discount_type = payload.discountType;
  }

  const { data, error } = await supabase
    .from("discount_coupons")
    .update(updates)
    .eq("id", id)
    .select(
      "id, code, discount_type, discount_value, minimum_order_paise, maximum_discount_paise, starts_at, expires_at, usage_limit, usage_count, active"
    )
    .maybeSingle();
  if (error || !data) {
    return NextResponse.json({ error: "Could not update this coupon." }, { status: 503 });
  }
  return NextResponse.json({ coupon: data });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getAdminUser())) {
    return NextResponse.json({ error: "Administrator access is required." }, { status: 401 });
  }
  const { id } = await params;
  const parsedId = z.string().uuid().safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json({ error: "Invalid coupon ID." }, { status: 400 });
  }

  const { error } = await createAdminSupabase().from("discount_coupons").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: "Could not delete this coupon." }, { status: 503 });
  }
  return NextResponse.json({ success: true, deletedId: id });
}
