import Link from "next/link";
import { redirect } from "next/navigation";
import { ExternalLink, ShieldCheck, Store } from "lucide-react";
import AtelierBrandLink from "@/components/atelier-brand-link";
import AdminDashboard, { type AdminOrder, type AdminProduct, type AdminReturnRequest } from "@/components/admin-dashboard";
import type { AdminCustomer, CustomerProductPurchase, CustomerOrderRecord, CustomerAddressRecord, AbandonedCartRecord } from "@/components/admin-customers";
import type { AdminReportOrder } from "@/components/admin-reports";
import AdminReports from "@/components/admin-reports";
import AdminPlayLounge from "@/components/admin-play-lounge";
import AdminSellers, { type AdminSeller, type SellerProduct } from "@/components/admin-sellers";
import AdminCoupons, { type AdminCoupon } from "@/components/admin-coupons";
import SellerBanners from "@/components/seller-banners";
import type { AdminReview } from "@/components/admin-reviews";
import { AdminTopbarAppTools } from "@/components/admin-pwa-controls";
import { listAllPlayLoungePlayers } from "@/lib/play-lounge-server";
import type { PlayLoungePlayerState } from "@/lib/play-lounge";
import { getStoreRole } from "@/lib/supabase/roles";
import { getStorefrontContent } from "@/lib/storefront-content-server";
import { getReviewsShowcaseConfig } from "@/lib/reviews-config-server";
import { getAdminUser } from "@/lib/supabase/admin-user";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { noIndexMetadata } from "@/lib/seo";

export const metadata = noIndexMetadata("Executive Owner Admin - Flovexa Control Center");

export const dynamic = "force-dynamic";
export const revalidate = 0;

const ADMIN_TABS = new Set([
  "overview",
  "orders",
  "products",
  "sellers",
  "customers",
  "returns",
  "reports",
  "play",
  "promotions",
  "reviews",
  "storefront",
] as const);

type AdminTabParam =
  | "overview"
  | "orders"
  | "products"
  | "sellers"
  | "customers"
  | "returns"
  | "reports"
  | "play"
  | "promotions"
  | "reviews"
  | "storefront";

