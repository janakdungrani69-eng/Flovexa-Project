"use client";

import { useMemo, useState } from "react";
import {
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Crown,
  Eye,
  FileSpreadsheet,
  Flame,
  Mail,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  Repeat,
  Save,
  Search,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  Truck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { downloadCsvFile, formatPhoneForExcel, formatDateForExcel } from "@/lib/excel-export";

export type CustomerProductPurchase = {
  product_id?: string | null;
  product_name: string;
  size: string;
  total_quantity: number; // Kitni bottles kharidi
  order_count?: number; // Kitni alag orders me kharida
  total_spent_paise: number;
  first_purchased_at?: string;
  last_purchased_at: string;
};

export type CustomerOrderRecord = {
  id: string;
  order_number: string;
  total_paise: number;
  status: string;
  payment_status: string;
  created_at: string;
  coupon_code?: string | null;
  discount_paise?: number;
  tracking_carrier?: string | null;
  tracking_number?: string | null;
  items: { product_name: string; size: string; quantity: number; line_total_paise?: number }[];
  address_snippet?: string;
};

export type CustomerAddressRecord = {
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
};

export type AbandonedCartRecord = {
  id: string;
  order_number: string;
  customer_name: string;
  email: string;
  phone: string;
  total_paise: number;
  created_at: string;
  items: { product_name: string; size: string; quantity: number }[];
  whatsapp_url?: string;
};

export type AdminCustomer = {
  id: string;
  email: string;
  full_name: string;
  phone: string;
  gender?: string;
  created_at: string;
  last_sign_in_at: string | null;
  order_count: number;
  spent_paise: number;
  aov_paise?: number;
  last_order_at?: string | null;
  days_since_last_order?: number | null;
  admin_note: string;
  tier: "vip" | "repeat" | "active" | "lead" | "guest";
  is_guest?: boolean;
  products_bought: CustomerProductPurchase[];
  recent_orders: CustomerOrderRecord[];
  cancelled_orders?: CustomerOrderRecord[];
  addresses: CustomerAddressRecord[];
  whatsapp_url?: string;
  in_cart_count?: number;
};

const money = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(paise / 100);

export default function AdminCustomers({
  customers: initialCustomers,
  abandonedCarts = [],
}: {
  customers: AdminCustomer[];
  abandonedCarts?: AbandonedCartRecord[];
}) {
  const [customers, setCustomers] = useState(initialCustomers);
  const [search, setSearch] = useState("");
  const [filterTab, setFilterTab] = useState<"all" | "vip" | "repeat" | "active" | "leads" | "abandoned">("all");
  const [sortBy, setSortBy] = useState<"spend" | "orders" | "recent" | "oldest">("spend");
  const [expandedCustomerId, setExpandedCustomerId] = useState<string | null>(null);
  const [inspectedCustomerId, setInspectedCustomerId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<"perfumes" | "orders" | "cancelled">("perfumes");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState("");
  const [message, setMessage] = useState("");

  const inspectedCustomer = useMemo(
    () => (inspectedCustomerId ? customers.find((c) => c.id === inspectedCustomerId) ?? null : null),
    [customers, inspectedCustomerId]
  );

  function openAccountInspector(customerId: string) {
    setInspectedCustomerId(customerId);
    setInspectorTab("perfumes");
  }

  // Segment Counts
  const vipCustomers = useMemo(() => customers.filter((c) => c.tier === "vip"), [customers]);
  const repeatCustomers = useMemo(() => customers.filter((c) => c.tier === "repeat"), [customers]);
  const activeCustomers = useMemo(() => customers.filter((c) => c.tier === "active"), [customers]);
  const leadCustomers = useMemo(() => customers.filter((c) => c.tier === "lead"), [customers]);

  // Aggregate Metrics
  const totalLtvPaise = useMemo(() => customers.reduce((acc, c) => acc + c.spent_paise, 0), [customers]);
  const totalOrdersPlaced = useMemo(() => customers.reduce((acc, c) => acc + c.order_count, 0), [customers]);
  const buyersWithOrders = useMemo(() => customers.filter((c) => c.order_count > 0).length, [customers]);

  // Filtered & Sorted Customer List
  const displayedCustomers = useMemo(() => {
    let list = customers;

    if (filterTab === "vip") list = vipCustomers;
    else if (filterTab === "repeat") list = repeatCustomers;
    else if (filterTab === "active") list = activeCustomers;
    else if (filterTab === "leads") list = leadCustomers;

    if (search.trim()) {
      const q = search.toLowerCase().trim();
      list = list.filter((c) => {
        const basicMatch =
          c.full_name.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q) ||
          c.phone.includes(q) ||
          (c.gender && c.gender.toLowerCase().includes(q)) ||
          c.addresses.some((a) => `${a.city} ${a.state} ${a.pincode}`.toLowerCase().includes(q));

        if (basicMatch) return true;

        // Also search by product name they bought (e.g., searching "Oud" reveals buyers who bought Oud!)
        const productMatch = c.products_bought.some((p) => p.product_name.toLowerCase().includes(q));
        return productMatch;
      });
    }

    // Sorting
    return [...list].sort((a, b) => {
      if (sortBy === "spend") return b.spent_paise - a.spent_paise;
      if (sortBy === "orders") return b.order_count - a.order_count;
      if (sortBy === "recent") {
        const timeA = a.last_order_at ? new Date(a.last_order_at).getTime() : new Date(a.created_at).getTime();
        const timeB = b.last_order_at ? new Date(b.last_order_at).getTime() : new Date(b.created_at).getTime();
        return timeB - timeA;
      }
      if (sortBy === "oldest") {
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      }
      return 0;
    });
  }, [customers, filterTab, vipCustomers, repeatCustomers, activeCustomers, leadCustomers, search, sortBy]);

  const displayedAbandonedCarts = useMemo(() => {
    if (!search.trim()) return abandonedCarts;
    const q = search.toLowerCase().trim();
    return abandonedCarts.filter(
      (cart) =>
        cart.customer_name.toLowerCase().includes(q) ||
        cart.email.toLowerCase().includes(q) ||
        cart.phone.includes(q) ||
        cart.order_number.toLowerCase().includes(q) ||
        cart.items.some((i) => i.product_name.toLowerCase().includes(q))
    );
  }, [abandonedCarts, search]);

  function handleExportData() {
    if (filterTab === "abandoned") {
      const headers = [
        "Draft ID",
        "Date Added (IST)",
        "Shopper Name",
        "Phone Number",
        "Email",
        "Cart Value (INR)",
        "Perfumes in Bag",
        "WhatsApp Direct Link",
      ];
      const rows = displayedAbandonedCarts.map((c) => [
        c.order_number,
        formatDateForExcel(c.created_at),
        c.customer_name,
        formatPhoneForExcel(c.phone),
        c.email,
        (c.total_paise / 100).toFixed(2),
        c.items.map((it) => `${it.product_name} (${it.size}) × ${it.quantity}`).join(" | "),
        c.whatsapp_url || "",
      ]);
      downloadCsvFile(`Flovexa_InCart_Leads_${new Date().toISOString().split("T")[0]}.csv`, headers, rows);
    } else {
      const headers = [
        "Customer Name",
        "Phone Number",
        "Email",
        "VIP Tier",
        "Confirmed Orders",
        "Bottles Bought",
        "Lifetime Spend (INR)",
        "Average Order Value (INR)",
        "Last Order Date (IST)",
        "City",
        "State",
        "Pincode",
        "Perfumes Bought",
      ];
      const rows = displayedCustomers.map((c: AdminCustomer) => {
        const addr = c.addresses[0];
        const totalBottles = c.products_bought.reduce((s: number, p) => s + p.total_quantity, 0);
        const topScents = c.products_bought.map((p) => `${p.product_name} (${p.size}) × ${p.total_quantity}`).join(" | ");
        return [
          c.full_name || "Valued Customer",
          formatPhoneForExcel(c.phone),
          c.email,
          c.tier === "vip" ? "VIP" : c.tier === "repeat" ? "Repeat" : c.tier === "active" ? "1-Time" : "Lead",
          c.order_count,
          totalBottles,
          ((c.spent_paise || 0) / 100).toFixed(2),
          ((c.aov_paise || 0) / 100).toFixed(2),
          formatDateForExcel(c.last_order_at),
          addr?.city || "",
          addr?.state || "",
          addr?.pincode ? `\t${addr.pincode}` : "",
          topScents,
        ];
      });
      downloadCsvFile(`Flovexa_Customers_${new Date().toISOString().split("T")[0]}.csv`, headers, rows);
    }
  }

  async function saveNote(customer: AdminCustomer) {
    setBusyId(customer.id);
    setMessage("");
    try {
      const noteToSave = notes[customer.id] ?? customer.admin_note;
      const response = await fetch(`/api/admin/customers/${customer.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: noteToSave }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not save customer note.");
      setCustomers((current) =>
        current.map((item) => (item.id === customer.id ? { ...item, admin_note: noteToSave } : item))
      );
      setMessage(`Internal note saved for ${customer.full_name || customer.email}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save customer note.");
    } finally {
      setBusyId("");
    }
  }

  return (
    <div className="admin-panel admin-customers-panel">
      {/* Top Header */}
      <div className="admin-panel-tools">
        <div>
          <h2>Customer CRM &amp; Buyer Purchase Intelligence</h2>
          <span style={{ fontSize: 11, color: "#82796d" }}>
            Track registered member accounts, buyer purchase frequency, favorite perfumes, and lifetime value.
          </span>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span className="seller-access-state active" style={{ borderRadius: 6, fontWeight: 600 }}>
            {buyersWithOrders} Active Buyers
          </span>
          {leadCustomers.length > 0 && (
            <span
              className="seller-access-state suspended"
              style={{ borderRadius: 6, fontWeight: 600, background: "#e0e7ff", color: "#3730a3" }}
              title="Registered in store but haven't placed an order yet"
            >
              {leadCustomers.length} New Members to Convert
            </span>
          )}
        </div>
      </div>

      {message && (
        <div className="admin-message" role="status" style={{ margin: "14px 20px 0" }}>
          <Check size={15} />
          {message}
        </div>
      )}

      {/* 4 Customer Intelligence KPI Cards */}
      <div className="admin-customer-kpis">
        <div className="customer-kpi-card">
          <span>
            <Users size={14} /> TOTAL ACCOUNTS &amp; BUYERS
          </span>
          <b>{customers.length}</b>
          <small>
            {buyersWithOrders} buyers with orders · {leadCustomers.length} registered leads
          </small>
        </div>

        <div className="customer-kpi-card">
          <span>
            <Crown size={14} style={{ color: "#d97706" }} /> LOYAL VIP &amp; REPEAT BUYERS
          </span>
          <b>{vipCustomers.length + repeatCustomers.length}</b>
          <small>
            {vipCustomers.length} VIP connoisseurs · {repeatCustomers.length} repeat purchasers
          </small>
        </div>

        <div className="customer-kpi-card">
          <span>
            <TrendingUp size={14} /> LIFETIME CUSTOMER REVENUE
          </span>
          <b>{money(totalLtvPaise)}</b>
          <small>
            {totalOrdersPlaced} orders fulfilled · AOV {money(totalOrdersPlaced ? totalLtvPaise / totalOrdersPlaced : 0)}
          </small>
        </div>

        <div
          className="customer-kpi-card"
          onClick={() => setFilterTab("abandoned")}
          style={{ cursor: "pointer", borderLeft: filterTab === "abandoned" ? "3px solid #d97706" : "3px solid #f59e0b" }}
          title="Click to view all shoppers with perfumes currently left in bag"
        >
          <span>
            <ShoppingBag size={14} style={{ color: "#d97706" }} /> 🛒 IN-CART (ADD TO BAG)
          </span>
          <b style={{ color: "#b45309" }}>{abandonedCarts.length}</b>
          <small>
            {abandonedCarts.length === 0
              ? "All bags completed"
              : `${money(abandonedCarts.reduce((s, c) => s + c.total_paise, 0))} pending checkout · Click to view`}
          </small>
        </div>
      </div>

      {/* Guidance Note for Business Growth */}
      <div className="customer-growth-guidance">
        <Sparkles size={18} style={{ color: "#aa8050", flexShrink: 0 }} />
        <div>
          <strong>D2C Growth &amp; Repeat Purchase Engine:</strong>
          <span>
            {" "}
            Click the green <strong>WhatsApp</strong> button on any customer or in-cart shopper to connect instantly with a personalized
            greeting. Click <strong>View Full Account</strong> on any buyer to see every perfume bought, total bottles, and exact order dates.
          </span>
        </div>
      </div>

      {/* Filter Tabs, Search & Sort Toolbar */}
      <div className="customer-filter-toolbar">
        <div className="customer-filter-tabs">
          <button
            type="button"
            className={filterTab === "all" ? "active" : ""}
            onClick={() => setFilterTab("all")}
          >
            All Accounts ({customers.length})
          </button>
          <button
            type="button"
            className={filterTab === "vip" ? "active" : ""}
            onClick={() => setFilterTab("vip")}
          >
            <Crown size={12} style={{ color: "#d97706" }} /> VIP Connoisseurs ({vipCustomers.length})
          </button>
          <button
            type="button"
            className={filterTab === "repeat" ? "active" : ""}
            onClick={() => setFilterTab("repeat")}
          >
            <Repeat size={12} /> Repeat Buyers ({repeatCustomers.length})
          </button>
          <button
            type="button"
            className={filterTab === "active" ? "active" : ""}
            onClick={() => setFilterTab("active")}
          >
            <ShoppingBag size={12} /> 1-Time Buyers ({activeCustomers.length})
          </button>
          <button
            type="button"
            className={filterTab === "leads" ? "active" : ""}
            onClick={() => setFilterTab("leads")}
          >
            <UserPlus size={12} /> New Leads ({leadCustomers.length})
          </button>
          <button
            type="button"
            className={filterTab === "abandoned" ? "active" : ""}
            onClick={() => setFilterTab("abandoned")}
            style={{
              background: filterTab === "abandoned" ? "#fffbeb" : undefined,
              borderColor: filterTab === "abandoned" ? "#d97706" : undefined,
              color: filterTab === "abandoned" ? "#b45309" : undefined,
              fontWeight: filterTab === "abandoned" ? 700 : undefined,
            }}
          >
            🛒 In-Cart / Add to Bag ({abandonedCarts.length})
          </button>
        </div>

        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          {/* Search */}
          <div className="admin-filter" style={{ minWidth: 240 }}>
            <Search size={14} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, city, scent…"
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

          {/* Sort */}
          <div className="admin-filter">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              style={{ fontSize: 10 }}
            >
              <option value="spend">Sort: Highest Lifetime Spend</option>
              <option value="orders">Sort: Most Orders</option>
              <option value="recent">Sort: Recently Active</option>
              <option value="oldest">Sort: Oldest Registered</option>
            </select>
          </div>

          <button
            type="button"
            onClick={handleExportData}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "7px 12px",
              background: "#f0fdf4",
              color: "#166534",
              border: "1px solid #bbf7d0",
              borderRadius: 6,
              fontSize: 11,
              fontWeight: 700,
              cursor: "pointer",
            }}
            title="Download list into Excel / CSV"
          >
            <FileSpreadsheet size={13} />
            <span>Export {filterTab === "abandoned" ? "In-Cart Leads" : "Customers"}</span>
          </button>
        </div>
      </div>

      {/* Customer Directory List or In-Cart Abandoned Bags */}
      {filterTab === "abandoned" ? (
        <div className="customer-directory-list">
          <div style={{
            background: "#fffbeb",
            border: "1px solid #fde68a",
            borderRadius: 8,
            padding: "14px 18px",
            marginBottom: 16,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
          }}>
            <div>
              <b style={{ color: "#92400e", fontSize: 13, display: "flex", alignItems: "center", gap: 6 }}>
                <ShoppingBag size={15} style={{ color: "#d97706" }} /> Add-to-Bag &amp; Incomplete Checkout Tracking ({abandonedCarts.length} Shoppers)
              </b>
              <span style={{ fontSize: 11.5, color: "#78350f" }}>
                Customers who added luxury perfumes to their bag &amp; started checkout, but did not complete payment.
                Click the green WhatsApp button to send a friendly reminder with free delivery!
              </span>
            </div>
            <div style={{ background: "#fef3c7", padding: "6px 12px", borderRadius: 6, fontWeight: 700, color: "#92400e", fontSize: 13 }}>
              Total Value in Bags: {money(abandonedCarts.reduce((s, c) => s + c.total_paise, 0))}
            </div>
          </div>

          {displayedAbandonedCarts.length === 0 ? (
            <div className="admin-empty" style={{ padding: "40px 20px" }}>
              <ShoppingBag size={28} />
              <b>No incomplete carts found</b>
              <span>All customers who added perfumes to their cart either completed checkout or haven&apos;t left items behind.</span>
            </div>
          ) : (
            <div style={{ display: "grid", gap: 12 }}>
              {displayedAbandonedCarts.map((cart) => (
                <div
                  key={cart.id}
                  style={{
                    background: "#fff",
                    border: "1px solid #e7dfd4",
                    borderRadius: 10,
                    padding: "16px 20px",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 16,
                    flexWrap: "wrap",
                  }}
                >
                  <div style={{ minWidth: 220 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                      <b style={{ fontSize: 15, color: "#1f1a14" }}>{cart.customer_name}</b>
                      <span style={{ fontSize: 10, background: "#fef3c7", color: "#92400e", padding: "2px 8px", borderRadius: 4, fontWeight: 700 }}>
                        🛒 IN BAG (UNPAID)
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: "#6b7280", display: "flex", gap: 12, flexWrap: "wrap" }}>
                      <span>✉ {cart.email}</span>
                      {cart.phone && <span>📞 {cart.phone}</span>}
                      <span>🕒 {new Date(cart.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>
                    </div>
                  </div>

                  <div style={{ minWidth: 180 }}>
                    <div style={{ fontSize: 11, color: "#82796d", fontWeight: 600, textTransform: "uppercase", letterSpacing: ".05em" }}>
                      Perfumes Left in Bag
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: "#252119" }}>
                      {cart.items.map((i, idx) => (
                        <span key={idx}>
                          {i.product_name} ({i.size}) × {i.quantity}
                          {idx < cart.items.length - 1 ? ", " : ""}
                        </span>
                      ))}
                    </div>
                    <b style={{ color: "#9e7740", fontSize: 14 }}>{money(cart.total_paise)}</b>
                  </div>

                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    {cart.whatsapp_url && (
                      <a
                        href={cart.whatsapp_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-customer-whatsapp"
                        style={{ padding: "8px 14px", fontSize: 12, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 6, background: "#25D366", color: "#fff", borderRadius: 6, fontWeight: 600 }}
                        title="Send friendly WhatsApp cart recovery reminder"
                      >
                        <MessageCircle size={14} /> WhatsApp Reminder
                      </a>
                    )}
                    {cart.phone && (
                      <a
                        href={`tel:${cart.phone}`}
                        style={{ padding: "8px 12px", fontSize: 12, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 6, background: "#f3f4f6", color: "#1f2937", borderRadius: 6, fontWeight: 500 }}
                      >
                        Call
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
      <div className="customer-directory-list">
        {displayedCustomers.length === 0 ? (
          <div className="admin-empty" style={{ padding: "40px 20px" }}>
            <Users size={28} />
            <b>No customers found</b>
            <span>Try searching with a different name, email, city or perfume name.</span>
          </div>
        ) : (
          displayedCustomers.map((customer) => {
            const isExpanded = expandedCustomerId === customer.id;
            const cleanPhone = customer.phone.replace(/[^0-9]/g, "").replace(/^0/, "");
            const fullPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
            const whatsappLink =
              customer.whatsapp_url ||
              (cleanPhone
                ? `https://wa.me/${fullPhone}?text=Hello%20${encodeURIComponent(
                    customer.full_name || "Customer"
                  )},%20greetings%20from%20Flovexa%20Perfumes!`
                : undefined);

            const totalPerfumesPurchased = customer.products_bought.reduce(
              (sum, item) => sum + item.total_quantity,
              0
            );

            return (
              <article key={customer.id} className={`customer-card-luxury tier-${customer.tier}`}>
                {/* Header Row */}
                <div className="ccl-header">
                  <div className="ccl-identity">
                    <div className="ccl-avatar">
                      {customer.full_name ? customer.full_name.slice(0, 1).toUpperCase() : "C"}
                    </div>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                        <h3 className="ccl-name">{customer.full_name || "Flovexa Customer"}</h3>

                        {/* Customer Tier Pill */}
                        {customer.tier === "vip" ? (
                          <span className="ccl-tier-badge tier-badge-vip">
                            <Crown size={11} /> VIP Connoisseur
                          </span>
                        ) : customer.tier === "repeat" ? (
                          <span className="ccl-tier-badge tier-badge-repeat">
                            <Repeat size={11} /> Repeat Buyer ({customer.order_count} Orders)
                          </span>
                        ) : customer.tier === "active" ? (
                          <span className="ccl-tier-badge tier-badge-active">
                            <ShoppingBag size={11} /> 1-Time Buyer
                          </span>
                        ) : customer.tier === "guest" ? (
                          <span className="ccl-tier-badge tier-badge-guest">Guest Buyer</span>
                        ) : (
                          <span className="ccl-tier-badge tier-badge-lead">
                            <UserPlus size={11} /> Registered Lead (No Order Yet)
                          </span>
                        )}

                        {customer.gender && customer.gender !== "prefer_not_to_say" && (
                          <span className="ccl-gender-badge">{customer.gender}</span>
                        )}
                      </div>

                      <div className="ccl-contact-row">
                        <span className="ccl-email">{customer.email}</span>
                        {customer.phone && (
                          <>
                            <span>·</span>
                            <span className="ccl-phone">{customer.phone}</span>
                          </>
                        )}
                        <span>·</span>
                        <span className="ccl-date">
                          Joined {new Date(customer.created_at).toLocaleDateString("en-IN", { dateStyle: "medium" })}
                        </span>
                        {customer.last_sign_in_at && (
                          <>
                            <span>·</span>
                            <span className="ccl-date">
                              Active {new Date(customer.last_sign_in_at).toLocaleDateString("en-IN", { dateStyle: "medium" })}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Actions Right */}
                  <div className="ccl-actions">
                    {whatsappLink && (
                      <a
                        href={whatsappLink}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-customer-whatsapp"
                        title="Chat on WhatsApp with this customer"
                      >
                        <MessageCircle size={13} /> WhatsApp
                      </a>
                    )}

                    <a
                      href={`mailto:${customer.email}`}
                      className="btn-customer-email"
                      title="Send email to customer"
                    >
                      <Mail size={13} /> Email
                    </a>

                    <button
                      type="button"
                      className="btn-customer-inspect"
                      onClick={() => openAccountInspector(customer.id)}
                    >
                      <Eye size={13} /> View Full Account
                    </button>

                    {customer.order_count > 0 && (
                      <button
                        type="button"
                        className="btn-customer-history"
                        onClick={() => setExpandedCustomerId(isExpanded ? null : customer.id)}
                      >
                        {isExpanded ? (
                          <>
                            <ChevronUp size={13} /> Hide Quick View
                          </>
                        ) : (
                          <>
                            <ChevronDown size={13} /> {customer.products_bought.length} Scents
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {/* Metrics 4-Box Strip */}
                <div className="ccl-metrics-grid">
                  <div className="ccl-metric-box">
                    <span className="ccl-metric-label">Confirmed Orders</span>
                    <strong className="ccl-metric-val">{customer.order_count}</strong>
                    <span className="ccl-metric-sub">
                      {customer.order_count === 0 ? "No purchases yet" : `${totalPerfumesPurchased} bottle${totalPerfumesPurchased > 1 ? "s" : ""} bought`}
                    </span>
                    {customer.in_cart_count !== undefined && customer.in_cart_count > 0 && (
                      <span
                        onClick={() => setFilterTab("abandoned")}
                        style={{
                          display: "inline-block",
                          marginTop: 4,
                          fontSize: 10,
                          background: "#fef3c7",
                          color: "#92400e",
                          padding: "1px 6px",
                          borderRadius: 4,
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                        title="Click to view incomplete cart"
                      >
                        🛒 {customer.in_cart_count} in bag (unpaid)
                      </span>
                    )}
                  </div>

                  <div className="ccl-metric-box">
                    <span className="ccl-metric-label">Lifetime Spend (LTV)</span>
                    <strong className="ccl-metric-val" style={{ color: "#9e7740" }}>
                      {money(customer.spent_paise)}
                    </strong>
                    <span className="ccl-metric-sub">Captured revenue</span>
                  </div>

                  <div className="ccl-metric-box">
                    <span className="ccl-metric-label">Avg Order Value (AOV)</span>
                    <strong className="ccl-metric-val">
                      {money(customer.aov_paise ?? (customer.order_count ? customer.spent_paise / customer.order_count : 0))}
                    </strong>
                    <span className="ccl-metric-sub">Per checkout</span>
                  </div>

                  <div className="ccl-metric-box">
                    <span className="ccl-metric-label">Recency</span>
                    <strong className="ccl-metric-val" style={{ fontSize: 13, marginTop: 3 }}>
                      {customer.last_order_at
                        ? new Date(customer.last_order_at).toLocaleDateString("en-IN", { dateStyle: "medium" })
                        : "Never ordered"}
                    </strong>
                    <span className="ccl-metric-sub">
                      {customer.days_since_last_order !== null && customer.days_since_last_order !== undefined
                        ? customer.days_since_last_order === 0
                          ? "Ordered today!"
                          : `${customer.days_since_last_order} days ago`
                        : "New registered member"}
                    </span>
                  </div>
                </div>

                {/* Quick Perfumes Summary Strip (Always Visible on Card) */}
                {(customer.products_bought.length > 0 || (customer.cancelled_orders?.length ?? 0) > 0) && (
                  <div className="ccl-scents-preview">
                    {customer.products_bought.length > 0 && (
                      <div className="ccl-scents-chips">
                        <span className="ccl-scents-label">Perfumes Bought:</span>
                        {customer.products_bought.slice(0, 4).map((p, idx) => (
                          <span key={`${customer.id}-chip-${idx}`} className="ccl-scent-chip">
                            <Package size={11} />
                            <b>{p.product_name}</b> ({p.size}) × {p.total_quantity}
                            <small>
                              · {new Date(p.last_purchased_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                            </small>
                          </span>
                        ))}
                        {customer.products_bought.length > 4 && (
                          <button
                            type="button"
                            className="ccl-scent-more-btn"
                            onClick={() => openAccountInspector(customer.id)}
                          >
                            +{customer.products_bought.length - 4} more
                          </button>
                        )}
                      </div>
                    )}
                    {(customer.cancelled_orders?.length ?? 0) > 0 && (
                      <span className="ccl-cancelled-chip">
                        {customer.cancelled_orders?.length} Cancelled Order{(customer.cancelled_orders?.length ?? 0) > 1 ? "s" : ""}
                      </span>
                    )}
                  </div>
                )}

                {/* Collapsible Purchase History & Products Breakdown Drawer */}
                {isExpanded && (
                  <div className="ccl-drawer">
                    {/* 1. WHICH PRODUCTS & HOW MANY TIMES PURCHASED */}
                    <div className="ccl-drawer-section">
                      <div className="ccl-section-head">
                        <Flame size={15} style={{ color: "#d97706" }} />
                        <h4>
                          Perfumes Purchased by {customer.full_name || "this buyer"} (
                          {customer.products_bought.length} Fragrances · {totalPerfumesPurchased} Total Bottles)
                        </h4>
                      </div>

                      {customer.products_bought.length === 0 ? (
                        <p style={{ color: "#82796d", fontSize: 12, margin: "6px 0" }}>
                          No individual product records found.
                        </p>
                      ) : (
                        <div className="ccl-products-table">
                          <div className="ccl-table-header">
                            <span>Perfume Name &amp; Size</span>
                            <span style={{ textAlign: "center" }}>Times Purchased (Bottles)</span>
                            <span style={{ textAlign: "right" }}>Total Spend</span>
                            <span style={{ textAlign: "right" }}>Last Purchased</span>
                          </div>

                          {customer.products_bought.map((item, idx) => (
                            <div key={`${customer.id}-prod-${idx}`} className="ccl-product-row">
                              <div className="ccl-prod-name">
                                <b>{item.product_name}</b>
                                <small>{item.size}</small>
                              </div>

                              <div className="ccl-prod-qty">
                                <span className={item.total_quantity > 1 ? "qty-repeat-pill" : "qty-single-pill"}>
                                  {item.total_quantity > 1 ? (
                                    <>
                                      <Repeat size={10} /> Bought {item.total_quantity} Times
                                    </>
                                  ) : (
                                    `Bought 1 Time`
                                  )}
                                </span>
                              </div>

                              <div className="ccl-prod-spent">
                                <strong>{money(item.total_spent_paise)}</strong>
                              </div>

                              <div className="ccl-prod-date">
                                <span>
                                  {new Date(item.last_purchased_at).toLocaleDateString("en-IN", {
                                    dateStyle: "medium",
                                  })}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* 2. RECENT ORDERS LIST */}
                    {customer.recent_orders && customer.recent_orders.length > 0 && (
                      <div className="ccl-drawer-section" style={{ marginTop: 16 }}>
                        <div className="ccl-section-head">
                          <ShoppingBag size={15} style={{ color: "#aa8050" }} />
                          <h4>Order History ({customer.recent_orders.length} Orders)</h4>
                        </div>

                        <div className="ccl-orders-subtable">
                          {customer.recent_orders.map((ord) => (
                            <div key={ord.id} className="ccl-order-subrow">
                              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                <span className="ccl-ord-num">{ord.order_number}</span>
                                <span className={`order-status status-${ord.status}`}>{ord.status}</span>
                              </div>
                              <div className="ccl-ord-items">
                                {ord.items.map((i, iIdx) => (
                                  <span key={iIdx}>
                                    {i.product_name} ({i.size}) × {i.quantity}
                                  </span>
                                ))}
                              </div>
                              <strong className="ccl-ord-total">{money(ord.total_paise)}</strong>
                              <span className="ccl-ord-date">
                                {new Date(ord.created_at).toLocaleDateString("en-IN", { dateStyle: "medium" })}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* 3. SHIPPING ADDRESSES USED */}
                    {customer.addresses && customer.addresses.length > 0 && (
                      <div className="ccl-drawer-section" style={{ marginTop: 16 }}>
                        <div className="ccl-section-head">
                          <MapPin size={15} style={{ color: "#aa8050" }} />
                          <h4>Delivery Locations Used ({customer.addresses.length})</h4>
                        </div>

                        <div className="ccl-addresses-grid">
                          {customer.addresses.map((addr, aIdx) => (
                            <div key={aIdx} className="ccl-address-card">
                              <span>
                                {addr.line1}
                                {addr.line2 ? `, ${addr.line2}` : ""},{" "}
                                <b>
                                  {addr.city}, {addr.state} — {addr.pincode}
                                </b>
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Internal Admin Note */}
                <div className="ccl-note-box">
                  <label className="customer-note-field">
                    <span>
                      Private internal store note for <b>{customer.full_name || customer.email}</b>
                    </span>
                    <textarea
                      rows={2}
                      maxLength={1000}
                      value={notes[customer.id] ?? customer.admin_note}
                      onChange={(event) =>
                        setNotes((all) => ({ ...all, [customer.id]: event.target.value }))
                      }
                      placeholder="e.g. Loves woody oud fragrances; VIP client; prefers morning deliveries..."
                    />
                  </label>
                  <button
                    className="customer-note-save"
                    disabled={busyId === customer.id}
                    onClick={() => void saveNote(customer)}
                  >
                    <Save size={13} />
                    {busyId === customer.id ? "Saving…" : "Save Note"}
                  </button>
                </div>
              </article>
            );
          })
        )}
      </div>
      )}

      {/* FULL CUSTOMER ACCOUNT INSPECTOR MODAL */}
      {inspectedCustomer && (() => {
        const cleanPhone = inspectedCustomer.phone.replace(/[^0-9]/g, "").replace(/^0/, "");
        const fullPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
        const waHref =
          inspectedCustomer.whatsapp_url ||
          (cleanPhone
            ? `https://wa.me/${fullPhone}?text=Hello%20${encodeURIComponent(
                inspectedCustomer.full_name || "Customer"
              )},%20greetings%20from%20Flovexa%20Perfumes!`
            : undefined);
        const totalBottles = inspectedCustomer.products_bought.reduce((s, p) => s + p.total_quantity, 0);
        const cancelledList = inspectedCustomer.cancelled_orders ?? [];

        return (
          <div
            className="ccl-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Customer Full Account Details"
            onClick={() => setInspectedCustomerId(null)}
          >
            <div className="ccl-modal" onClick={(e) => e.stopPropagation()}>
              <div className="ccl-modal-head">
                <div className="ccl-modal-identity">
                  <div className="ccl-avatar" style={{ width: 46, height: 46, fontSize: 18 }}>
                    {inspectedCustomer.full_name ? inspectedCustomer.full_name.slice(0, 1).toUpperCase() : "C"}
                  </div>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <h3>{inspectedCustomer.full_name || "Flovexa Customer"}</h3>
                      <span className="ccl-modal-tier">{inspectedCustomer.tier.toUpperCase()}</span>
                    </div>
                    <p>
                      {inspectedCustomer.email}
                      {inspectedCustomer.phone ? ` · ${inspectedCustomer.phone}` : ""}
                    </p>
                    <small>
                      <Calendar size={11} style={{ display: "inline", verticalAlign: "middle" }} /> Joined{" "}
                      {new Date(inspectedCustomer.created_at).toLocaleDateString("en-IN", { dateStyle: "medium" })}
                      {inspectedCustomer.last_sign_in_at
                        ? ` · Last Login ${new Date(inspectedCustomer.last_sign_in_at).toLocaleDateString("en-IN", { dateStyle: "medium" })}`
                        : ""}
                    </small>
                  </div>
                </div>

                <button
                  type="button"
                  className="ccl-modal-close"
                  onClick={() => setInspectedCustomerId(null)}
                  aria-label="Close customer profile"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="ccl-modal-actions-bar">
                {waHref && (
                  <a href={waHref} target="_blank" rel="noreferrer" className="btn-customer-whatsapp">
                    <MessageCircle size={14} /> WhatsApp Customer
                  </a>
                )}
                {inspectedCustomer.phone && (
                  <a href={`tel:${inspectedCustomer.phone}`} className="btn-customer-email">
                    <Phone size={14} /> Call {inspectedCustomer.phone}
                  </a>
                )}
                <a href={`mailto:${inspectedCustomer.email}`} className="btn-customer-email">
                  <Mail size={14} /> Send Email
                </a>
              </div>

              <div className="ccl-modal-body">
                {/* Summary KPI Row */}
                <div className="ccl-modal-kpis">
                  <div>
                    <span>Confirmed Orders</span>
                    <b>{inspectedCustomer.order_count}</b>
                  </div>
                  <div>
                    <span>Total Bottles Bought</span>
                    <b>{totalBottles}</b>
                  </div>
                  <div>
                    <span>Total Lifetime Spend</span>
                    <b style={{ color: "#9e7740" }}>{money(inspectedCustomer.spent_paise)}</b>
                  </div>
                  <div>
                    <span>Avg Order Value</span>
                    <b>
                      {money(
                        inspectedCustomer.aov_paise ??
                          (inspectedCustomer.order_count ? inspectedCustomer.spent_paise / inspectedCustomer.order_count : 0)
                      )}
                    </b>
                  </div>
                </div>

                {/* Inspector Sub-Tabs */}
                <div className="ccl-modal-tabs">
                  <button
                    type="button"
                    className={inspectorTab === "perfumes" ? "is-active" : ""}
                    onClick={() => setInspectorTab("perfumes")}
                  >
                    <Flame size={14} /> Perfumes Bought ({inspectedCustomer.products_bought.length})
                  </button>
                  <button
                    type="button"
                    className={inspectorTab === "orders" ? "is-active" : ""}
                    onClick={() => setInspectorTab("orders")}
                  >
                    <ShoppingBag size={14} /> All Orders Timeline ({inspectedCustomer.recent_orders.length})
                  </button>
                  {cancelledList.length > 0 && (
                    <button
                      type="button"
                      className={inspectorTab === "cancelled" ? "is-active" : ""}
                      onClick={() => setInspectorTab("cancelled")}
                    >
                      Cancelled Orders ({cancelledList.length})
                    </button>
                  )}
                </div>

                {inspectorTab === "perfumes" && (
                  <div className="ccl-modal-section">
                    {inspectedCustomer.products_bought.length === 0 ? (
                      <div className="ccl-modal-empty">
                        Is customer ne abhi tak koi perfume order nahi kiya hai.
                      </div>
                    ) : (
                      <div className="ccl-modal-perfume-list">
                        {inspectedCustomer.products_bought.map((p, idx) => (
                          <div key={`modal-perf-${idx}`} className="ccl-modal-perfume-card">
                            <div>
                              <b>{p.product_name}</b>
                              <span>{p.size}</span>
                            </div>
                            <div className="ccl-modal-perfume-stats">
                              <span className={p.total_quantity > 1 ? "qty-repeat-pill" : "qty-single-pill"}>
                                {p.total_quantity} Bottle{p.total_quantity > 1 ? "s" : ""} ({p.order_count ?? 1} Order
                                {(p.order_count ?? 1) > 1 ? "s" : ""})
                              </span>
                              <strong>{money(p.total_spent_paise)}</strong>
                            </div>
                            <div className="ccl-modal-perfume-dates">
                              {p.first_purchased_at && p.first_purchased_at !== p.last_purchased_at && (
                                <span>
                                  First bought:{" "}
                                  {new Date(p.first_purchased_at).toLocaleDateString("en-IN", { dateStyle: "medium" })}
                                </span>
                              )}
                              <span>
                                <Clock size={11} style={{ display: "inline", verticalAlign: "middle" }} /> Last bought:{" "}
                                {new Date(p.last_purchased_at).toLocaleString("en-IN", {
                                  dateStyle: "medium",
                                  timeStyle: "short",
                                })}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {inspectorTab === "orders" && (
                  <div className="ccl-modal-section">
                    {inspectedCustomer.recent_orders.length === 0 ? (
                      <div className="ccl-modal-empty">No confirmed orders found for this account.</div>
                    ) : (
                      <div className="ccl-modal-timeline">
                        {inspectedCustomer.recent_orders.map((ord) => (
                          <div key={`modal-ord-${ord.id}`} className="ccl-modal-order-card">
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
                                <span className={`order-status status-${ord.status}`}>{ord.status.replaceAll("_", " ")}</span>
                                <strong>{money(ord.total_paise)}</strong>
                              </div>
                            </div>

                            <div className="ccl-modal-order-items">
                              {ord.items.map((item, iIdx) => (
                                <div key={iIdx} className="ccl-modal-order-line">
                                  <span>
                                    <b>{item.product_name}</b> · {item.size} × {item.quantity}
                                  </span>
                                  {item.line_total_paise ? <span>{money(item.line_total_paise)}</span> : null}
                                </div>
                              ))}
                            </div>

                            <div className="ccl-modal-order-meta">
                              {ord.coupon_code && (
                                <span className="ccl-modal-coupon-tag">
                                  Coupon: {ord.coupon_code}
                                  {ord.discount_paise ? ` (−${money(ord.discount_paise)})` : ""}
                                </span>
                              )}
                              {ord.tracking_number && (
                                <span>
                                  <Truck size={11} style={{ display: "inline", verticalAlign: "middle" }} />{" "}
                                  {ord.tracking_carrier || "Courier"}: {ord.tracking_number}
                                </span>
                              )}
                              {ord.address_snippet && (
                                <span>
                                  <MapPin size={11} style={{ display: "inline", verticalAlign: "middle" }} />{" "}
                                  {ord.address_snippet}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {inspectorTab === "cancelled" && (
                  <div className="ccl-modal-section">
                    <div className="ccl-modal-timeline">
                      {cancelledList.map((ord) => (
                        <div key={`modal-can-${ord.id}`} className="ccl-modal-order-card is-cancelled">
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
                          <div className="ccl-modal-order-items">
                            {ord.items.map((item, iIdx) => (
                              <div key={iIdx} className="ccl-modal-order-line">
                                <span>
                                  <b>{item.product_name}</b> · {item.size} × {item.quantity}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Saved / Used Delivery Addresses */}
                {inspectedCustomer.addresses.length > 0 && (
                  <div className="ccl-modal-section" style={{ marginTop: 16 }}>
                    <div className="ccl-section-head">
                      <MapPin size={14} style={{ color: "#aa8050" }} />
                      <h4>Delivery Addresses ({inspectedCustomer.addresses.length})</h4>
                    </div>
                    <div className="ccl-addresses-grid">
                      {inspectedCustomer.addresses.map((addr, aIdx) => (
                        <div key={aIdx} className="ccl-address-card">
                          <span>
                            {addr.line1}
                            {addr.line2 ? `, ${addr.line2}` : ""},{" "}
                            <b>
                              {addr.city}, {addr.state} — {addr.pincode}
                            </b>
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Private Note inside Inspector */}
                <div className="ccl-note-box" style={{ marginTop: 16, borderRadius: 10 }}>
                  <label className="customer-note-field">
                    <span>
                      Private Admin Note for <b>{inspectedCustomer.full_name || inspectedCustomer.email}</b>
                    </span>
                    <textarea
                      rows={2}
                      maxLength={1000}
                      value={notes[inspectedCustomer.id] ?? inspectedCustomer.admin_note}
                      onChange={(event) =>
                        setNotes((all) => ({ ...all, [inspectedCustomer.id]: event.target.value }))
                      }
                      placeholder="Write preferences, VIP notes, delivery requests..."
                    />
                  </label>
                  <button
                    type="button"
                    className="customer-note-save"
                    disabled={busyId === inspectedCustomer.id}
                    onClick={() => void saveNote(inspectedCustomer)}
                  >
                    <Save size={13} />
                    {busyId === inspectedCustomer.id ? "Saving…" : "Save Note"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
