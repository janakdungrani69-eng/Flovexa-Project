"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import AtelierBrandLink from "@/components/atelier-brand-link";
import {
  BadgeIndianRupee,
  Check,
  ChevronRight,
  ClipboardList,
  ExternalLink,
  Eye,
  EyeOff,
  ImagePlus,
  Package,
  Plus,
  Printer,
  Save,
  Search,
  Settings,
  Store,
  Tag,
  Trash2,
  Truck,
  Undo2,
  AlertTriangle,
  Minus,
  UploadCloud,
  Sparkles,
  ArrowLeft,
  ShieldCheck,
  ArrowRight,
  CheckCircle2,
  Copy,
  RefreshCw,
  ImageIcon,
  FileSpreadsheet,
  Download,
  Camera,
  Handshake,
} from "lucide-react";
import ShippingLabelModal, { type ShippingLabelOrder } from "@/components/shipping-label-modal";
import SellerBanners from "@/components/seller-banners";
import { generateDefaultSku } from "@/lib/products";
import { PRODUCT_IMAGE_SPEC, standardizeProductImageToWebP } from "@/lib/image-standardizer";
import { downloadCsvFile, formatPhoneForExcel, formatDateForExcel } from "@/lib/excel-export";
import { DEFAULT_COURIER, MAHAVIR_TRACKING_PORTAL, SELF_DELIVERY_CARRIER, isSelfDeliveryCarrier } from "@/lib/delivery";

export type ProductVariantItem = {
  id?: string;
  sku?: string;
  size: string;
  pricePaise: number;
  compareAtPaise?: number;
  stock: number;
  imageUrl?: string;
  images?: string[];
};

export type VariantForm = {
  id?: string;
  sku?: string;
  size: string;
  price: string;
  compareAtPrice: string;
  stock: string;
  imageUrl: string;
};

type SellerProduct = {
  id: string;
  sku?: string;
  slug: string;
  name: string;
  category: string;
  pricePaise: number;
  compareAtPaise?: number;
  size: string;
  concentration: string;
  notes: string[];
  description: string;
  imageUrl?: string;
  images?: string[];
  accent: string;
  stock: number;
  active: boolean;
  createdAt: string;
  variants?: ProductVariantItem[];
};

type ProductForm = {
  name: string;
  slug: string;
  category: string;
  price: string;
  compareAtPrice: string;
  size: string;
  concentration: string;
  notes: string;
  description: string;
  imageUrl: string;
  images: string[];
  accent: string;
  stock: string;
  active: boolean;
  variants: VariantForm[];
};

type SellerOrderItem = {
  product_name: string;
  size: string;
  unit_price_paise: number;
  quantity: number;
  sku?: string;
  line_total_paise: number;
};

type SellerOrder = {
  id: string;
  order_number: string;
  customer_name: string;
  phone: string;
  shipping_address: { line1: string; line2?: string; city: string; state: string; pincode: string };
  status: string;
  created_at: string;
  order_items: SellerOrderItem[];
  fulfillment: {
    status: string;
    tracking_carrier: string | null;
    tracking_number: string | null;
    tracking_url: string | null;
  };
};

type SellerReturn = {
  id: string;
  order_id: string;
  order_number: string;
  customer_name: string;
  reason: string;
  details: string;
  status: string;
  created_at: string;
};

const money = (paise: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(
    paise / 100
  );

const blankForm = (category: string): ProductForm => ({
  name: "",
  slug: "",
  category,
  price: "",
  compareAtPrice: "",
  size: "50 ml",
  concentration: "Eau de Parfum",
  notes: "",
  description: "",
  imageUrl: "",
  images: [],
  accent: "#ad7045",
  stock: "10",
  active: true,
  variants: [
    { size: "50 ml", sku: "", price: "499", compareAtPrice: "999", stock: "10", imageUrl: "" },
  ],
});

const slugify = (value: string) =>
  value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 140);

function parseBottleSize(sizeStr: string): { amount: string; unit: string } {
  if (!sizeStr) return { amount: "", unit: "ml" };
  const trimmed = sizeStr.trim();
  const match = trimmed.match(/^(\d+(?:\.\d+)?)\s*(ml|g|oz)?$/i);
  if (match) {
    return {
      amount: match[1],
      unit: (match[2] || "ml").toLowerCase(),
    };
  }
  return { amount: trimmed, unit: "custom" };
}

const transitions: Record<string, string[]> = {
  paid: ["processing", "shipped", "delivered"],
  processing: ["shipped", "delivered"],
  shipped: ["delivered"],
  delivered: [],
};

const SUGGESTED_NOTES = [
  "Bergamot",
  "Turkish Rose",
  "Mysore Sandalwood",
  "Cambodian Oud",
  "Warm Amber",
  "Cardamom",
  "Madagascar Vanilla",
  "Pink Pepper",
  "White Musk",
  "Italian Neroli",
  "Kashmiri Saffron",
  "Atlas Cedarwood",
  "Indonesian Patchouli",
  "Rich Leather",
];

const CONCENTRATION_PRESETS = [
  "Eau de Parfum",
  "Extrait de Parfum",
  "Eau de Toilette",
  "Body Mist",
];

function autoGenerateStory(name: string, category: string, concentration: string, notes: string): string {
  const perfumeName = name.trim() || "This signature fragrance";
  const notesList = notes
    .split(",")
    .map((n) => n.trim())
    .filter(Boolean);
  const topNotes = notesList.slice(0, 2).join(" and ") || "fresh citrus accords and luminous spices";
  const heartNotes = notesList.slice(2, 4).join(" and ") || "opulent floral essences and aromatic woods";
  const baseNotes = notesList.slice(4).join(", ") || "Mysore sandalwood, warm amber, and sensual musk";

  const templates = [
    `Crafted for connoisseurs of refined luxury, ${perfumeName} opens with captivating bursts of ${topNotes}, seamlessly unfurling into an opulent heart of ${heartNotes}. The fragrance settles into an enduring, magnetic drydown of ${baseNotes}, leaving an unforgettable luxury sillage that lingers gracefully for hours.`,
    `An evocative olfactory creation from Flovexa's luxury archive, ${perfumeName} embodies effortless elegance. It radiates initial accords of ${topNotes}, reveals a deeply rich bouquet of ${heartNotes}, and concludes on a sensual foundation of ${baseNotes}. Perfect for signature everyday luxury and memorable evenings.`,
    `Sensual, sophisticated, and formulated at exquisite ${concentration || "Eau de Parfum"} potency, ${perfumeName} is an artisanal masterpiece. Experience the radiant opening of ${topNotes}, transitioning into intoxicating ${heartNotes}, anchored by warm, long-lasting ${baseNotes} for incomparable longevity.`,
  ];

  return templates[Math.floor(Math.random() * templates.length)];
}

