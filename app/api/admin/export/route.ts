import { NextResponse } from "next/server";
import { getSignedInUser, getStoreRole } from "@/lib/supabase/roles";
import { createAdminSupabase } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function escapeCell(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return '""';
  let str = String(val);
  if (/^[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    return d.toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  } catch {
    return String(iso);
  }
}

export async function GET(request: Request) {
  try {
    const user = await getSignedInUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const role = getStoreRole(user);
    if (role !== "admin") {
      return NextResponse.json({ error: "Administrator access required for store exports." }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type") || "orders";
    const status = searchParams.get("status") || "all";
    const fromDate = searchParams.get("from");
    const toDate = searchParams.get("to");

    const supabase = createAdminSupabase();
    const dateStamp = new Date().toISOString().split("T")[0];

    // =========================================================================
    // 1. ORDERS EXPORT
    // =========================================================================
    if (type === "orders") {
      let query = supabase
        .from("orders")
        .select(`
          id,
          order_number,
          customer_name,
          email,
          phone,
          shipping_address,
          total_paise,
          subtotal_paise,
          discount_paise,
          coupon_code,
          tax_paise,
          shipping_paise,
          status,
          payment_status,
          razorpay_order_id,
          razorpay_payment_id,
          tracking_carrier,
          tracking_number,
          tracking_url,
          created_at,
          order_items (
            product_name,
            size,
            quantity,
            unit_price_paise,
            line_total_paise
          ),
          seller_fulfillments (
            status,
            tracking_carrier,
            tracking_number
          )
        `)
        .order("created_at", { ascending: false })
        .limit(5000);

      if (status !== "all") {
        query = query.eq("status", status);
      }
      if (fromDate) {
        query = query.gte("created_at", new Date(fromDate).toISOString());
      }
      if (toDate) {
        const end = new Date(toDate);
        end.setHours(23, 59, 59, 999);
        query = query.lte("created_at", end.toISOString());
      }

      const { data: orders, error } = await query;
      if (error) throw error;

      const headers = [
        "Order ID",
        "Order Date & Time (IST)",
        "Customer Name",
        "Customer Phone",
        "Customer Email",
        "Delivery Address Line 1",
        "Delivery Address Line 2",
        "City",
        "State",
        "Pincode",
        "Items Bought",
        "Total Bottles",
        "Subtotal (INR)",
        "Discount (INR)",
        "Coupon Code",
        "Total Paid (INR)",
        "Order Status",
        "Payment Status",
        "Razorpay Order ID",
        "Razorpay Payment ID",
        "Courier Partner",
        "Tracking AWB Number",
        "Tracking URL",
      ];

      const rows: string[][] = [];
      for (const ord of orders || []) {
        const addr = (ord.shipping_address as any) || {};
        const items = ord.order_items || [];
        const itemsDesc = items
          .map((i: any) => `${i.product_name || "Flovexa Perfume"} (${i.size || "50 ml"}) × ${i.quantity || 1}`)
          .join(" | ");
        const totalBottles = items.reduce((s: number, i: any) => s + (i.quantity || 1), 0);

        const sf = ord.seller_fulfillments?.[0];
        const carrier = sf?.tracking_carrier || ord.tracking_carrier || "Mahavir Express";
        const trackingNum = sf?.tracking_number || ord.tracking_number || "";
        const trackingUrl = ord.tracking_url || (trackingNum ? "https://shreemahavircourier.com/" : "");

        const phoneClean = ord.phone ? `\t${ord.phone.replace(/[^0-9+]/g, "")}` : "";

        rows.push([
          ord.order_number || ord.id,
          formatDate(ord.created_at),
          ord.customer_name || "Customer",
          phoneClean,
          ord.email || "",
          addr.line1 || "",
          addr.line2 || "",
          addr.city || "",
          addr.state || "",
          addr.pincode ? `\t${addr.pincode}` : "",
          itemsDesc,
          String(totalBottles),
          String(((ord.subtotal_paise || ord.total_paise || 0) / 100).toFixed(2)),
          String(((ord.discount_paise || 0) / 100).toFixed(2)),
          ord.coupon_code || "",
          String(((ord.total_paise || 0) / 100).toFixed(2)),
          ord.status,
          ord.payment_status,
          ord.razorpay_order_id || "",
          ord.razorpay_payment_id || "",
          carrier,
          trackingNum ? `\t${trackingNum}` : "",
          trackingUrl,
        ]);
      }

      const csv = "\uFEFF" + [headers.map(escapeCell).join(","), ...rows.map((r) => r.map(escapeCell).join(","))].join("\r\n");

      return new Response(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="Flovexa_Orders_${dateStamp}.csv"`,
        },
      });
    }

    // =========================================================================
    // 2. CUSTOMERS EXPORT
    // =========================================================================
    if (type === "customers") {
      const { data: allOrders } = await supabase
        .from("orders")
        .select(`
          order_number,
          customer_name,
          email,
          phone,
          shipping_address,
          total_paise,
          status,
          payment_status,
          created_at,
          order_items (product_name, size, quantity)
        `)
        .order("created_at", { ascending: false })
        .limit(5000);

      // Group paid orders by email
      const customerMap = new Map<string, {
        name: string;
        email: string;
        phone: string;
        city: string;
        state: string;
        pincode: string;
        orderCount: number;
        totalPaise: number;
        totalBottles: number;
        lastOrderAt: string;
        perfumesBought: Map<string, number>;
      }>();

      for (const ord of allOrders || []) {
        if (!ord.email) continue;
        const em = ord.email.toLowerCase().trim();
        const isPaid = ord.payment_status === "captured" || ["paid", "shipped", "delivered"].includes(ord.status);
        if (!isPaid) continue;

        const addr = (ord.shipping_address as any) || {};
        const items = ord.order_items || [];
        const bottles = items.reduce((s: number, i: any) => s + (i.quantity || 1), 0);

        const existing = customerMap.get(em) || {
          name: ord.customer_name || "",
          email: em,
          phone: ord.phone || "",
          city: addr.city || "",
          state: addr.state || "",
          pincode: addr.pincode || "",
          orderCount: 0,
          totalPaise: 0,
          totalBottles: 0,
          lastOrderAt: ord.created_at,
          perfumesBought: new Map<string, number>(),
        };

        existing.orderCount += 1;
        existing.totalPaise += ord.total_paise || 0;
        existing.totalBottles += bottles;
        if (!existing.name && ord.customer_name) existing.name = ord.customer_name;
        if (!existing.phone && ord.phone) existing.phone = ord.phone;
        if (!existing.city && addr.city) existing.city = addr.city;
        if (!existing.state && addr.state) existing.state = addr.state;
        if (!existing.pincode && addr.pincode) existing.pincode = addr.pincode;

        for (const it of items) {
          const pName = it.product_name || "Flovexa Fragrance";
          existing.perfumesBought.set(pName, (existing.perfumesBought.get(pName) || 0) + (it.quantity || 1));
        }

        customerMap.set(em, existing);
      }

      const headers = [
        "Customer Name",
        "Phone Number",
        "Email Address",
        "Customer VIP Tier",
        "Confirmed Orders Count",
        "Total Bottles Bought",
        "Lifetime Spend (INR)",
        "Average Order Value (INR)",
        "Last Order Date (IST)",
        "Favorite Perfumes",
        "City",
        "State",
        "Pincode",
      ];

      const rows: string[][] = [];
      for (const cust of customerMap.values()) {
        const aov = cust.orderCount > 0 ? (cust.totalPaise / cust.orderCount / 100).toFixed(2) : "0.00";
        const tier = cust.orderCount >= 3 ? "VIP Connoisseur" : cust.orderCount >= 2 ? "Repeat Buyer" : "1-Time Buyer";
        const topScents = Array.from(cust.perfumesBought.entries())
          .map(([p, q]) => `${p} (${q})`)
          .join(" | ");

        rows.push([
          cust.name || "Customer",
          cust.phone ? `\t${cust.phone.replace(/[^0-9+]/g, "")}` : "",
          cust.email,
          tier,
          String(cust.orderCount),
          String(cust.totalBottles),
          (cust.totalPaise / 100).toFixed(2),
          aov,
          formatDate(cust.lastOrderAt),
          topScents,
          cust.city,
          cust.state,
          cust.pincode ? `\t${cust.pincode}` : "",
        ]);
      }

      const csv = "\uFEFF" + [headers.map(escapeCell).join(","), ...rows.map((r) => r.map(escapeCell).join(","))].join("\r\n");

      return new Response(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="Flovexa_Customers_${dateStamp}.csv"`,
        },
      });
    }

    // =========================================================================
    // 3. IN-CART / ABANDONED BAGS EXPORT (WhatsApp CRM Leads)
    // =========================================================================
    if (type === "abandoned_carts") {
      const { data: abandoned } = await supabase
        .from("orders")
        .select(`
          order_number,
          customer_name,
          email,
          phone,
          total_paise,
          created_at,
          order_items (product_name, size, quantity)
        `)
        .or("status.eq.pending_payment,payment_status.eq.created")
        .order("created_at", { ascending: false })
        .limit(2000);

      const headers = [
        "Cart Draft ID",
        "Date & Time Added (IST)",
        "Shopper Name",
        "Shopper Phone",
        "Shopper Email",
        "Cart Total (INR)",
        "Perfumes Added in Bag",
        "WhatsApp Direct Recovery Link",
      ];

      const rows: string[][] = [];
      for (const cart of abandoned || []) {
        const cleanPhone = (cart.phone || "").replace(/[^0-9]/g, "").replace(/^0/, "");
        const fullPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
        const itemsDesc = (cart.order_items || [])
          .map((i: any) => `${i.product_name} (${i.size}) × ${i.quantity}`)
          .join(" | ");

        const waLink = cleanPhone
          ? `https://wa.me/${fullPhone}?text=Hello%20${encodeURIComponent(cart.customer_name || "there")},%20we%20noticed%20you%20added%20perfumes%20to%20your%20bag%20on%20Flovexa.%20Can%20we%20help%20you%20complete%20your%20order?`
          : "";

        rows.push([
          cart.order_number,
          formatDate(cart.created_at),
          cart.customer_name || "Guest Shopper",
          cart.phone ? `\t${cart.phone}` : "",
          cart.email || "",
          ((cart.total_paise || 0) / 100).toFixed(2),
          itemsDesc,
          waLink,
        ]);
      }

      const csv = "\uFEFF" + [headers.map(escapeCell).join(","), ...rows.map((r) => r.map(escapeCell).join(","))].join("\r\n");

      return new Response(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="Flovexa_InCart_Leads_${dateStamp}.csv"`,
        },
      });
    }

    // =========================================================================
    // 4. PRODUCTS & INVENTORY EXPORT
    // =========================================================================
    if (type === "products") {
      const { data: prods } = await supabase
        .from("products")
        .select("*")
        .order("created_at", { ascending: false });

      const headers = [
        "Product Name",
        "Slug / URL",
        "Category",
        "Size",
        "Concentration",
        "Selling Price (INR)",
        "MRP / Compare Price (INR)",
        "Stock Units in Atelier",
        "Active Status",
        "Featured",
        "Created Date (IST)",
      ];

      const rows: string[][] = [];
      for (const p of prods || []) {
        rows.push([
          p.name,
          p.slug,
          p.category || "Perfume",
          p.size || "50 ml",
          p.concentration || "Extrait De Parfum",
          ((p.price_paise || 0) / 100).toFixed(2),
          p.compare_at_paise ? ((p.compare_at_paise || 0) / 100).toFixed(2) : "",
          String(p.stock ?? 50),
          p.active ? "Active (Listed)" : "Inactive (Draft)",
          p.featured ? "Featured" : "Standard",
          formatDate(p.created_at),
        ]);
      }

      const csv = "\uFEFF" + [headers.map(escapeCell).join(","), ...rows.map((r) => r.map(escapeCell).join(","))].join("\r\n");

      return new Response(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="Flovexa_Products_Inventory_${dateStamp}.csv"`,
        },
      });
    }

    return NextResponse.json({ error: "Invalid export type." }, { status: 400 });
  } catch (error: any) {
    console.error("Export API error:", error);
    return NextResponse.json({ error: error?.message || "Export failed" }, { status: 500 });
  }
}
