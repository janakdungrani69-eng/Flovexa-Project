import { NextResponse } from "next/server";
import { z } from "zod";
import { syncOrderDeliveryStatus } from "@/lib/courier-tracking";
import { getAdminUser } from "@/lib/supabase/admin-user";
import { getActiveSeller } from "@/lib/supabase/seller-user";
import { getStoreRole } from "@/lib/supabase/roles";
import { createAdminSupabase } from "@/lib/supabase/admin";

const syncSchema = z.object({
  orderId: z.string().uuid(),
  forceMarkDelivered: z.boolean().optional().default(false),
});

export async function POST(request: Request) {
  try {
    const admin = await getAdminUser();
    const seller = admin ? null : await getActiveSeller();
    if (!admin && !seller) {
      return NextResponse.json({ error: "Merchant authentication is required." }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const parsed = syncSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid order identifier." }, { status: 400 });
    }

    if (!admin && seller) {
      const role = getStoreRole(seller.user);
      const email = seller.user.email?.trim().toLowerCase() || "";
      const isMaster =
        role === "admin" ||
        email === "janakdungrani69@gmail.com" ||
        email === "flovexaenterprises@gmail.com" ||
        email === "businessflovax@gmail.com";

      if (!isMaster) {
        const { data: ownItem } = await createAdminSupabase()
          .from("order_items")
          .select("id")
          .eq("order_id", parsed.data.orderId)
          .eq("seller_id", seller.user.id)
          .limit(1)
          .maybeSingle();
        if (!ownItem) {
          return NextResponse.json({ error: "Order not found for your store." }, { status: 404 });
        }
      }
    }

    const result = await syncOrderDeliveryStatus(parsed.data.orderId, parsed.data.forceMarkDelivered);
    if (!result.success) {
      return NextResponse.json({ error: result.error || "Could not sync tracking status" }, { status: 404 });
    }

    return NextResponse.json({
      ok: true,
      ...result,
    });
  } catch (error) {
    console.error("Tracking sync error:", error);
    return NextResponse.json({ error: "Internal tracking sync error" }, { status: 500 });
  }
}