export default function SellerDashboard({
  storeName: initialStoreName,
  initialProducts,
  categories,
}: {
  storeName: string;
  initialProducts: SellerProduct[];
  categories: string[];
}) {
  const [tab, setTab] = useState<"orders" | "products" | "banners" | "returns" | "earnings" | "settings">("orders");
  const [currentStoreName, setCurrentStoreName] = useState(initialStoreName);
  const [storeNameInput, setStoreNameInput] = useState(initialStoreName);
  const [savingStoreName, setSavingStoreName] = useState(false);

  const [products, setProducts] = useState(initialProducts);
  const [orders, setOrders] = useState<SellerOrder[]>([]);
  const [returns, setReturns] = useState<SellerReturn[]>([]);
  const [grossSales, setGrossSales] = useState(0);
  const [ordersLoaded, setOrdersLoaded] = useState(false);
  const [ordersError, setOrdersError] = useState("");
  const [selectedLabelOrders, setSelectedLabelOrders] = useState<ShippingLabelOrder[] | null>(null);
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);

  // Product Catalog Search, Filter & Sort
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "hidden" | "low_stock">("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"newest" | "price_asc" | "price_desc" | "stock_asc">("newest");

  // Order Search & Filter State
  const [orderSearchQuery, setOrderSearchQuery] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState<
    "active" | "pending" | "shipped" | "completed" | "delivered" | "cancelled" | "all"
  >("active");

  // Inline Quick Stock Edits
  const [stockDrafts, setStockDrafts] = useState<Record<string, number>>({});
  const [savingStockId, setSavingStockId] = useState<string | null>(null);

  // Form states
  const [form, setForm] = useState<ProductForm>(() => blankForm(categories[0] ?? "Perfume"));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [activeFormStep, setActiveFormStep] = useState<1 | 2 | 3 | 4>(1);
  const [activeVariantTab, setActiveVariantTab] = useState<number>(0);
  const [previewVariantIndex, setPreviewVariantIndex] = useState<number>(0);
  const [busy, setBusy] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [coverFeedback, setCoverFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [uploadingVariantIndex, setUploadingVariantIndex] = useState<number | null>(null);
  const [variantUploadErrors, setVariantUploadErrors] = useState<Record<number, string>>({});
  const [variantUrlInputs, setVariantUrlInputs] = useState<Record<number, boolean>>({});
  const [deletingProductId, setDeletingProductId] = useState<string | null>(null);
  const [deletingOrderId, setDeletingOrderId] = useState<string | null>(null);
  const [savingFulfillment, setSavingFulfillment] = useState<string | null>(null);
  const [deliveryModes, setDeliveryModes] = useState<Record<string, "courier" | "self">>({});
  const [drafts, setDrafts] = useState<Record<string, { status: string; trackingCarrier: string; trackingNumber: string; trackingUrl: string }>>({});
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  // Metrics
  const activeProducts = useMemo(() => products.filter((p) => p.active).length, [products]);
  const lowStockProducts = useMemo(() => products.filter((p) => p.stock <= 5).length, [products]);
  const totalStockUnits = useMemo(() => {
    return products.reduce((acc, p) => {
      if (p.variants && p.variants.length > 0) {
        return acc + p.variants.reduce((vAcc, v) => vAcc + (Number(v.stock) || 0), 0);
      }
      return acc + (Number(p.stock) || 0);
    }, 0);
  }, [products]);

  // Order Metrics
  const isSellerCompleted = (o: SellerOrder) =>
    ["delivered", "cancelled", "refunded"].includes(o.fulfillment.status) ||
    ["cancelled", "refunded"].includes(o.status);

  const activeOrdersCount = useMemo(
    () => orders.filter((o) => !isSellerCompleted(o)).length,
    [orders]
  );
  const completedOrdersCount = useMemo(
    () => orders.filter((o) => isSellerCompleted(o)).length,
    [orders]
  );
  const pendingOrdersCount = useMemo(
    () => orders.filter((o) => !isSellerCompleted(o) && (o.fulfillment.status === "paid" || o.fulfillment.status === "processing")).length,
    [orders]
  );
  const shippedOrdersCount = useMemo(
    () => orders.filter((o) => !isSellerCompleted(o) && o.fulfillment.status === "shipped").length,
    [orders]
  );
  const deliveredOrdersCount = useMemo(
    () => orders.filter((o) => o.fulfillment.status === "delivered").length,
    [orders]
  );
  const cancelledOrdersCount = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.fulfillment.status === "cancelled" ||
          o.fulfillment.status === "refunded" ||
          o.status === "cancelled" ||
          o.status === "refunded"
      ).length,
    [orders]
  );

  // Return Metrics
  const pendingReturnsCount = useMemo(
    () => returns.filter((r) => r.status === "pending" || r.status === "processing").length,
    [returns]
  );
  const resolvedReturnsCount = useMemo(
    () => returns.filter((r) => r.status === "approved" || r.status === "completed" || r.status === "rejected").length,
    [returns]
  );

  // Filtered Orders for Merchant Orders Tab
  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      const completed = isSellerCompleted(order);
      if (orderStatusFilter === "active") {
        if (completed) return false;
      } else if (orderStatusFilter === "completed") {
        if (!completed) return false;
      } else if (orderStatusFilter === "pending") {
        if (completed || (order.fulfillment.status !== "paid" && order.fulfillment.status !== "processing")) return false;
      } else if (orderStatusFilter === "shipped") {
        if (completed || order.fulfillment.status !== "shipped") return false;
      } else if (orderStatusFilter === "delivered") {
        if (order.fulfillment.status !== "delivered") return false;
      } else if (orderStatusFilter === "cancelled") {
        if (
          order.fulfillment.status !== "cancelled" &&
          order.fulfillment.status !== "refunded" &&
          order.status !== "cancelled" &&
          order.status !== "refunded"
        ) {
          return false;
        }
      }

      if (orderSearchQuery.trim()) {
        const q = orderSearchQuery.toLowerCase().trim();
        const cleanQ = q.replace(/^#/, "");
        const matchNum =
          order.order_number?.toLowerCase().includes(cleanQ) ||
          order.id?.toLowerCase().includes(cleanQ);
        const matchName = order.customer_name?.toLowerCase().includes(q);
        const matchPhone = order.phone?.includes(cleanQ);
        const matchItem = order.order_items?.some((it) => it.product_name.toLowerCase().includes(q));
        if (!matchNum && !matchName && !matchPhone && !matchItem) return false;
      }

      return true;
    });
  }, [orders, orderStatusFilter, orderSearchQuery]);

  // Filtered & Sorted Products
  const filteredProducts = useMemo(() => {
    let result = [...products];

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.notes.some((n) => n.toLowerCase().includes(q)) ||
          p.slug.toLowerCase().includes(q) ||
          (p.sku && p.sku.toLowerCase().includes(q)) ||
          (p.variants && p.variants.some((v) => v.sku && v.sku.toLowerCase().includes(q)))
      );
    }

    // Status filter
    if (statusFilter === "active") {
      result = result.filter((p) => p.active);
    } else if (statusFilter === "hidden") {
      result = result.filter((p) => !p.active);
    } else if (statusFilter === "low_stock") {
      result = result.filter((p) => p.stock <= 5);
    }

    // Category filter
    if (categoryFilter !== "all") {
      result = result.filter((p) => p.category === categoryFilter);
    }

    // Sorting
    if (sortBy === "price_asc") {
      result.sort((a, b) => a.pricePaise - b.pricePaise);
    } else if (sortBy === "price_desc") {
      result.sort((a, b) => b.pricePaise - a.pricePaise);
    } else if (sortBy === "stock_asc") {
      result.sort((a, b) => a.stock - b.stock);
    } else {
      // Newest first
      result.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }

    return result;
  }, [products, searchQuery, statusFilter, categoryFilter, sortBy]);

  // Load orders immediately, then run non-blocking Razorpay/Mahavir sync in background (throttled)
  useEffect(() => {
    let cancelled = false;
    const loadSellerOrders = () =>
      fetch("/api/seller/orders", { cache: "no-store" })
        .then(async (response) => {
          const data = await response.json();
          if (!response.ok) throw new Error(data.error || "Could not load Seller orders.");
          if (cancelled) return;
          setOrders(data.orders ?? []);
          setReturns(data.returns ?? []);
          setGrossSales(data.grossSalesPaise ?? 0);
          setOrdersLoaded(true);
        })
        .catch((error: unknown) => {
          if (cancelled) return;
          setOrdersError(error instanceof Error ? error.message : "Could not load Seller orders.");
          setOrdersLoaded(true);
        });

    void loadSellerOrders().then(() => {
      if (cancelled || typeof window === "undefined") return;
      const lastSync = Number(window.sessionStorage.getItem("flovexa_last_bg_sync") || "0");
      if (Date.now() - lastSync < 120_000) return;
      window.sessionStorage.setItem("flovexa_last_bg_sync", String(Date.now()));
      void fetch("/api/orders/sync", { method: "POST" })
        .then((res) => (res.ok ? res.json() : null))
        .then((syncData) => {
          if (
            !cancelled &&
            syncData &&
            ((syncData.orders?.synced ?? 0) > 0 || (syncData.delivery?.deliveredCount ?? 0) > 0)
          ) {
            void loadSellerOrders();
          }
        })
        .catch(() => {});
    });

    return () => {
      cancelled = true;
    };
  }, []);

  // Sync with URL query (?action=new-product / ?action=edit-product&id=...)
  useEffect(() => {
    if (typeof window === "undefined") return;

    const syncWithUrl = () => {
      const params = new URLSearchParams(window.location.search);
      const urlTab = params.get("tab");
      if (urlTab && ["orders", "products", "banners", "returns", "earnings", "settings"].includes(urlTab)) {
        setTab(urlTab as any);
      }
      const action = params.get("action");
      if (action === "new-product") {
        setTab("products");
        setEditingId(null);
        setForm(blankForm(categories[0] ?? "Perfume"));
        setActiveFormStep(1);
        setActiveVariantTab(0);
        setPreviewVariantIndex(0);
        setFormOpen(true);
      } else if (action === "edit-product") {
        const id = params.get("id");
        if (id) {
          const found = products.find((p) => p.id === id);
          if (found) {
            setTab("products");
            setEditingId(found.id);
            setActiveFormStep(1);
            setActiveVariantTab(0);
            setPreviewVariantIndex(0);
            setFormOpen(true);
          }
        }
      } else if (!action) {
        setFormOpen(false);
        setEditingId(null);
      }
    };

    window.addEventListener("popstate", syncWithUrl);
    return () => window.removeEventListener("popstate", syncWithUrl);
  }, [products, categories]);

  function closeStudio() {
    setFormOpen(false);
    setEditingId(null);
    setMessage("");
    setErrorMessage("");
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.delete("action");
      url.searchParams.delete("id");
      window.history.pushState(null, "", url.pathname + (url.search ? url.search : ""));
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function beginAdd() {
    setTab("products");
    setEditingId(null);
    setForm(blankForm(categories[0] ?? "Perfume"));
    setActiveFormStep(1);
    setActiveVariantTab(0);
    setPreviewVariantIndex(0);
    setCoverFeedback(null);
    setFormOpen(true);
    setMessage("");
    setErrorMessage("");
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("action", "new-product");
      url.searchParams.delete("id");
      window.history.pushState({ formOpen: true }, "", url.pathname + "?" + url.searchParams.toString());
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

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
    const mapped: ShippingLabelOrder[] = targetOrders.map((order) => {
      const draft = draftFor(order);
      return {
        id: order.id,
        order_number: order.order_number,
        customer_name: order.customer_name,
        phone: order.phone,
        shipping_address: order.shipping_address,
        status: draft.status,
        payment_status: "captured",
        total_paise: order.order_items.reduce((s, it) => s + it.line_total_paise, 0),
        created_at: order.created_at,
        tracking_carrier: draft.trackingCarrier,
        tracking_number: draft.trackingNumber,
        tracking_url: draft.trackingUrl,
        order_items: order.order_items,
      };
    });
    setSelectedLabelOrders(mapped);
  }

  async function handleDeleteOrder(order: SellerOrder) {
    const ok = window.confirm(
      `Kya aap order ${order.order_number} (${order.customer_name}) ko permanently delete karna chahte hain? Ye test orders ko hatane ke liye hai.`
    );
    if (!ok) return;

    setDeletingOrderId(order.id);
    try {
      const res = await fetch(`/api/seller/orders/${order.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Order delete nahi ho saka.");
      }

      setOrders((prev) => prev.filter((o) => o.id !== order.id));
      setSelectedOrderIds((prev) => prev.filter((id) => id !== order.id));
      setMessage(`Order ${order.order_number} successfully delete ho gaya.`);
      setTimeout(() => setMessage(""), 5000);
    } catch (err: any) {
      setErrorMessage(err.message || "Order delete karne me dikkat aayi.");
      setTimeout(() => setErrorMessage(""), 5000);
    } finally {
      setDeletingOrderId(null);
    }
  }

  function handleExportSellerOrders(ordersToExport?: SellerOrder[]) {
    const list = ordersToExport || (selectedOrderIds.length > 0 ? filteredOrders.filter((o) => selectedOrderIds.includes(o.id)) : filteredOrders);
    if (!list.length) {
      alert("Export karne ke liye koi order nahi hai.");
      return;
    }

    const headers = [
      "Order ID",
      "Order Date & Time (IST)",
      "Customer Name",
      "Customer Phone",
      "Delivery Address",
      "City",
      "State",
      "Pincode",
      "Items Bought",
      "Total Bottles",
      "Order Amount (INR)",
      "Order Status",
      "Courier Partner",
      "Tracking Number (AWB)",
      "Tracking URL",
    ];

    const rows = list.map((ord) => {
      const addr = (ord.shipping_address as any) || {};
      const fullAddr = [addr.line1, addr.line2].filter(Boolean).join(", ");
      const itemsDesc = ord.order_items.map((it) => `${it.product_name} (${it.size}) × ${it.quantity}`).join(" | ");
      const totalBottles = ord.order_items.reduce((s, it) => s + (it.quantity || 1), 0);
      const totalAmount = (ord.order_items.reduce((s, it) => s + it.line_total_paise, 0) / 100).toFixed(2);

      return [
        ord.order_number || ord.id,
        formatDateForExcel(ord.created_at),
        ord.customer_name || "Valued Customer",
        formatPhoneForExcel(ord.phone),
        fullAddr,
        addr.city || "",
        addr.state || "",
        addr.pincode ? `\t${addr.pincode}` : "",
        itemsDesc,
        totalBottles,
        totalAmount,
        ord.status,
        ord.fulfillment.tracking_carrier || "Mahavir Express",
        ord.fulfillment.tracking_number ? `\t${ord.fulfillment.tracking_number}` : "",
        ord.fulfillment.tracking_url || "",
      ];
    });

    const filename = `Flovexa_Seller_Orders_${new Date().toISOString().split("T")[0]}.csv`;
    downloadCsvFile(filename, headers, rows);
  }

  function handleAddVariant(presetSize?: string) {
    setForm((current) => {
      const existingPrice = current.variants.find((v) => Number(v.price) > 0)?.price || "499";
      const existingMrp = current.variants.find((v) => Number(v.compareAtPrice) > 0)?.compareAtPrice || "999";
      const existingStock = current.variants[0]?.stock || "10";
      const next = [
        ...current.variants,
        {
          size: presetSize || "50 ml",
          sku: "",
          price: existingPrice,
          compareAtPrice: existingMrp,
          stock: existingStock,
          imageUrl: "",
        },
      ];
      setActiveVariantTab(next.length - 1);
      return {
        ...current,
        variants: next,
      };
    });
  }

  function handleRemoveVariant(index: number) {
    setForm((current) => {
      if (current.variants.length <= 1) return current;
      const next = current.variants.filter((_, idx) => idx !== index);
      setActiveVariantTab((prev) => Math.min(prev, next.length - 1));
      return {
        ...current,
        variants: next,
      };
    });
  }

  function handleAutoWriteStory() {
    const generated = autoGenerateStory(form.name, form.category, form.concentration, form.notes);
    setForm((cur) => ({ ...cur, description: generated }));
    setMessage("✨ Luxury perfume story auto-written! You can edit or tweak it freely.");
  }

  function handleToggleNote(note: string) {
    setForm((cur) => {
      const list = cur.notes
        .split(",")
        .map((n) => n.trim())
        .filter(Boolean);
      const exists = list.some((n) => n.toLowerCase() === note.toLowerCase());
      let nextList: string[];
      if (exists) {
        nextList = list.filter((n) => n.toLowerCase() !== note.toLowerCase());
      } else {
        nextList = [...list, note];
      }
      return { ...cur, notes: nextList.join(", ") };
    });
  }
  function handleFormSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void saveProduct();
  }

  function buildProductPayload(targetForm: ProductForm, productId?: string | null) {
    const safeCover = targetForm.imageUrl.trim().startsWith("blob:") ? "" : targetForm.imageUrl.trim();
    const safeGallery = targetForm.images.filter((u) => Boolean(u) && !u.startsWith("blob:"));
    const variantPhotos = targetForm.variants
      .map((v) => v.imageUrl?.trim())
      .filter((url): url is string => Boolean(url && !url.startsWith("blob:")));
    const primaryImage = safeCover || safeGallery[0] || variantPhotos[0] || undefined;
    const finalImages = Array.from(
      new Set([primaryImage, ...safeGallery, ...variantPhotos].filter((u): u is string => Boolean(u)))
    );

    const primaryVar = targetForm.variants[0];
    const primaryPrice = Number(primaryVar?.price || targetForm.price || 499);
    const primaryCompareAt = primaryVar?.compareAtPrice
      ? Number(primaryVar.compareAtPrice)
      : targetForm.compareAtPrice
        ? Number(targetForm.compareAtPrice)
        : null;
    const totalStock = targetForm.variants.reduce((acc, v) => acc + (Number(v.stock) || 0), 0);

    return {
      ...(productId ? { id: productId } : {}),
      ...targetForm,
      size: primaryVar?.size.trim() || targetForm.size || "50 ml",
      price: primaryPrice,
      compareAtPrice: primaryCompareAt,
      stock: totalStock,
      imageUrl: primaryImage,
      images: finalImages,
      slug: slugify(targetForm.slug || targetForm.name) || `perfume-${Date.now()}`,
      variants: targetForm.variants.map((v, i) => {
        const vImg = v.imageUrl?.trim();
        const resolvedVImg = vImg && !vImg.startsWith("blob:") ? vImg : primaryImage || null;
        return {
          id: v.id,
          sku: v.sku?.trim().toUpperCase() || generateDefaultSku(targetForm.name, v.size, i),
          size: v.size.trim(),
          price: Number(v.price),
          compareAtPrice: v.compareAtPrice ? Number(v.compareAtPrice) : null,
          stock: Number(v.stock) || 0,
          imageUrl: resolvedVImg,
        };
      }),
    };
  }

  async function uploadMainCoverPhoto(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setBusy(true);
    setUploadingCover(true);
    setCoverFeedback(null);
    setMessage("");
    setErrorMessage("");
    const previousCover =
      form.variants[previewVariantIndex]?.imageUrl || form.imageUrl || form.images[0] || "";
    let localPreviewUrl = "";
    try {
      let file = fileList[0];
      try {
        file = await compressImage(file);
      } catch {}

      // Instant optimistic local preview across cover, gallery, and active variant
      localPreviewUrl = URL.createObjectURL(file);
      setForm((cur) => {
        const restImages = cur.images.filter(
          (img) => img !== localPreviewUrl && img !== previousCover
        );
        return {
          ...cur,
          imageUrl: localPreviewUrl,
          images: [localPreviewUrl, ...restImages],
          variants: cur.variants.map((v, idx) =>
            idx === previewVariantIndex || !v.imageUrl || v.imageUrl === previousCover
              ? { ...v, imageUrl: localPreviewUrl }
              : v
          ),
        };
      });

      const body = new FormData();
      body.append("images", file);
      const response = await fetch("/api/seller/products/image", { method: "POST", body });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not upload bottle photo.");

      const newUrl: string =
        Array.isArray(data.imageUrls) && data.imageUrls[0]
          ? data.imageUrls[0]
          : data.imageUrl || "";

      if (newUrl) {
        const nextForm: ProductForm = {
          ...form,
          imageUrl: newUrl,
          images: [
            newUrl,
            ...form.images.filter(
              (img) => img !== localPreviewUrl && img !== previousCover && img !== newUrl
            ),
          ],
          variants: form.variants.map((v, idx) =>
            idx === previewVariantIndex ||
            !v.imageUrl ||
            v.imageUrl === previousCover ||
            v.imageUrl === localPreviewUrl
              ? { ...v, imageUrl: newUrl }
              : v
          ),
        };
        setForm(nextForm);

        // If editing an existing perfume, auto-save the new photo to Supabase immediately
        if (editingId && nextForm.name.trim().length >= 2 && nextForm.variants.length > 0) {
          try {
            const payload = buildProductPayload(nextForm, editingId);
            const saveRes = await fetch("/api/seller/products", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload),
            });
            const saveData = await saveRes.json();
            if (saveRes.ok && saveData.product) {
              const updated = saveData.product as SellerProduct;
              setProducts((current) =>
                current.map((item) => (item.id === updated.id ? updated : item))
              );
              setCoverFeedback({ type: "success", text: "Photo changed & saved live!" });
              setMessage(`Photo updated & saved for "${updated.name}"!`);
            } else {
              setCoverFeedback({
                type: "error",
                text: saveData.error || "Photo uploaded — click Save Changes below to finish.",
              });
              setMessage("Photo uploaded! Click 'Save Changes' below to finish.");
            }
          } catch {
            setCoverFeedback({
              type: "success",
              text: "Photo uploaded — click Save Changes below to publish.",
            });
            setMessage("Photo uploaded! Click 'Save Changes' below to publish.");
          }
        } else {
          setCoverFeedback({ type: "success", text: "Bottle photo ready!" });
          setMessage("Main bottle cover photo uploaded successfully!");
        }
      }
    } catch (err) {
      if (localPreviewUrl) {
        setForm((cur) => {
          const cleaned = cur.images.filter((img) => img !== localPreviewUrl);
          const restoredImages =
            previousCover && !cleaned.includes(previousCover)
              ? [previousCover, ...cleaned]
              : cleaned;
          return {
            ...cur,
            imageUrl: previousCover,
            images: restoredImages,
            variants: cur.variants.map((v) =>
              v.imageUrl === localPreviewUrl ? { ...v, imageUrl: previousCover } : v
            ),
          };
        });
      }
      const errText = err instanceof Error ? err.message : "Could not upload bottle photo.";
      setCoverFeedback({ type: "error", text: errText });
      setErrorMessage(errText);
    } finally {
      if (localPreviewUrl) {
        try {
          URL.revokeObjectURL(localPreviewUrl);
        } catch {}
      }
      setUploadingCover(false);
      setBusy(false);
    }
  }

  async function uploadGalleryImages(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setBusy(true);
    setMessage("");
    setErrorMessage("");
    try {
      const processedFiles: File[] = [];
      const localPreviews: string[] = [];
      for (let i = 0; i < fileList.length; i++) {
        let f = fileList[i];
        try {
          f = await compressImage(f);
        } catch {}
        processedFiles.push(f);
        localPreviews.push(URL.createObjectURL(f));
      }

      // Instant optimistic local preview in gallery & cover
      setForm((current) => ({
        ...current,
        images: [...current.images, ...localPreviews],
        imageUrl: current.imageUrl || localPreviews[0],
      }));

      const body = new FormData();
      for (const f of processedFiles) {
        body.append("images", f);
      }
      const response = await fetch("/api/seller/products/image", { method: "POST", body });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not upload gallery photos.");

      const urls: string[] = Array.isArray(data.imageUrls)
        ? data.imageUrls
        : data.imageUrl
        ? [data.imageUrl]
        : [];

      if (urls.length > 0) {
        setForm((current) => {
          const cleanImages = current.images.filter((u) => !localPreviews.includes(u));
          urls.forEach((u) => {
            if (!cleanImages.includes(u)) cleanImages.push(u);
          });
          const nextCover = localPreviews.includes(current.imageUrl) ? urls[0] : (current.imageUrl || urls[0]);
          return {
            ...current,
            images: cleanImages,
            imageUrl: nextCover,
          };
        });
        setMessage(`${urls.length} photo(s) added to fragrance gallery!`);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Could not upload gallery photo.");
    } finally {
      setBusy(false);
    }
  }

  function handleUpdateVariant(index: number, patch: Partial<VariantForm>) {
    setForm((current) => {
      const next = [...current.variants];
      next[index] = { ...next[index], ...patch };
      return {
        ...current,
        variants: next,
      };
    });
  }

  async function compressImage(file: File): Promise<File> {
    return standardizeProductImageToWebP(file, PRODUCT_IMAGE_SPEC.width, 0.9);
  }

  async function uploadVariantPhoto(variantIndex: number, fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setUploadingVariantIndex(variantIndex);
    setMessage("");
    setErrorMessage("");
    try {
      let file = fileList[0];
      try {
        file = await compressImage(file);
      } catch {}

      // Instant optimistic local preview for this variant and stage
      const localPreviewUrl = URL.createObjectURL(file);
      handleUpdateVariant(variantIndex, { imageUrl: localPreviewUrl });
      setForm((current) => ({
        ...current,
        imageUrl: current.imageUrl || localPreviewUrl,
        images: current.images.includes(localPreviewUrl) ? current.images : [...current.images, localPreviewUrl],
      }));

      const body = new FormData();
      body.append("images", file);
      const response = await fetch("/api/seller/products/image", { method: "POST", body });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not upload photo.");

      const newUrl: string =
        Array.isArray(data.imageUrls) && data.imageUrls[0]
          ? data.imageUrls[0]
          : data.imageUrl || "";

      if (newUrl) {
        handleUpdateVariant(variantIndex, { imageUrl: newUrl });
        setForm((current) => {
          const nextImages = current.images.filter((img) => img !== localPreviewUrl);
          if (!nextImages.includes(newUrl)) nextImages.push(newUrl);
          return {
            ...current,
            images: nextImages,
            imageUrl: current.imageUrl === localPreviewUrl ? newUrl : (current.imageUrl || newUrl),
          };
        });
        setMessage(`Photo for size "${form.variants[variantIndex]?.size || variantIndex + 1}" uploaded successfully!`);
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not upload photo.");
    } finally {
      setUploadingVariantIndex(null);
    }
  }

  function beginEdit(product: SellerProduct) {
    setTab("products");
    setEditingId(product.id);
    const existingImages =
      product.images && product.images.length > 0
        ? product.images
        : product.imageUrl
        ? [product.imageUrl]
        : [];

    const initialVariants: VariantForm[] =
      product.variants && product.variants.length > 0
        ? product.variants.map((v, i) => ({
            id: v.id,
            sku: v.sku || generateDefaultSku(product.name, v.size, i),
            size: v.size,
            price: String(v.pricePaise / 100),
            compareAtPrice: v.compareAtPaise ? String(v.compareAtPaise / 100) : "",
            stock: String(v.stock),
            imageUrl: v.imageUrl || "",
          }))
        : [
            {
              sku: product.sku || generateDefaultSku(product.name, product.size || "50 ml", 0),
              size: product.size || "50 ml",
              price: String(product.pricePaise / 100),
              compareAtPrice: product.compareAtPaise ? String(product.compareAtPaise / 100) : "",
              stock: String(product.stock),
              imageUrl: product.imageUrl || "",
            },
          ];

    setForm({
      name: product.name,
      slug: product.slug,
      category: product.category,
      price: initialVariants[0]?.price || String(product.pricePaise / 100),
      compareAtPrice: initialVariants[0]?.compareAtPrice || (product.compareAtPaise ? String(product.compareAtPaise / 100) : ""),
      size: initialVariants[0]?.size || product.size,
      concentration: product.concentration,
      notes: product.notes.join(", "),
      description: product.description,
      imageUrl: product.imageUrl ?? existingImages[0] ?? "",
      images: existingImages,
      accent: product.accent,
      stock: String(product.stock),
      active: product.active,
      variants: initialVariants,
    });
    setActiveFormStep(1);
    setActiveVariantTab(0);
    setPreviewVariantIndex(0);
    setCoverFeedback(null);
    setFormOpen(true);
    setMessage("");
    setErrorMessage("");
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("action", "edit-product");
      url.searchParams.set("id", product.id);
      window.history.pushState({ formOpen: true, id: product.id }, "", url.pathname + "?" + url.searchParams.toString());
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  async function saveProduct(event?: FormEvent<HTMLFormElement>) {
    if (event) event.preventDefault();
    setBusy(true);
    setMessage("");
    setErrorMessage("");
    try {
      if (!form.variants || form.variants.length === 0) {
        throw new Error("Please add at least one bottle size variation.");
      }

      for (let i = 0; i < form.variants.length; i++) {
        const v = form.variants[i];
        if (!v.size.trim()) {
          throw new Error(`Size name is required for size variation #${i + 1}`);
        }
        const p = Number(v.price);
        if (Number.isNaN(p) || p <= 0) {
          throw new Error(`Valid selling price in ₹ is required for variation "${v.size}"`);
        }
      }

      const payload = buildProductPayload(form, editingId);
      const response = await fetch("/api/seller/products", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save this perfume.");
      const product = data.product as SellerProduct;
      setProducts((current) =>
        editingId ? current.map((item) => (item.id === product.id ? product : item)) : [product, ...current]
      );
      closeStudio();
      setMessage(editingId ? `Changes saved for "${product.name}".` : `"${product.name}" added to your catalogue!`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not save this perfume.");
    } finally {
      setBusy(false);
    }
  }



  async function deleteProduct(product: SellerProduct) {
    if (!window.confirm(`Delete "${product.name}" from your catalogue?`)) return;
    setDeletingProductId(product.id);
    setMessage("");
    setErrorMessage("");
    try {
      const response = await fetch("/api/seller/products", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: product.id }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not delete this perfume.");
      setProducts((current) => current.filter((item) => item.id !== product.id));
      setMessage(`"${product.name}" deleted from your catalogue.`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not delete this perfume.");
    } finally {
      setDeletingProductId(null);
    }
  }

  // Quick 1-click toggle visibility
  async function toggleProduct(product: SellerProduct) {
    setErrorMessage("");
    setMessage("");
    try {
      const response = await fetch("/api/seller/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: product.id, active: !product.active }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not update status.");
      setProducts((current) => current.map((item) => (item.id === product.id ? data.product : item)));
      setMessage(
        data.product.active
          ? `"${product.name}" is now LIVE on Flovexa store!`
          : `"${product.name}" is now HIDDEN (Draft).`
      );
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not update visibility.");
    }
  }

  // Inline Quick Stock edit
  function handleStockChange(productId: string, val: number) {
    setStockDrafts((curr) => ({ ...curr, [productId]: Math.max(0, val) }));
  }

  async function saveQuickStock(product: SellerProduct) {
    const newStock = stockDrafts[product.id] ?? product.stock;
    setSavingStockId(product.id);
    setErrorMessage("");
    setMessage("");
    try {
      const response = await fetch("/api/seller/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: product.id, stock: newStock }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not update stock.");
      setProducts((current) => current.map((item) => (item.id === product.id ? data.product : item)));
      setMessage(`Stock updated for "${product.name}" to ${newStock} units.`);
      setStockDrafts((curr) => {
        const copy = { ...curr };
        delete copy[product.id];
        return copy;
      });
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not update stock.");
    } finally {
      setSavingStockId(null);
    }
  }

  // Update store profile name
  async function handleUpdateStoreName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingStoreName(true);
    setErrorMessage("");
    setMessage("");
    try {
      const res = await fetch("/api/seller/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storeName: storeNameInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not update store name.");
      setCurrentStoreName(data.storeName);
      setMessage("Store brand name updated successfully!");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Could not update store name.");
    } finally {
      setSavingStoreName(false);
    }
  }

  function deliveryModeFor(order: SellerOrder): "courier" | "self" {
    if (deliveryModes[order.id]) return deliveryModes[order.id];
    return isSelfDeliveryCarrier(order.fulfillment.tracking_carrier) ? "self" : "courier";
  }

  function draftFor(order: SellerOrder) {
    const selfDelivery = isSelfDeliveryCarrier(order.fulfillment.tracking_carrier);
    return (
      drafts[order.id] ?? {
        status: order.fulfillment.status,
        trackingCarrier: order.fulfillment.tracking_carrier || DEFAULT_COURIER,
        trackingNumber: order.fulfillment.tracking_number ?? "",
        trackingUrl: selfDelivery ? "" : (order.fulfillment.tracking_url || MAHAVIR_TRACKING_PORTAL),
      }
    );
  }

  async function saveFulfillment(order: SellerOrder) {
    const draft = draftFor(order);
    const mode = deliveryModeFor(order);
    setSavingFulfillment(order.id);
    setMessage("");
    setErrorMessage("");
    try {
      const response = await fetch(`/api/seller/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...draft,
          deliveryMode: mode,
          trackingCarrier: mode === "self" ? SELF_DELIVERY_CARRIER : (draft.trackingCarrier || DEFAULT_COURIER),
          trackingNumber: mode === "self" ? "" : draft.trackingNumber,
          trackingUrl: mode === "self" ? "" : (draft.trackingUrl || MAHAVIR_TRACKING_PORTAL),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not update shipment.");
      setOrders((current) =>
        current.map((item) => (item.id === order.id ? { ...item, fulfillment: data.fulfillment } : item))
      );
      setMessage(`Order ${order.order_number} shipment details updated.`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not update shipment.");
    } finally {
      setSavingFulfillment(null);
    }
  }

  async function handleQuickStatusUpdate(
    order: SellerOrder,
    updates: Partial<SellerOrder["fulfillment"]> & { deliveryMode?: "courier" | "self" }
  ) {
    const currentDraft = draftFor(order);
    const merged = { ...currentDraft, ...updates };
    const inferredMode: "courier" | "self" =
      updates.deliveryMode ??
      (isSelfDeliveryCarrier(merged.tracking_carrier || (merged as any).trackingCarrier)
        ? "self"
        : "courier");

    setSavingFulfillment(order.id);
    setMessage("");
    setErrorMessage("");
    try {
      const payload = {
        status: merged.status,
        deliveryMode: inferredMode,
        trackingCarrier:
          inferredMode === "self"
            ? SELF_DELIVERY_CARRIER
            : merged.tracking_carrier || (merged as any).trackingCarrier || DEFAULT_COURIER,
        trackingNumber:
          inferredMode === "self"
            ? ""
            : merged.tracking_number ?? (merged as any).trackingNumber ?? "",
        trackingUrl:
          inferredMode === "self"
            ? ""
            : merged.tracking_url || (merged as any).trackingUrl || MAHAVIR_TRACKING_PORTAL,
      };
      const response = await fetch(`/api/seller/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not update shipment.");
      setOrders((current) =>
        current.map((item) => (item.id === order.id ? { ...item, fulfillment: data.fulfillment } : item))
      );
      setDrafts((prev) => ({ ...prev, [order.id]: { ...merged, ...data.fulfillment } }));
      if (inferredMode === "self" && data.fulfillment.status === "delivered") {
        setMessage(`Order ${order.order_number} marked as Hand-Delivered! Customer review enabled.`);
      } else if (inferredMode === "self" && data.fulfillment.status === "shipped") {
        setMessage(`Order ${order.order_number} marked Out for Hand Delivery (no tracking ID needed).`);
      } else {
        setMessage(`Order ${order.order_number} status updated to ${data.fulfillment.status.replaceAll("_", " ")}.`);
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not update shipment.");
    } finally {
      setSavingFulfillment(null);
    }
  }

  async function handleSyncTracking(order: SellerOrder) {
    setSavingFulfillment(order.id);
    setMessage("");
    setErrorMessage("");
    try {
      const res = await fetch("/api/orders/track-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: order.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not sync tracking");
      if (data.status === "delivered") {
        setOrders((current) =>
          current.map((item) =>
            item.id === order.id
              ? { ...item, fulfillment: { ...item.fulfillment, status: "delivered" } }
              : item
          )
        );
        setMessage(`Order ${order.order_number} verified as DELIVERED by Mahavir Express! Customer review enabled.`);
      } else {
        setMessage(`Mahavir Express Tracking: Order ${order.order_number} is In Transit (AWB #${order.fulfillment.tracking_number || ""}).`);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Tracking sync failed");
    } finally {
      setSavingFulfillment(null);
    }
  }

  const tabs = [
    { id: "orders" as const, label: "Customer Orders", icon: ClipboardList, count: activeOrdersCount },
    { id: "products" as const, label: "Catalogue & Products", icon: Package, count: products.length },
    { id: "banners" as const, label: "Hero Banners", icon: ImageIcon },
    { id: "returns" as const, label: "Returns", icon: Undo2, count: returns.length },
    { id: "earnings" as const, label: "Gross Sales & Payouts", icon: BadgeIndianRupee },
    { id: "settings" as const, label: "Store Profile", icon: Settings },
  ];

  return (
    <main className="seller-page">
      {/* Top Navbar */}
      <header className="admin-topbar">
        <div className="admin-topbar-brand-wrap">
          <AtelierBrandLink href="/store" />
          <span className="portal-badge portal-badge-seller">
            <Store size={12} /> SELLER CENTRAL · MERCHANT WORKSPACE
          </span>
        </div>
        <div className="admin-topbar-actions">
          <Link href="/admin" className="portal-switch-link" title="Open Master Admin Control">
            <ShieldCheck size={12} /> Executive Admin ↗
          </Link>
          <Link href="/store" className="portal-switch-link" target="_blank" rel="noopener noreferrer">
            <ExternalLink size={12} /> View Customer Store ↗
          </Link>
          <span className="seller-badge-name">Merchant: {currentStoreName || "Seller account"}</span>
          <form action="/auth/signout" method="post">
            <button type="submit">Sign out</button>
          </form>
        </div>
      </header>

      <section className="seller-shell">
        {/* Sticky Luxury Sidebar Navigation */}
        <aside className="seller-sidebar">
          <div className="seller-sidebar-content">
            <div className="seller-sidebar-header">
              <span className="seller-sidebar-label">MERCHANT DASHBOARD</span>
            </div>
            <nav className="seller-sidebar-nav">
              {tabs.map(({ id, label, icon: Icon, count }) => (
                <button
                  key={id}
                  type="button"
                  className={`seller-nav-item ${tab === id ? "active" : ""}`}
                  onClick={() => setTab(id)}
                >
                  <Icon size={17} className="seller-nav-icon" />
                  <span className="seller-nav-text">{label}</span>
                  {count !== undefined && <small className="seller-nav-badge">{count}</small>}
                </button>
              ))}
            </nav>
          </div>

          <div className="seller-sidebar-brand">
            <div className="seller-brand-icon-box">
              <Store size={16} />
            </div>
            <div className="seller-brand-text-wrap">
              <strong>FLOVEXA MARKETPLACE</strong>
              <small>Authorized Merchant Portal</small>
            </div>
          </div>
        </aside>

        {/* Content Area */}
        <div className="seller-content">
          {tab === "products" && formOpen ? (
            /* DEDICATED NEW PAGE: ADD/EDIT PERFUME STUDIO */
            <div className="seller-dedicated-page-view">
              <div className="seller-dedicated-page-topbar">
                <button
                  type="button"
                  className="seller-back-link-btn"
                  onClick={closeStudio}
                >
                  <ArrowLeft size={16} />
                  <span>Back to Products Catalogue</span>
                </button>

                <div className="seller-dedicated-breadcrumbs">
                  <span className="crumb-root">Flovexa Seller Central</span>
                  <span className="crumb-sep">/</span>
                  <button type="button" onClick={closeStudio} className="crumb-link">
                    Catalogue
                  </button>
                  <span className="crumb-sep">/</span>
                  <span className="crumb-current">
                    {editingId ? `Edit "${form.name || "Perfume"}"` : "Add New Perfume"}
                  </span>
                </div>
              </div>

              {(message || errorMessage) && (
                <div className={`seller-message ${errorMessage ? "seller-message-error" : ""}`}>
                  {errorMessage || message}
                </div>
              )}

              <form className="seller-studio-form-v3" onSubmit={handleFormSubmit}>
                {/* Studio Header Banner */}
                <div className="seller-friendly-header">
                  <div className="seller-friendly-title-group">
                    <span className="seller-friendly-badge">
                      {editingId ? "EDIT PERFUME LISTING" : "NEW LUXURY LISTING"}
                    </span>
                    <h2 className="seller-friendly-title">
                      {editingId ? `Edit "${form.name || "Perfume"}"` : "Add New Fragrance to Flovexa"}
                    </h2>
                    <p className="seller-friendly-subtitle">
                      Fill in your perfume details below. See the real-time customer bottle card update instantly on the right!
                    </p>
                  </div>

                  <div className="seller-friendly-top-actions">
                    <button
                      type="button"
                      className="seller-btn-secondary"
                      onClick={closeStudio}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="seller-btn-primary"
                      disabled={busy || uploadingVariantIndex !== null}
                    >
                      <Sparkles size={15} />
                      {busy ? "Saving…" : editingId ? "Save Changes" : "Publish to Store"}
                    </button>
                  </div>
                </div>

                {/* 2-Column Split Workspace */}
                <div className="seller-studio-layout-grid">
                  {/* LEFT COLUMN: The Friendly Setup Cards */}
                  <div className="seller-studio-main-col">
                    {/* CARD 1: Fragrance Basics */}
                    <div className="seller-card-section">
                      <div className="seller-card-head">
                        <div className="seller-card-icon"><Package size={17} /></div>
                        <div>
                          <h3>1. Fragrance Essentials</h3>
                          <p>Name, category classification, and concentration formulation.</p>
                        </div>
                      </div>

                      <div className="seller-form-grid-2">
                        <div className="seller-form-group span-2">
                          <label>Perfume Name <span className="req">*</span></label>
                          <input
                            required
                            maxLength={120}
                            value={form.name}
                            onChange={(e) =>
                              setForm((cur) => ({
                                ...cur,
                                name: e.target.value,
                                slug: slugify(e.target.value),
                              }))
                            }
                            placeholder="e.g. Saffron Royale / Velvet Amber / Midnight Oud"
                          />
                          <small>Customer-facing product name displayed across Flovexa</small>
                        </div>

                        <div className="seller-form-group">
                          <label>Category <span className="req">*</span></label>
                          <select
                            value={form.category}
                            onChange={(e) => setForm((cur) => ({ ...cur, category: e.target.value }))}
                          >
                            {categories
                              .filter((c) => !["fragrance", "fragrance oils", "oil", "oils", "attar"].includes(c.trim().toLowerCase()))
                              .map((c) => (
                                <option key={c} value={c}>
                                  {c === "Perfume" ? "Perfumes (Eau de Parfum)" : c}
                                </option>
                              ))}
                          </select>
                        </div>

                        <div className="seller-form-group">
                          <label>Concentration Formulation <span className="req">*</span></label>
                          <input
                            required
                            maxLength={80}
                            value={form.concentration}
                            onChange={(e) => setForm((cur) => ({ ...cur, concentration: e.target.value }))}
                            placeholder="e.g. Eau de Parfum"
                          />
                          {/* Quick Chips for Concentration */}
                          <div className="seller-quick-pill-strip">
                            {CONCENTRATION_PRESETS.map((p) => (
                              <button
                                key={p}
                                type="button"
                                className={`seller-quick-pill ${form.concentration === p ? "selected" : ""}`}
                                onClick={() => setForm((cur) => ({ ...cur, concentration: p }))}
                              >
                                {p}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* CARD 2: Friendly Bottle Sizes & Pricing Matrix */}
                    <div className="seller-card-section">
                      <div className="seller-card-head">
                        <div className="seller-card-icon"><BadgeIndianRupee size={17} /></div>
                        <div>
                          <h3>2. Bottle Sizes, Pricing & Stock</h3>
                          <p>Configure all bottle sizes you sell. Set your customer purchase price, MRP, and stock for each.</p>
                        </div>
                      </div>

                      {/* 1-Click Quick Add Presets Bar */}
                      <div className="seller-quick-sizes-bar">
                        <span className="seller-quick-sizes-label">⚡ 1-Click Add Common Sizes:</span>
                        <div className="seller-quick-sizes-chips">
                          {["10 ml", "20 ml", "30 ml", "50 ml", "100 ml", "250 ml", "500 ml", "1000 ml"].map((size) => (
                            <button
                              key={size}
                              type="button"
                              className="seller-quick-size-btn"
                              onClick={() => handleAddVariant(size)}
                            >
                              + {size}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Variant Photo Mode Banner & 1-Click Actions */}
                      <div className="seller-variant-photo-mode-strip">
                        <div className="seller-variant-photo-mode-info">
                          <ImageIcon size={14} />
                          <strong>Product Main Image:</strong>
                          <span>Recommended: 1200 × 1200 px · Ratio: 1:1 · WebP (auto-optimized on upload)</span>
                        </div>
                        <div className="seller-variant-photo-actions">
                          <label className="seller-variant-action-pill highlight" title="Upload main perfume bottle cover photo directly">
                            <input
                              type="file"
                              accept="image/*,.jpg,.jpeg,.png,.webp,.avif,.jfif"
                              style={{ display: "none" }}
                              disabled={busy}
                              onChange={(e) => {
                                void uploadMainCoverPhoto(e.currentTarget.files);
                                e.currentTarget.value = "";
                              }}
                            />
                            <UploadCloud size={12} />
                            <span>+ Upload Main Bottle Photo</span>
                          </label>
                          <button
                            type="button"
                            className="seller-variant-action-pill"
                            onClick={() => {
                              const mainImg = form.imageUrl || form.images[0] || "";
                              if (!mainImg) {
                                setErrorMessage("Pehle main bottle photo upload karein.");
                                return;
                              }
                              setForm((cur) => ({
                                ...cur,
                                variants: cur.variants.map((v) => ({ ...v, imageUrl: mainImg })),
                              }));
                              setMessage("Sabhi bottle sizes me main photo apply kar di gayi hai!");
                            }}
                            title="Make all sizes use the main cover photo"
                          >
                            <Sparkles size={11} /> Apply Main Photo to All Sizes
                          </button>
                          <button
                            type="button"
                            className="seller-variant-action-pill muted"
                            onClick={() => {
                              setForm((cur) => ({
                                ...cur,
                                variants: cur.variants.map((v) => ({ ...v, imageUrl: "" })),
                              }));
                              setMessage("Sabhi sizes automatically main photo inherit karenge.");
                            }}
                            title="Reset all sizes to auto-inherit the main cover photo"
                          >
                            <RefreshCw size={11} /> Auto-Inherit Main Cover
                          </button>
                        </div>
                      </div>

                      {/* All Variations Visible Together in Friendly Cards List */}
                      <div className="seller-variations-friendly-list">
                        {form.variants.map((v, idx) => {
                          const { amount, unit } = parseBottleSize(v.size);
                          const autoSku = generateDefaultSku(form.name, v.size, idx);
                          const p = Number(v.price) || 0;
                          const mrp = Number(v.compareAtPrice) || 0;
                          const discount = mrp > p && p > 0 ? Math.round(((mrp - p) / mrp) * 100) : 0;
                          const stockNum = Number(v.stock) || 0;

                          return (
                            <div key={idx} className="seller-var-row-card">
                              <div className="seller-var-row-top">
                                <div className="seller-var-row-badge-wrap">
                                  <span className="seller-var-badge">Size #{idx + 1}</span>
                                  <strong className="seller-var-name">{v.size || "New Size"}</strong>
                                  {idx === 0 && <span className="seller-var-primary-tag">★ Primary Default Size</span>}
                                  {v.imageUrl && <span className="seller-var-custom-photo-badge">📷 Size Photo Set</span>}
                                </div>

                                <div className="seller-var-row-actions">
                                  <div className="seller-var-sku-input-wrap" title="Enter manual SKU code or click Auto">
                                    <label htmlFor={`var-sku-${idx}`} className="seller-var-sku-label">SKU:</label>
                                    <input
                                      id={`var-sku-${idx}`}
                                      type="text"
                                      className="seller-var-sku-input"
                                      value={v.sku}
                                      onChange={(e) => handleUpdateVariant(idx, { sku: e.target.value.toUpperCase() })}
                                      placeholder={autoSku}
                                      title="Type custom SKU manually (e.g. FLX-AQ-30ML)"
                                    />
                                    <button
                                      type="button"
                                      className="seller-var-auto-sku-pill"
                                      onClick={() => handleUpdateVariant(idx, { sku: autoSku })}
                                      title="Auto-fill recommended standard SKU"
                                    >
                                      <Sparkles size={11} />
                                      <span>Auto</span>
                                    </button>
                                  </div>
                                  {form.variants.length > 1 && (
                                    <button
                                      type="button"
                                      className="seller-var-remove-btn"
                                      onClick={() => handleRemoveVariant(idx)}
                                      title="Remove this size"
                                    >
                                      <Trash2 size={13} />
                                      <span>Remove</span>
                                    </button>
                                  )}
                                </div>
                              </div>

                              <div className="seller-var-row-fields">
                                {/* Size Volume */}
                                <div className="seller-form-group">
                                  <label>Volume / Size <span className="req">*</span></label>
                                  <div className="seller-input-suffix">
                                    <input
                                      required
                                      type={unit === "custom" ? "text" : "number"}
                                      min={unit === "custom" ? undefined : "1"}
                                      value={amount}
                                      onChange={(e) => {
                                        const raw = e.target.value;
                                        if (unit === "custom") {
                                          handleUpdateVariant(idx, { size: raw });
                                        } else {
                                          const cleaned = raw.replace(/[^\d.]/g, "");
                                          handleUpdateVariant(idx, { size: cleaned ? `${cleaned} ${unit}` : "" });
                                        }
                                      }}
                                      placeholder="50"
                                    />
                                    {unit !== "custom" && <span className="seller-unit-badge">{unit}</span>}
                                  </div>
                                </div>

                                {/* Selling Price */}
                                <div className="seller-form-group">
                                  <label>Selling Price (₹) <span className="req">*</span></label>
                                  <div className="seller-input-prefix">
                                    <span>₹</span>
                                    <input
                                      required
                                      type="number"
                                      min="1"
                                      step="0.01"
                                      value={v.price}
                                      onChange={(e) => handleUpdateVariant(idx, { price: e.target.value })}
                                      placeholder="499"
                                    />
                                  </div>
                                </div>

                                {/* MRP Price & Discount */}
                                <div className="seller-form-group">
                                  <div className="seller-label-inline-action">
                                    <label>MRP (₹) <small className="opt">(Opt)</small></label>
                                    {discount > 0 && <span className="seller-variant-discount-badge">{discount}% OFF</span>}
                                  </div>
                                  <div className="seller-input-prefix">
                                    <span>₹</span>
                                    <input
                                      type="number"
                                      min="1"
                                      step="0.01"
                                      value={v.compareAtPrice}
                                      onChange={(e) => handleUpdateVariant(idx, { compareAtPrice: e.target.value })}
                                      placeholder="999"
                                    />
                                  </div>
                                </div>

                                {/* Available Stock */}
                                <div className="seller-form-group">
                                  <div className="seller-label-inline-action">
                                    <label>Stock <span className="req">*</span></label>
                                    {stockNum > 0 ? (
                                      <span className="seller-stock-pill-micro ok">In Stock</span>
                                    ) : (
                                      <span className="seller-stock-pill-micro out">Out</span>
                                    )}
                                  </div>
                                  <div className="seller-input-plain">
                                    <input
                                      required
                                      type="number"
                                      min="0"
                                      step="1"
                                      value={v.stock}
                                      onChange={(e) => handleUpdateVariant(idx, { stock: e.target.value })}
                                      placeholder="10"
                                    />
                                  </div>
                                </div>
                              </div>

                              {/* Row Bottom: Photo uploader for this size */}
                              <div className="seller-var-row-bottom">
                                <div className="seller-var-photo-mini-zone">
                                  <span className="seller-var-photo-label">Size Photo:</span>
                                  {v.imageUrl ? (
                                    <div className="seller-var-photo-preview-item">
                                      <Image src={v.imageUrl} alt="" width={32} height={32} unoptimized />
                                      <span className="seller-var-photo-tag-custom">Custom Photo</span>
                                      <button
                                        type="button"
                                        onClick={() => handleUpdateVariant(idx, { imageUrl: "" })}
                                        className="seller-var-photo-remove"
                                        title="Remove custom photo (use main cover instead)"
                                      >
                                        ✕
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="seller-var-photo-inherit-wrap">
                                      {(form.imageUrl || form.images[0]) ? (
                                        <div className="seller-var-inherit-badge" title="This size uses the main product cover photo">
                                          <Image src={form.imageUrl || form.images[0]} alt="" width={22} height={22} unoptimized />
                                          <span>Same as Main Photo</span>
                                        </div>
                                      ) : null}
                                      <label className="seller-var-photo-upload-btn">
                                        <input
                                          type="file"
                                          accept="image/*,.jpg,.jpeg,.png,.webp,.avif,.jfif"
                                          disabled={uploadingVariantIndex === idx || busy}
                                          onChange={(e) => {
                                            void uploadVariantPhoto(idx, e.currentTarget.files);
                                            e.currentTarget.value = "";
                                          }}
                                        />
                                        <UploadCloud size={12} />
                                        <span>{uploadingVariantIndex === idx ? "Uploading…" : "+ Different Photo for this Size"}</span>
                                      </label>
                                      {form.images.length > 1 && (
                                        <select
                                          className="seller-var-pick-gallery-select"
                                          value=""
                                          onChange={(e) => {
                                            if (e.target.value) handleUpdateVariant(idx, { imageUrl: e.target.value });
                                          }}
                                          title="Pick from gallery photos"
                                        >
                                          <option value="">Gallery photo chunein…</option>
                                          {form.images.map((img, i) => (
                                            <option key={img} value={img}>Photo #{i + 1}</option>
                                          ))}
                                        </select>
                                      )}
                                    </div>
                                  )}
                                  <small className="seller-var-photo-hint">
                                    {v.imageUrl ? "Yeh size select karne par yeh specific photo dikhegi" : "(Agar alag photo nahi dali, to main photo hi dikhegi)"}
                                  </small>
                                </div>

                                <button
                                  type="button"
                                  className="seller-var-auto-sku-btn"
                                  onClick={() => handleUpdateVariant(idx, { sku: autoSku })}
                                  title="Generate standard SKU barcode"
                                >
                                  <Sparkles size={11} /> Auto SKU
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        className="seller-add-another-size-btn"
                        onClick={() => handleAddVariant()}
                      >
                        <Plus size={15} /> Add Another Bottle Size
                      </button>
                    </div>

                    {/* CARD 3: Photos & Visuals */}
                    <div className="seller-card-section">
                      <div className="seller-card-head">
                        <div className="seller-card-icon"><ImagePlus size={17} /></div>
                        <div>
                          <h3>3. Bottle Photography & Gallery</h3>
                          <p>Upload your main catalogue bottle cover and additional gallery angles.</p>
                        </div>
                      </div>

                      {/* Dropzone */}
                      <label className="seller-modern-dropzone">
                        <input
                          type="file"
                          multiple
                          accept="image/*,.jpg,.jpeg,.png,.webp,.avif,.jfif"
                          disabled={busy}
                          onChange={(e) => {
                            void uploadGalleryImages(e.currentTarget.files);
                            e.currentTarget.value = "";
                          }}
                        />
                        <div className="seller-dropzone-inner">
                          <div className="seller-dropzone-icon-circle">
                            <UploadCloud size={24} />
                          </div>
                          <div className="seller-dropzone-texts">
                            <strong>Click or Drag & Drop Bottle Photos Here</strong>
                            <span>Supports JPG, PNG, WebP, AVIF, JFIF (up to 20 MB each). Multiple photos allowed.</span>
                          </div>
                          <span className="seller-dropzone-action-btn">
                            <Plus size={14} /> Browse Photos from Device
                          </span>
                        </div>
                      </label>

                      {/* Gallery Preview Grid */}
                      {form.images.length > 0 && (
                        <div className="seller-gallery-preview-grid">
                          {form.images.map((imgUrl, idx) => {
                            const isCover = (form.imageUrl || form.images[0]) === imgUrl;
                            return (
                              <div key={`${imgUrl}-${idx}`} className={`seller-gallery-card-v2 ${isCover ? "is-cover" : ""}`}>
                                <div className="seller-gallery-card-thumb">
                                  <Image src={imgUrl} alt={`Gallery #${idx + 1}`} width={120} height={120} unoptimized />
                                  {isCover && <span className="seller-cover-badge-v2">★ Main Cover</span>}
                                  {!isCover && (
                                    <button
                                      type="button"
                                      className="seller-set-cover-btn-v2"
                                      onClick={() =>
                                        setForm((c) => {
                                          const prevCover = c.imageUrl || c.images[0] || "";
                                          const reordered = [imgUrl, ...c.images.filter((img) => img !== imgUrl)];
                                          return {
                                            ...c,
                                            imageUrl: imgUrl,
                                            images: reordered,
                                            variants: c.variants.map((v, i) =>
                                              i === previewVariantIndex || !v.imageUrl || v.imageUrl === prevCover
                                                ? { ...v, imageUrl: imgUrl }
                                                : v
                                            ),
                                          };
                                        })
                                      }
                                      title="Set as main storefront cover"
                                    >
                                      Set as Cover
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className="seller-remove-photo-btn-v2"
                                    onClick={() =>
                                      setForm((c) => {
                                        const remaining = c.images.filter((img) => img !== imgUrl);
                                        const nextCover =
                                          c.imageUrl === imgUrl ? remaining[0] || "" : c.imageUrl;
                                        return {
                                          ...c,
                                          images: remaining,
                                          imageUrl: nextCover,
                                          variants: c.variants.map((v) =>
                                            v.imageUrl === imgUrl ? { ...v, imageUrl: nextCover } : v
                                          ),
                                        };
                                      })
                                    }
                                    title="Remove photo"
                                  >
                                    ✕
                                  </button>
                                </div>
                                <span className="seller-gallery-card-idx">Photo #{idx + 1}</span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* CARD 4: Fragrance Story & Description */}
                    <div className="seller-card-section">
                      <div className="seller-card-head">
                        <div className="seller-card-icon"><Sparkles size={17} /></div>
                        <div>
                          <h3>4. Fragrance Story &amp; Description</h3>
                          <p>Write or auto-generate an evocative brand description for your perfume.</p>
                        </div>
                      </div>

                      <div className="seller-form-group">
                        <div className="seller-label-inline-action">
                          <label>Perfume Description & Story <span className="req">*</span></label>
                          <button
                            type="button"
                            className="seller-magic-write-btn"
                            onClick={handleAutoWriteStory}
                            title="Automatically write a luxury perfume story"
                          >
                            <Sparkles size={13} /> ✨ Auto-Write Luxury Story
                          </button>
                        </div>
                        <textarea
                          required
                          minLength={10}
                          maxLength={1600}
                          rows={4}
                          value={form.description}
                          placeholder="Describe the fragrance journey, opening citrus/spices, rich heart notes, and long-lasting drydown... Or click '✨ Auto-Write Luxury Story'!"
                          onChange={(e) => setForm((cur) => ({ ...cur, description: e.target.value }))}
                        />
                        <small>Rich description displayed to prospective customers on Flovexa</small>
                      </div>
                    </div>
                  </div>

                  {/* RIGHT COLUMN: Sticky Real-time Storefront Preview & Instant Action */}
                  <div className="seller-studio-preview-col">
                    <div className="seller-sticky-preview-box">
                      {/* Real-time Customer Product Card Replica */}
                      {(() => {
                        const previewVar = form.variants[previewVariantIndex] || form.variants[0];
                        const coverPhoto = previewVar?.imageUrl || form.imageUrl || form.images[0] || "";
                        const fallbackPrice = form.variants.find((v) => Number(v.price) > 0)?.price || "499";
                        const p = Number(previewVar?.price) || Number(fallbackPrice) || 499;
                        const mrp = Number(previewVar?.compareAtPrice) || (p > 0 ? Math.round(p * 2) : 999);
                        const discount = mrp > p && p > 0 ? Math.round(((mrp - p) / mrp) * 100) : 50;
                        const notesList = form.notes.split(",").map((n) => n.trim()).filter(Boolean);

                        return (
                          <div className="seller-live-preview-card">
                            <div className="seller-live-preview-header">
                              <span className="seller-live-preview-pulse" />
                              <strong>LIVE FLOVEXA PREVIEW</strong>
                              <small>Real-time customer view</small>
                            </div>

                            {/* Bottle Stage */}
                            <div className="seller-live-stage">
                              {coverPhoto ? (
                                <div className="seller-live-img-box">
                                  <Image src={coverPhoto} alt={form.name || "Perfume"} width={400} height={400} unoptimized className="seller-live-img" />
                                  <label className="seller-live-change-btn" title="Click to replace or choose another photo">
                                    <input
                                      type="file"
                                      accept="image/*,.jpg,.jpeg,.png,.webp,.avif,.jfif"
                                      style={{ display: "none" }}
                                      disabled={busy || uploadingCover}
                                      onChange={(e) => {
                                        void uploadMainCoverPhoto(e.currentTarget.files);
                                        e.currentTarget.value = "";
                                      }}
                                    />
                                    <Camera size={11} />
                                    <span>{uploadingCover ? "Uploading…" : "Change Photo"}</span>
                                  </label>
                                </div>
                              ) : (
                                <label className="seller-live-empty-stage seller-live-clickable-dropzone" title="Click here to upload bottle photo">
                                  <input
                                    type="file"
                                    accept="image/*,.jpg,.jpeg,.png,.webp,.avif,.jfif"
                                    style={{ display: "none" }}
                                    disabled={busy}
                                    onChange={(e) => {
                                      void uploadMainCoverPhoto(e.currentTarget.files);
                                      e.currentTarget.value = "";
                                    }}
                                  />
                                  <UploadCloud size={30} className="seller-live-upload-icon" />
                                  <strong>Upload Bottle Photo</strong>
                                  <span>Recommended: 1200 × 1200 px · 1:1 · WebP</span>
                                </label>
                              )}
                              {discount > 0 && <span className="seller-live-discount-ribbon">{discount}% OFF</span>}
                            </div>
                            {coverFeedback && (
                              <div
                                style={{
                                  margin: "8px 14px 0",
                                  padding: "7px 10px",
                                  borderRadius: "4px",
                                  fontSize: "11px",
                                  fontWeight: 600,
                                  background: coverFeedback.type === "success" ? "#eef6ea" : "#fde8e8",
                                  color: coverFeedback.type === "success" ? "#24662d" : "#8e2a2a",
                                  border: `1px solid ${coverFeedback.type === "success" ? "#c7e0bf" : "#f5c2c2"}`,
                                }}
                              >
                                {coverFeedback.type === "success" ? "✓ " : "⚠ "}
                                {coverFeedback.text}
                              </div>
                            )}

                            {/* Details */}
                            <div className="seller-live-info">
                              <span className="seller-live-brand-tag">FLOVEXA LUXURY ARCHIVE · {currentStoreName || "MERCHANT"}</span>
                              <h4 className="seller-live-perfume-title">{form.name || "Fragrance Name"}</h4>
                              <span className="seller-live-formulation">{form.category || "Perfume"} · {form.concentration || "Eau de Parfum"}</span>

                              {/* Interactive Size Switcher Inside Preview */}
                              <div className="seller-live-size-pills">
                                {form.variants.map((v, i) => (
                                  <button
                                    key={i}
                                    type="button"
                                    className={`seller-live-size-pill ${previewVariantIndex === i ? "selected" : ""}`}
                                    onClick={() => setPreviewVariantIndex(i)}
                                    title={`Preview size ${v.size || i + 1}`}
                                  >
                                    <span>{v.size || `Size #${i + 1}`}</span>
                                    {v.price && <b>₹{Number(v.price).toLocaleString("en-IN")}</b>}
                                  </button>
                                ))}
                              </div>

                              {/* Pricing Block */}
                              <div className="seller-live-price-wrap">
                                <span className="seller-live-price">
                                  ₹{p.toLocaleString("en-IN")}
                                </span>
                                {mrp > p && (
                                  <span className="seller-live-mrp">₹{mrp.toLocaleString("en-IN")}</span>
                                )}
                                {discount > 0 && <span className="seller-live-savings">Save {discount}%</span>}
                              </div>

                              {/* Notes Tags */}
                              {notesList.length > 0 && (
                                <div className="seller-live-notes-chips">
                                  {notesList.slice(0, 5).map((n, i) => (
                                    <span key={i} className="seller-live-note-chip">✦ {n}</span>
                                  ))}
                                </div>
                              )}

                              {/* Stock Status */}
                              <div className="seller-live-stock-status">
                                {Number(previewVar?.stock) > 0 ? (
                                  <span className="seller-live-instock"><Check size={12} /> In Stock ({previewVar?.stock} bottles ready)</span>
                                ) : (
                                  <span className="seller-live-outofstock"><AlertTriangle size={12} /> Out of stock</span>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })()}

                      {/* Publish Action Center */}
                      <div className="seller-publish-action-card">
                        <label className="seller-visibility-simple-toggle">
                          <input
                            type="checkbox"
                            checked={form.active}
                            onChange={(e) => setForm((cur) => ({ ...cur, active: e.target.checked }))}
                          />
                          <div>
                            <strong>Publish immediately to customer store</strong>
                            <small>{form.active ? "✓ Live & searchable on Flovexa catalog" : "🔒 Private draft (hidden from store)"}</small>
                          </div>
                        </label>

                        <button
                          type="submit"
                          className="seller-btn-publish-glamour"
                          disabled={busy || uploadingVariantIndex !== null}
                        >
                          <Sparkles size={16} />
                          {uploadingVariantIndex !== null
                            ? "Uploading photo…"
                            : busy
                            ? "Saving perfume…"
                            : editingId
                            ? "Save Perfume Changes"
                            : "Publish Perfume to Store"}
                        </button>

                        <button
                          type="button"
                          className="seller-btn-cancel-link"
                          onClick={closeStudio}
                        >
                          Cancel & Return to Catalogue
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </form>
              </div>
            ) : (
              <>
                <div className="seller-heading">
                  <div>
                    <span className="eyebrow">FLOVEXA SELLER CENTRAL · MERCHANT HUB</span>
                    <h1>
                      {tab === "products"
                        ? "Product Catalogue & Inventory"
                        : tab === "orders"
                        ? "Merchant Orders & Dispatch"
                        : tab === "banners"
                        ? "Hero Banners"
                        : tab === "returns"
                        ? "Customer Return Requests"
                        : tab === "earnings"
                        ? "Sales Revenue & Settlements"
                        : "Store Profile & Settings"}
                    </h1>
                    <p>
                      {tab === "products"
                        ? "Add, edit, manage stock, and toggle visibility for your luxury perfumes on Flovexa."
                        : tab === "orders"
                        ? "Track paid customer shipments, generate consolidated dispatch labels, and assign courier AWB tracking."
                        : tab === "banners"
                        ? "Upload rotating hero banner photos and set how long each banner displays on the storefront."
                        : tab === "returns"
                        ? "Review any return inquiries filed by fragrance customers."
                        : tab === "earnings"
                        ? "Overview of your gross product sales and settlement information."
                        : "Update your perfume brand name and merchant details."}
                    </p>
                  </div>
                  {tab === "products" && (
                    <button className="admin-primary seller-add-btn" onClick={beginAdd}>
                      <Plus size={16} /> Add New Perfume
                    </button>
                  )}
                  {tab === "orders" && pendingOrdersCount > 0 && (
                    <div className="seller-header-badge-alert">
                      <Sparkles size={13} />
                      <span>{pendingOrdersCount} Order{pendingOrdersCount > 1 ? "s" : ""} Awaiting Dispatch</span>
                    </div>
                  )}
                </div>

                {(message || errorMessage) && (
                  <div className={`seller-message ${errorMessage ? "seller-message-error" : ""}`}>
                    {errorMessage || message}
                  </div>
                )}

                {/* 1. PRODUCT METRIC STATS (Only on Catalogue Tab) */}
                {tab === "products" && (
                  <div className="seller-stats">
                    <div>
                      <span className="seller-stat-label">TOTAL PERFUMES</span>
                      <b>{products.length}</b>
                      <small>{activeProducts} live in customer store</small>
                    </div>
                    <div>
                      <span className="seller-stat-label">LIVE ON STORE</span>
                      <b style={{ color: activeProducts > 0 ? "#15803d" : "inherit" }}>{activeProducts}</b>
                      <small>{products.length - activeProducts} hidden drafts</small>
                    </div>
                    <div>
                      <span className="seller-stat-label">LOW / OUT OF STOCK</span>
                      <b style={{ color: lowStockProducts > 0 ? "#b45309" : "inherit" }}>{lowStockProducts}</b>
                      <small>{lowStockProducts > 0 ? "Requires restock" : "All stock healthy"}</small>
                    </div>
                    <div>
                      <span className="seller-stat-label">INVENTORY BOTTLES</span>
                      <b>{totalStockUnits}</b>
                      <small>Total units ready to sell</small>
                    </div>
                  </div>
                )}

                {/* 2. ORDER METRIC STATS (Only on Orders & Dispatch Tab) */}
                {tab === "orders" && (
                  <div className="seller-stats seller-stats-orders">
                    <div>
                      <span className="seller-stat-label">COMPLETED ORDERS</span>
                      <b>{deliveredOrdersCount}</b>
                      <small>Counted only after delivery</small>
                    </div>
                    <div className={pendingOrdersCount > 0 ? "seller-stat-highlight-pending" : ""}>
                      <span className="seller-stat-label">PENDING DISPATCH</span>
                      <b style={{ color: pendingOrdersCount > 0 ? "#b45309" : "inherit" }}>{pendingOrdersCount}</b>
                      <small>{pendingOrdersCount > 0 ? "Ready to pack & dispatch" : "All orders dispatched"}</small>
                    </div>
                    <div>
                      <span className="seller-stat-label">IN TRANSIT</span>
                      <b style={{ color: shippedOrdersCount > 0 ? "#1d4ed8" : "inherit" }}>{shippedOrdersCount}</b>
                      <small>{shippedOrdersCount} shipped with courier</small>
                    </div>
                    <div>
                      <span className="seller-stat-label">DELIVERED</span>
                      <b style={{ color: deliveredOrdersCount > 0 ? "#15803d" : "inherit" }}>{deliveredOrdersCount}</b>
                      <small>{deliveredOrdersCount} completed deliveries</small>
                    </div>
                  </div>
                )}

                {/* 3. RETURNS METRIC STATS (Only on Returns Tab) */}
                {tab === "returns" && (
                  <div className="seller-stats">
                    <div>
                      <span className="seller-stat-label">TOTAL RETURNS</span>
                      <b>{returns.length}</b>
                      <small>Customer return inquiries</small>
                    </div>
                    <div>
                      <span className="seller-stat-label">PENDING REVIEW</span>
                      <b style={{ color: pendingReturnsCount > 0 ? "#b45309" : "inherit" }}>{pendingReturnsCount}</b>
                      <small>Awaiting resolution</small>
                    </div>
                    <div>
                      <span className="seller-stat-label">RESOLVED</span>
                      <b>{resolvedReturnsCount}</b>
                      <small>Completed returns</small>
                    </div>
                    <div>
                      <span className="seller-stat-label">RETURN RATE</span>
                      <b>{deliveredOrdersCount > 0 ? `${((returns.length / deliveredOrdersCount) * 100).toFixed(1)}%` : "0%"}</b>
                      <small>Against delivered orders</small>
                    </div>
                  </div>
                )}

                {/* 4. EARNINGS METRIC STATS (Only on Earnings Tab) */}
                {tab === "earnings" && (
                  <div className="seller-stats">
                    <div>
                      <span className="seller-stat-label">GROSS PRODUCT SALES</span>
                      <b>{money(grossSales)}</b>
                      <small>From delivered orders only</small>
                    </div>
                    <div>
                      <span className="seller-stat-label">COMPLETED ORDERS</span>
                      <b>{deliveredOrdersCount}</b>
                      <small>Counted after delivery</small>
                    </div>
                    <div>
                      <span className="seller-stat-label">AVG ORDER VALUE</span>
                      <b>{deliveredOrdersCount > 0 ? money(Math.round(grossSales / deliveredOrdersCount)) : money(0)}</b>
                      <small>Average delivered basket</small>
                    </div>
                    <div>
                      <span className="seller-stat-label">SETTLEMENT</span>
                      <b>Weekly</b>
                      <small>Direct bank transfer</small>
                    </div>
                  </div>
                )}

                {/* 1. PRODUCT MANAGEMENT TAB */}
                {tab === "products" && (
                  <section className="seller-panel">
                    {/* Catalog Controls: Search, Filters & Sorting (Meesho/Flipkart Style) */}
                    <div className="seller-catalog-controls">
                <div className="seller-search-box">
                  <Search size={15} />
                  <input
                    type="search"
                    placeholder="Search by perfume name, notes, or slug..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  {searchQuery && (
                    <button type="button" onClick={() => setSearchQuery("")} className="seller-search-clear">
                      ✕
                    </button>
                  )}
                </div>

                <div className="seller-filter-group">
                  <div className="seller-filter-pills">
                    <button
                      type="button"
                      className={statusFilter === "all" ? "active" : ""}
                      onClick={() => setStatusFilter("all")}
                    >
                      All ({products.length})
                    </button>
                    <button
                      type="button"
                      className={statusFilter === "active" ? "active" : ""}
                      onClick={() => setStatusFilter("active")}
                    >
                      Live ({activeProducts})
                    </button>
                    <button
                      type="button"
                      className={statusFilter === "hidden" ? "active" : ""}
                      onClick={() => setStatusFilter("hidden")}
                    >
                      Hidden ({products.length - activeProducts})
                    </button>
                    <button
                      type="button"
                      className={statusFilter === "low_stock" ? "active" : ""}
                      onClick={() => setStatusFilter("low_stock")}
                    >
                      Low Stock ({lowStockProducts})
                    </button>
                  </div>

                  <div className="seller-select-filters">
                    <select
                      value={categoryFilter}
                      onChange={(e) => setCategoryFilter(e.target.value)}
                      aria-label="Filter by category"
                    >
                      <option value="all">All Categories</option>
                      {categories.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>

                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                      aria-label="Sort listings"
                    >
                      <option value="newest">Newest First</option>
                      <option value="price_asc">Price: Low to High</option>
                      <option value="price_desc">Price: High to Low</option>
                      <option value="stock_asc">Stock: Low to High</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Products List / Cards */}
              {!products.length ? (
                <div className="admin-empty">
                  <Package size={28} />
                  <b>Your merchant catalogue is empty</b>
                  <span>Start by adding your first luxury perfume with pricing, stock and olfactory notes.</span>
                  <button onClick={beginAdd}>
                    <Plus size={15} /> Add First Perfume
                  </button>
                </div>
              ) : !filteredProducts.length ? (
                <div className="admin-empty">
                  <Search size={24} />
                  <b>No perfumes matched your filter</b>
                  <span>Try changing your search keyword or clearing the status filter.</span>
                  <button
                    onClick={() => {
                      setSearchQuery("");
                      setStatusFilter("all");
                      setCategoryFilter("all");
                    }}
                  >
                    Clear All Filters
                  </button>
                </div>
              ) : (
                <div className="seller-product-grid-wrap">
                  <div className="seller-product-table-header">
                    <span>PERFUME</span>
                    <span>PRICE / MRP</span>
                    <span>INVENTORY (STOCK)</span>
                    <span>STORE STATUS</span>
                    <span>ACTIONS</span>
                  </div>

                  <div className="seller-product-list">
                    {filteredProducts.map((product) => {
                      const discountPercent =
                        product.compareAtPaise && product.compareAtPaise > product.pricePaise
                          ? Math.round(
                              ((product.compareAtPaise - product.pricePaise) / product.compareAtPaise) * 100
                            )
                          : 0;

                      const currentDraftStock = stockDrafts[product.id] ?? product.stock;
                      const hasStockDraft =
                        stockDrafts[product.id] !== undefined && stockDrafts[product.id] !== product.stock;

                      return (
                        <article className="seller-product-item" key={product.id}>
                          {/* Column 1: Media & Details */}
                          <div className="seller-product-col-main">
                            <div
                              className="seller-product-mark"
                              style={{ "--juice": product.accent } as React.CSSProperties}
                            >
                              {product.imageUrl ? (
                                <Image
                                  src={product.imageUrl}
                                  alt={product.name}
                                  width={46}
                                  height={54}
                                  unoptimized
                                />
                              ) : (
                                "F"
                              )}
                            </div>
                            <div className="seller-product-details">
                              <div className="seller-product-title-row">
                                <b className="seller-product-name">{product.name}</b>
                                <Link
                                  href={`/products/${product.slug}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="seller-live-preview-link"
                                  title="View on public customer store"
                                >
                                  <ExternalLink size={11} /> View in Store
                                </Link>
                              </div>
                              <div className="seller-product-meta-row">
                                <span className="seller-prod-badge cat">{product.category}</span>
                                <span className="seller-prod-badge conc">{product.concentration}</span>
                                {product.variants && product.variants.length > 1 ? (
                                  <span className="seller-prod-badge sizes">
                                    ✨ {product.variants.length} Sizes ({product.variants[0]?.size} – {product.variants[product.variants.length - 1]?.size})
                                  </span>
                                ) : (
                                  <span className="seller-prod-badge sizes">{product.size}</span>
                                )}
                              </div>

                              <div className="seller-product-submeta">
                                <span className="seller-submeta-sku">
                                  <strong>SKU:</strong> <code>{product.variants?.[0]?.sku || product.sku || "FLX-PERF"}</code>
                                  {product.variants && product.variants.length > 1 && (
                                    <span className="seller-sku-more-badge" title={product.variants.map((v) => `${v.size}: ${v.sku}`).join(" | ")}>
                                      +{product.variants.length - 1} sizes
                                    </span>
                                  )}
                                </span>
                                {product.notes.length > 0 && (
                                  <span className="seller-submeta-scent" title={product.notes.join(", ")}>
                                    ✦ {product.notes.slice(0, 3).join(", ")}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Column 2: Price & Discount */}
                          <div className="seller-product-col-price">
                            {product.variants && product.variants.length > 1 ? (
                              (() => {
                                const prices = product.variants.map((v) => v.pricePaise);
                                const min = Math.min(...prices);
                                const max = Math.max(...prices);
                                return (
                                  <div className="seller-price-wrap">
                                    <strong>{min === max ? money(min) : `${money(min)} – ${money(max)}`}</strong>
                                    <span className="seller-variants-count-pill">{product.variants.length} Sizes</span>
                                  </div>
                                );
                              })()
                            ) : (
                              <>
                                <div className="seller-price-wrap">
                                  <strong>{money(product.pricePaise)}</strong>
                                  {product.compareAtPaise && <del>{money(product.compareAtPaise)}</del>}
                                </div>
                                {discountPercent > 0 && (
                                  <span className="seller-discount-badge">{discountPercent}% OFF</span>
                                )}
                              </>
                            )}
                          </div>

                          {/* Column 3: Quick Stock Manager (Flipkart/Meesho style) */}
                          <div className="seller-product-col-stock">
                            <div className="seller-stock-control">
                              <button
                                type="button"
                                className="seller-stock-btn"
                                onClick={() => handleStockChange(product.id, currentDraftStock - 1)}
                                disabled={currentDraftStock <= 0}
                                aria-label="Decrease stock"
                              >
                                <Minus size={11} />
                              </button>
                              <input
                                type="number"
                                min="0"
                                className="seller-stock-input"
                                value={currentDraftStock}
                                onChange={(e) => handleStockChange(product.id, Number(e.target.value) || 0)}
                                aria-label="Units in stock"
                              />
                              <button
                                type="button"
                                className="seller-stock-btn"
                                onClick={() => handleStockChange(product.id, currentDraftStock + 1)}
                                aria-label="Increase stock"
                              >
                                <Plus size={11} />
                              </button>
                              {hasStockDraft && (
                                <button
                                  type="button"
                                  className="seller-stock-save-btn"
                                  onClick={() => void saveQuickStock(product)}
                                  disabled={savingStockId === product.id}
                                  title="Save new stock count"
                                >
                                  <Check size={12} />
                                </button>
                              )}
                            </div>
                            <span
                              className={`seller-stock-indicator ${
                                product.stock === 0
                                  ? "seller-stock-out"
                                  : product.stock <= 5
                                  ? "seller-stock-low"
                                  : "seller-stock-ok"
                              }`}
                            >
                              {product.stock === 0 ? (
                                <>
                                  <AlertTriangle size={10} /> Out of stock
                                </>
                              ) : product.stock <= 5 ? (
                                <>Only {product.stock} left</>
                              ) : (
                                <>In stock ({product.stock})</>
                              )}
                            </span>
                            {product.variants && product.variants.length > 1 && (
                              <small className="seller-stock-breakdown" title={product.variants.map((v) => `${v.size}: ${v.stock} pcs`).join(" | ")}>
                                Across {product.variants.length} bottle sizes
                              </small>
                            )}
                          </div>

                          {/* Column 4: Visibility Switch */}
                          <div className="seller-product-col-status">
                            <button
                              type="button"
                              className={`seller-status-toggle-btn ${
                                product.active ? "is-live" : "is-hidden"
                              }`}
                              onClick={() => void toggleProduct(product)}
                              title={
                                product.active
                                  ? "Click to hide from store"
                                  : "Click to publish to store"
                              }
                            >
                              {product.active ? (
                                <>
                                  <Eye size={12} /> LIVE ON STORE
                                </>
                              ) : (
                                <>
                                  <EyeOff size={12} /> HIDDEN DRAFT
                                </>
                              )}
                            </button>
                          </div>

                          {/* Column 5: Actions */}
                          <div className="seller-product-col-actions">
                            <button
                              type="button"
                              className="seller-action-edit"
                              onClick={() => beginEdit(product)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="seller-action-delete"
                              disabled={deletingProductId === product.id}
                              onClick={() => void deleteProduct(product)}
                              title="Delete from catalogue"
                            >
                              {deletingProductId === product.id ? "…" : <Trash2 size={13} />}
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* 2. ORDERS MANAGEMENT TAB */}
          {tab === "orders" && (
            <section className="seller-panel">
              <div className="seller-panel-head">
                <h2>Paid Orders for Your Perfumes</h2>
                <span>{filteredOrders.length} of {orders.length} orders shown</span>
              </div>

              {/* Order Controls: Search & Status Filters */}
              {orders.length > 0 && (
                <div className="seller-catalog-controls">
                  <div className="seller-search-box">
                    <Search size={15} />
                    <input
                      type="search"
                      placeholder="Search by Order ID (FLX-...), Customer Name, or Phone..."
                      value={orderSearchQuery}
                      onChange={(e) => setOrderSearchQuery(e.target.value)}
                    />
                    {orderSearchQuery && (
                      <button type="button" onClick={() => setOrderSearchQuery("")} className="seller-search-clear">
                        ✕
                      </button>
                    )}
                  </div>

                  <div className="seller-filter-group">
                    <div className="seller-filter-pills">
                      <button
                        type="button"
                        className={`${orderStatusFilter === "active" ? "active" : ""} ${activeOrdersCount > 0 ? "has-badge" : ""}`}
                        onClick={() => setOrderStatusFilter("active")}
                      >
                        Active Queue ({activeOrdersCount})
                      </button>
                      <button
                        type="button"
                        className={orderStatusFilter === "pending" ? "active" : ""}
                        onClick={() => setOrderStatusFilter("pending")}
                      >
                        Pending Dispatch ({pendingOrdersCount})
                      </button>
                      <button
                        type="button"
                        className={orderStatusFilter === "shipped" ? "active" : ""}
                        onClick={() => setOrderStatusFilter("shipped")}
                      >
                        In Transit ({shippedOrdersCount})
                      </button>
                      <button
                        type="button"
                        className={orderStatusFilter === "completed" ? "active" : ""}
                        onClick={() => setOrderStatusFilter("completed")}
                        title="Includes all Delivered and Cancelled orders"
                      >
                        Completed ({completedOrdersCount})
                      </button>
                      <button
                        type="button"
                        className={orderStatusFilter === "delivered" ? "active" : ""}
                        onClick={() => setOrderStatusFilter("delivered")}
                      >
                        Delivered ({deliveredOrdersCount})
                      </button>
                      <button
                        type="button"
                        className={orderStatusFilter === "cancelled" ? "active" : ""}
                        onClick={() => setOrderStatusFilter("cancelled")}
                      >
                        Cancelled ({cancelledOrdersCount})
                      </button>
                      <button
                        type="button"
                        className={orderStatusFilter === "all" ? "active" : ""}
                        onClick={() => setOrderStatusFilter("all")}
                      >
                        All ({orders.length})
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {!ordersLoaded ? (
                <div className="seller-loading">Loading your merchant orders…</div>
              ) : ordersError ? (
                <div className="seller-loading seller-error-text">{ordersError}</div>
              ) : !orders.length ? (
                <div className="admin-empty">
                  <ClipboardList size={28} />
                  <b>No customer orders yet</b>
                  <span>Orders containing your perfumes will appear here immediately after payment.</span>
                </div>
              ) : !filteredOrders.length ? (
                <div className="admin-empty">
                  <Search size={24} />
                  <b>No orders matched your filter</b>
                  <span>Try changing your search keywords or switching status tabs.</span>
                  <button
                    onClick={() => {
                      setOrderSearchQuery("");
                      setOrderStatusFilter("active");
                    }}
                  >
                    Show Active Orders
                  </button>
                </div>
              ) : (
                <>
                  {/* Bulk Orders Selection & Combined Print Bar */}
                  <div className="seller-orders-bulk-bar">
                    <div className="seller-bulk-select-wrap">
                      <label className="seller-bulk-checkbox-label">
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

                    <div className="seller-bulk-actions-wrap">
                      <button
                        type="button"
                        className="seller-bulk-btn-quick"
                        onClick={() => handleExportSellerOrders()}
                        style={{ background: "#f0fdf4", color: "#166534", borderColor: "#bbf7d0" }}
                        title="Download orders directly in Excel / CSV"
                      >
                        <FileSpreadsheet size={13} />
                        <span>Export {selectedOrderIds.length > 0 ? `Selected (${selectedOrderIds.length})` : "All"} to Excel</span>
                      </button>
                      {selectedOrderIds.length > 0 ? (
                        <>
                          <button
                            type="button"
                            className="seller-bulk-btn-primary"
                            onClick={() => handleOpenBatchPrint()}
                          >
                            <Printer size={14} />
                            <span>Download / Print Combined 4×6 PDF ({selectedOrderIds.length} Orders)</span>
                          </button>
                          <button
                            type="button"
                            className="seller-bulk-btn-clear"
                            onClick={() => setSelectedOrderIds([])}
                          >
                            Deselect All
                          </button>
                        </>
                      ) : (
                        pendingOrdersCount > 0 && (
                          <button
                            type="button"
                            className="seller-bulk-btn-quick"
                            onClick={() => handleOpenBatchPrint(orders.filter((o) => o.fulfillment.status === "pending"))}
                            title="Print combined 4x6 labels for all pending dispatch orders in 1 click"
                          >
                            <Sparkles size={13} />
                            <span>⚡ Bulk Print All Pending Orders ({pendingOrdersCount})</span>
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  <div className="seller-order-list">
                    {filteredOrders.map((order) => {
                      const draft = draftFor(order);
                      const next = transitions[order.fulfillment.status] ?? [];
                      const totalBottles = order.order_items.reduce((sum, item) => sum + (item.quantity || 1), 0);
                      const isCombo = totalBottles > 1 || order.order_items.length > 1;
                      const isSelected = selectedOrderIds.includes(order.id);

                      return (
                        <article className={`seller-order ${isSelected ? "selected" : ""}`} key={order.id}>
                          <div className="seller-order-head">
                            <div>
                              <div style={{ display: "flex", alignItems: "center", gap: "7px", flexWrap: "wrap", marginBottom: "3px" }}>
                                <input
                                  type="checkbox"
                                  className="seller-order-select-checkbox"
                                  checked={isSelected}
                                  onChange={() => toggleSelectOrder(order.id)}
                                  title="Select order to combine in batch 4x6 PDF"
                                />
                                <span style={{
                                  fontSize: "10px",
                                  fontWeight: 800,
                                  letterSpacing: "0.08em",
                                  background: "#221c16",
                                  color: "#fff",
                                  padding: "2px 7px",
                                  borderRadius: "3px"
                                }}>
                                  ORDER ID
                                </span>
                                <b style={{ fontSize: "14px", letterSpacing: "0.04em", fontFamily: "var(--font-mono, monospace)" }}>
                                  {order.order_number}
                                </b>
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard.writeText(order.order_number);
                                    setMessage(`Order ID ${order.order_number} copied!`);
                                  }}
                                  title="Copy Order ID to search easily"
                                  style={{
                                    background: "#f5eee6",
                                    border: "1px solid #d8cbbe",
                                    borderRadius: "4px",
                                    padding: "2px 7px",
                                    fontSize: "11px",
                                    cursor: "pointer",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: "3px",
                                    color: "#6b5847",
                                    fontWeight: 600
                                  }}
                                >
                                  <Copy size={11} /> Copy
                                </button>
                              </div>
                              <small>
                                Placed {new Date(order.created_at).toLocaleString("en-IN", {
                                  dateStyle: "medium",
                                  timeStyle: "short",
                                })}
                              </small>
                            </div>
                            <div className="seller-order-head-actions">
                              <button
                                type="button"
                                className="seller-order-label-btn"
                                onClick={() => handleOpenBatchPrint([order])}
                                title="Print 1 shipping label for all items to this address"
                              >
                                <Printer size={13} />
                                <span>{isCombo ? `Print Combo Label (1 for Address)` : `Print Label`}</span>
                              </button>
                              <button
                                type="button"
                                className="seller-order-delete-btn"
                                onClick={() => handleDeleteOrder(order)}
                                disabled={deletingOrderId === order.id}
                                title="Delete this order"
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "5px",
                                  background: "#fff1f2",
                                  color: "#be123c",
                                  border: "1px solid #fecdd3",
                                  borderRadius: "6px",
                                  padding: "6px 12px",
                                  fontSize: "12px",
                                  fontWeight: 600,
                                  cursor: "pointer",
                                  transition: "background 0.2s, color 0.2s",
                                }}
                              >
                                <Trash2 size={13} />
                                <span>{deletingOrderId === order.id ? "Deleting..." : "Delete Order"}</span>
                              </button>
                            <span className={`seller-status seller-status-${draft.status}`}>
                              {draft.status.replaceAll("_", " ")}
                            </span>
                          </div>
                        </div>

                        {/* Multi-Item Fragrance Combo Strip */}
                        {isCombo && (
                          <div className="seller-combo-badge-strip">
                            <Sparkles size={12} />
                            <strong>Consolidated Fragrance Combo ({totalBottles} Items)</strong>
                            <span>· 1 Single Shipping Label Generated for Address</span>
                          </div>
                        )}
                        <div className="seller-order-customer">
                          <b>{order.customer_name}</b>
                          <a href={`tel:${order.phone}`}>{order.phone}</a>
                        </div>
                        <div className="seller-order-lines">
                          {order.order_items.map((item, index) => (
                            <div key={`${order.id}-${index}`}>
                              <span>
                                {item.product_name} · {item.size} × {item.quantity}
                                <span style={{ marginLeft: "8px", fontSize: "11px", fontFamily: "var(--font-mono, monospace)", background: "#eee7de", padding: "1px 6px", borderRadius: "3px", color: "#54463a", fontWeight: 700 }}>
                                  SKU: {item.sku || generateDefaultSku(item.product_name, item.size, index)}
                                </span>
                              </span>
                              <b>{money(item.line_total_paise)}</b>
                            </div>
                          ))}
                        </div>
                        <p className="seller-order-address">
                          {order.shipping_address.line1}
                          {order.shipping_address.line2 ? `, ${order.shipping_address.line2}` : ""},{" "}
                          {order.shipping_address.city}, {order.shipping_address.state}{" "}
                          {order.shipping_address.pincode}
                        </p>
                        {/* 1. New Order Request (Status: paid) */}
                        {order.fulfillment.status === "paid" && (
                          <div style={{ marginTop: "14px", padding: "14px", background: "#fbf6ed", border: "1px solid #ebd9bf", borderRadius: "4px" }}>
                            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "10px" }}>
                              <div>
                                <strong style={{ display: "flex", alignItems: "center", gap: "6px", color: "#8a6639", fontSize: "13px" }}>
                                  <Sparkles size={14} /> New Order Request Received
                                </strong>
                                <p style={{ margin: "4px 0 0", fontSize: "11px", color: "#66584a" }}>
                                  Courier ke liye &quot;Accept &amp; Pack&quot; karein, ya agar paas ke customer ko haath-o-haath de diya hai to seedha &quot;Mark Hand-Delivered&quot; dabayein.
                                </p>
                              </div>
                              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                                <button
                                  type="button"
                                  style={{ display: "inline-flex", alignItems: "center", gap: "6px", background: "#3b5b32", color: "#fff", border: "none", padding: "9px 16px", borderRadius: "4px", fontSize: "12px", fontWeight: 700, cursor: "pointer" }}
                                  onClick={() => void handleQuickStatusUpdate(order, { status: "processing" })}
                                  disabled={savingFulfillment === order.id}
                                >
                                  <Check size={14} />
                                  {savingFulfillment === order.id ? "Accepting…" : "Accept Request & Pack"}
                                </button>
                                <button
                                  type="button"
                                  style={{ display: "inline-flex", alignItems: "center", gap: "6px", background: "#fff", color: "#24662d", border: "1px solid #9dc39f", padding: "8px 14px", borderRadius: "4px", fontSize: "12px", fontWeight: 700, cursor: "pointer" }}
                                  onClick={() => void handleQuickStatusUpdate(order, { status: "delivered", deliveryMode: "self" })}
                                  disabled={savingFulfillment === order.id}
                                  title="Hand-to-Hand delivery bina tracking ID ke directly delivered mark karein"
                                >
                                  <Handshake size={14} />
                                  Mark Hand-Delivered
                                </button>
                              </div>
                            </div>
                          </div>
                        )}

                        {/* 2. Order Packed - Ready for Courier OR Hand-to-Hand Delivery (Status: processing) */}
                        {order.fulfillment.status === "processing" && (() => {
                          const mode = deliveryModeFor(order);
                          return (
                            <div style={{ marginTop: "14px", padding: "14px", background: "#f5f8f3", border: "1px solid #d4e3ce", borderRadius: "4px" }}>
                              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "10px", marginBottom: "10px" }}>
                                <strong style={{ display: "flex", alignItems: "center", gap: "6px", color: "#2d5423", fontSize: "13px" }}>
                                  <Package size={14} /> Order Packed · Choose Delivery Method
                                </strong>
                                <div style={{ display: "inline-flex", background: "#e5ece2", padding: "3px", borderRadius: "5px", gap: "4px" }}>
                                  <button
                                    type="button"
                                    onClick={() => setDeliveryModes((curr) => ({ ...curr, [order.id]: "courier" }))}
                                    style={{
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: "5px",
                                      padding: "5px 11px",
                                      borderRadius: "4px",
                                      border: "none",
                                      fontSize: "11px",
                                      fontWeight: 700,
                                      cursor: "pointer",
                                      background: mode === "courier" ? "#fff" : "transparent",
                                      color: mode === "courier" ? "#2d5423" : "#5a6856",
                                      boxShadow: mode === "courier" ? "0 1px 2px rgba(0,0,0,0.08)" : "none",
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
                                      gap: "5px",
                                      padding: "5px 11px",
                                      borderRadius: "4px",
                                      border: "none",
                                      fontSize: "11px",
                                      fontWeight: 700,
                                      cursor: "pointer",
                                      background: mode === "self" ? "#fff" : "transparent",
                                      color: mode === "self" ? "#7a5329" : "#5a6856",
                                      boxShadow: mode === "self" ? "0 1px 2px rgba(0,0,0,0.08)" : "none",
                                    }}
                                  >
                                    <Handshake size={12} /> Hand Delivery (Self / No ID)
                                  </button>
                                </div>
                              </div>

                              {mode === "courier" ? (
                                <>
                                  <p style={{ margin: "0 0 12px", fontSize: "11px", color: "#4f6848" }}>
                                    Parcel ko Mahavir Express courier partner ko de kar unse mila hua Tracking / Consignment Number yahan enter karein — website automatically track karti rahegi:
                                  </p>
                                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1.5fr auto", gap: "10px", alignItems: "flex-end" }}>
                                    <div>
                                      <label style={{ display: "block", fontSize: "10px", fontWeight: 600, color: "#4d5b48", marginBottom: "4px" }}>Logistics Partner</label>
                                      <input
                                        type="text"
                                        value={draft.trackingCarrier || DEFAULT_COURIER}
                                        onChange={(e) => setDrafts((curr) => ({ ...curr, [order.id]: { ...draft, trackingCarrier: e.target.value } }))}
                                        style={{ width: "100%", height: "36px", padding: "0 10px", fontSize: "12px", border: "1px solid #c2d4bc", borderRadius: "3px" }}
                                      />
                                    </div>
                                    <div>
                                      <label style={{ display: "block", fontSize: "10px", fontWeight: 600, color: "#4d5b48", marginBottom: "4px" }}>Mahavir Tracking ID / Consignment No *</label>
                                      <input
                                        type="text"
                                        required
                                        value={draft.trackingNumber}
                                        placeholder="e.g. MHV123456789"
                                        onChange={(e) => setDrafts((curr) => ({ ...curr, [order.id]: { ...draft, trackingNumber: e.target.value } }))}
                                        style={{ width: "100%", height: "36px", padding: "0 10px", fontSize: "12px", border: "1px solid #c2d4bc", borderRadius: "3px", fontWeight: 600 }}
                                      />
                                    </div>
                                    <button
                                      type="button"
                                      style={{ height: "36px", display: "inline-flex", alignItems: "center", gap: "6px", background: "#aa8050", color: "#fff", border: "none", padding: "0 16px", borderRadius: "3px", fontSize: "12px", fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap" }}
                                      onClick={() => void handleQuickStatusUpdate(order, { status: "shipped", deliveryMode: "courier", tracking_carrier: draft.trackingCarrier || DEFAULT_COURIER, tracking_number: draft.trackingNumber, tracking_url: draft.trackingUrl || MAHAVIR_TRACKING_PORTAL })}
                                      disabled={savingFulfillment === order.id || !draft.trackingNumber.trim()}
                                    >
                                      <Truck size={14} />
                                      {savingFulfillment === order.id ? "Saving…" : "Dispatch via Mahavir Express"}
                                    </button>
                                  </div>
                                </>
                              ) : (
                                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "12px", padding: "10px 12px", background: "#fffdf8", border: "1px dashed #d7c3a6", borderRadius: "4px" }}>
                                  <div style={{ flex: "1 1 260px" }}>
                                    <strong style={{ display: "block", fontSize: "12px", color: "#6b4a26" }}>
                                      Self / Hand-to-Hand Delivery (Tracking ID zaroori nahi)
                                    </strong>
                                    <p style={{ margin: "3px 0 0", fontSize: "11px", color: "#6a5f53" }}>
                                      Agar aap khud dene ja rahe hain to &quot;Out for Hand Delivery&quot; karein, ya customer ko de chuke hain to seedha &quot;Mark Delivered&quot; dabayein.
                                    </p>
                                  </div>
                                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                                    <button
                                      type="button"
                                      style={{ height: "36px", display: "inline-flex", alignItems: "center", gap: "6px", background: "#aa8050", color: "#fff", border: "none", padding: "0 14px", borderRadius: "3px", fontSize: "12px", fontWeight: 700, cursor: "pointer" }}
                                      onClick={() => void handleQuickStatusUpdate(order, { status: "shipped", deliveryMode: "self" })}
                                      disabled={savingFulfillment === order.id}
                                    >
                                      <Handshake size={14} />
                                      {savingFulfillment === order.id ? "Saving…" : "Out for Hand Delivery"}
                                    </button>
                                    <button
                                      type="button"
                                      style={{ height: "36px", display: "inline-flex", alignItems: "center", gap: "6px", background: "#24662d", color: "#fff", border: "none", padding: "0 14px", borderRadius: "3px", fontSize: "12px", fontWeight: 700, cursor: "pointer" }}
                                      onClick={() => void handleQuickStatusUpdate(order, { status: "delivered", deliveryMode: "self" })}
                                      disabled={savingFulfillment === order.id}
                                    >
                                      <Check size={14} />
                                      {savingFulfillment === order.id ? "Updating…" : "Mark Hand-Delivered"}
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })()}

                        {/* 3. In Transit OR Out for Hand Delivery (Status: shipped) */}
                        {order.fulfillment.status === "shipped" && (() => {
                          const isSelf = isSelfDeliveryCarrier(order.fulfillment.tracking_carrier);
                          return (
                            <div style={{ marginTop: "14px", padding: "14px", background: isSelf ? "#fdf8ef" : "#f8f9fa", border: `1px solid ${isSelf ? "#e8d6b8" : "#dee2e6"}`, borderRadius: "4px", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "10px" }}>
                              <div>
                                {isSelf ? (
                                  <>
                                    <strong style={{ display: "flex", alignItems: "center", gap: "6px", color: "#7a5329", fontSize: "13px" }}>
                                      <Handshake size={14} color="#aa8050" /> Out for Hand-to-Hand Delivery · Self Delivery (No Tracking ID)
                                    </strong>
                                    <span style={{ fontSize: "11px", color: "#6d5f4f" }}>
                                      Parcel hand-to-hand delivery ke liye nikla hai. Customer ko dene ke baad &quot;Confirm Delivered&quot; button dabayein.
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <strong style={{ display: "flex", alignItems: "center", gap: "6px", color: "#1f1a14", fontSize: "13px" }}>
                                      <Truck size={14} color="#aa8050" /> In Transit · {order.fulfillment.tracking_carrier || DEFAULT_COURIER}
                                    </strong>
                                    <span style={{ fontSize: "11px", color: "#665f57" }}>
                                      Courier: <strong>{order.fulfillment.tracking_carrier || DEFAULT_COURIER}</strong> · Consignment ID: <code style={{ fontFamily: "var(--font-mono, monospace)", background: "#eee", padding: "1px 6px", borderRadius: "3px", fontWeight: 700 }}>{order.fulfillment.tracking_number}</code>
                                      <a href={order.fulfillment.tracking_url || MAHAVIR_TRACKING_PORTAL} target="_blank" rel="noreferrer" style={{ marginLeft: "8px", color: "#aa8050", textDecoration: "underline" }}>
                                        Open Mahavir Portal ↗
                                      </a>
                                    </span>
                                  </>
                                )}
                              </div>
                              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                {!isSelf && (
                                  <button
                                    type="button"
                                    style={{ display: "inline-flex", alignItems: "center", gap: "6px", background: "#f1ede6", color: "#634d38", border: "1px solid #d4c5b3", padding: "8px 12px", borderRadius: "3px", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}
                                    onClick={() => void handleSyncTracking(order)}
                                    disabled={savingFulfillment === order.id}
                                    title="Check Mahavir Express tracking and update status"
                                  >
                                    🔍 {savingFulfillment === order.id ? "Checking…" : "Sync Live Tracking"}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  style={{ display: "inline-flex", alignItems: "center", gap: "6px", background: "#24662d", color: "#fff", border: "none", padding: "8px 14px", borderRadius: "3px", fontSize: "12px", fontWeight: 700, cursor: "pointer" }}
                                  onClick={() => void handleQuickStatusUpdate(order, { status: "delivered", deliveryMode: isSelf ? "self" : "courier" })}
                                  disabled={savingFulfillment === order.id}
                                >
                                  <Check size={14} />
                                  {savingFulfillment === order.id ? "Updating…" : isSelf ? "Confirm Delivered (Handed Over)" : "Mark Delivered"}
                                </button>
                              </div>
                            </div>
                          );
                        })()}

                        {/* 4. Delivered (Status: delivered) */}
                        {order.fulfillment.status === "delivered" && (
                          <div style={{ marginTop: "10px", padding: "8px 12px", background: "#eef6ea", borderRadius: "3px", color: "#2f5c24", fontSize: "12px", fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "6px" }}>
                            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                              <Check size={14} />
                              {isSelfDeliveryCarrier(order.fulfillment.tracking_carrier)
                                ? "Hand-Delivered directly (Self Delivery). Completed & moved to archive."
                                : `Delivered via ${order.fulfillment.tracking_carrier || DEFAULT_COURIER}${order.fulfillment.tracking_number ? ` (ID: ${order.fulfillment.tracking_number})` : ""}. Completed & moved to archive.`}
                            </span>
                          </div>
                        )}

                        {/* 5. Cancelled / Refunded */}
                        {(order.fulfillment.status === "cancelled" ||
                          order.fulfillment.status === "refunded" ||
                          order.status === "cancelled" ||
                          order.status === "refunded") && (
                          <div style={{ marginTop: "10px", padding: "8px 12px", background: "#f7ebe8", borderRadius: "4px", color: "#874337", fontSize: "12px", fontWeight: 600, display: "flex", alignItems: "center", gap: "6px" }}>
                            Order Cancelled / Closed — Moved to Completed archive so active dispatch stays clean.
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
                </>
              )}
            </section>
          )}

          {/* 2.5. HERO BANNERS TAB */}
          {tab === "banners" && <SellerBanners products={products} />}

          {/* 3. RETURNS TAB */}
          {tab === "returns" && (
            <section className="seller-panel">
              <div className="seller-panel-head">
                <h2>Customer Return Requests</h2>
                <span>{returns.length} requests</span>
              </div>
              {!ordersLoaded ? (
                <div className="seller-loading">Loading return requests…</div>
              ) : ordersError ? (
                <div className="seller-loading seller-error-text">{ordersError}</div>
              ) : !returns.length ? (
                <div className="admin-empty">
                  <Undo2 size={28} />
                  <b>No return requests</b>
                  <span>Return inquiries for your perfume orders will be shown here.</span>
                </div>
              ) : (
                <div className="seller-order-list">
                  {returns.map((request) => (
                    <article className="seller-order" key={request.id}>
                      <div className="seller-order-head">
                        <div>
                          <b>{request.order_number}</b>
                          <small>
                            {request.customer_name} ·{" "}
                            {new Date(request.created_at).toLocaleDateString("en-IN", {
                              dateStyle: "medium",
                            })}
                          </small>
                        </div>
                        <span className="seller-status">{request.status.replaceAll("_", " ")}</span>
                      </div>
                      <b className="seller-return-reason">{request.reason.replaceAll("_", " ")}</b>
                      <p className="seller-order-address">{request.details || "No extra details supplied."}</p>
                      <small className="seller-owner-note">
                        Coordinated with Flovexa customer support team.
                      </small>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 4. EARNINGS TAB */}
          {tab === "earnings" && (
            <section className="seller-panel seller-earnings">
              <div className="seller-panel-head">
                <h2>Gross Sales & Settlements</h2>
                <span>Captured revenue breakdown</span>
              </div>
              <div className="seller-earning-total">
                <BadgeIndianRupee size={22} />
                <div>
                  <span>GROSS PRODUCT SALES</span>
                  <b>{money(grossSales)}</b>
                </div>
              </div>
              <p>
                This amount represents the gross product value of captured customer orders containing your
                perfumes. It excludes store delivery charges and returns.
              </p>
              <div className="seller-settlement-note">
                <b>Settlement & Direct Bank Transfers</b>
                <span>
                  Flovexa settles merchant accounts weekly. Bank account information, commission statements,
                  and GST invoices can be configured in your Store Profile.
                </span>
              </div>
            </section>
          )}

          {/* 5. STORE SETTINGS & PROFILE TAB */}
          {tab === "settings" && (
            <section className="seller-panel">
              <div className="seller-panel-head">
                <h2>Merchant Store Profile</h2>
                <span>Brand identification & details</span>
              </div>

              <div className="seller-settings-card">
                <form onSubmit={handleUpdateStoreName} className="seller-settings-form">
                  <label>
                    Perfume Brand / Merchant Store Name
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={100}
                      value={storeNameInput}
                      onChange={(e) => setStoreNameInput(e.target.value)}
                    />
                  </label>

                  <button type="submit" className="admin-primary" disabled={savingStoreName}>
                    <Save size={14} />
                    {savingStoreName ? "Saving…" : "Update Store Name"}
                  </button>
                </form>

                <div className="seller-info-meta-box">
                  <div>
                    <span>MERCHANT STATUS</span>
                    <b>ACTIVE AUTHORIZED SELLER</b>
                  </div>
                  <div>
                    <span>STOREFRONT LINK</span>
                    <Link href="/store" target="_blank" rel="noopener noreferrer">
                      Visit Public Storefront ↗
                    </Link>
                  </div>
                  <div>
                    <span>CUSTOMER SUPPORT</span>
                    <Link href="/contact">Flovexa Merchant Support Helpdesk</Link>
                  </div>
                </div>
              </div>
            </section>
          )}
        </>
      )}
    </div>
      </section>
      {/* Printable Consolidated Shipping Label Modal */}
      {selectedLabelOrders && selectedLabelOrders.length > 0 && (
        <ShippingLabelModal
          orders={selectedLabelOrders}
          onClose={() => setSelectedLabelOrders(null)}
        />
      )}
    </main>
  );
}
