"use client";

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Boxes,
  Box,
  Check,
  ChevronRight,
  CircleDollarSign,
  Clock,
  Crown,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  Gamepad2,
  Globe,
  ImagePlus,
  LayoutDashboard,
  Menu,
  Package,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  Tag,
  Trash2,
  TrendingUp,
  Undo2,
  Users,
  UsersRound,
  Handshake,
  Truck,
  X,
} from "lucide-react";
import { generateDefaultSku, type Product } from "@/lib/products";
import { PRODUCT_IMAGE_SPEC, standardizeProductImageToWebP } from "@/lib/image-standardizer";
import { DEFAULT_COURIER, MAHAVIR_TRACKING_PORTAL, SELF_DELIVERY_CARRIER, isSelfDeliveryCarrier } from "@/lib/delivery";
import AdminCustomers, { type AdminCustomer, type AbandonedCartRecord } from "@/components/admin-customers";
import AdminStorefront from "@/components/admin-storefront";
import AdminReviews, { type AdminReview } from "@/components/admin-reviews";
import { AdminMobileInstallBanner } from "@/components/admin-pwa-controls";
import type { AdminCoupon } from "@/components/admin-coupons";
import type { AdminSeller } from "@/components/admin-sellers";
import type { StorefrontSettings } from "@/lib/storefront-content";
import type { ReviewsShowcaseConfig } from "@/lib/reviews-config";
import ShippingLabelModal, { type ShippingLabelOrder } from "@/components/shipping-label-modal";
import ExcelExportModal from "@/components/excel-export-modal";

export type AdminProduct = Product & {
  stock: number;
  createdAt: string;
  sellerId?: string | null;
  sellerName?: string;
  unitsSold?: number;
  salesPaise?: number;
};

export type AdminOrder = {
  id: string;
  order_number: string;
  customer_name: string;
  email: string;
  phone: string;
  shipping_address: { line1: string; line2?: string; city: string; state: string; pincode: string };
  total_paise: number;
  discount_paise: number;
  coupon_code: string | null;
  status: string;
  payment_status: string;
  tracking_carrier: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  created_at: string;
  order_items: {
    id?: string;
    product_id?: string | null;
    product_name: string;
    size: string;
    quantity: number;
    sku?: string;
    unit_price_paise?: number;
    line_total_paise?: number;
    seller_id?: string | null;
    seller_name?: string;
  }[];
  seller_fulfillments: {
    status: string;
    tracking_carrier: string | null;
    tracking_number: string | null;
    tracking_url: string | null;
    store_name: string;
  }[];
};

export type AdminReturnRequest = {
  id: string;
  order_id: string;
  user_id: string;
  reason: string;
  details: string;
  status: string;
  created_at: string;
  order: { order_number: string; customer_name: string; email: string; total_paise: number } | null;
};

const money = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(paise / 100);

const blank = {
  name: "",
  slug: "",
  category: "Unisex",
  price: "",
  compareAtPrice: "",
  size: "50 ml",
  concentration: "Eau de Parfum",
  notes: "",
  description: "",
  imageUrl: "",
  accent: "#ad7045",
  stock: "0",
  featured: false,
  active: false,
};

const slugFromName = (value: string) =>
  value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 140);

export type AdminTab =
  | "overview"
  | "orders"
  | "products"
  | "sellers"
  | "customers"
  | "returns"
  | "reports"
  | "play"
  | "storefront"
  | "promotions"
  | "reviews";

