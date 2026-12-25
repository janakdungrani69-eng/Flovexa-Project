"use client";

import { useMemo, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  BadgeIndianRupee,
  Boxes,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Eye,
  Image as ImageIcon,
  Mail,
  MessageCircle,
  Package,
  Phone,
  Plus,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Store,
  TrendingUp,
  Truck,
  Undo2,
  X,
} from "lucide-react";
import type { AdminOrder, AdminReturnRequest } from "@/components/admin-dashboard";

export type SellerProduct = {
  id: string;
  name: string;
  price_paise: number;
  stock: number;
  active: boolean;
  image_url?: string | null;
  category?: string;
};

export type AdminSeller = {
  id: string;
  email: string;
  full_name?: string;
  phone?: string;
  store_name: string;
  status: "active" | "suspended";
  created_at: string;
  last_sign_in_at?: string | null;
  admin_note: string;
  product_count?: number;
  total_stock?: number;
  orders_fulfilled?: number;
  total_sales_paise?: number;
  delivered_orders_count?: number;
  active_orders_count?: number;
  products?: SellerProduct[];
};

type SellerCandidate = { id: string; email: string; full_name: string };

const money = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(paise / 100);

export default function AdminSellers({
  initialSellers,
  initialCustomers,
  sellerOrders = [],
  sellerReturns = [],
  bannerPanel,
  onFilterProductsBySeller,
}: {
  initialSellers: AdminSeller[];
  initialCustomers: SellerCandidate[];
  sellerOrders?: AdminOrder[];
  sellerReturns?: AdminReturnRequest[];
  bannerPanel?: ReactNode;
  onFilterProductsBySeller?: (sellerName: string) => void;
}) {
  const [sellers, setSellers] = useState(initialSellers);
  const [customers, setCustomers] = useState(initialCustomers);
  const [customerId, setCustomerId] = useState(initialCustomers[0]?.id ?? "");
  const [storeName, setStoreName] = useState("");
  const [message, setMessage] = useState("");
  const [busyId, setBusyId] = useState("");
  const [creatingSeller, setCreatingSeller] = useState(false);
  const [hubTab, setHubTab] = useState<"stores" | "orders" | "banners" | "payouts">("stores");
  const [search, setSearch] = useState("");
  const [filterTab, setFilterTab] = useState<"all" | "pending" | "active" | "suspended">("all");
  const [expandedSellerId, setExpandedSellerId] = useState<string | null>(null);
  const [inspectedSellerId, setInspectedSellerId] = useState<string | null>(null);
  const [sellerOrderScope, setSellerOrderScope] = useState<"active" | "completed" | "all">("active");
  const [sellerOrderStoreFilter, setSellerOrderStoreFilter] = useState("all");
  const [sellerOrderSearch, setSellerOrderSearch] = useState("");

  const inspectedSeller = useMemo(
    () => (inspectedSellerId ? sellers.find((s) => s.id === inspectedSellerId) ?? null : null),
    [sellers, inspectedSellerId]
  );

  // Order queue counts for Seller Orders view
  const isCompletedOrder = (o: AdminOrder) => ["delivered", "cancelled", "refunded"].includes(o.status);
  const activeSellerOrdersCount = useMemo(
    () => sellerOrders.filter((o) => !isCompletedOrder(o) && o.status !== "pending_payment").length,
    [sellerOrders]
  );
  const completedSellerOrdersCount = useMemo(
    () => sellerOrders.filter((o) => isCompletedOrder(o)).length,
    [sellerOrders]
  );

  const filteredSellerOrders = useMemo(() => {
    return sellerOrders.filter((order) => {
      if (sellerOrderScope === "active" && (isCompletedOrder(order) || order.status === "pending_payment")) {
        return false;
      }
      if (sellerOrderScope === "completed" && !isCompletedOrder(order)) {
        return false;
      }
      if (sellerOrderStoreFilter !== "all") {
        const matchesSeller = order.order_items.some(
          (it) => it.seller_id === sellerOrderStoreFilter || it.seller_name === sellerOrderStoreFilter
        );
        if (!matchesSeller) return false;
      }
      if (sellerOrderSearch.trim()) {
        const q = sellerOrderSearch.toLowerCase().trim().replace(/^#/, "");
        const hit =
          order.order_number.toLowerCase().includes(q) ||
          order.customer_name.toLowerCase().includes(q) ||
          order.phone.includes(q) ||
          order.email.toLowerCase().includes(q) ||
          order.order_items.some((it) => it.product_name.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }, [sellerOrders, sellerOrderScope, sellerOrderStoreFilter, sellerOrderSearch]);

  const totalDeliveredSalesAcrossOrders = useMemo(
    () => sellerOrders.filter((o) => o.status === "delivered").reduce((sum, o) => sum + (o.total_paise ?? 0), 0),
    [sellerOrders]
  );
  const totalDeliveredOrderCount = useMemo(
    () => sellerOrders.filter((o) => o.status === "delivered").length,
    [sellerOrders]
  );

  // Grouping
  const pendingSellers = useMemo(
    () => sellers.filter((s) => s.status === "suspended" && s.admin_note?.includes("PENDING_APPROVAL")),
    [sellers]
  );
  const activeSellers = useMemo(() => sellers.filter((s) => s.status === "active"), [sellers]);
  const suspendedSellers = useMemo(
    () => sellers.filter((s) => s.status === "suspended" && !s.admin_note?.includes("PENDING_APPROVAL")),
    [sellers]
  );

  // Aggregate Metrics across all sellers
  const totalSellerProducts = sellers.reduce((acc, s) => acc + (s.product_count ?? 0), 0);
  const totalSellerStock = sellers.reduce((acc, s) => acc + (s.total_stock ?? 0), 0);
  const totalSellerSalesPaise = sellers.reduce((acc, s) => acc + (s.total_sales_paise ?? 0), 0);
  const totalFulfilledUnits = sellers.reduce((acc, s) => acc + (s.orders_fulfilled ?? 0), 0);

  // Filtered sellers by search and active tab
  const displayedSellers = useMemo(() => {
    let list = sellers;
    if (filterTab === "pending") list = pendingSellers;
    else if (filterTab === "active") list = activeSellers;
    else if (filterTab === "suspended") list = suspendedSellers;

    if (!search.trim()) return list;
    const q = search.toLowerCase();
    return list.filter(
      (s) =>
        s.store_name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        (s.admin_note && s.admin_note.toLowerCase().includes(q))
    );
  }, [sellers, filterTab, pendingSellers, activeSellers, suspendedSellers, search]);

  async function addSeller(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreatingSeller(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/sellers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: customerId, storeName }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not grant seller access.");
      setSellers((current) => [
        {
          ...result.seller,
          product_count: 0,
          total_stock: 0,
          orders_fulfilled: 0,
          total_sales_paise: 0,
          products: [],
        },
        ...current,
      ]);
      const remaining = customers.filter((customer) => customer.id !== customerId);
      setCustomers(remaining);
      setCustomerId(remaining[0]?.id ?? "");
      setStoreName("");
      setMessage(`Seller access granted to ${result.seller.email}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not grant seller access.");
    } finally {
      setCreatingSeller(false);
    }
  }

  async function approveSeller(seller: AdminSeller) {
    setBusyId(seller.id);
    setMessage("");
    try {
      const response = await fetch(`/api/admin/sellers/${seller.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "active" }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not approve seller.");
      setSellers((current) =>
        current.map((item) =>
          item.id === seller.id
            ? { ...item, status: "active", admin_note: result.admin_note || "Approved by owner" }
            : item
        )
      );
      setMessage(`Permission granted! "${seller.store_name || seller.email}" is now an active seller.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not approve seller.");
    } finally {
      setBusyId("");
    }
  }

  async function rejectSeller(seller: AdminSeller) {
    if (
      !window.confirm(
        `Are you sure you want to reject the seller application for "${seller.store_name || seller.email}"?`
      )
    ) {
      return;
    }
    setBusyId(seller.id);
    setMessage("");
    try {
      const response = await fetch(`/api/admin/sellers/${seller.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "suspended" }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not reject application.");
      setSellers((current) =>
        current.map((item) =>
          item.id === seller.id
            ? { ...item, status: "suspended", admin_note: "REJECTED: Application rejected by owner" }
            : item
        )
      );
      setMessage(`Application for "${seller.store_name || seller.email}" has been rejected.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not reject application.");
    } finally {
      setBusyId("");
    }
  }

  async function toggleActiveStatus(seller: AdminSeller) {
    const nextStatus = seller.status === "active" ? "suspended" : "active";
    setBusyId(seller.id);
    setMessage("");
    try {
      const response = await fetch(`/api/admin/sellers/${seller.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not update seller access.");
      setSellers((current) =>
        current.map((item) =>
          item.id === seller.id ? { ...item, status: nextStatus, admin_note: result.admin_note } : item
        )
      );
      setMessage(
        `${seller.store_name || seller.email} access ${nextStatus === "active" ? "restored" : "paused"}.`
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not update seller access.");
    } finally {
      setBusyId("");
    }
  }

  return (
    <div className="admin-panel admin-seller-panel">
      {/* Top Header & Overview KPI Cards */}
      <div className="admin-panel-tools">
        <div>
          <h2>Seller Panel — Complete Live Data &amp; Controls</h2>
          <span style={{ fontSize: 11, color: "#82796d" }}>
            Seller accounts, catalog, live orders, hero banners, payouts, and returns — sab kuch ek jagah.
          </span>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <Link href="/seller" className="smc-filter-all-btn" style={{ textDecoration: "none" }}>
            <ExternalLink size={12} /> Open Seller Central
          </Link>
          <span className="seller-access-state active" style={{ borderRadius: 6, fontWeight: 600 }}>
            {activeSellers.length} Active Stores
          </span>
          {pendingSellers.length > 0 && (
            <span
              className="seller-access-state suspended"
              style={{
                borderRadius: 6,
                fontWeight: 600,
                background: "#fde8d7",
                color: "#9f531d",
                animation: "pulse 2s infinite",
              }}
            >
              ⚠️ {pendingSellers.length} Awaiting Approval
            </span>
          )}
        </div>
      </div>

      {/* SELLER PANEL MIRROR HUB TABS */}
      <div className="admin-seller-hub-tabs" role="tablist" aria-label="Seller Panel Data Sections">
        <button
          type="button"
          className={hubTab === "stores" ? "is-active" : ""}
          onClick={() => setHubTab("stores")}
        >
          <Store size={14} /> Stores &amp; Catalog ({sellers.length})
        </button>
        <button
          type="button"
          className={hubTab === "orders" ? "is-active" : ""}
          onClick={() => setHubTab("orders")}
        >
          <ShoppingBag size={14} /> Seller Orders ({activeSellerOrdersCount} Active)
        </button>
        <button
          type="button"
          className={hubTab === "banners" ? "is-active" : ""}
          onClick={() => setHubTab("banners")}
        >
          <ImageIcon size={14} /> Hero Banners &amp; Offers
        </button>
        <button
          type="button"
          className={hubTab === "payouts" ? "is-active" : ""}
          onClick={() => setHubTab("payouts")}
        >
          <BadgeIndianRupee size={14} /> Payouts &amp; Returns ({sellerReturns.length})
        </button>
      </div>

      {message && (
        <div className="admin-message" role="status">
          <Check size={15} />
          {message}
        </div>
      )}

      {hubTab === "stores" && (
        <>

      {/* KPI Cockpit */}
      <div className="admin-seller-kpis">
        <div className="seller-kpi-card">
          <span>
            <Store size={14} /> REGISTERED MERCHANTS
          </span>
          <b>{sellers.length}</b>
          <small>
            {activeSellers.length} active · {pendingSellers.length} pending · {suspendedSellers.length} paused
          </small>
        </div>
        <div className="seller-kpi-card">
          <span>
            <Boxes size={14} /> MERCHANT CATALOGUE
          </span>
          <b>{totalSellerProducts}</b>
          <small>{totalSellerStock} total units in seller stock</small>
        </div>
        <div className="seller-kpi-card">
          <span>
            <ShoppingBag size={14} /> UNITS SOLD &amp; DISPATCHED
          </span>
          <b>{totalFulfilledUnits}</b>
          <small>Dispatched across all sellers</small>
        </div>
        <div className="seller-kpi-card">
          <span>
            <TrendingUp size={14} /> GROSS MERCHANT SALES
          </span>
          <b>{money(totalSellerSalesPaise)}</b>
          <small>Marketplace gross volume (INR)</small>
        </div>
      </div>

      {/* Strict Owner Permission Notice */}
      <div className="seller-admin-guidance-box">
        <ShieldCheck size={18} style={{ color: "#aa8050", flexShrink: 0 }} />
        <div>
          <strong>Owner Authority Rule:</strong>
          <span>
            {" "}
            Flovexa enforces direct merchant review. No vendor can access Seller Central or publish fragrances
            without your explicit approval below.
          </span>
        </div>
      </div>

      {/* Filter Tabs & Search Bar */}
      <div className="seller-filter-toolbar">
        <div className="seller-filter-tabs">
          <button
            type="button"
            className={filterTab === "all" ? "active" : ""}
            onClick={() => setFilterTab("all")}
          >
            All Merchants ({sellers.length})
          </button>
          <button
            type="button"
            className={filterTab === "pending" ? "active" : ""}
            onClick={() => setFilterTab("pending")}
          >
            Awaiting Review
            {pendingSellers.length > 0 && <span className="tab-pill-badge">{pendingSellers.length}</span>}
          </button>
          <button
            type="button"
            className={filterTab === "active" ? "active" : ""}
            onClick={() => setFilterTab("active")}
          >
            Active Stores ({activeSellers.length})
          </button>
          <button
            type="button"
            className={filterTab === "suspended" ? "active" : ""}
            onClick={() => setFilterTab("suspended")}
          >
            Paused / Denied ({suspendedSellers.length})
          </button>
        </div>

        <div className="admin-filter" style={{ minWidth: 260 }}>
          <Search size={14} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search store name, email…"
            style={{ width: "100%", maxWidth: "none" }}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              style={{ border: 0, background: "none", cursor: "pointer", padding: 0 }}
            >
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      {/* Seller Cards List */}
      <div className="seller-cards-container">
        {displayedSellers.length === 0 ? (
          <div className="admin-empty" style={{ padding: "40px 20px" }}>
            <Store size={28} />
            <b>No sellers found matching criteria</b>
            <span>Try selecting another filter tab or clearing your search query.</span>
          </div>
        ) : (
          displayedSellers.map((seller) => {
            const isPending = seller.status === "suspended" && seller.admin_note?.includes("PENDING_APPROVAL");
            const isSuspended = seller.status === "suspended" && !isPending;
            const isExpanded = expandedSellerId === seller.id;
            const sellerProducts = seller.products ?? [];

            return (
              <article
                key={seller.id}
                className={`seller-monitoring-card ${isPending ? "is-pending" : isSuspended ? "is-suspended" : "is-active"}`}
              >
                {/* Header row */}
                <div className="smc-header">
                  <div className="smc-brand">
                    <div className="smc-icon">
                      <Store size={20} />
                    </div>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                        <h3 className="smc-name">{seller.store_name || "Merchant Store"}</h3>
                        {isPending ? (
                          <span className="smc-badge badge-pending">
                            <Clock size={11} /> Application Pending
                          </span>
                        ) : seller.status === "active" ? (
                          <span className="smc-badge badge-active">
                            <ShieldCheck size={11} /> Active Merchant
                          </span>
                        ) : (
                          <span className="smc-badge badge-suspended">
                            <ShieldAlert size={11} /> Access Paused
                          </span>
                        )}
                      </div>
                      <div className="smc-meta">
                        <span>{seller.email}</span>
                        <span>·</span>
                        <span>
                          Joined {new Date(seller.created_at).toLocaleDateString("en-IN", { dateStyle: "medium" })}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Actions right */}
                  <div className="smc-actions">
                    {isPending ? (
                      <>
                        <button
                          type="button"
                          className="btn-approve-seller"
                          disabled={busyId === seller.id}
                          onClick={() => void approveSeller(seller)}
                        >
                          <ShieldCheck size={14} />
                          {busyId === seller.id ? "Approving…" : "Approve & Grant Access"}
                        </button>
                        <button
                          type="button"
                          className="btn-reject-seller"
                          disabled={busyId === seller.id}
                          onClick={() => void rejectSeller(seller)}
                        >
                          <X size={14} />
                          {busyId === seller.id ? "Rejecting…" : "Deny"}
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className={seller.status === "active" ? "btn-pause-access" : "btn-restore-access"}
                          disabled={busyId === seller.id}
                          onClick={() => void toggleActiveStatus(seller)}
                        >
                          {seller.status === "active" ? (
                            <>
                              <Shield size={13} />
                              {busyId === seller.id ? "Updating…" : "Pause Access"}
                            </>
                          ) : (
                            <>
                              <ShieldCheck size={13} />
                              {busyId === seller.id ? "Updating…" : "Restore Access"}
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          className="btn-view-products"
                          onClick={() => setInspectedSellerId(seller.id)}
                        >
                          <Eye size={13} /> Full Seller Data
                        </button>

                        {seller.product_count && seller.product_count > 0 ? (
                          <button
                            type="button"
                            className="btn-view-products"
                            onClick={() => setExpandedSellerId(isExpanded ? null : seller.id)}
                          >
                            {isExpanded ? (
                              <>
                                <ChevronUp size={13} /> Hide Fragrances
                              </>
                            ) : (
                              <>
                                <ChevronDown size={13} /> View {seller.product_count} Fragrances
                              </>
                            )}
                          </button>
                        ) : null}
                      </>
                    )}
                  </div>
                </div>

                {/* Seller stats metric strip */}
                <div className="smc-stats-grid">
                  <div className="smc-stat-box">
                    <span className="smc-stat-label">Listed Products</span>
                    <strong className="smc-stat-val">{seller.product_count ?? 0}</strong>
                    <span className="smc-stat-sub">Perfume listings</span>
                  </div>
                  <div className="smc-stat-box">
                    <span className="smc-stat-label">Total Stock Held</span>
                    <strong className="smc-stat-val">{seller.total_stock ?? 0}</strong>
                    <span className="smc-stat-sub">Bottles ready to ship</span>
                  </div>
                  <div className="smc-stat-box">
                    <span className="smc-stat-label">Units Fulfilled</span>
                    <strong className="smc-stat-val">{seller.orders_fulfilled ?? 0}</strong>
                    <span className="smc-stat-sub">Items delivered</span>
                  </div>
                  <div className="smc-stat-box">
                    <span className="smc-stat-label">Gross Sales Generated</span>
                    <strong className="smc-stat-val" style={{ color: "#9e7740" }}>
                      {money(seller.total_sales_paise ?? 0)}
                    </strong>
                    <span className="smc-stat-sub">Store revenue</span>
                  </div>
                </div>

                {/* Notes if any */}
                {seller.admin_note && (
                  <div className="smc-note-strip">
                    <small>
                      <b>Note / History:</b> {seller.admin_note}
                    </small>
                  </div>
                )}

                {/* Collapsible Product Drawer */}
                {isExpanded && (
                  <div className="smc-products-drawer">
                    <div className="smc-drawer-head">
                      <h4>
                        Fragrances Listed by {seller.store_name} ({sellerProducts.length})
                      </h4>
                      {onFilterProductsBySeller && (
                        <button
                          type="button"
                          className="smc-filter-all-btn"
                          onClick={() => onFilterProductsBySeller(seller.store_name)}
                        >
                          <Eye size={12} /> Open in Catalogue Tab
                        </button>
                      )}
                    </div>

                    {sellerProducts.length === 0 ? (
                      <p style={{ color: "#82796d", fontSize: 12, padding: "10px 0" }}>
                        No fragrances listed yet by this seller.
                      </p>
                    ) : (
                      <div className="smc-product-table">
                        {sellerProducts.map((p) => (
                          <div key={p.id} className="smc-prod-row">
                            <div className="smc-prod-img">
                              {p.image_url ? (
                                <Image
                                  src={p.image_url}
                                  alt={p.name}
                                  width={40}
                                  height={40}
                                  unoptimized
                                  style={{ objectFit: "cover", width: "100%", height: "100%" }}
                                />
                              ) : (
                                <span>F</span>
                              )}
                            </div>
                            <div className="smc-prod-info">
                              <b>{p.name}</b>
                              <small>{p.category || "Unisex"}</small>
                            </div>
                            <div className="smc-prod-price">
                              <strong>{money(p.price_paise)}</strong>
                            </div>
                            <div className="smc-prod-stock">
                              <span className={p.stock <= 5 ? "stock-warn" : "stock-ok"}>
                                {p.stock === 0 ? "Out of Stock" : `${p.stock} in stock`}
                              </span>
                            </div>
                            <div className="smc-prod-status">
                              <span className={p.active ? "product-active" : "product-inactive"}>
                                {p.active ? "Live in Store" : "Hidden"}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>

      {/* Manual Grant Access Form */}
      <div className="admin-section-divider" style={{ marginTop: 32 }}>
        <h4>Direct Seller Provisioning</h4>
        <p style={{ margin: "4px 0 0", color: "#82796d", fontSize: 11 }}>
          Grant merchant selling permissions to any registered customer account.
        </p>
      </div>

      <form className="seller-provision-form" onSubmit={addSeller}>
        <label>
          Customer account
          <select
            required
            value={customerId}
            onChange={(event) => setCustomerId(event.target.value)}
            disabled={!customers.length || creatingSeller}
          >
            <option value="">
              {customers.length ? "Choose a registered customer" : "No eligible customer accounts"}
            </option>
            {customers.map((customer) => (
              <option key={customer.id} value={customer.id}>
                {customer.full_name ? `${customer.full_name} · ` : ""}
                {customer.email}
              </option>
            ))}
          </select>
        </label>
        <label>
          Seller store name
          <input
            required
            minLength={2}
            maxLength={100}
            value={storeName}
            onChange={(event) => setStoreName(event.target.value)}
            placeholder="e.g. Royal Oudh Atelier"
            disabled={!customers.length || creatingSeller}
          />
        </label>
        <button
          className="admin-primary"
          type="submit"
          disabled={!customers.length || creatingSeller}
        >
          <Plus size={14} />
          {creatingSeller ? "Granting…" : "Authorize & Grant Access"}
        </button>
      </form>
        </>
      )}

      {/* ============================================================
          TAB 2: SELLER PANEL LIVE ORDERS & FULFILLMENTS
         ============================================================ */}
      {hubTab === "orders" && (
        <div className="admin-seller-subpanel">
          <div className="seller-filter-toolbar">
            <div className="seller-filter-tabs">
              <button
                type="button"
                className={sellerOrderScope === "active" ? "active" : ""}
                onClick={() => setSellerOrderScope("active")}
              >
                Active Queue ({activeSellerOrdersCount})
              </button>
              <button
                type="button"
                className={sellerOrderScope === "completed" ? "active" : ""}
                onClick={() => setSellerOrderScope("completed")}
              >
                Completed ({completedSellerOrdersCount})
              </button>
              <button
                type="button"
                className={sellerOrderScope === "all" ? "active" : ""}
                onClick={() => setSellerOrderScope("all")}
              >
                All ({sellerOrders.length})
              </button>
            </div>

            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <label className="admin-filter">
                <select
                  value={sellerOrderStoreFilter}
                  onChange={(e) => setSellerOrderStoreFilter(e.target.value)}
                >
                  <option value="all">All Seller Stores</option>
                  <option value="Flovexa Official">Flovexa Official</option>
                  {sellers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.store_name || s.email}
                    </option>
                  ))}
                </select>
              </label>

              <div className="admin-filter" style={{ minWidth: 220 }}>
                <Search size={14} />
                <input
                  value={sellerOrderSearch}
                  onChange={(e) => setSellerOrderSearch(e.target.value)}
                  placeholder="Order ID, customer, phone…"
                  style={{ width: "100%", maxWidth: "none" }}
                />
                {sellerOrderSearch && (
                  <button
                    type="button"
                    onClick={() => setSellerOrderSearch("")}
                    style={{ border: 0, background: "none", cursor: "pointer", padding: 0 }}
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
            </div>
          </div>

          {filteredSellerOrders.length === 0 ? (
            <div className="admin-empty" style={{ padding: "36px 18px" }}>
              <ShoppingBag size={26} />
              <b>No seller orders in this view</b>
              <span>Active orders appear here; delivered &amp; cancelled move automatically to Completed.</span>
            </div>
          ) : (
            <div className="admin-seller-orders-list">
              {filteredSellerOrders.map((order) => (
                <article key={`seller-hub-ord-${order.id}`} className="admin-seller-order-card">
                  <div className="admin-seller-order-head">
                    <div>
                      <b>{order.order_number}</b>
                      <small>
                        {new Date(order.created_at).toLocaleString("en-IN", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </small>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span className={`order-status status-${order.status}`}>{order.status.replaceAll("_", " ")}</span>
                      <strong>{money(order.total_paise)}</strong>
                    </div>
                  </div>

                  <div className="admin-seller-order-customer">
                    <span>
                      <b>{order.customer_name}</b> · {order.phone} · {order.email}
                    </span>
                    <small>
                      {order.shipping_address.city}, {order.shipping_address.state} — {order.shipping_address.pincode}
                    </small>
                  </div>

                  <div className="admin-seller-order-items">
                    {order.order_items.map((it, idx) => (
                      <div key={idx} className="admin-seller-order-line">
                        <span>
                          <b>{it.product_name}</b> ({it.size}) × {it.quantity}
                        </span>
                        <span className="order-seller-badge">
                          <Store size={10} /> {it.seller_name || "Flovexa Official"}
                        </span>
                      </div>
                    ))}
                  </div>

                  {(order.tracking_number || (order.seller_fulfillments && order.seller_fulfillments.length > 0)) && (
                    <div className="admin-seller-order-tracking">
                      {order.tracking_number && (
                        <span>
                          <Truck size={12} style={{ display: "inline", verticalAlign: "middle" }} />{" "}
                          {order.tracking_carrier || "Courier"}: <b>{order.tracking_number}</b>
                          {order.tracking_url && (
                            <>
                              {" · "}
                              <a href={order.tracking_url} target="_blank" rel="noreferrer">
                                Track
                              </a>
                            </>
                          )}
                        </span>
                      )}
                      {order.seller_fulfillments?.map((sf, sIdx) => (
                        <span key={sIdx}>
                          {sf.store_name}: <b>{sf.status.replaceAll("_", " ")}</b>
                          {sf.tracking_number ? ` (${sf.tracking_number})` : ""}
                        </span>
                      ))}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ============================================================
          TAB 3: HERO BANNERS & OFFERS (EMBEDDED SELLER BANNER STUDIO)
         ============================================================ */}
      {hubTab === "banners" && (
        <div className="admin-seller-subpanel">
          {bannerPanel || (
            <div className="admin-empty" style={{ padding: "36px 18px" }}>
              <ImageIcon size={26} />
              <b>Hero Banners Studio</b>
              <span>Open Seller Central to manage banners.</span>
            </div>
          )}
        </div>
      )}

      {/* ============================================================
          TAB 4: SELLER PAYOUTS & RETURNS
         ============================================================ */}
      {hubTab === "payouts" && (
        <div className="admin-seller-subpanel" style={{ padding: "18px" }}>
          <div className="admin-seller-kpis" style={{ margin: "0 0 18px", padding: 0 }}>
            <div className="seller-kpi-card">
              <span>
                <BadgeIndianRupee size={14} /> DELIVERED GROSS SALES
              </span>
              <b>{money(totalDeliveredSalesAcrossOrders)}</b>
              <small>Counted only after order delivery</small>
            </div>
            <div className="seller-kpi-card">
              <span>
                <Package size={14} /> DELIVERED ORDERS
              </span>
              <b>{totalDeliveredOrderCount}</b>
              <small>Completed customer deliveries</small>
            </div>
            <div className="seller-kpi-card">
              <span>
                <TrendingUp size={14} /> AVG DELIVERED BASKET
              </span>
              <b>
                {totalDeliveredOrderCount > 0
                  ? money(Math.round(totalDeliveredSalesAcrossOrders / totalDeliveredOrderCount))
                  : money(0)}
              </b>
              <small>Per delivered order</small>
            </div>
            <div className="seller-kpi-card">
              <span>
                <Undo2 size={14} /> RETURN REQUESTS
              </span>
              <b>{sellerReturns.length}</b>
              <small>Across marketplace orders</small>
            </div>
          </div>

          <h3 className="admin-seller-subhead">Seller-Wise Payout Summary</h3>
          <div className="admin-seller-payout-grid">
            {sellers.map((s) => (
              <div key={`payout-${s.id}`} className="admin-seller-payout-card">
                <div className="admin-seller-payout-top">
                  <div>
                    <b>{s.store_name || "Merchant Store"}</b>
                    <span>{s.email}</span>
                  </div>
                  <span className={`smc-badge ${s.status === "active" ? "badge-active" : "badge-suspended"}`}>
                    {s.status === "active" ? "Active" : "Paused"}
                  </span>
                </div>
                <div className="admin-seller-payout-nums">
                  <div>
                    <small>Delivered Sales</small>
                    <strong style={{ color: "#9e7740" }}>{money(s.total_sales_paise ?? 0)}</strong>
                  </div>
                  <div>
                    <small>Delivered Orders</small>
                    <strong>{s.delivered_orders_count ?? 0}</strong>
                  </div>
                  <div>
                    <small>Units Sold</small>
                    <strong>{s.orders_fulfilled ?? 0}</strong>
                  </div>
                  <div>
                    <small>Active Orders</small>
                    <strong>{s.active_orders_count ?? 0}</strong>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <h3 className="admin-seller-subhead" style={{ marginTop: 22 }}>
            Customer Return Requests ({sellerReturns.length})
          </h3>
          {sellerReturns.length === 0 ? (
            <div className="admin-empty" style={{ padding: "24px 16px" }}>
              <Undo2 size={22} />
              <b>No return requests</b>
              <span>Return requests filed by customers will appear here.</span>
            </div>
          ) : (
            <div className="admin-seller-orders-list" style={{ padding: 0 }}>
              {sellerReturns.map((ret) => (
                <div key={`seller-ret-${ret.id}`} className="admin-seller-order-card">
                  <div className="admin-seller-order-head">
                    <div>
                      <b>{ret.order?.order_number ?? `Order ${ret.order_id.slice(0, 8)}`}</b>
                      <small>
                        {ret.order?.customer_name ?? "Customer"} ·{" "}
                        {new Date(ret.created_at).toLocaleDateString("en-IN", { dateStyle: "medium" })}
                      </small>
                    </div>
                    <span className="order-status">{ret.status.replaceAll("_", " ")}</span>
                  </div>
                  <div style={{ fontSize: 12.5, fontWeight: 600, color: "#3d3326" }}>
                    {ret.reason.replaceAll("_", " ")}
                  </div>
                  {ret.details && <div style={{ fontSize: 12, color: "#756a5d" }}>{ret.details}</div>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* FULL SELLER DATA INSPECTOR MODAL */}
      {inspectedSeller && (() => {
        const cleanPhone = (inspectedSeller.phone || "").replace(/[^0-9]/g, "").replace(/^0/, "");
        const fullPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
        const waUrl = cleanPhone
          ? `https://wa.me/${fullPhone}?text=Hello%20${encodeURIComponent(
              inspectedSeller.full_name || inspectedSeller.store_name || "Seller"
            )},%20update%20from%20Flovexa%20Admin.`
          : undefined;
        const sellerSpecificOrders = sellerOrders.filter((o) =>
          o.order_items.some((it) => it.seller_id === inspectedSeller.id)
        );
        const modalProducts = inspectedSeller.products ?? [];

        return (
          <div
            className="ccl-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Full Seller Account Data"
            onClick={() => setInspectedSellerId(null)}
          >
            <div className="ccl-modal" onClick={(e) => e.stopPropagation()}>
              <div className="ccl-modal-head">
                <div className="ccl-modal-identity">
                  <div className="ccl-avatar" style={{ width: 46, height: 46, fontSize: 18 }}>
                    <Store size={20} />
                  </div>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <h3>{inspectedSeller.store_name || "Merchant Store"}</h3>
                      <span className="ccl-modal-tier">{inspectedSeller.status.toUpperCase()}</span>
                    </div>
                    <p>
                      {inspectedSeller.full_name ? `${inspectedSeller.full_name} · ` : ""}
                      {inspectedSeller.email}
                      {inspectedSeller.phone ? ` · ${inspectedSeller.phone}` : ""}
                    </p>
                    <small>
                      Joined {new Date(inspectedSeller.created_at).toLocaleDateString("en-IN", { dateStyle: "medium" })}
                      {inspectedSeller.last_sign_in_at
                        ? ` · Last Login ${new Date(inspectedSeller.last_sign_in_at).toLocaleDateString("en-IN", {
                            dateStyle: "medium",
                          })}`
                        : ""}
                    </small>
                  </div>
                </div>
                <button
                  type="button"
                  className="ccl-modal-close"
                  onClick={() => setInspectedSellerId(null)}
                  aria-label="Close seller modal"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="ccl-modal-actions-bar">
                {waUrl && (
                  <a href={waUrl} target="_blank" rel="noreferrer" className="btn-customer-whatsapp">
                    <MessageCircle size={14} /> WhatsApp Seller
                  </a>
                )}
                {inspectedSeller.phone && (
                  <a href={`tel:${inspectedSeller.phone}`} className="btn-customer-email">
                    <Phone size={14} /> Call {inspectedSeller.phone}
                  </a>
                )}
                <a href={`mailto:${inspectedSeller.email}`} className="btn-customer-email">
                  <Mail size={14} /> Email Seller
                </a>
              </div>

              <div className="ccl-modal-body">
                <div className="ccl-modal-kpis">
                  <div>
                    <span>Products Listed</span>
                    <b>{inspectedSeller.product_count ?? 0}</b>
                  </div>
                  <div>
                    <span>Total Stock</span>
                    <b>{inspectedSeller.total_stock ?? 0}</b>
                  </div>
                  <div>
                    <span>Delivered Units</span>
                    <b>{inspectedSeller.orders_fulfilled ?? 0}</b>
                  </div>
                  <div>
                    <span>Delivered Sales</span>
                    <b style={{ color: "#9e7740" }}>{money(inspectedSeller.total_sales_paise ?? 0)}</b>
                  </div>
                </div>

                <h4 style={{ margin: "0 0 10px", fontSize: 13 }}>
                  Perfumes Listed ({modalProducts.length})
                </h4>
                {modalProducts.length === 0 ? (
                  <div className="ccl-modal-empty">No perfumes uploaded by this seller yet.</div>
                ) : (
                  <div className="smc-product-table" style={{ marginBottom: 18 }}>
                    {modalProducts.map((p) => (
                      <div key={`modal-sp-${p.id}`} className="smc-prod-row">
                        <div className="smc-prod-img">
                          {p.image_url ? (
                            <Image
                              src={p.image_url}
                              alt={p.name}
                              width={40}
                              height={40}
                              unoptimized
                              style={{ objectFit: "cover", width: "100%", height: "100%" }}
                            />
                          ) : (
                            <span>F</span>
                          )}
                        </div>
                        <div className="smc-prod-info">
                          <b>{p.name}</b>
                          <small>{p.category || "Unisex"}</small>
                        </div>
                        <div className="smc-prod-price">
                          <strong>{money(p.price_paise)}</strong>
                        </div>
                        <div className="smc-prod-stock">
                          <span className={p.stock <= 5 ? "stock-warn" : "stock-ok"}>
                            {p.stock === 0 ? "Out of Stock" : `${p.stock} in stock`}
                          </span>
                        </div>
                        <div className="smc-prod-status">
                          <span className={p.active ? "product-active" : "product-inactive"}>
                            {p.active ? "Live" : "Hidden"}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <h4 style={{ margin: "0 0 10px", fontSize: 13 }}>
                  Seller-Attributed Orders ({sellerSpecificOrders.length})
                </h4>
                {sellerSpecificOrders.length === 0 ? (
                  <div className="ccl-modal-empty">
                    No direct seller-attributed orders yet (check the &ldquo;Seller Orders&rdquo; tab for all store dispatches).
                  </div>
                ) : (
                  <div className="ccl-modal-timeline">
                    {sellerSpecificOrders.map((ord) => (
                      <div key={`modal-so-${ord.id}`} className="ccl-modal-order-card">
                        <div className="ccl-modal-order-top">
                          <div>
                            <span className="ccl-ord-num">{ord.order_number}</span>
                            <small>
                              {new Date(ord.created_at).toLocaleString("en-IN", {
                                dateStyle: "medium",
                                timeStyle: "short",
                              })}
                            </small>
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <span className={`order-status status-${ord.status}`}>{ord.status}</span>
                            <strong>{money(ord.total_paise)}</strong>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
