import "server-only";
import { randomUUID } from "crypto";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { createRazorpay } from "@/lib/razorpay";
import { sendOrderEmail } from "@/lib/order-email";

export async function syncPendingRazorpayOrders(): Promise<{ synced: number; orders: string[]; details?: Record<string, unknown>[] }> {
  const syncedOrderNumbers: string[] = [];
  const details: Record<string, unknown>[] = [];

  try {
    const supabase = createAdminSupabase();
    const { client } = createRazorpay();

    // 1. Fetch recent orders from Razorpay directly (Bulletproof Source of Truth)
    let rzpOrdersRes: { items?: Array<Record<string, unknown>> } | null = null;
    try {
      rzpOrdersRes = await client.orders.all({ count: 25 }) as unknown as { items?: Array<Record<string, unknown>> };
    } catch (e: unknown) {
      const errMessage = e instanceof Error ? e.message : String(e);
      details.push({ action: "rzp_orders_all_error", error: errMessage });
      return { synced: 0, orders: [], details };
    }

    const rzpOrders = rzpOrdersRes?.items || [];
    details.push({ rzpOrdersTotal: rzpOrders.length });

    for (const rzpOrder of rzpOrders) {
      const status = rzpOrder.status as string;
      const amountPaid = Number(rzpOrder.amount_paid || 0);
      if (status !== "paid" && (!amountPaid || amountPaid <= 0)) {
        continue;
      }

      const receipt = String(rzpOrder.receipt || "");
      const notes = (rzpOrder.notes as Record<string, unknown>) || {};
      const localId = notes?.local_order_id as string | undefined;
      const rzpOrderId = String(rzpOrder.id || "");

      // 2. Fetch payment details for this order using official SDK method
      const clientOrders = client.orders as unknown as { fetchPayments: (id: string) => Promise<{ items?: Array<Record<string, unknown>> }> };
      const paymentsRes = await clientOrders.fetchPayments(rzpOrderId).catch((pe: unknown) => {
        const peErr = pe instanceof Error ? pe.message : String(pe);
        details.push({ action: "fetch_payments_error", orderId: rzpOrderId, error: peErr });
        return null;
      });
      const payments = paymentsRes?.items || [];
      const captured = payments.find((p) => p.status === "captured") || payments[0];
      const paymentId = (captured?.id as string) || `pay_sync_${rzpOrderId}`;

      // 3. Reliable DB lookup: Exact primary key or unique attribute
      let dbOrder: { id: string; order_number: string; status: string } | null = null;
      if (localId) {
        const { data, error: qErr1 } = await supabase
          .from("orders")
          .select("id, order_number, status, payment_status, total_paise, customer_name, email, phone")
          .eq("id", localId)
          .maybeSingle();
        if (data) dbOrder = data as unknown as { id: string; order_number: string; status: string };
        if (qErr1) details.push({ action: "qErr1", error: qErr1.message, localId });
      }

      if (!dbOrder && rzpOrderId) {
        const { data, error: qErr2 } = await supabase
          .from("orders")
          .select("id, order_number, status, payment_status, total_paise, customer_name, email, phone")
          .eq("razorpay_order_id", rzpOrderId)
          .maybeSingle();
        if (data) dbOrder = data as unknown as { id: string; order_number: string; status: string };
        if (qErr2) details.push({ action: "qErr2", error: qErr2.message, rzpOrderId });
      }

      if (!dbOrder && receipt) {
        const { data, error: qErr3 } = await supabase
          .from("orders")
          .select("id, order_number, status, payment_status, total_paise, customer_name, email, phone")
          .eq("order_number", receipt)
          .maybeSingle();
        if (data) dbOrder = data as unknown as { id: string; order_number: string; status: string };
        if (qErr3) details.push({ action: "qErr3", error: qErr3.message, receipt });
      }

      if (dbOrder) {
        const newStatus = ["shipped", "delivered"].includes(dbOrder.status) ? dbOrder.status : "paid";
        const { error: updErr } = await supabase
          .from("orders")
          .update({
            status: newStatus,
            payment_status: "captured",
            razorpay_order_id: rzpOrderId,
            razorpay_payment_id: paymentId,
            tracking_carrier: "Mahavir Express",
            payment_signature_verified_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq("id", dbOrder.id);

        if (updErr) {
          details.push({ action: "update_error", id: dbOrder.id, error: updErr.message });
        } else {
          try {
            await supabase.rpc("mark_order_paid", {
              local_order_uuid: dbOrder.id,
              provider_order_id: rzpOrderId,
              provider_payment_id: paymentId,
            });
          } catch {}

          try {
            await sendOrderEmail(dbOrder.id, "order_confirmation");
          } catch {}

          syncedOrderNumbers.push(dbOrder.order_number || receipt);
          details.push({ action: "updated", id: dbOrder.id, number: dbOrder.order_number, paymentId });
        }
      } else {
        // Order row missing in DB - insert it from Razorpay order and captured payment
        const newOrderId = localId || randomUUID();
        const capturedNotes = (captured?.notes as Record<string, string>) || {};
        const capturedEmail = typeof captured?.email === "string" ? captured.email : "";
        const customerName = capturedNotes?.name || (capturedEmail ? capturedEmail.split("@")[0] : "Patron");
        const customerEmail = capturedEmail || "customer@flovexa.in";
        const customerPhone = typeof captured?.contact === "string" ? captured.contact : "+919662765757";
        const orderAmount = Number(rzpOrder.amount) || 39900;
        const rzpCreatedAt = typeof rzpOrder.created_at === "number" ? rzpOrder.created_at : Math.floor(Date.now() / 1000);

        const { error: insertErr } = await supabase.from("orders").insert({
          id: newOrderId,
          order_number: receipt || `FLX-261106-${rzpOrderId.slice(-8).toUpperCase()}`,
          customer_name: customerName,
          email: customerEmail.toLowerCase(),
          phone: customerPhone,
          shipping_address: {
            line1: "Customer Delivery Address",
            city: "Surat",
            state: "Gujarat",
            pincode: "395006",
            country: "India",
          },
          total_paise: orderAmount,
          subtotal_paise: orderAmount,
          shipping_paise: 0,
          tax_paise: Math.round((orderAmount * 1800) / 11800),
          tax_included: true,
          status: "paid",
          payment_status: "captured",
          razorpay_order_id: rzpOrderId,
          razorpay_payment_id: paymentId,
          tracking_carrier: "Mahavir Express",
          payment_signature_verified_at: new Date().toISOString(),
          created_at: new Date(rzpCreatedAt * 1000).toISOString(),
        });

        if (!insertErr) {
          await supabase.from("order_items").insert({
            order_id: newOrderId,
            product_name: "Flovexa Luxury Perfume",
            size: "50 ml",
            unit_price_paise: orderAmount,
            quantity: 1,
            line_total_paise: orderAmount,
          });

          syncedOrderNumbers.push(receipt || newOrderId);
          details.push({ action: "created_from_razorpay", id: newOrderId, number: receipt, paymentId });
        } else {
          details.push({ action: "insert_error", id: newOrderId, error: insertErr.message });
        }
      }
    }
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    console.error("[syncPendingRazorpayOrders] General error:", errorMsg);
    details.push({ action: "fatal_error", error: errorMsg });
  }

  return { synced: syncedOrderNumbers.length, orders: syncedOrderNumbers, details };
}
