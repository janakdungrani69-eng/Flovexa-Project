import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSeller } from "@/lib/supabase/seller-user";
import { getStoreRole } from "@/lib/supabase/roles";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { sendOrderEmail } from "@/lib/order-email";
import { DEFAULT_COURIER, SELF_DELIVERY_CARRIER, buildTrackingUrl, isSelfDeliveryCarrier } from "@/lib/delivery";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

const updateSchema = z.object({
  status: z.enum(["processing", "shipped", "delivered"]),
  deliveryMode: z.enum(["courier", "self"]).optional(),
  trackingCarrier: z.string().trim().max(80).optional().default(""),
  trackingNumber: z.string().trim().max(120).optional().default(""),
  trackingUrl: z.string().trim().optional().default(""),
}).strict();

const nextStates: Record<string, string[]> = {
  paid: ["processing", "shipped", "delivered"],
  processing: ["shipped", "delivered"],
  shipped: ["delivered"],
  delivered: [],
};

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const seller = await getActiveSeller();
    if (!seller) return NextResponse.json({ error: "Active seller access is required." }, { status: 403 });
    const [{ id }, body] = await Promise.all([params, request.json().catch(() => null)]);
    if (!z.uuid().safeParse(id).success) return NextResponse.json({ error: "Invalid order." }, { status: 400 });
    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Please check the shipment details." }, { status: 400 });

    const role = getStoreRole(seller.user);
    const email = seller.user.email?.trim().toLowerCase() || "";
    const isMasterMerchant =
      role === "admin" ||
      email === "janakdungrani69@gmail.com" ||
      email === "flovexaenterprises@gmail.com" ||
      email === "businessflovax@gmail.com";

    const adminDb = createAdminSupabase();

    const { data: order, error: orderError } = await adminDb
      .from("orders")
      .select("id, payment_status, status, order_number, tracking_carrier, tracking_number, tracking_url")
      .eq("id", id)
      .maybeSingle();

    if (orderError || !order) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    if (!isMasterMerchant) {
      const { data: ownItem } = await adminDb
        .from("order_items")
        .select("id")
        .eq("order_id", id)
        .eq("seller_id", seller.user.id)
        .limit(1)
        .maybeSingle();
      if (!ownItem) {
        return NextResponse.json({ error: "This order is not assigned to your store." }, { status: 404 });
      }
    }

    const isPaid =
      order.payment_status === "captured" ||
      ["paid", "processing", "shipped", "delivered"].includes(order.status);

    if (!isPaid || ["cancelled", "refunded"].includes(order.status)) {
      return NextResponse.json({ error: "Only paid orders can be processed." }, { status: 409 });
    }

    const { data: currentFulfillment } = await adminDb
      .from("seller_fulfillments")
      .select("status")
      .eq("order_id", id)
      .maybeSingle();

    const currentStatus = currentFulfillment?.status ?? order.status ?? "paid";
    const unchanged = currentStatus === parsed.data.status;
    if (!unchanged && !nextStates[currentStatus]?.includes(parsed.data.status)) {
      return NextResponse.json({ error: "That fulfillment status change is not allowed." }, { status: 409 });
    }
    const isSelfDelivery =
      parsed.data.deliveryMode === "self" ||
      isSelfDeliveryCarrier(parsed.data.trackingCarrier) ||
      (parsed.data.status === "delivered" &&
        !parsed.data.trackingNumber &&
        (!order.tracking_number || isSelfDeliveryCarrier(order.tracking_carrier)));

    if (!isSelfDelivery && parsed.data.status === "shipped" && !parsed.data.trackingNumber) {
      return NextResponse.json({ error: "Please enter the Consignment / Tracking ID before marking order shipped via courier, or choose Self / Hand Delivery." }, { status: 400 });
    }

    const carrier = isSelfDelivery
      ? SELF_DELIVERY_CARRIER
      : parsed.data.trackingCarrier || order.tracking_carrier || DEFAULT_COURIER;
    const trackingNum = isSelfDelivery
      ? null
      : parsed.data.trackingNumber || order.tracking_number || null;
    const trackingUrl = isSelfDelivery
      ? null
      : parsed.data.trackingUrl || (trackingNum ? buildTrackingUrl(carrier, trackingNum) || order.tracking_url : null);

    const { data: updatedFulfillment, error: fulfillError } = await adminDb
      .from("seller_fulfillments")
      .upsert({
        seller_id: seller.user.id,
        order_id: id,
        status: parsed.data.status,
        tracking_carrier: carrier,
        tracking_number: trackingNum,
        tracking_url: trackingUrl,
        updated_at: new Date().toISOString(),
      }, { onConflict: "seller_id,order_id" })
      .select("order_id, status, tracking_carrier, tracking_number, tracking_url")
      .maybeSingle();

    if (fulfillError) {
      console.warn("seller_fulfillments upsert fallback notice:", fulfillError);
    }

    // Immediately sync to customer-facing public.orders table so customer sees live tracking!
    await adminDb.from("orders").update({
      status: parsed.data.status,
      tracking_carrier: carrier,
      tracking_number: trackingNum,
      tracking_url: trackingUrl,
      updated_at: new Date().toISOString(),
    }).eq("id", id);

    // If order was marked shipped or delivered, notify customer
    if (parsed.data.status === "shipped") {
      try {
        await sendOrderEmail(id, "shipment_update");
      } catch (emailErr) {
        console.error("Shipment update email deferred:", emailErr);
      }
    } else if (parsed.data.status === "delivered") {
      try {
        await sendOrderEmail(id, "delivered");
      } catch (emailErr) {
        console.error("Delivered email deferred:", emailErr);
      }
    }

    return NextResponse.json({
      fulfillment: updatedFulfillment || {
        order_id: id,
        status: parsed.data.status,
        tracking_carrier: carrier,
        tracking_number: trackingNum,
        tracking_url: trackingUrl,
      },
    });
  } catch (error) {
    console.error("Seller fulfillment update failed", error instanceof Error ? error.message : "Unknown error");
    return NextResponse.json({ error: "Could not update this shipment." }, { status: 503 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const seller = await getActiveSeller();
    if (!seller) {
      return NextResponse.json({ error: "Active seller access is required." }, { status: 403 });
    }

    const { id } = await params;
    const adminDb = createAdminSupabase();

    // Look up order first by UUID or by order_number
    let targetId = id;
    const isValidUuid = z.uuid().safeParse(id).success;
    if (!isValidUuid) {
      const { data: matched } = await adminDb
        .from("orders")
        .select("id")
        .eq("order_number", id)
        .maybeSingle();
      if (!matched) {
        return NextResponse.json({ error: "Order not found." }, { status: 404 });
      }
      targetId = matched.id;
    }

    // Delete related child rows
    await Promise.all([
      adminDb.from("order_items").delete().eq("order_id", targetId),
      adminDb.from("seller_fulfillments").delete().eq("order_id", targetId),
      adminDb.from("return_requests").delete().eq("order_id", targetId),
    ]);

    const { error: delErr } = await adminDb.from("orders").delete().eq("id", targetId);
    if (delErr) {
      console.error("[seller/orders/[id]] DELETE error:", delErr);
      return NextResponse.json({ error: delErr.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, deletedId: targetId });
  } catch (error: any) {
    console.error("[seller/orders/[id]] DELETE exception:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to delete order." },
      { status: 500 }
    );
  }
}