export default function AdminDashboard({
  initialTab = "overview",
  products: initialProducts,
  orders: initialOrders,
  returnRequests: initialReturns,
  customers,
  abandonedCarts = [],
  sellers,
  coupons,
  couponPanel,
  sellerPanel,
  reportPanel,
  playPanel,
  playPlayerCount = 0,
  reviews = [],
  reviewsConfig,
  reviewPanel,
  categories,
  storefrontSettings,
}: {
  initialTab?: AdminTab;
  products: AdminProduct[];
  orders: AdminOrder[];
  returnRequests: AdminReturnRequest[];
  customers: AdminCustomer[];
  abandonedCarts?: AbandonedCartRecord[];
  sellers: AdminSeller[];
  coupons: AdminCoupon[];
  couponPanel: ReactNode;
  sellerPanel: ReactNode;
  reportPanel: ReactNode;
  playPanel?: ReactNode;
  playPlayerCount?: number;
  reviews?: AdminReview[];
  reviewsConfig?: ReviewsShowcaseConfig;
  reviewPanel?: ReactNode;
  categories: string[];
  storefrontSettings: StorefrontSettings;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<AdminTab>(initialTab);
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);

  function switchTab(nextTab: AdminTab) {
    setTab(nextTab);
    setMessage("");
    setMoreSheetOpen(false);
    if (typeof window !== "undefined") {
      const targetUrl = nextTab === "overview" ? "/admin" : `/admin?tab=${nextTab}`;
      window.history.replaceState(null, "", targetUrl);
      if (window.innerWidth <= 768) {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    }
  }
  const [products, setProducts] = useState(initialProducts);
  const [orders, setOrders] = useState(initialOrders);
  const [returnRequests, setReturnRequests] = useState(initialReturns);

  useEffect(() => {
    setOrders(initialOrders);
  }, [initialOrders]);

  useEffect(() => {
    setProducts(initialProducts);
  }, [initialProducts]);

  useEffect(() => {
    setReturnRequests(initialReturns);
  }, [initialReturns]);

  // Non-blocking background sync for Razorpay & Mahavir Courier (throttled to 2 min)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const lastSync = Number(window.sessionStorage.getItem("flovexa_last_bg_sync") || "0");
    if (Date.now() - lastSync < 120_000) return;
    window.sessionStorage.setItem("flovexa_last_bg_sync", String(Date.now()));
    let cancelled = false;
    void fetch("/api/orders/sync", { method: "POST" })
      .then((res) => (res.ok ? res.json() : null))
      .then((syncData) => {
        if (
          !cancelled &&
          syncData &&
          ((syncData.orders?.synced ?? 0) > 0 || (syncData.delivery?.deliveredCount ?? 0) > 0)
        ) {
          router.refresh();
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [router]);
  const [selected, setSelected] = useState<AdminProduct | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(blank);
  const [slugTouched, setSlugTouched] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [deletingProductId, setDeletingProductId] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportModalType, setExportModalType] = useState<"orders" | "customers" | "abandoned_carts" | "products">("orders");

  // Search & Filter States
  const [productSearch, setProductSearch] = useState("");
  const [productSellerFilter, setProductSellerFilter] = useState("all");
  const [productStockFilter, setProductStockFilter] = useState("all");
  const [orderSearch, setOrderSearch] = useState("");
  const [orderFilter, setOrderFilter] = useState<
    "active" | "completed" | "paid" | "processing" | "shipped" | "delivered" | "cancelled" | "refunded" | "pending_payment" | "all"
  >("active");

  const [shipments, setShipments] = useState<
    Record<string, { trackingCarrier: string; trackingNumber: string; trackingUrl: string }>
  >({});
  const [deliveryModes, setDeliveryModes] = useState<Record<string, "courier" | "self">>({});
  const [syncingOrderId, setSyncingOrderId] = useState<string | null>(null);
  const [selectedLabelOrders, setSelectedLabelOrders] = useState<ShippingLabelOrder[] | null>(null);
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [brokenImageIds, setBrokenImageIds] = useState<Record<string, boolean>>({});

  function toggleSelectOrder(orderId: string) {
    setSelectedOrderIds((prev) =>
      prev.includes(orderId) ? prev.filter((id) => id !== orderId) : [...prev, orderId]
    );
  }

  function handleSelectAllVisibleOrders() {
    const visibleIds = filteredOrders.map((o) => o.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedOrderIds.includes(id));
    if (allSelected) {
      setSelectedOrderIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedOrderIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  }

  function handleOpenBatchPrint(customOrders?: typeof filteredOrders) {
    const targetOrders = customOrders || filteredOrders.filter((o) => selectedOrderIds.includes(o.id));
    if (targetOrders.length === 0) return;
    setSelectedLabelOrders(targetOrders);
  }

  // Key Calculations for Overview Cockpit (only delivered orders are counted)
  const deliveredOnlyOrders = useMemo(
    () => orders.filter((order) => order.status === "delivered"),
    [orders]
  );
  const paidTotal = useMemo(
    () => deliveredOnlyOrders.reduce((sum, order) => sum + order.total_paise, 0),
    [deliveredOnlyOrders]
  );
  const totalStock = useMemo(() => products.reduce((sum, item) => sum + item.stock, 0), [products]);
  const activeProducts = useMemo(() => products.filter((item) => item.active), [products]);
  const lowStockProducts = useMemo(() => products.filter((item) => item.stock <= 10), [products]);
  const outOfStockProducts = useMemo(() => products.filter((item) => item.stock === 0), [products]);

  const unfulfilledOrders = useMemo(
    () => orders.filter((order) => order.status === "paid" || order.status === "processing"),
    [orders]
  );
  const pendingSellers = useMemo(
    () => sellers.filter((s) => s.status === "suspended" && s.admin_note?.includes("PENDING_APPROVAL")),
    [sellers]
  );
  const activeSellers = useMemo(() => sellers.filter((s) => s.status === "active"), [sellers]);
  const openReturns = useMemo(
    () => returnRequests.filter((item) => item.status === "requested" || item.status === "under_review"),
    [returnRequests]
  );
  const leadCustomers = useMemo(() => customers.filter((c) => c.tier === "lead"), [customers]);
  const topCustomers = useMemo(() => {
    return [...customers]
      .filter((c) => c.order_count > 0)
      .sort((a, b) => b.spent_paise - a.spent_paise)
      .slice(0, 4);
  }, [customers]);

  // Filtered Products
  const filteredProducts = useMemo(() => {
    return products.filter((item) => {
      // Search
      const searchMatch =
        !productSearch.trim() ||
        `${item.name} ${item.slug} ${item.category} ${item.sellerName ?? ""}`
          .toLowerCase()
          .includes(productSearch.toLowerCase());
      if (!searchMatch) return false;

      // Seller filter
      if (productSellerFilter === "flovexa" && item.sellerId) return false;
      if (productSellerFilter !== "all" && productSellerFilter !== "flovexa") {
        if (item.sellerName !== productSellerFilter) return false;
      }

      // Stock filter
      if (productStockFilter === "low" && (item.stock > 10 || item.stock === 0)) return false;
      if (productStockFilter === "out" && item.stock !== 0) return false;
      if (productStockFilter === "in" && item.stock <= 10) return false;

      return true;
    });
  }, [products, productSearch, productSellerFilter, productStockFilter]);

  // Order queue counts (Active vs Completed)
  const isCompletedAdminOrder = (order: AdminOrder) =>
    order.status === "delivered" || order.status === "cancelled" || order.status === "refunded";

  const activeOrdersCount = useMemo(
    () => orders.filter((order) => !isCompletedAdminOrder(order) && order.status !== "pending_payment").length,
    [orders]
  );
  const completedOrdersCount = useMemo(
    () => orders.filter((order) => isCompletedAdminOrder(order)).length,
    [orders]
  );
  const deliveredOrdersCount = useMemo(
    () => orders.filter((order) => order.status === "delivered").length,
    [orders]
  );
  const cancelledOrdersCount = useMemo(
    () => orders.filter((order) => order.status === "cancelled" || order.status === "refunded").length,
    [orders]
  );
  const paidOrdersCount = useMemo(
    () => orders.filter((order) => order.status === "paid").length,
    [orders]
  );
  const processingOrdersCount = useMemo(
    () => orders.filter((order) => order.status === "processing").length,
    [orders]
  );
  const shippedOrdersCount = useMemo(
    () => orders.filter((order) => order.status === "shipped").length,
    [orders]
  );

  // Filtered Orders
  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      if (orderFilter === "active") {
        if (isCompletedAdminOrder(order) || order.status === "pending_payment") return false;
      } else if (orderFilter === "completed") {
        if (!isCompletedAdminOrder(order)) return false;
      } else if (orderFilter === "cancelled") {
        if (order.status !== "cancelled" && order.status !== "refunded") return false;
      } else if (orderFilter !== "all" && order.status !== orderFilter) {
        return false;
      }
      if (orderSearch.trim()) {
        const q = orderSearch.toLowerCase().trim();
        const cleanQ = q.replace(/^#/, "");
        const matches =
          order.order_number.toLowerCase().includes(cleanQ) ||
          order.id.toLowerCase().includes(cleanQ) ||
          order.customer_name.toLowerCase().includes(q) ||
          order.email.toLowerCase().includes(q) ||
          order.phone.includes(cleanQ);
        if (!matches) return false;
      }
      return true;
    });
  }, [orders, orderFilter, orderSearch]);

  // Unique seller names for product filter dropdown
  const uniqueSellerNames = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) {
      if (p.sellerName && p.sellerName !== "Flovexa Official") {
        set.add(p.sellerName);
      }
    }
    return Array.from(set);
  }, [products]);

  // Top products by units sold
  const topProducts = useMemo(() => {
    return [...products]
      .filter((p) => (p.unitsSold ?? 0) > 0)
      .sort((a, b) => (b.unitsSold ?? 0) - (a.unitsSold ?? 0))
      .slice(0, 5);
  }, [products]);

  function openProduct(product?: AdminProduct) {
    setFormOpen(true);
    setSelected(product ?? null);
    setSlugTouched(Boolean(product));
    setForm(
      product
        ? {
            name: product.name,
            slug: product.slug,
            category: product.category,
            price: (product.pricePaise / 100).toFixed(2),
            compareAtPrice: product.compareAtPaise ? (product.compareAtPaise / 100).toFixed(2) : "",
            size: product.size,
            concentration: product.concentration,
            notes: product.notes.join(", "),
            description: product.description,
            imageUrl: product.imageUrl ?? "",
            accent: product.accent,
            stock: String(product.stock),
            featured: product.featured,
            active: product.active,
          }
        : {
            ...blank,
            category: categories.includes("Unisex") ? "Unisex" : categories[0] ?? "Unisex",
          }
    );
    setMessage("");
  }

  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/products", {
        method: selected ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          price: Number(form.price),
          compareAtPrice: form.compareAtPrice ? Number(form.compareAtPrice) : null,
          id: selected?.id,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not save product.");
      if (selected) {
        setProducts((current) =>
          current.map((item) => (item.id === result.product.id ? { ...result.product, sellerName: item.sellerName } : item))
        );
      } else {
        setProducts((current) => [{ ...result.product, sellerName: "Flovexa Official" }, ...current]);
      }
      setMessage("Perfume saved successfully.");
      setSelected(null);
      setFormOpen(false);
      setForm(blank);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save product.");
    } finally {
      setBusy(false);
    }
  }

  async function uploadProductImage(file?: File) {
    if (!file) return;
    setUploadingImage(true);
    setMessage("");
    try {
      const preparedFile = await standardizeProductImageToWebP(
        file,
        PRODUCT_IMAGE_SPEC.width
      );
      const body = new FormData();
      body.append("image", preparedFile);
      const response = await fetch("/api/admin/products/image", { method: "POST", body });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not upload this image.");
      setForm((current) => ({ ...current, imageUrl: result.imageUrl }));
      setMessage("Product photo optimized (1200×1200 WebP) & uploaded.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not upload this image.");
    } finally {
      setUploadingImage(false);
    }
  }

  async function toggleProduct(product: AdminProduct) {
    const response = await fetch("/api/admin/products", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: product.id,
        name: product.name,
        slug: product.slug,
        category: product.category,
        price: product.pricePaise / 100,
        compareAtPrice: product.compareAtPaise ? product.compareAtPaise / 100 : null,
        size: product.size,
        concentration: product.concentration,
        notes: product.notes.join(", "),
        description: product.description,
        imageUrl: product.imageUrl ?? "",
        accent: product.accent,
        stock: product.stock,
        featured: product.featured,
        active: !product.active,
      }),
    });
    const result = await response.json();
    if (response.ok) {
      setProducts((current) =>
        current.map((item) => (item.id === product.id ? { ...result.product, sellerName: item.sellerName } : item))
      );
    } else {
      setMessage(result.error ?? "Could not update product.");
    }
  }

  async function deleteProduct(product: AdminProduct) {
    if (!window.confirm(`Permanently delete ${product.name}? Products with order history cannot be deleted.`)) return;
    setDeletingProductId(product.id);
    setMessage("");
    try {
      const response = await fetch("/api/admin/products", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: product.id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not delete this perfume.");
      setProducts((current) => current.filter((item) => item.id !== product.id));
      setMessage(`${product.name} was deleted.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not delete this perfume.");
    } finally {
      setDeletingProductId(null);
    }
  }

  function deliveryModeForOrder(order: AdminOrder): "courier" | "self" {
    if (deliveryModes[order.id]) return deliveryModes[order.id];
    return isSelfDeliveryCarrier(order.tracking_carrier) ? "self" : "courier";
  }

  async function updateOrder(
    order: AdminOrder,
    status = order.status,
    overrideMode?: "courier" | "self"
  ) {
    const mode = overrideMode ?? deliveryModeForOrder(order);
    const values = shipments[order.id] ?? {
      trackingCarrier: order.tracking_carrier || DEFAULT_COURIER,
      trackingNumber: order.tracking_number ?? "",
      trackingUrl: isSelfDeliveryCarrier(order.tracking_carrier) ? "" : (order.tracking_url || MAHAVIR_TRACKING_PORTAL),
    };
    const isSelf = mode === "self" || isSelfDeliveryCarrier(values.trackingCarrier);
    const response = await fetch(`/api/admin/orders/${order.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status,
        deliveryMode: isSelf ? "self" : "courier",
        trackingCarrier: isSelf ? SELF_DELIVERY_CARRIER : (values.trackingCarrier || DEFAULT_COURIER),
        trackingNumber: isSelf ? "" : values.trackingNumber,
        trackingUrl: isSelf ? "" : (values.trackingUrl || MAHAVIR_TRACKING_PORTAL),
      }),
    });
    const result = await response.json();
    if (response.ok) {
      setOrders((current) => current.map((item) => (item.id === order.id ? result.order : item)));
      setMessage(
        isSelf && status === "delivered"
          ? `Order ${order.order_number} marked as Hand-Delivered (Self).`
          : isSelf && status === "shipped"
            ? `Order ${order.order_number} marked Out for Hand Delivery (No Tracking ID).`
            : `Fulfillment for order ${order.order_number} updated.`
      );
    } else {
      setMessage(result.error ?? "Could not update order.");
    }
  }

  async function syncAdminOrderTracking(order: AdminOrder) {
    setSyncingOrderId(order.id);
    setMessage("");
    try {
      const response = await fetch("/api/orders/track-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: order.id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not sync Mahavir tracking.");
      if (result.status === "delivered") {
        setOrders((current) =>
          current.map((item) => (item.id === order.id ? { ...item, status: "delivered" } : item))
        );
        setMessage(`Order ${order.order_number} confirmed DELIVERED by Mahavir Express.`);
      } else {
        setMessage(result.message || `Order ${order.order_number} is still in transit (${order.tracking_number || "Mahavir Express"}).`);
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not sync Mahavir tracking.");
    } finally {
      setSyncingOrderId(null);
    }
  }

  async function updateReturn(item: AdminReturnRequest, status: "under_review" | "approved" | "declined") {
    setMessage("");
    const response = await fetch(`/api/admin/returns/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const result = await response.json();
    if (response.ok) {
      setReturnRequests((current) =>
        current.map((request) => (request.id === item.id ? { ...request, status: result.returnRequest.status } : request))
      );
      setMessage(`Return request for ${item.order?.order_number ?? "the order"} updated.`);
    } else {
      setMessage(result.error ?? "Could not update this return request.");
    }
  }

  return (
    <div className="admin-shell">
      {/* LUXURY ADMIN SIDEBAR */}
      <aside className="admin-sidebar">
        <div className="admin-sidebar-label">CONTROL CENTER</div>

        <button
          className={tab === "overview" ? "active" : ""}
          onClick={() => switchTab("overview")}
        >
          <LayoutDashboard size={16} /> Overview
        </button>

        <button
          className={tab === "orders" ? "active" : ""}
          onClick={() => switchTab("orders")}
        >
          <ShoppingBag size={16} /> Orders
          {unfulfilledOrders.length > 0 && (
            <span style={{ background: "#92734c", color: "#fff", padding: "1px 6px", borderRadius: 9999 }}>
              {unfulfilledOrders.length}
            </span>
          )}
        </button>

        <button
          className={tab === "products" ? "active" : ""}
          onClick={() => switchTab("products")}
        >
          <Box size={16} /> Products <span>{products.length}</span>
        </button>

        <button
          className={tab === "sellers" ? "active" : ""}
          onClick={() => switchTab("sellers")}
        >
          <UsersRound size={16} /> Sellers
          {pendingSellers.length > 0 ? (
            <span style={{ background: "#c2410c", color: "#fff", padding: "1px 6px", borderRadius: 9999 }}>
              {pendingSellers.length}
            </span>
          ) : (
            <span>{sellers.length}</span>
          )}
        </button>

        <button
          className={tab === "customers" ? "active" : ""}
          onClick={() => switchTab("customers")}
        >
          <Users size={16} /> Customers <span>{customers.length}</span>
        </button>

        <button
          className={tab === "returns" ? "active" : ""}
          onClick={() => switchTab("returns")}
        >
          <Undo2 size={16} /> Returns
          {openReturns.length > 0 && (
            <span style={{ background: "#b45309", color: "#fff", padding: "1px 6px", borderRadius: 9999 }}>
              {openReturns.length}
            </span>
          )}
        </button>

        <button
          className={tab === "reports" ? "active" : ""}
          onClick={() => switchTab("reports")}
        >
          <TrendingUp size={16} /> Sales &amp; Offer Graphs
        </button>

        <button
          className={tab === "play" ? "active" : ""}
          onClick={() => switchTab("play")}
        >
          <Gamepad2 size={16} /> Play Challenge <span>{playPlayerCount}</span>
        </button>

        <button
          className={tab === "promotions" ? "active" : ""}
          onClick={() => switchTab("promotions")}
        >
          <Tag size={16} /> Promotions <span>{coupons.length}</span>
        </button>

        <button
          className={tab === "reviews" ? "active" : ""}
          onClick={() => switchTab("reviews")}
        >
          <Star size={16} /> Reviews <span>{reviews.length}</span>
        </button>

        <button
          className={tab === "storefront" ? "active" : ""}
          onClick={() => switchTab("storefront")}
        >
          Storefront
        </button>

        <div className="admin-sidebar-bottom">
          <span>FLOVEXA PERFUMES</span>
          <small>MASTER CONTROL CENTER</small>
        </div>
      </aside>

      {/* MAIN CONTENT AREA */}
      <section className="admin-content">
        <AdminMobileInstallBanner />

        {/* TOPBAR / HEADER */}
        <div className="admin-content-head">
          <div>
            <span className="eyebrow">EXECUTIVE OWNER ADMINISTRATION · INDIA</span>
            <h1>
              {tab === "overview"
                ? "Executive Monitoring"
                : tab === "orders"
                ? "Orders & Dispatch"
                : tab === "products"
                ? "Product Catalogue"
                : tab === "sellers"
                ? "Seller Accounts"
                : tab === "customers"
                ? "Customer CRM"
                : tab === "returns"
                ? "Return Requests"
                : tab === "reports"
                ? "Perfume & Offer Analytics"
                : tab === "play"
                ? "7-Day Play Challenge & 50% Orders"
                : tab === "promotions"
                ? "Promotions & Coupons"
                : tab === "reviews"
                ? "Customer Reviews & Social Proof"
                : "Storefront Settings"}
            </h1>
            <p>
              {tab === "overview"
                ? "Live command center tracking marketplace sales, seller operations, stock levels, and fulfillment velocity."
                : tab === "orders"
                ? "Monitor every customer order, track seller fulfillments, and generate consolidated combo shipping labels."
                : tab === "products"
                ? "Full inventory catalogue across Flovexa Official and all verified marketplace merchants."
                : tab === "sellers"
                ? "Review merchant applications, authorize store access, inspect seller catalog and monitor gross sales."
                : tab === "customers"
                ? "Customer database, order totals, lifetime value and private administrative service notes."
                : tab === "returns"
                ? "Inspect and resolve return requests submitted by verified buyers."
                : tab === "reports"
                ? "Complete breakdown of perfumes sold with offer vs without offer, top performing offers, and sales graphs."
                : tab === "play"
                ? "Track active 7-day coin challenge players, daily streaks, and perfumes purchased with the 50% OFF play reward."
                : tab === "promotions"
                ? "Configure promotional discount vouchers and coupon redemption rules."
                : tab === "reviews"
                ? "Moderate buyer fragrance ratings from delivered orders and feature top reviews on the main storefront."
                : "Customize homepage branding, luxury category navigation, and messaging."}
            </p>
          </div>

          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <button
              type="button"
              className="admin-primary"
              onClick={() => {
                const targetType = tab === "customers" ? "customers" : tab === "products" ? "products" : "orders";
                setExportModalType(targetType);
                setExportModalOpen(true);
              }}
              style={{ background: "#15803d", borderColor: "#166534" }}
              title="Download store records in Excel (.csv)"
            >
              <FileSpreadsheet size={15} /> Export to Excel
            </button>
            <Link href="/seller" className="admin-primary" style={{ background: "#3d3428" }}>
              <Store size={14} /> Seller Central
            </Link>
            <Link href="/store" target="_blank" className="admin-primary" style={{ background: "#4a4235" }}>
              <ExternalLink size={14} /> View Storefront
            </Link>
            {tab === "products" && (
              <button className="admin-primary" onClick={() => openProduct()}>
                <Plus size={16} /> Add a perfume
              </button>
            )}
          </div>
        </div>

        {message && (
          <div className="admin-message" role="status">
            <Check size={16} />
            {message}
          </div>
        )}

        {/* =========================================================================
            TAB 1: EXECUTIVE OVERVIEW (DEFAULT)
           ========================================================================= */}
        {tab === "overview" && (
          <div className="admin-overview-flow">
            {/* 4 PRIMARY METRIC CARDS */}
            <div className="admin-stats admin-stats-4">
              <div>
                <span>
                  <CircleDollarSign size={15} /> COMPLETED SALES
                </span>
                <b>{money(paidTotal)}</b>
                <small>{deliveredOnlyOrders.length} delivered orders completed</small>
              </div>

              <div>
                <span>
                  <ShoppingBag size={15} /> COMPLETED ORDERS
                </span>
                <b>{deliveredOnlyOrders.length}</b>
                <small>
                  {unfulfilledOrders.length > 0 ? (
                    <strong style={{ color: "#b45309" }}>{unfulfilledOrders.length} awaiting dispatch</strong>
                  ) : (
                    `${activeOrdersCount} active · counted on delivery`
                  )}
                </small>
              </div>

              <div>
                <span>
                  <Store size={15} /> SELLER NETWORK
                </span>
                <b>{activeSellers.length}</b>
                <small>
                  {pendingSellers.length > 0 ? (
                    <strong style={{ color: "#c2410c" }}>{pendingSellers.length} pending approvals</strong>
                  ) : (
                    `${sellers.length} total merchants registered`
                  )}
                </small>
              </div>

              <div>
                <span>
                  <Package size={15} /> CATALOGUE &amp; STOCK
                </span>
                <b>{activeProducts.length}</b>
                <small>
                  {totalStock} units across store (
                  {lowStockProducts.length > 0 ? (
                    <span style={{ color: "#b45309" }}>{lowStockProducts.length} low stock</span>
                  ) : (
                    "Healthy"
                  )}
                  )
                </small>
              </div>
            </div>

            {/* ACTION ALERTS BANNER (IF ANY REQUIRE ATTENTION) */}
            {(pendingSellers.length > 0 || unfulfilledOrders.length > 0 || lowStockProducts.length > 0 || openReturns.length > 0 || leadCustomers.length > 0) && (
              <div className="admin-action-alerts-card">
                <div className="admin-alerts-header">
                  <AlertCircle size={18} style={{ color: "#aa8050" }} />
                  <div>
                    <h4>Operational Attention Required</h4>
                    <p>Actions needed to maintain seamless customer delivery and merchant onboarding.</p>
                  </div>
                </div>

                <div className="admin-alerts-grid">
                  {pendingSellers.length > 0 && (
                    <div className="alert-item alert-urgent">
                      <div>
                        <strong>{pendingSellers.length} Merchant Applications Waiting</strong>
                        <p>Sellers have registered and cannot list fragrances until you review and approve them.</p>
                      </div>
                      <button type="button" onClick={() => setTab("sellers")}>
                        Review Sellers <ArrowRight size={13} />
                      </button>
                    </div>
                  )}

                  {unfulfilledOrders.length > 0 && (
                    <div className="alert-item alert-info">
                      <div>
                        <strong>{unfulfilledOrders.length} Paid Orders Needing Dispatch</strong>
                        <p>Customer payments are captured. Courier labels and tracking numbers need to be assigned.</p>
                      </div>
                      <button type="button" onClick={() => setTab("orders")}>
                        Fulfill Orders <ArrowRight size={13} />
                      </button>
                    </div>
                  )}

                  {outOfStockProducts.length > 0 && (
                    <div className="alert-item alert-warning">
                      <div>
                        <strong>{outOfStockProducts.length} Fragrances Out of Stock (0 units)</strong>
                        <p>These perfumes cannot be purchased by shoppers right now.</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setProductStockFilter("out");
                          setTab("products");
                        }}
                      >
                        Inspect Stock <ArrowRight size={13} />
                      </button>
                    </div>
                  )}

                  {openReturns.length > 0 && (
                    <div className="alert-item alert-neutral">
                      <div>
                        <strong>{openReturns.length} Return Requests Awaiting Review</strong>
                        <p>Customers have initiated returns that require your decision.</p>
                      </div>
                      <button type="button" onClick={() => setTab("returns")}>
                        Inspect Returns <ArrowRight size={13} />
                      </button>
                    </div>
                  )}

                  {leadCustomers.length > 0 && (
                    <div className="alert-item" style={{ background: "#eef2ff", border: "1px solid #c7d2fe", color: "#3730a3" }}>
                      <div>
                        <strong>{leadCustomers.length} Registered Members Haven&apos;t Ordered Yet</strong>
                        <p>These buyers created accounts on Flovexa. Reach out with a welcome discount voucher to convert them!</p>
                      </div>
                      <button type="button" onClick={() => setTab("customers")} style={{ color: "#3730a3", borderColor: "#a5b4fc" }}>
                        View Leads <ArrowRight size={13} />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 2-COLUMN MONITORING DASHBOARD */}
            <div className="admin-overview-grid">
              {/* LEFT COLUMN: RECENT ORDERS WITH ATTRIBUTION & COMBO PRINT */}
              <div className="admin-panel">
                <div className="admin-panel-tools">
                  <h2>Recent Marketplace Orders</h2>
                  <button
                    type="button"
                    className="portal-switch-link"
                    onClick={() => switchTab("orders")}
                    style={{ background: "none", border: 0, cursor: "pointer" }}
                  >
                    View Orders ({deliveredOnlyOrders.length} completed) →
                  </button>
                </div>

                {orders.length === 0 ? (
                  <div className="admin-empty" style={{ padding: "30px 10px" }}>
                    <ShoppingBag size={24} />
                    <b>No orders placed yet</b>
                    <span>When buyers complete checkout, real-time orders will display here.</span>
                  </div>
                ) : (
                  <div className="overview-orders-table">
                    {orders.slice(0, 5).map((order) => {
                      const totalBottles = order.order_items.reduce((sum, item) => sum + (item.quantity || 1), 0);
                      const isCombo = totalBottles > 1 || order.order_items.length > 1;

                      return (
                        <div key={order.id} className="overview-order-row">
                          <div className="oor-main">
                            <div className="oor-top">
                              <span className="oor-number">{order.order_number}</span>
                              <span className={`order-status status-${order.status}`}>
                                {order.status.replaceAll("_", " ")}
                              </span>
                              {isCombo && (
                                <span className="admin-combo-pill" title="Multiple items, 1 single shipping label">
                                  Combo ({totalBottles})
                                </span>
                              )}
                            </div>
                            <div className="oor-customer">
                              <b>{order.customer_name}</b> · {order.email}
                            </div>
                            <div className="oor-items">
                              {order.order_items.map((item, idx) => (
                                <span key={`${order.id}-${idx}`}>
                                  {item.product_name} · {item.size || "50 ml"} × {item.quantity}
                                  <code style={{ marginLeft: "5px", fontSize: "11px", fontFamily: "var(--font-mono, monospace)", background: "#f0ece7", padding: "1px 5px", borderRadius: "3px", color: "#54463a", fontWeight: 600 }}>
                                    SKU: {item.sku || generateDefaultSku(item.product_name, item.size, idx)}
                                  </code>
                                  {item.seller_name && item.seller_name !== "Flovexa Official" ? (
                                    <small className="oor-seller-tag"> ({item.seller_name})</small>
                                  ) : null}
                                </span>
                              ))}
                            </div>
                          </div>

                          <div className="oor-side">
                            <strong className="oor-total">{money(order.total_paise)}</strong>
                            <button
                              type="button"
                              className="admin-order-label-btn"
                              onClick={() => handleOpenBatchPrint([order])}
                              title="Print 1 shipping label for address"
                              style={{ marginTop: 6 }}
                            >
                              <Printer size={12} /> Label
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* RIGHT COLUMN: TOP SELLERS & TOP PRODUCTS */}
              <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
                {/* Active Sellers Snapshot */}
                <div className="admin-panel">
                  <div className="admin-panel-tools">
                    <h2>Marketplace Sellers Snapshot</h2>
                    <button
                      type="button"
                      className="portal-switch-link"
                      onClick={() => setTab("sellers")}
                      style={{ background: "none", border: 0, cursor: "pointer" }}
                    >
                      Manage ({sellers.length}) →
                    </button>
                  </div>

                  {sellers.length === 0 ? (
                    <div className="admin-empty" style={{ padding: "30px 10px" }}>
                      <Store size={24} />
                      <b>No sellers registered yet</b>
                      <span>Authorize customers or accept applications to grow your marketplace.</span>
                    </div>
                  ) : (
                    <div className="overview-sellers-list">
                      {sellers.slice(0, 4).map((seller) => (
                        <div key={seller.id} className="overview-seller-item">
                          <div className="osi-icon">
                            <Store size={15} />
                          </div>
                          <div className="osi-info">
                            <b>{seller.store_name || "Merchant Store"}</b>
                            <span>{seller.email}</span>
                          </div>
                          <div className="osi-metrics">
                            <span className="osi-prods">{seller.product_count ?? 0} listed</span>
                            <span className="osi-sales">{money(seller.total_sales_paise ?? 0)}</span>
                          </div>
                          <span
                            className={`seller-access-state ${seller.status}`}
                            style={{ fontSize: 7, padding: "3px 6px" }}
                          >
                            {seller.status === "active" ? "Active" : "Paused"}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Top Selling Fragrances */}
                <div className="admin-panel">
                  <div className="admin-panel-tools">
                    <h2>Top Selling Fragrances</h2>
                    <button
                      type="button"
                      className="portal-switch-link"
                      onClick={() => setTab("products")}
                      style={{ background: "none", border: 0, cursor: "pointer" }}
                    >
                      All ({products.length}) →
                    </button>
                  </div>

                  {topProducts.length === 0 ? (
                    <div className="admin-empty" style={{ padding: "26px 10px" }}>
                      <Package size={22} />
                      <b>Sales velocity will track here</b>
                      <span>Top selling perfumes will appear once purchases are fulfilled.</span>
                    </div>
                  ) : (
                    <div className="overview-sellers-list">
                      {topProducts.map((p) => (
                        <div key={p.id} className="overview-seller-item">
                          <div
                            className="admin-product-swatch"
                            style={{ width: 28, height: 34, "--juice": p.accent } as React.CSSProperties}
                          >
                            {p.imageUrl && !brokenImageIds[p.id] ? (
                              <Image
                                src={p.imageUrl}
                                alt={p.name}
                                width={28}
                                height={34}
                                unoptimized
                                onError={() => setBrokenImageIds((curr) => ({ ...curr, [p.id]: true }))}
                                style={{ objectFit: "cover", width: "100%", height: "100%" }}
                              />
                            ) : (
                              "F"
                            )}
                          </div>
                          <div className="osi-info">
                            <b>{p.name}</b>
                            <span>
                              {p.sellerName || "Flovexa Official"} · {p.stock} in stock
                            </span>
                          </div>
                          <div className="osi-metrics">
                            <strong style={{ color: "#9e7740" }}>{p.unitsSold} sold</strong>
                            <small>{money(p.salesPaise ?? 0)}</small>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Top Loyal VIP Buyers Leaderboard */}
                <div className="admin-panel">
                  <div className="admin-panel-tools">
                    <h2>Top Loyal VIP Buyers</h2>
                    <button
                      type="button"
                      className="portal-switch-link"
                      onClick={() => setTab("customers")}
                      style={{ background: "none", border: 0, cursor: "pointer" }}
                    >
                      Directory ({customers.length}) →
                    </button>
                  </div>

                  {topCustomers.length === 0 ? (
                    <div className="admin-empty" style={{ padding: "26px 10px" }}>
                      <Users size={22} />
                      <b>Buyer leaderboard will track here</b>
                      <span>Top spenders will display here as checkouts occur.</span>
                    </div>
                  ) : (
                    <div className="overview-sellers-list">
                      {topCustomers.map((cust) => {
                        const topPerfume = cust.products_bought[0];
                        return (
                          <div key={cust.id} className="overview-seller-item">
                            <div
                              className="osi-icon"
                              style={{
                                background: cust.tier === "vip" ? "#fef3c7" : "#faede0",
                                color: cust.tier === "vip" ? "#92400e" : "#854d0e",
                              }}
                            >
                              <Crown size={15} />
                            </div>
                            <div className="osi-info">
                              <b>{cust.full_name || "Valued Buyer"}</b>
                              <span>
                                {cust.email}
                                {topPerfume ? ` · Loves ${topPerfume.product_name}` : ""}
                              </span>
                            </div>
                            <div className="osi-metrics">
                              <strong style={{ color: "#9e7740" }}>{money(cust.spent_paise)}</strong>
                              <small>{cust.order_count} orders</small>
                            </div>
                            {cust.whatsapp_url && (
                              <a
                                href={cust.whatsapp_url}
                                target="_blank"
                                rel="noreferrer"
                                className="btn-customer-whatsapp"
                                style={{ padding: "4px 8px", fontSize: 9 }}
                                title="WhatsApp VIP buyer"
                              >
                                Chat
                              </a>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* =========================================================================
            TAB 2: ORDERS PIPELINE
           ========================================================================= */}
        {tab === "orders" && (
          <div className="admin-panel">
            <div className="admin-panel-tools">
              <div>
                <h2>Customer Orders Pipeline</h2>
                <span style={{ fontSize: 11, color: "#82796d" }}>
                  {orderFilter === "active"
                    ? `${filteredOrders.length} active orders (Delivered & Cancelled auto-moved to Completed)`
                    : orderFilter === "completed"
                    ? `${filteredOrders.length} completed orders (${deliveredOrdersCount} delivered · ${cancelledOrdersCount} cancelled)`
                    : `${filteredOrders.length} orders matching filter · ${unfulfilledOrders.length} awaiting dispatch`}
                </span>
              </div>

              <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                <label className="admin-filter">
                  <Search size={14} />
                  <input
                    value={orderSearch}
                    onChange={(event) => setOrderSearch(event.target.value)}
                    placeholder="Search Order ID, customer, phone…"
                    style={{ minWidth: 200 }}
                  />
                  {orderSearch && (
                    <button
                      type="button"
                      onClick={() => setOrderSearch("")}
                      style={{ border: 0, background: "none", cursor: "pointer", padding: 0 }}
                    >
                      ✕
                    </button>
                  )}
                </label>
              </div>
            </div>

            <div className="order-filter-pills admin-order-tabs-bar">
              <button
                type="button"
                className={`filter-pill ${orderFilter === "active" ? "active" : ""}`}
                onClick={() => setOrderFilter("active")}
              >
                Active Queue ({activeOrdersCount})
              </button>
              <button
                type="button"
                className={`filter-pill ${orderFilter === "paid" ? "active" : ""}`}
                onClick={() => setOrderFilter("paid")}
              >
                Paid ({paidOrdersCount})
              </button>
              <button
                type="button"
                className={`filter-pill ${orderFilter === "processing" ? "active" : ""}`}
                onClick={() => setOrderFilter("processing")}
              >
                Processing ({processingOrdersCount})
              </button>
              <button
                type="button"
                className={`filter-pill ${orderFilter === "shipped" ? "active" : ""}`}
                onClick={() => setOrderFilter("shipped")}
              >
                Shipped ({shippedOrdersCount})
              </button>
              <button
                type="button"
                className={`filter-pill ${orderFilter === "completed" ? "active" : ""}`}
                onClick={() => setOrderFilter("completed")}
                title="Delivered & Cancelled orders move here automatically"
              >
                Completed ({completedOrdersCount})
              </button>
              <button
                type="button"
                className={`filter-pill ${orderFilter === "delivered" ? "active" : ""}`}
                onClick={() => setOrderFilter("delivered")}
              >
                Delivered ({deliveredOrdersCount})
              </button>
              <button
                type="button"
                className={`filter-pill ${orderFilter === "cancelled" ? "active" : ""}`}
                onClick={() => setOrderFilter("cancelled")}
              >
                Cancelled ({cancelledOrdersCount})
              </button>
              <button
                type="button"
                className={`filter-pill ${orderFilter === "all" ? "active" : ""}`}
                onClick={() => setOrderFilter("all")}
              >
                All ({orders.length})
              </button>
            </div>

            {orderFilter === "completed" && completedOrdersCount > 0 && (
              <div className="admin-completed-banner">
                <span>
                  Completed Archive: <b>{deliveredOrdersCount} Delivered</b> · <b>{cancelledOrdersCount} Cancelled / Refunded</b> — active dispatch screen stays clean.
                </span>
              </div>
            )}

            {!filteredOrders.length ? (
              <div className="admin-empty">
                <ShoppingBag size={24} />
                <b>{orderFilter === "active" ? "All caught up — no active pending orders!" : "No orders match your criteria"}</b>
                <span>
                  {orderFilter === "active"
                    ? `Delivered and cancelled orders (${completedOrdersCount}) are saved inside the Completed tab.`
                    : "Try clearing the search or switching status tabs."}
                </span>
                {orderFilter !== "active" && (
                  <button type="button" onClick={() => { setOrderSearch(""); setOrderFilter("active"); }}>
                    Show Active Queue
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Bulk Orders Selection Bar */}
                <div className="admin-orders-bulk-bar">
                  <div className="admin-bulk-select-wrap">
                    <label className="admin-bulk-checkbox-label">
                      <input
                        type="checkbox"
                        checked={filteredOrders.length > 0 && filteredOrders.every((o) => selectedOrderIds.includes(o.id))}
                        onChange={handleSelectAllVisibleOrders}
                      />
                      <span>Select All ({filteredOrders.length})</span>
                    </label>
                    {selectedOrderIds.length > 0 && (
                      <span className="seller-bulk-count-badge">
                        ✓ {selectedOrderIds.length} Selected
                      </span>
                    )}
                  </div>

                  <div className="admin-bulk-actions-wrap">
                    <button
                      type="button"
                      className="admin-bulk-btn-quick"
                      onClick={() => {
                        setExportModalType("orders");
                        setExportModalOpen(true);
                      }}
                      style={{ background: "#f0fdf4", color: "#166534", borderColor: "#bbf7d0" }}
                      title="Export orders to Excel sheet"
                    >
                      <FileSpreadsheet size={13} />
                      <span>Export to Excel</span>
                    </button>
                    {selectedOrderIds.length > 0 ? (
                      <>
                        <button
                          type="button"
                          className="admin-bulk-btn-primary"
                          onClick={() => handleOpenBatchPrint()}
                        >
                          <Printer size={14} />
                          <span>Download / Print Combined 4×6 PDF ({selectedOrderIds.length} Orders)</span>
                        </button>
                        <button
                          type="button"
                          className="admin-bulk-btn-clear"
                          onClick={() => setSelectedOrderIds([])}
                        >
                          Deselect All
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="admin-bulk-btn-quick"
                        onClick={() => handleOpenBatchPrint(orders.filter((o) => o.status === "pending"))}
                        title="Print combined 4x6 labels for pending orders in 1 click"
                      >
                        <Sparkles size={13} />
                        <span>⚡ Bulk Print All Pending Labels</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="orders-list">
                  {filteredOrders.map((order) => {
                    const totalBottles = order.order_items.reduce((sum, item) => sum + (item.quantity || 1), 0);
                    const isCombo = totalBottles > 1 || order.order_items.length > 1;
                    const isSelected = selectedOrderIds.includes(order.id);

                    return (
                      <article className={`order-card ${isSelected ? "selected" : ""}`} key={order.id}>
                        <div className="order-card-head">
                          <div>
                            <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 2 }}>
                              <input
                                type="checkbox"
                                className="admin-order-select-checkbox"
                                checked={isSelected}
                                onChange={() => toggleSelectOrder(order.id)}
                                title="Select order for batch 4x6 PDF"
                              />
                              <span style={{ fontSize: 9.5, fontWeight: 800, background: "#000", color: "#fff", padding: "1px 6px", borderRadius: 2 }}>
                                ORDER ID
                              </span>
                              <span style={{ fontSize: 13.5, fontWeight: 800, letterSpacing: ".04em", fontFamily: "var(--font-mono, monospace)" }}>
                                {order.order_number}
                              </span>
                            </div>
                            <small>
                              Placed {new Date(order.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                            </small>
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <button
                              type="button"
                              className="admin-order-label-btn"
                              onClick={() => handleOpenBatchPrint([order])}
                              title="Print 1 consolidated shipping label for this address"
                            >
                              <Printer size={12} />
                              <span>{isCombo ? `Print Combo Label (1 for Address)` : `Print Label`}</span>
                            </button>
                          <div className={`order-status status-${order.status}`}>
                            {order.status.replaceAll("_", " ")}
                          </div>
                        </div>
                      </div>

                      {isCombo && (
                        <div className="admin-combo-strip">
                          <Sparkles size={12} />
                          <strong>Consolidated Fragrance Combo ({totalBottles} Items)</strong>
                          <span>· 1 Single Shipping Label Generated for Address</span>
                        </div>
                      )}

                      <div className="order-card-customer">
                        <div>
                          <b>{order.customer_name}</b>
                          <span>
                            {order.email} · {order.phone}
                          </span>
                        </div>
                        <strong style={{ fontSize: 15, color: "#1f1a14" }}>{money(order.total_paise)}</strong>
                      </div>

                      <div className="order-card-items">
                        {order.order_items.map((item, index) => (
                          <div
                            key={`${order.id}-${index}`}
                            style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}
                          >
                            <span>
                              <b>{item.product_name}</b> · {item.size} × {item.quantity}
                            </span>
                            <code style={{ fontSize: "11px", fontFamily: "var(--font-mono, monospace)", background: "#f0ece7", padding: "1px 6px", borderRadius: "3px", color: "#54463a", fontWeight: 600 }}>
                              SKU: {item.sku || generateDefaultSku(item.product_name, item.size, index)}
                            </code>
                            {item.seller_name && (
                              <span className="order-seller-badge">
                                <Store size={10} /> {item.seller_name}
                              </span>
                            )}
                          </div>
                        ))}
                        {order.discount_paise > 0 && (
                          <span className="order-discount">
                            Coupon {order.coupon_code} · −{money(order.discount_paise)}
                          </span>
                        )}
                      </div>

                      <div className="order-delivery">
                        <span>
                          {order.shipping_address.line1}
                          {order.shipping_address.line2 ? `, ${order.shipping_address.line2}` : ""},{" "}
                          {order.shipping_address.city}, {order.shipping_address.state}{" "}
                          {order.shipping_address.pincode}
                        </span>
                        <span className={`payment-pill payment-${order.payment_status}`}>
                          {order.payment_status.replaceAll("_", " ")}
                        </span>
                      </div>

                      {order.seller_fulfillments && order.seller_fulfillments.length > 0 && (
                        <div className="admin-seller-shipments">
                          {order.seller_fulfillments.map((shipment, index) => (
                            <span key={`${order.id}-seller-${index}`}>
                              <b>{shipment.store_name}</b> · {shipment.status.replaceAll("_", " ")}
                              {shipment.tracking_number ? ` · ${shipment.tracking_number}` : ""}
                              {shipment.tracking_url && (
                                <a href={shipment.tracking_url} target="_blank" rel="noreferrer">
                                  Track
                                </a>
                              )}
                            </span>
                          ))}
                        </div>
                      )}

                      {order.status !== "cancelled" && order.status !== "refunded" && (() => {
                        const mode = deliveryModeForOrder(order);
                        return (
                          <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 10 }}>
                            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                              <div style={{ display: "inline-flex", background: "#f2ede4", padding: 3, borderRadius: 5, gap: 4 }}>
                                <button
                                  type="button"
                                  onClick={() => setDeliveryModes((curr) => ({ ...curr, [order.id]: "courier" }))}
                                  style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 5,
                                    padding: "5px 10px",
                                    borderRadius: 4,
                                    border: "none",
                                    fontSize: 11,
                                    fontWeight: 700,
                                    cursor: "pointer",
                                    background: mode === "courier" ? "#fff" : "transparent",
                                    color: mode === "courier" ? "#2d5423" : "#6c6256",
                                  }}
                                >
                                  <Truck size={12} /> Mahavir Courier (Tracking ID)
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeliveryModes((curr) => ({ ...curr, [order.id]: "self" }))}
                                  style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 5,
                                    padding: "5px 10px",
                                    borderRadius: 4,
                                    border: "none",
                                    fontSize: 11,
                                    fontWeight: 700,
                                    cursor: "pointer",
                                    background: mode === "self" ? "#fff" : "transparent",
                                    color: mode === "self" ? "#7a5329" : "#6c6256",
                                  }}
                                >
                                  <Handshake size={12} /> Hand Delivery (Self / No ID)
                                </button>
                              </div>

                              {isSelfDeliveryCarrier(order.tracking_carrier) && (
                                <span style={{ fontSize: 11, fontWeight: 700, color: "#7a5329", background: "#fdf6ea", border: "1px solid #ebd9bf", padding: "4px 9px", borderRadius: 4 }}>
                                  🤝 Self / Hand-to-Hand Delivery Mode
                                </span>
                              )}
                            </div>

                            {mode === "self" ? (
                              <div className="order-actions" style={{ alignItems: "center", background: "#fdf9f2", padding: "10px 12px", borderRadius: 4, border: "1px dashed #dcc8aa" }}>
                                <label>
                                  Order Status
                                  <select
                                    value={order.status}
                                    onChange={(event) => updateOrder(order, event.target.value, "self")}
                                  >
                                    <option value="paid">Paid</option>
                                    <option value="processing">Processing</option>
                                    <option value="shipped">Out for Hand Delivery</option>
                                    <option value="delivered">Delivered (Hand-to-Hand)</option>
                                  </select>
                                </label>
                                <span style={{ fontSize: 12, color: "#67594a", flex: "1 1 220px" }}>
                                  Tracking ID zaroori nahi hai — hand-to-hand delivery ke baad &quot;Mark Hand-Delivered&quot; dabayein.
                                </span>
                                {order.status !== "shipped" && order.status !== "delivered" && (
                                  <button type="button" onClick={() => updateOrder(order, "shipped", "self")}>
                                    <Handshake size={14} /> Out for Hand Delivery
                                  </button>
                                )}
                                {order.status !== "delivered" && (
                                  <button
                                    type="button"
                                    style={{ background: "#24662d", color: "#fff", borderColor: "#24662d" }}
                                    onClick={() => updateOrder(order, "delivered", "self")}
                                  >
                                    <Check size={14} /> Mark Hand-Delivered
                                  </button>
                                )}
                              </div>
                            ) : (
                              <div className="order-actions">
                                <label>
                                  Order Status
                                  <select
                                    value={order.status}
                                    onChange={(event) => updateOrder(order, event.target.value, "courier")}
                                  >
                                    <option value="paid">Paid</option>
                                    <option value="processing">Processing</option>
                                    <option value="shipped">Shipped</option>
                                    <option value="delivered">Delivered</option>
                                  </select>
                                </label>
                                <label>
                                  Courier Carrier
                                  <input
                                    value={shipments[order.id]?.trackingCarrier ?? (isSelfDeliveryCarrier(order.tracking_carrier) ? DEFAULT_COURIER : (order.tracking_carrier ?? DEFAULT_COURIER))}
                                    onChange={(event) =>
                                      setShipments((all) => ({
                                        ...all,
                                        [order.id]: {
                                          ...all[order.id],
                                          trackingCarrier: event.target.value,
                                          trackingNumber: all[order.id]?.trackingNumber ?? order.tracking_number ?? "",
                                          trackingUrl: all[order.id]?.trackingUrl ?? order.tracking_url ?? MAHAVIR_TRACKING_PORTAL,
                                        },
                                      }))
                                    }
                                    placeholder="Mahavir Express"
                                  />
                                </label>
                                <label>
                                  Tracking / AWB #
                                  <input
                                    value={shipments[order.id]?.trackingNumber ?? order.tracking_number ?? ""}
                                    onChange={(event) =>
                                      setShipments((all) => ({
                                        ...all,
                                        [order.id]: {
                                          ...all[order.id],
                                          trackingNumber: event.target.value,
                                          trackingCarrier: all[order.id]?.trackingCarrier ?? order.tracking_carrier ?? DEFAULT_COURIER,
                                          trackingUrl: all[order.id]?.trackingUrl ?? order.tracking_url ?? MAHAVIR_TRACKING_PORTAL,
                                        },
                                      }))
                                    }
                                    placeholder="AWB / Waybill reference"
                                  />
                                </label>
                                <label>
                                  Live Tracking Link
                                  <input
                                    value={shipments[order.id]?.trackingUrl ?? (isSelfDeliveryCarrier(order.tracking_carrier) ? MAHAVIR_TRACKING_PORTAL : (order.tracking_url ?? MAHAVIR_TRACKING_PORTAL))}
                                    onChange={(event) =>
                                      setShipments((all) => ({
                                        ...all,
                                        [order.id]: {
                                          ...all[order.id],
                                          trackingUrl: event.target.value,
                                          trackingCarrier: all[order.id]?.trackingCarrier ?? order.tracking_carrier ?? DEFAULT_COURIER,
                                          trackingNumber: all[order.id]?.trackingNumber ?? order.tracking_number ?? "",
                                        },
                                      }))
                                    }
                                    placeholder="https://shreemahavircourier.com/"
                                  />
                                </label>
                                <button type="button" onClick={() => updateOrder(order, order.status, "courier")}>
                                  <Save size={14} /> Save fulfillment
                                </button>
                                {order.status === "shipped" && order.tracking_number && (
                                  <button
                                    type="button"
                                    onClick={() => void syncAdminOrderTracking(order)}
                                    disabled={syncingOrderId === order.id}
                                  >
                                    <RefreshCw size={14} />
                                    {syncingOrderId === order.id ? "Checking…" : "Sync Mahavir"}
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </article>
                  );
                })}
              </div>
              </>
            )}
          </div>
        )}

        {/* =========================================================================
            TAB 3: PRODUCT CATALOGUE (WITH SELLER & STOCK FILTERS)
           ========================================================================= */}
        {tab === "products" && (
          <div className="admin-panel">
            <div className="admin-panel-tools">
              <div>
                <h2>Product Catalogue</h2>
                <span style={{ fontSize: 11, color: "#82796d" }}>
                  {filteredProducts.length} fragrances displayed · Total catalogue stock: {totalStock} units
                </span>
              </div>

              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                {/* Search */}
                <label className="admin-filter">
                  <Search size={14} />
                  <input
                    value={productSearch}
                    onChange={(event) => setProductSearch(event.target.value)}
                    placeholder="Search fragrance, seller…"
                  />
                  {productSearch && (
                    <button
                      type="button"
                      onClick={() => setProductSearch("")}
                      style={{ border: 0, background: "none", cursor: "pointer", padding: 0 }}
                    >
                      ✕
                    </button>
                  )}
                </label>

                {/* Seller Filter */}
                <label className="admin-filter">
                  <select
                    value={productSellerFilter}
                    onChange={(e) => setProductSellerFilter(e.target.value)}
                  >
                    <option value="all">All Fragrances ({products.length})</option>
                    <option value="flovexa">Flovexa Official Only</option>
                    {uniqueSellerNames.map((name) => (
                      <option key={name} value={name}>
                        Seller: {name}
                      </option>
                    ))}
                  </select>
                </label>

                {/* Stock Filter */}
                <label className="admin-filter">
                  <select
                    value={productStockFilter}
                    onChange={(e) => setProductStockFilter(e.target.value)}
                  >
                    <option value="all">All Stock Statuses</option>
                    <option value="low">Low Stock (&le; 10)</option>
                    <option value="out">Out of Stock (0)</option>
                    <option value="in">In Stock (&gt; 10)</option>
                  </select>
                </label>
              </div>
            </div>

            {/* Product Add / Edit Modal Form */}
            {formOpen && (
              <form className="product-edit-form" onSubmit={saveProduct}>
                <div className="edit-form-heading">
                  <div>
                    <span className="eyebrow">{selected ? "EDIT PERFUME" : "NEW PERFUME"}</span>
                    <h3>{selected ? selected.name : "Add a perfume"}</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setFormOpen(false);
                      setSelected(null);
                    }}
                  >
                    Close <ChevronRight size={15} />
                  </button>
                </div>
                <div className="edit-fields">
                  <label>
                    Product name
                    <input
                      required
                      value={form.name}
                      onChange={(event) => {
                        const name = event.target.value;
                        setForm((current) => ({
                          ...current,
                          name,
                          slug: slugTouched ? current.slug : slugFromName(name),
                        }));
                      }}
                    />
                  </label>
                  <label>
                    URL slug
                    <input
                      required
                      pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                      value={form.slug}
                      onChange={(event) => {
                        setSlugTouched(true);
                        setForm((current) => ({ ...current, slug: slugFromName(event.target.value) }));
                      }}
                    />
                  </label>
                  <label>
                    Category
                    <select
                      value={form.category}
                      onChange={(event) => setForm({ ...form, category: event.target.value })}
                    >
                      {categories.map((category) => (
                        <option key={category}>{category}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Selling price (₹)
                    <input
                      required
                      type="number"
                      min="1"
                      step="0.01"
                      value={form.price}
                      onChange={(event) => setForm({ ...form, price: event.target.value })}
                      placeholder="2,499"
                    />
                  </label>
                  <label>
                    Regular price (₹) <small>Optional sale price</small>
                    <input
                      type="number"
                      min="1"
                      step="0.01"
                      value={form.compareAtPrice}
                      onChange={(event) => setForm({ ...form, compareAtPrice: event.target.value })}
                      placeholder="Leave blank if not discounted"
                    />
                  </label>
                  <label>
                    Size
                    <input
                      required
                      value={form.size}
                      onChange={(event) => setForm({ ...form, size: event.target.value })}
                    />
                  </label>
                  <label>
                    Concentration
                    <input
                      required
                      value={form.concentration}
                      onChange={(event) => setForm({ ...form, concentration: event.target.value })}
                    />
                  </label>
                  <label>
                    Stock quantity
                    <input
                      required
                      type="number"
                      min="0"
                      step="1"
                      value={form.stock}
                      onChange={(event) => setForm({ ...form, stock: event.target.value })}
                    />
                  </label>
                  <div className="image-upload-row edit-wide">
                    <div className="image-upload-preview">
                      {form.imageUrl ? (
                        <Image
                          src={form.imageUrl}
                          alt={form.name || "Perfume preview"}
                          width={120}
                          height={120}
                          unoptimized
                        />
                      ) : (
                        <div>
                          <ImagePlus size={22} />
                          <span>Photo preview</span>
                        </div>
                      )}
                    </div>
                    <div className="image-upload-controls">
                      <label className="image-upload-button">
                        <ImagePlus size={15} />
                        {uploadingImage ? "Optimizing & uploading…" : form.imageUrl ? "Choose another photo" : "Upload a photo"}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          disabled={uploadingImage}
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            event.target.value = "";
                            void uploadProductImage(file);
                          }}
                        />
                      </label>
                      <span>
                        Recommended: <b>1200 × 1200 px</b> · Ratio: <b>1:1</b> · Format: <b>WebP</b> (Auto-optimized)
                      </span>
                      <label className="image-url-field">
                        Or paste an image link
                        <input
                          type="url"
                          value={form.imageUrl}
                          onChange={(event) => setForm({ ...form, imageUrl: event.target.value })}
                          placeholder="https://…"
                        />
                      </label>
                    </div>
                  </div>
                  <label className="edit-wide">
                    Fragrance notes
                    <input
                      required
                      value={form.notes}
                      onChange={(event) => setForm({ ...form, notes: event.target.value })}
                      placeholder="Bergamot, rose, sandalwood"
                    />
                  </label>
                  <label className="edit-wide">
                    Description
                    <textarea
                      required
                      rows={3}
                      value={form.description}
                      onChange={(event) => setForm({ ...form, description: event.target.value })}
                    />
                  </label>
                  <label className="edit-check">
                    <input
                      type="checkbox"
                      checked={form.featured}
                      onChange={(event) => setForm({ ...form, featured: event.target.checked })}
                    />{" "}
                    Feature on the homepage
                  </label>
                  <label className="edit-check">
                    <input
                      type="checkbox"
                      checked={form.active}
                      onChange={(event) => setForm({ ...form, active: event.target.checked })}
                    />{" "}
                    Visible in the storefront
                  </label>
                </div>
                <button className="admin-primary" disabled={busy || uploadingImage}>
                  <Save size={15} />
                  {busy ? "Saving…" : selected ? "Save changes" : form.active ? "Publish perfume" : "Save as draft"}
                </button>
              </form>
            )}

            {!filteredProducts.length ? (
              <div className="admin-empty">
                <Package size={24} />
                <b>No products match your filters</b>
                <span>Try broadening your search or resetting the seller filter.</span>
                <button onClick={() => openProduct()}>
                  <Plus size={15} /> Add your first perfume
                </button>
              </div>
            ) : (
              <div className="product-admin-list">
                {filteredProducts.map((product) => {
                  const isOutOfStock = product.stock === 0;
                  const isLowStock = product.stock > 0 && product.stock <= 10;

                  return (
                    <article className="product-admin-row" key={product.id}>
                      {/* Product Thumbnail */}
                      <div
                        className="admin-product-swatch"
                        style={{ "--juice": product.accent } as React.CSSProperties}
                      >
                        {product.imageUrl && !brokenImageIds[product.id] ? (
                          <Image
                            src={product.imageUrl}
                            alt={product.name}
                            width={38}
                            height={42}
                            unoptimized
                            onError={() => setBrokenImageIds((curr) => ({ ...curr, [product.id]: true }))}
                            style={{ objectFit: "cover", width: "100%", height: "100%" }}
                          />
                        ) : (
                          "F"
                        )}
                      </div>

                      {/* Product Details & Seller Attribution */}
                      <div className="admin-product-title">
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <b>{product.name}</b>
                          <span
                            className={
                              product.sellerName && product.sellerName !== "Flovexa Official"
                                ? "admin-seller-badge-merchant"
                                : "admin-seller-badge-official"
                            }
                          >
                            {product.sellerName || "Flovexa Official"}
                          </span>
                        </div>
                        <small>
                          {product.category} · {product.size} ·{" "}
                          <code style={{ fontFamily: "var(--font-mono, monospace)", fontSize: "11px", background: "#f0ece7", padding: "1px 5px", borderRadius: "3px", color: "#50443a", fontWeight: 600 }}>
                            SKU: {product.sku || (product.variants && product.variants[0]?.sku) || generateDefaultSku(product.name, product.size, 0)}
                          </code> ·{" "}
                          <span
                            className={isOutOfStock ? "stock-out-tag" : isLowStock ? "stock-low-tag" : "stock-ok-tag"}
                          >
                            {isOutOfStock ? "Out of Stock" : `${product.stock} in stock`}
                          </span>
                          {(product.unitsSold ?? 0) > 0 && ` · ${product.unitsSold} sold`}
                        </small>
                      </div>

                      <strong>{money(product.pricePaise)}</strong>

                      <span className={product.active ? "product-active" : "product-inactive"}>
                        {product.active ? "Visible" : "Hidden"}
                      </span>

                      <button onClick={() => openProduct(product)}>Edit</button>

                      <button onClick={() => toggleProduct(product)}>
                        {product.active ? "Hide" : "Publish"}
                      </button>

                      <button
                        className="product-delete"
                        disabled={deletingProductId === product.id}
                        onClick={() => void deleteProduct(product)}
                        aria-label={`Delete ${product.name}`}
                        title="Delete perfume"
                      >
                        {deletingProductId === product.id ? "Deleting…" : <><Trash2 size={13} /> Delete</>}
                      </button>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* =========================================================================
            TAB 4: SELLERS (EMBEDDED RICH COMPONENT)
           ========================================================================= */}
        {tab === "sellers" && sellerPanel}

        {/* =========================================================================
            TAB 5: CUSTOMERS
           ========================================================================= */}
        {tab === "customers" && <AdminCustomers customers={customers} abandonedCarts={abandonedCarts} />}

        {/* =========================================================================
            TAB 6: RETURNS
           ========================================================================= */}
        {tab === "returns" && (
          <div className="admin-panel">
            <div className="admin-panel-tools">
              <h2>Customer Return Requests</h2>
              <span>{returnRequests.length} requests on file</span>
            </div>
            {!returnRequests.length ? (
              <div className="admin-empty">
                <Undo2 size={24} />
                <b>No return requests</b>
                <span>Customer requests will appear here for your review.</span>
              </div>
            ) : (
              <div className="orders-list">
                {returnRequests.map((item) => (
                  <article className="order-card" key={item.id}>
                    <div className="order-card-head">
                      <div>
                        <span>{item.order?.order_number ?? `Order ${item.order_id.slice(0, 8)}`}</span>
                        <small>
                          {new Date(item.created_at).toLocaleString("en-IN", {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                        </small>
                      </div>
                      <span className="order-status">{item.status.replaceAll("_", " ")}</span>
                    </div>
                    <div className="order-card-customer">
                      <div>
                        <b>{item.order?.customer_name ?? "Customer"}</b>
                        <span>
                          {item.order?.email ?? "Customer account"} · {money(item.order?.total_paise ?? 0)}
                        </span>
                      </div>
                      <strong>{item.reason.replaceAll("_", " ")}</strong>
                    </div>
                    {item.details && <p className="return-admin-details">{item.details}</p>}
                    {["requested", "under_review"].includes(item.status) && (
                      <div className="return-admin-actions">
                        <button onClick={() => void updateReturn(item, "under_review")}>
                          Mark under review
                        </button>
                        <button onClick={() => void updateReturn(item, "approved")}>Approve request</button>
                        <button onClick={() => void updateReturn(item, "declined")}>Decline request</button>
                      </div>
                    )}
                    {item.status === "approved" && (
                      <p className="return-admin-note">
                        Approved. Contact the customer with return instructions and process any refund through Razorpay.
                      </p>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* =========================================================================
            TAB 7: FINANCIAL REPORTS
           ========================================================================= */}
        {tab === "reports" && reportPanel}

        {/* =========================================================================
            TAB 7B: 7-DAY PLAY CHALLENGE ANALYTICS
           ========================================================================= */}
        {tab === "play" && playPanel}

        {/* =========================================================================
            TAB 8: PROMOTIONS & COUPONS
           ========================================================================= */}
        {tab === "promotions" && couponPanel}

        {/* =========================================================================
            TAB 9: STOREFRONT CONTENT
           ========================================================================= */}
        {tab === "storefront" && (
          <AdminStorefront
            initialSettings={storefrontSettings}
            initialCategories={categories.map((name, index) => ({ name, sort_order: index * 10, active: true }))}
          />
        )}

        {/* =========================================================================
            TAB 10: CUSTOMER REVIEWS & RATINGS
           ========================================================================= */}
        {tab === "reviews" &&
          (reviewPanel || (
            <AdminReviews
              initialReviews={reviews}
              initialConfig={reviewsConfig}
              products={products.map(({ id, slug, name }) => ({ id, slug, name }))}
            />
          ))}
      </section>

      {/* MOBILE APP BOTTOM TAB BAR */}
      <nav className="admin-mobile-bottom-nav" aria-label="Admin Mobile App Navigation">
        <button
          type="button"
          className={tab === "overview" && !moreSheetOpen ? "is-active" : ""}
          onClick={() => switchTab("overview")}
        >
          <LayoutDashboard size={19} />
          <span>Home</span>
        </button>

        <button
          type="button"
          className={tab === "orders" && !moreSheetOpen ? "is-active" : ""}
          onClick={() => switchTab("orders")}
        >
          <span className="admin-nav-icon-wrap">
            <ShoppingBag size={19} />
            {unfulfilledOrders.length > 0 && (
              <em className="admin-mobile-badge">{unfulfilledOrders.length}</em>
            )}
          </span>
          <span>Orders</span>
        </button>

        <button
          type="button"
          className={tab === "promotions" && !moreSheetOpen ? "is-active" : ""}
          onClick={() => switchTab("promotions")}
        >
          <Tag size={19} />
          <span>Coupons</span>
        </button>

        <button
          type="button"
          className={tab === "reports" && !moreSheetOpen ? "is-active" : ""}
          onClick={() => switchTab("reports")}
        >
          <TrendingUp size={19} />
          <span>Sales</span>
        </button>

        <button
          type="button"
          className={
            moreSheetOpen ||
            ["products", "sellers", "customers", "returns", "play", "reviews", "storefront"].includes(tab)
              ? "is-active"
              : ""
          }
          onClick={() => setMoreSheetOpen((open) => !open)}
        >
          <span className="admin-nav-icon-wrap">
            <Menu size={19} />
            {(pendingSellers.length > 0 || openReturns.length > 0) && <em className="admin-mobile-dot" />}
          </span>
          <span>Menu</span>
        </button>
      </nav>

      {/* MOBILE APP ALL-SECTIONS SHEET */}
      {moreSheetOpen && (
        <div
          className="admin-mobile-sheet-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Admin App Sections"
          onClick={() => setMoreSheetOpen(false)}
        >
          <div className="admin-mobile-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="admin-mobile-sheet-head">
              <div>
                <span className="eyebrow">FLOVEXA ADMIN APP</span>
                <b>All Sections &amp; Controls</b>
              </div>
              <button
                type="button"
                className="admin-mobile-sheet-close"
                onClick={() => setMoreSheetOpen(false)}
                aria-label="Close menu"
              >
                <X size={18} />
              </button>
            </div>

            <div className="admin-mobile-sheet-grid">
              <button
                type="button"
                className={tab === "products" ? "is-active" : ""}
                onClick={() => switchTab("products")}
              >
                <Box size={18} />
                <b>Products</b>
                <span>{products.length} items</span>
              </button>

              <button
                type="button"
                className={tab === "sellers" ? "is-active" : ""}
                onClick={() => switchTab("sellers")}
              >
                <UsersRound size={18} />
                <b>Sellers</b>
                <span>{pendingSellers.length > 0 ? `${pendingSellers.length} pending` : `${sellers.length} total`}</span>
              </button>

              <button
                type="button"
                className={tab === "customers" ? "is-active" : ""}
                onClick={() => switchTab("customers")}
              >
                <Users size={18} />
                <b>Customers</b>
                <span>{customers.length} CRM</span>
              </button>

              <button
                type="button"
                className={tab === "returns" ? "is-active" : ""}
                onClick={() => switchTab("returns")}
              >
                <Undo2 size={18} />
                <b>Returns</b>
                <span>{openReturns.length > 0 ? `${openReturns.length} open` : `${returnRequests.length} total`}</span>
              </button>

              <button
                type="button"
                className={tab === "play" ? "is-active" : ""}
                onClick={() => switchTab("play")}
              >
                <Gamepad2 size={18} />
                <b>Play Challenge</b>
                <span>{playPlayerCount} players</span>
              </button>

              <button
                type="button"
                className={tab === "reviews" ? "is-active" : ""}
                onClick={() => switchTab("reviews")}
              >
                <Star size={18} />
                <b>Reviews</b>
                <span>{reviews.length} ratings</span>
              </button>

              <button
                type="button"
                className={tab === "storefront" ? "is-active" : ""}
                onClick={() => switchTab("storefront")}
              >
                <Globe size={18} />
                <b>Storefront</b>
                <span>Home &amp; categories</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMoreSheetOpen(false);
                  setExportModalType("orders");
                  setExportModalOpen(true);
                }}
              >
                <FileSpreadsheet size={18} />
                <b>Export Excel</b>
                <span>Download CSV</span>
              </button>
            </div>

            <div className="admin-mobile-sheet-links">
              <Link href="/seller" onClick={() => setMoreSheetOpen(false)}>
                <Store size={15} /> Open Seller Central
              </Link>
              <Link href="/store" target="_blank" onClick={() => setMoreSheetOpen(false)}>
                <ExternalLink size={15} /> View Live Storefront
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* SHIPPING LABEL MODAL (SUPPORTS SINGLE AND BATCH COMBINED PDF) */}
      {selectedLabelOrders && selectedLabelOrders.length > 0 && (
        <ShippingLabelModal
          orders={selectedLabelOrders}
          onClose={() => setSelectedLabelOrders(null)}
        />
      )}

      {/* EXCEL EXPORT MODAL */}
      <ExcelExportModal
        isOpen={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        defaultType={exportModalType}
      />
    </div>
  );
}