export default async function AdminPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string }>;
}) {
  const user = await getAdminUser();
  if (!user) redirect("/admin/login");

  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const rawTab = resolvedSearchParams?.tab ?? "overview";
  const initialTab: AdminTabParam = ADMIN_TABS.has(rawTab as AdminTabParam)
    ? (rawTab as AdminTabParam)
    : "overview";

  const [storefrontContent, reviewsConfig] = await Promise.all([
    getStorefrontContent(),
    getReviewsShowcaseConfig(),
  ]);
  let products: AdminProduct[] = [];
  let orders: AdminOrder[] = [];
  let returnRequests: AdminReturnRequest[] = [];
  let customers: AdminCustomer[] = [];
  let allAbandonedCarts: AbandonedCartRecord[] = [];
  let reportOrders: AdminReportOrder[] = [];
  let coupons: AdminCoupon[] = [];
  let sellers: AdminSeller[] = [];
  let reviews: AdminReview[] = [];
  let playPlayers: PlayLoungePlayerState[] = [];

  try {
    const supabase = createAdminSupabase();

    const [productResult, orderResult, returnResult, usersResult, couponResult, orderItemsResult, reviewsResult, playPlayersResult] =
      await Promise.all([
        supabase
          .from("products")
          .select("id, slug, name, category, price_paise, compare_at_paise, size, concentration, notes, description, image_url, accent, stock, featured, active, created_at, seller_id")
          .order("created_at", { ascending: false }),
        supabase
          .from("orders")
          .select("id, order_number, customer_name, email, phone, shipping_address, total_paise, status, payment_status, tracking_carrier, tracking_number, tracking_url, created_at, order_items(id, product_id, product_name, size, quantity, line_total_paise, seller_id)")
          .neq("status", "pending_payment")
          .order("created_at", { ascending: false })
          .limit(100),
        supabase
          .from("return_requests")
          .select("id, order_id, user_id, reason, details, status, created_at")
          .order("created_at", { ascending: false })
          .limit(100),
        supabase.auth.admin.listUsers({ page: 1, perPage: 1000 }),
        supabase
          .from("discount_coupons")
          .select("id, code, discount_type, discount_value, minimum_order_paise, maximum_discount_paise, starts_at, expires_at, usage_limit, usage_count, active")
          .order("created_at", { ascending: false })
          .limit(200),
        supabase
          .from("order_items")
          .select("id, product_id, quantity, line_total_paise, seller_id, orders!inner(status)")
          .eq("orders.status", "delivered"),
        supabase
          .from("product_reviews")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(200)
          .then((res) => res, () => ({ data: [], error: null })),
        listAllPlayLoungePlayers(),
      ]);

    reviews = (reviewsResult.data ?? []) as AdminReview[];
    playPlayers = playPlayersResult ?? [];

    // 1. Seller Profiles & Map
    const { data: sellerProfiles } = await supabase
      .from("seller_profiles")
      .select("user_id, store_name, status, admin_note, created_at")
      .order("created_at", { ascending: false })
      .limit(1000);

    const sellerNameMap = new Map<string, string>();
    for (const sp of sellerProfiles ?? []) {
      if (sp.store_name) sellerNameMap.set(sp.user_id, sp.store_name);
    }

    const authUsers = usersResult.data?.users ?? [];
    const usersById = new Map(authUsers.map((item) => [item.id, item]));

    // Build product->seller lookup so delivered sales count even when order_item.seller_id is empty
    const rawProducts = productResult.data ?? [];
    const productSellerMap = new Map<string, string>();
    for (const rp of rawProducts) {
      if (rp.seller_id) productSellerMap.set(rp.id, rp.seller_id);
    }

    // 2. Aggregate delivered sales per product and per seller
    const allOrderItems = orderItemsResult.data ?? [];
    const salesByProductId = new Map<string, { units: number; paise: number }>();
    const salesBySellerId = new Map<string, { units: number; paise: number }>();

    for (const item of allOrderItems) {
      if (item.product_id) {
        const curr = salesByProductId.get(item.product_id) ?? { units: 0, paise: 0 };
        curr.units += item.quantity ?? 1;
        curr.paise += item.line_total_paise ?? 0;
        salesByProductId.set(item.product_id, curr);
      }
      const effectiveSellerId = item.seller_id || (item.product_id ? productSellerMap.get(item.product_id) : null);
      if (effectiveSellerId) {
        const curr = salesBySellerId.get(effectiveSellerId) ?? { units: 0, paise: 0 };
        curr.units += item.quantity ?? 1;
        curr.paise += item.line_total_paise ?? 0;
        salesBySellerId.set(effectiveSellerId, curr);
      }
    }

    // 3. Seller Fulfillments
    const orderIds = (orderResult.data ?? []).map((order) => order.id);
    const sellerFulfillmentResult = orderIds.length
      ? await supabase
          .from("seller_fulfillments")
          .select("order_id, status, tracking_carrier, tracking_number, tracking_url, seller_profiles(store_name)")
          .in("order_id", orderIds)
      : { data: [], error: null };

    if (sellerFulfillmentResult.error) throw sellerFulfillmentResult.error;

    const sellerFulfillmentsByOrder = new Map<string, AdminOrder["seller_fulfillments"]>();
    for (const shipment of sellerFulfillmentResult.data ?? []) {
      const current = sellerFulfillmentsByOrder.get(shipment.order_id) ?? [];
      current.push({
        status: shipment.status,
        tracking_carrier: shipment.tracking_carrier,
        tracking_number: shipment.tracking_number,
        tracking_url: shipment.tracking_url,
        store_name:
          (shipment.seller_profiles as unknown as { store_name: string } | null)?.store_name ?? "Marketplace seller",
      });
      sellerFulfillmentsByOrder.set(shipment.order_id, current);
    }

    // 4. Products with Seller Attribution and Sales
    products = rawProducts.map((item) => {
      const sellerName = item.seller_id
        ? sellerNameMap.get(item.seller_id) || "Marketplace Seller"
        : "Flovexa Official";
      const stats = salesByProductId.get(item.id);

      return {
        id: item.id,
        slug: item.slug,
        name: item.name,
        category: item.category,
        pricePaise: item.price_paise,
        compareAtPaise: item.compare_at_paise ?? undefined,
        size: item.size,
        concentration: item.concentration,
        notes: item.notes,
        description: item.description,
        imageUrl: item.image_url,
        accent: item.accent,
        stock: item.stock,
        featured: item.featured,
        active: item.active,
        createdAt: item.created_at,
        sellerId: item.seller_id,
        sellerName,
        unitsSold: stats?.units ?? 0,
        salesPaise: stats?.paise ?? 0,
      };
    });

    // 5. Orders with Line Items & Seller Names
    if (orderResult.data) {
      orders = orderResult.data.map((order) => {
        const enrichedItems = (order.order_items ?? []).map((item) => ({
          ...item,
          seller_name: item.seller_id
            ? sellerNameMap.get(item.seller_id) || "Marketplace Seller"
            : "Flovexa Official",
        }));

        const shippingAddr = (order.shipping_address as any) || {};
        return {
          ...order,
          discount_paise: (order as any).discount_paise ?? shippingAddr.discount_paise ?? 0,
          coupon_code: (order as any).coupon_code ?? shippingAddr.coupon_code ?? null,
          order_items: enrichedItems,
          seller_fulfillments: sellerFulfillmentsByOrder.get(order.id) ?? [],
        };
      }) as unknown as AdminOrder[];
    }

    coupons = (couponResult.data ?? []) as AdminCoupon[];

    // 6. Sellers with Computed Products and Metrics
    const productsBySellerId = new Map<string, SellerProduct[]>();
    for (const p of rawProducts) {
      if (p.seller_id) {
        const list = productsBySellerId.get(p.seller_id) ?? [];
        list.push({
          id: p.id,
          name: p.name,
          price_paise: p.price_paise,
          stock: p.stock,
          active: p.active,
          image_url: p.image_url,
          category: p.category,
        });
        productsBySellerId.set(p.seller_id, list);
      }
    }

    sellers = (sellerProfiles ?? []).flatMap((profile) => {
      const sellerUser = usersById.get(profile.user_id);
      if (!sellerUser?.email) return [];

      const sellerProds = productsBySellerId.get(profile.user_id) ?? [];
      const sellerSales = salesBySellerId.get(profile.user_id) ?? { units: 0, paise: 0 };
      const totalStock = sellerProds.reduce((sum, p) => sum + (p.stock || 0), 0);
      const sellerDeliveredOrdersCount = orders.filter(
        (o) =>
          o.status === "delivered" &&
          o.order_items.some(
            (it) =>
              it.seller_id === profile.user_id ||
              (it.product_id ? productSellerMap.get(it.product_id) === profile.user_id : false)
          )
      ).length;
      const sellerActiveOrdersCount = orders.filter(
        (o) =>
          !["delivered", "cancelled", "refunded", "pending_payment"].includes(o.status) &&
          o.order_items.some(
            (it) =>
              it.seller_id === profile.user_id ||
              (it.product_id ? productSellerMap.get(it.product_id) === profile.user_id : false)
          )
      ).length;

      return [
        {
          id: sellerUser.id,
          email: sellerUser.email,
          full_name: (sellerUser.user_metadata?.full_name as string | undefined) ?? "",
          phone: (sellerUser.user_metadata?.phone as string | undefined) ?? "",
          store_name: profile.store_name || sellerUser.user_metadata?.store_name || "",
          status: profile.status as AdminSeller["status"],
          created_at: profile.created_at,
          last_sign_in_at: sellerUser.last_sign_in_at ?? null,
          admin_note: profile.admin_note ?? "",
          product_count: sellerProds.length,
          total_stock: totalStock,
          orders_fulfilled: sellerSales.units,
          total_sales_paise: sellerSales.paise,
          delivered_orders_count: sellerDeliveredOrdersCount,
          active_orders_count: sellerActiveOrdersCount,
          products: sellerProds,
        },
      ];
    });

    // 7. Customers & Purchase Frequency Intelligence
    const profileMap = new Map((sellerProfiles ?? []).map((p) => [p.user_id, p]));
    const customerUsers = authUsers.filter((item) => getStoreRole(item) === "customer" && !profileMap.has(item.id));
    const customerUserIds = customerUsers.map((item) => item.id);
    const registeredEmailsSet = new Set(customerUsers.map((item) => item.email?.toLowerCase()).filter(Boolean));

    const [{ data: customerProfiles }, { data: allStoreOrders }] = await Promise.all([
      customerUserIds.length
        ? supabase.from("customer_profiles").select("user_id, full_name, phone, gender, admin_note").in("user_id", customerUserIds)
        : Promise.resolve({ data: [] }),
      supabase
        .from("orders")
        .select("id, order_number, customer_name, email, phone, shipping_address, total_paise, status, payment_status, tracking_carrier, tracking_number, created_at, order_items(id, product_id, product_name, size, quantity, unit_price_paise, line_total_paise)")
        .order("created_at", { ascending: false })
        .limit(2000),
    ]);

    const custProfileMap = new Map((customerProfiles ?? []).map((cp) => [cp.user_id, cp]));

    // Group delivered orders (counted), in-progress paid orders, and cancelled orders by email
    type RawOrderWithItems = NonNullable<typeof allStoreOrders>[number];
    const ordersByEmail = new Map<string, RawOrderWithItems[]>();
    const inProgressOrdersByEmail = new Map<string, RawOrderWithItems[]>();
    const cancelledOrdersByEmail = new Map<string, RawOrderWithItems[]>();
    const abandonedCartsByEmail = new Map<string, number>();
    allAbandonedCarts = [];

    for (const ord of allStoreOrders ?? []) {
      if (!ord.email) continue;
      const em = ord.email.toLowerCase().trim();

      const isDeliveredOrder = ord.status === "delivered";
      const isCancelled = ["cancelled", "refunded"].includes(ord.status);
      const isInProgressPaid =
        !isDeliveredOrder &&
        !isCancelled &&
        (ord.payment_status === "captured" || ["paid", "processing", "shipped"].includes(ord.status));

      if (isCancelled) {
        const list = cancelledOrdersByEmail.get(em) ?? [];
        list.push(ord);
        cancelledOrdersByEmail.set(em, list);
      } else if (isDeliveredOrder) {
        const list = ordersByEmail.get(em) ?? [];
        list.push(ord);
        ordersByEmail.set(em, list);

        const addr = (ord.shipping_address ?? {}) as Record<string, unknown>;
        reportOrders.push({
          id: ord.id,
          order_number: ord.order_number,
          total_paise: ord.total_paise ?? 0,
          payment_status: ord.payment_status,
          status: ord.status,
          created_at: ord.created_at,
          banner_offers: Array.isArray(addr.banner_offers)
            ? addr.banner_offers.filter((x): x is string => typeof x === "string")
            : [],
          coupon_code: typeof addr.coupon_code === "string" ? addr.coupon_code : null,
          discount_paise: typeof addr.discount_paise === "number" ? addr.discount_paise : 0,
          items: (ord.order_items ?? []).map((it) => ({
            product_id: it.product_id,
            product_name: it.product_name,
            size: it.size,
            quantity: it.quantity,
            line_total_paise: it.line_total_paise,
          })),
        });
      } else if (isInProgressPaid) {
        const list = inProgressOrdersByEmail.get(em) ?? [];
        list.push(ord);
        inProgressOrdersByEmail.set(em, list);
      } else if (ord.status === "pending_payment" || ord.payment_status === "created") {
        const currentCount = abandonedCartsByEmail.get(em) ?? 0;
        abandonedCartsByEmail.set(em, currentCount + 1);

        const cleanPhone = (ord.phone || "").replace(/[^0-9]/g, "").replace(/^0/, "");
        const fullPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
        const itemName = ord.order_items?.[0]?.product_name || "Flovexa Fragrance";
        const whatsapp_url = cleanPhone
          ? `https://wa.me/${fullPhone}?text=Hello%20${encodeURIComponent(ord.customer_name || "there")},%20we%20noticed%20you%20added%20${encodeURIComponent(itemName)}%20to%20your%20bag%20on%20Flovexa%20Perfumes.%20Would%20you%20like%20any%20help%20completing%20your%20order?`
          : undefined;

        allAbandonedCarts.push({
          id: ord.id,
          order_number: ord.order_number,
          customer_name: ord.customer_name || "Guest Shopper",
          email: ord.email,
          phone: ord.phone || "",
          total_paise: ord.total_paise || 0,
          created_at: ord.created_at,
          items: (ord.order_items || []).map((it) => ({
            product_name: it.product_name,
            size: it.size,
            quantity: it.quantity,
          })),
          whatsapp_url,
        });
      }
    }

    // Builder function for buyer purchase stats
    function mapOrderRecord(o: RawOrderWithItems): CustomerOrderRecord {
      const addr = (o.shipping_address ?? {}) as Record<string, unknown>;
      const city = typeof addr.city === "string" ? addr.city : "";
      const state = typeof addr.state === "string" ? addr.state : "";
      const pincode = typeof addr.pincode === "string" ? addr.pincode : "";
      return {
        id: o.id,
        order_number: o.order_number,
        total_paise: o.total_paise,
        status: o.status,
        payment_status: o.payment_status,
        created_at: o.created_at,
        coupon_code: typeof addr.coupon_code === "string" ? addr.coupon_code : null,
        discount_paise: typeof addr.discount_paise === "number" ? addr.discount_paise : 0,
        tracking_carrier: o.tracking_carrier ?? null,
        tracking_number: o.tracking_number ?? null,
        address_snippet: [city, state, pincode].filter(Boolean).join(", "),
        items: (o.order_items ?? []).map((i) => ({
          product_name: i.product_name,
          size: i.size,
          quantity: i.quantity,
          line_total_paise: i.line_total_paise ?? (i.unit_price_paise ? i.unit_price_paise * (i.quantity || 1) : 0),
        })),
      };
    }

    function buildBuyerStats(
      deliveredOrders: RawOrderWithItems[],
      cancelledList: RawOrderWithItems[] = [],
      inProgressList: RawOrderWithItems[] = []
    ) {
      const nowMs = Date.now();
      let spent = 0;
      const prodMap = new Map<string, CustomerProductPurchase>();
      const addressMap = new Map<string, CustomerAddressRecord>();

      for (const ord of deliveredOrders ?? []) {
        spent += ord.total_paise ?? 0;

        // Extract and deduplicate delivery address
        const addr = ord.shipping_address as unknown as { line1?: string; line2?: string; city?: string; state?: string; pincode?: string } | null;
        if (addr && addr.line1 && addr.pincode) {
          const aKey = `${addr.line1}_${addr.pincode}`.toLowerCase();
          if (!addressMap.has(aKey)) {
            addressMap.set(aKey, {
              line1: addr.line1,
              line2: addr.line2 ?? "",
              city: addr.city ?? "",
              state: addr.state ?? "",
              pincode: addr.pincode ?? "",
            });
          }
        }

        // Aggregate individual perfumes bought and count how many times each was purchased (only delivered)
        const seenInOrder = new Set<string>();
        for (const item of ord.order_items ?? []) {
          const key = `${item.product_name}___${item.size}`;
          const qty = item.quantity || 1;
          const lineSpent = item.line_total_paise || (item.unit_price_paise ? item.unit_price_paise * qty : 0);
          const existing = prodMap.get(key);
          if (existing) {
            existing.total_quantity += qty;
            existing.total_spent_paise += lineSpent;
            if (!seenInOrder.has(key)) {
              existing.order_count = (existing.order_count ?? 1) + 1;
              seenInOrder.add(key);
            }
            if (new Date(ord.created_at) > new Date(existing.last_purchased_at)) {
              existing.last_purchased_at = ord.created_at;
            }
            if (!existing.first_purchased_at || new Date(ord.created_at) < new Date(existing.first_purchased_at)) {
              existing.first_purchased_at = ord.created_at;
            }
          } else {
            seenInOrder.add(key);
            prodMap.set(key, {
              product_id: item.product_id,
              product_name: item.product_name,
              size: item.size,
              total_quantity: qty,
              order_count: 1,
              total_spent_paise: lineSpent,
              first_purchased_at: ord.created_at,
              last_purchased_at: ord.created_at,
            });
          }
        }
      }

      for (const ord of inProgressList ?? []) {
        const addr = ord.shipping_address as unknown as { line1?: string; line2?: string; city?: string; state?: string; pincode?: string } | null;
        if (addr && addr.line1 && addr.pincode) {
          const aKey = `${addr.line1}_${addr.pincode}`.toLowerCase();
          if (!addressMap.has(aKey)) {
            addressMap.set(aKey, {
              line1: addr.line1,
              line2: addr.line2 ?? "",
              city: addr.city ?? "",
              state: addr.state ?? "",
              pincode: addr.pincode ?? "",
            });
          }
        }
      }

      const products_bought = Array.from(prodMap.values()).sort((a, b) => b.total_quantity - a.total_quantity);
      const addresses = Array.from(addressMap.values());
      const recent_orders: CustomerOrderRecord[] = [...(deliveredOrders ?? []), ...(inProgressList ?? [])]
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .map(mapOrderRecord);
      const cancelled_orders: CustomerOrderRecord[] = (cancelledList ?? []).map(mapOrderRecord);

      const latestOrder = deliveredOrders?.[0];
      const last_order_at = latestOrder ? latestOrder.created_at : null;
      const days_since_last_order = last_order_at
        ? Math.max(0, Math.floor((nowMs - new Date(last_order_at).getTime()) / (1000 * 60 * 60 * 24)))
        : null;

      const order_count = (deliveredOrders ?? []).length;
      const aov_paise = order_count > 0 ? Math.round(spent / order_count) : 0;

      const tier: AdminCustomer["tier"] =
        order_count >= 3 || spent >= 500000
          ? "vip"
          : order_count >= 2
          ? "repeat"
          : order_count === 1
          ? "active"
          : "lead";

      return {
        spent_paise: spent,
        order_count,
        aov_paise,
        last_order_at,
        days_since_last_order,
        tier,
        products_bought,
        recent_orders,
        cancelled_orders,
        addresses,
      };
    }

    // 1. Process all registered member accounts
    const registeredCustomers: AdminCustomer[] = customerUsers.flatMap((u) => {
      if (!u.email) return [];
      const em = u.email.toLowerCase().trim();
      const profile = custProfileMap.get(u.id);
      const userOrders = ordersByEmail.get(em) ?? [];
      const userCancelled = cancelledOrdersByEmail.get(em) ?? [];
      const userInProgress = inProgressOrdersByEmail.get(em) ?? [];
      const stats = buildBuyerStats(userOrders, userCancelled, userInProgress);

      const fullName = profile?.full_name || u.user_metadata?.full_name || userOrders[0]?.customer_name || userInProgress[0]?.customer_name || "";
      const phone = profile?.phone || u.user_metadata?.phone || userOrders[0]?.phone || userInProgress[0]?.phone || "";
      const gender = profile?.gender || u.user_metadata?.gender || "prefer_not_to_say";

      const cleanPhone = phone.replace(/[^0-9]/g, "").replace(/^0/, "");
      const fullPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
      const whatsapp_url = cleanPhone
        ? `https://wa.me/${fullPhone}?text=Hello%20${encodeURIComponent(fullName || "Valued Customer")},%20greetings%20from%20Flovexa%20Perfumes!`
        : undefined;

      return [
        {
          id: u.id,
          email: u.email,
          full_name: fullName,
          phone,
          gender,
          created_at: u.created_at,
          last_sign_in_at: u.last_sign_in_at ?? null,
          admin_note: profile?.admin_note ?? "",
          whatsapp_url,
          in_cart_count: abandonedCartsByEmail.get(em) || 0,
          ...stats,
        },
      ];
    });

    // 2. Include guest buyers who placed orders with emails not in auth.users
    const guestCustomers: AdminCustomer[] = [];
    for (const [em, buyerOrders] of ordersByEmail.entries()) {
      if (registeredEmailsSet.has(em)) continue;
      const latest = buyerOrders[0];
      if (!latest) continue;

      const stats = buildBuyerStats(buyerOrders, cancelledOrdersByEmail.get(em) ?? [], inProgressOrdersByEmail.get(em) ?? []);
      const fullName = latest.customer_name || "";
      const phone = latest.phone || "";

      const cleanPhone = phone.replace(/[^0-9]/g, "").replace(/^0/, "");
      const fullPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
      const whatsapp_url = cleanPhone
        ? `https://wa.me/${fullPhone}?text=Hello%20${encodeURIComponent(fullName || "Valued Customer")},%20greetings%20from%20Flovexa%20Perfumes!`
        : undefined;

      guestCustomers.push({
        id: latest.id,
        email: em,
        full_name: fullName,
        phone,
        created_at: latest.created_at,
        last_sign_in_at: null,
        admin_note: "",
        is_guest: true,
        whatsapp_url,
        in_cart_count: abandonedCartsByEmail.get(em) || 0,
        ...stats,
        tier: stats.tier === "lead" ? "guest" : stats.tier,
      });
    }

    customers = [...registeredCustomers, ...guestCustomers];

    // 8. Returns
    if (returnResult.data?.length) {
      const returnOrderIds = [...new Set(returnResult.data.map((item) => item.order_id))];
      const known = new Map(orders.map((order) => [order.id, order]));
      const missingIds = returnOrderIds.filter((id) => !known.has(id));
      if (missingIds.length) {
        const { data } = await supabase
          .from("orders")
          .select("id, order_number, customer_name, email, total_paise")
          .in("id", missingIds);
        for (const order of data ?? []) known.set(order.id, order as typeof orders[number]);
      }
      returnRequests = returnResult.data.map((item) => ({ ...item, order: known.get(item.order_id) ?? null }));
    }
  } catch (error) {
    console.error("Could not load store admin data", error instanceof Error ? error.message : "Unknown error");
  }

  return (
    <main className="admin-page">
      <header className="admin-topbar">
        <div className="admin-topbar-brand-wrap">
          <AtelierBrandLink href="/store" />
          <span className="admin-role-badge">
            <ShieldCheck size={13} /> MASTER OWNER CONTROL
          </span>
        </div>

        <div className="admin-topbar-actions">
          <AdminTopbarAppTools />

          <Link href="/seller" className="admin-topbar-portal-btn" title="Open Marketplace Seller Central">
            <Store size={13} /> Seller Central
          </Link>

          <Link href="/store" target="_blank" className="admin-topbar-store-btn" title="Visit Live Storefront">
            <ExternalLink size={13} /> Live Store
          </Link>

          <span className="admin-user-email">{user.email}</span>

          <form action="/auth/signout" method="post">
            <button type="submit" className="admin-signout-btn">
              Sign out
            </button>
          </form>
        </div>
      </header>

      <AdminDashboard
        initialTab={initialTab}
        products={products}
        orders={orders}
        returnRequests={returnRequests}
        customers={customers}
        abandonedCarts={allAbandonedCarts}
        sellers={sellers}
        coupons={coupons}
        reviews={reviews}
        reviewsConfig={reviewsConfig}
        couponPanel={<AdminCoupons initialCoupons={coupons} />}
        sellerPanel={
          <AdminSellers
            initialSellers={sellers}
            initialCustomers={customers.map(({ id, email, full_name }) => ({ id, email, full_name }))}
            sellerOrders={orders}
            sellerReturns={returnRequests}
            bannerPanel={
              <SellerBanners
                products={products.map(({ id, name, slug, size, pricePaise, imageUrl }) => ({
                  id,
                  name,
                  slug,
                  size,
                  pricePaise,
                  imageUrl,
                }))}
              />
            }
          />
        }
        reportPanel={<AdminReports orders={reportOrders} now={new Date().toISOString()} />}
        playPanel={<AdminPlayLounge players={playPlayers} orders={reportOrders} />}
        playPlayerCount={playPlayers.length}
        categories={storefrontContent.categories}
        storefrontSettings={storefrontContent.settings}
      />
    </main>
  );
}
