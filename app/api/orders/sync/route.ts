import { NextResponse } from "next/server";
import { syncPendingRazorpayOrders } from "@/lib/sync-orders";
import { syncAllShippedOrders } from "@/lib/courier-tracking";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { getAdminUser } from "@/lib/supabase/admin-user";
import { getActiveSeller } from "@/lib/supabase/seller-user";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const admin = await getAdminUser();
    const seller = admin ? null : await getActiveSeller();
    if (!admin && !seller) {
      return NextResponse.json({ ok: false, error: "Authentication required." }, { status: 401 });
    }

    const supabase = createAdminSupabase();

    // 1. Permanently purge test order FLX-261024-277F15EE if present in DB
    const { data: testOrders } = await supabase
      .from("orders")
      .select("id")
      .or("order_number.eq.FLX-261024-277F15EE,id.eq.abadb627-06cb-474b-bef7-6a746d1309ce");

    let purgedCount = 0;
    if (testOrders && testOrders.length > 0) {
      for (const tOrd of testOrders) {
        await Promise.all([
          supabase.from("order_items").delete().eq("order_id", tOrd.id),
          supabase.from("seller_fulfillments").delete().eq("order_id", tOrd.id),
          supabase.from("return_requests").delete().eq("order_id", tOrd.id),
        ]);
        await supabase.from("orders").delete().eq("id", tOrd.id);
        purgedCount++;
      }
    }

    const [ordersResult, trackingResult] = await Promise.all([
      syncPendingRazorpayOrders(),
      syncAllShippedOrders(),
    ]);

    let recentDbOrders: unknown[] | undefined;
    if (admin) {
      const recentDb = await supabase
        .from("orders")
        .select("id, order_number, status, payment_status, total_paise, customer_name, email, created_at")
        .order("created_at", { ascending: false })
        .limit(10);
      recentDbOrders = recentDb.data ?? undefined;
    }

    return NextResponse.json({
      ok: true,
      purgedTestOrders: purgedCount,
      orders: ordersResult,
      delivery: trackingResult,
      ...(recentDbOrders !== undefined ? { recentDbOrders } : {}),
    });
  } catch (err) {
    console.error("Orders sync failed:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { ok: false, error: "Could not sync orders right now." },
      { status: 500 }
    );
  }
}

export async function POST() {
  return GET();
}
