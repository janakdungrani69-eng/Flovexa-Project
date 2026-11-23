"use client";

import { useState } from "react";
import {
  FileSpreadsheet,
  Download,
  Calendar,
  X,
  ShoppingBag,
  Users,
  ShoppingCart,
  Package,
  CheckCircle2,
  Filter,
} from "lucide-react";

interface ExcelExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultType?: "orders" | "customers" | "abandoned_carts" | "products";
}

export default function ExcelExportModal({
  isOpen,
  onClose,
  defaultType = "orders",
}: ExcelExportModalProps) {
  const [exportType, setExportType] = useState<"orders" | "customers" | "abandoned_carts" | "products">(defaultType);
  const [datePreset, setDatePreset] = useState<"all" | "today" | "yesterday" | "7days" | "30days" | "this_month" | "custom">("all");
  const [orderStatus, setOrderStatus] = useState<string>("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [downloading, setDownloading] = useState(false);

  if (!isOpen) return null;

  function calculateDates() {
    const today = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const formatYMD = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

    if (datePreset === "all") return { from: "", to: "" };
    if (datePreset === "today") {
      const d = formatYMD(today);
      return { from: d, to: d };
    }
    if (datePreset === "yesterday") {
      const y = new Date(today);
      y.setDate(today.getDate() - 1);
      const d = formatYMD(y);
      return { from: d, to: d };
    }
    if (datePreset === "7days") {
      const past = new Date(today);
      past.setDate(today.getDate() - 7);
      return { from: formatYMD(past), to: formatYMD(today) };
    }
    if (datePreset === "30days") {
      const past = new Date(today);
      past.setDate(today.getDate() - 30);
      return { from: formatYMD(past), to: formatYMD(today) };
    }
    if (datePreset === "this_month") {
      const start = new Date(today.getFullYear(), today.getMonth(), 1);
      return { from: formatYMD(start), to: formatYMD(today) };
    }
    if (datePreset === "custom") {
      return { from: fromDate, to: toDate };
    }
    return { from: "", to: "" };
  }

  async function handleDownload() {
    setDownloading(true);
    try {
      const { from, to } = calculateDates();
      const params = new URLSearchParams();
      params.set("type", exportType);
      if (exportType === "orders" && orderStatus !== "all") {
        params.set("status", orderStatus);
      }
      if (from) params.set("from", from);
      if (to) params.set("to", to);

      // Trigger download via direct browser navigation or fetch blob
      const exportUrl = `/api/admin/export?${params.toString()}`;
      const res = await fetch(exportUrl);
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || "Export failed.");
      }

      const blob = await res.blob();
      const disposition = res.headers.get("content-disposition");
      let filename = `Flovexa_${exportType}_${new Date().toISOString().split("T")[0]}.csv`;
      if (disposition && disposition.includes("filename=")) {
        const matches = /filename="?([^"]+)"?/.exec(disposition);
        if (matches && matches[1]) filename = matches[1];
      }

      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);

      setTimeout(() => {
        onClose();
      }, 800);
    } catch (err: any) {
      alert(`Export error: ${err.message || "Could not generate file."}`);
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: "rgba(22, 18, 14, 0.75)",
        backdropFilter: "blur(6px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          background: "#fff",
          borderRadius: "16px",
          width: "100%",
          maxWidth: "640px",
          maxHeight: "92vh",
          overflowY: "auto",
          boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
          border: "1px solid #e7ded4",
          color: "#292524",
          fontFamily: "var(--font-sans, system-ui, sans-serif)",
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: "20px 24px",
            borderBottom: "1px solid #f0ebe4",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            background: "#faf7f2",
            borderTopLeftRadius: "16px",
            borderTopRightRadius: "16px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: "#166534",
                color: "#fff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <FileSpreadsheet size={22} />
            </div>
            <div>
              <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0, color: "#1c1917" }}>
                Export Store Data to Excel (CSV)
              </h2>
              <p style={{ fontSize: 12, margin: 0, color: "#78716c" }}>
                Download customer orders, leads, and perfume records with complete columns
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              padding: 6,
              borderRadius: 8,
              color: "#78716c",
            }}
          >
            <X size={20} />
          </button>
        </div>

        <div style={{ padding: "24px" }}>
          {/* STEP 1: Select Data Category */}
          <div style={{ marginBottom: 20 }}>
            <label style={{ fontSize: 13, fontWeight: 700, color: "#44403c", display: "block", marginBottom: 10 }}>
              1. Kon-sa Data Chahiye? (Select Dataset)
            </label>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 10 }}>
              {[
                { id: "orders", label: "Orders & Shipping", icon: ShoppingBag, desc: "Addresses, AWB, Items, Total" },
                { id: "customers", label: "Customer List", icon: Users, desc: "Names, Phones, Total Spent, VIP" },
                { id: "abandoned_carts", label: "In-Cart Leads", icon: ShoppingCart, desc: "Incomplete bags, WhatsApp" },
                { id: "products", label: "Perfumes Inventory", icon: Package, desc: "Stock, SKUs, Prices, Units" },
              ].map((item) => {
                const Icon = item.icon;
                const isSelected = exportType === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setExportType(item.id as any)}
                    style={{
                      padding: "12px 10px",
                      borderRadius: 10,
                      border: isSelected ? "2px solid #15803d" : "1px solid #e7ded4",
                      background: isSelected ? "#f0fdf4" : "#fbf9f5",
                      textAlign: "left",
                      cursor: "pointer",
                      transition: "all 0.15s",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
                      <Icon size={18} style={{ color: isSelected ? "#15803d" : "#78716c" }} />
                      {isSelected && <CheckCircle2 size={14} style={{ color: "#15803d" }} />}
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: isSelected ? "#166534" : "#292524" }}>
                      {item.label}
                    </div>
                    <div style={{ fontSize: 11, color: "#78716c", marginTop: 2 }}>{item.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* STEP 2: Date Range Filter */}
          <div style={{ marginBottom: 20 }}>
            <label style={{ fontSize: 13, fontWeight: 700, color: "#44403c", display: "block", marginBottom: 10 }}>
              2. Kitne Time Ka Data Chahiye? (Date Range)
            </label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
              {[
                { id: "all", label: "All Time (Sabhi Data)" },
                { id: "today", label: "Today (Aaj)" },
                { id: "yesterday", label: "Yesterday (Kal)" },
                { id: "7days", label: "Last 7 Days" },
                { id: "30days", label: "Last 30 Days" },
                { id: "this_month", label: "This Month" },
                { id: "custom", label: "Custom Dates..." },
              ].map((preset) => {
                const isSelected = datePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setDatePreset(preset.id as any)}
                    style={{
                      padding: "6px 12px",
                      fontSize: 12,
                      fontWeight: 600,
                      borderRadius: 20,
                      border: isSelected ? "1px solid #166534" : "1px solid #d6cebf",
                      background: isSelected ? "#166534" : "#fff",
                      color: isSelected ? "#fff" : "#44403c",
                      cursor: "pointer",
                      transition: "all 0.15s",
                    }}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {/* Custom Date Pickers */}
            {datePreset === "custom" && (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 12,
                  padding: 12,
                  background: "#fbf9f5",
                  borderRadius: 10,
                  border: "1px dashed #d6cebf",
                }}
              >
                <div>
                  <label style={{ fontSize: 11, fontWeight: 700, color: "#78716c", display: "block", marginBottom: 4 }}>
                    FROM DATE (Kab se)
                  </label>
                  <input
                    type="date"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "8px 10px",
                      borderRadius: 6,
                      border: "1px solid #d6cebf",
                      fontSize: 13,
                    }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 11, fontWeight: 700, color: "#78716c", display: "block", marginBottom: 4 }}>
                    TO DATE (Kab tak)
                  </label>
                  <input
                    type="date"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "8px 10px",
                      borderRadius: 6,
                      border: "1px solid #d6cebf",
                      fontSize: 13,
                    }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* STEP 3: Order Status (Only if orders selected) */}
          {exportType === "orders" && (
            <div style={{ marginBottom: 24 }}>
              <label style={{ fontSize: 13, fontWeight: 700, color: "#44403c", display: "block", marginBottom: 8 }}>
                3. Order Status (Filter by Fulfillment)
              </label>
              <select
                value={orderStatus}
                onChange={(e) => setOrderStatus(e.target.value)}
                style={{
                  width: "100%",
                  padding: "10px 12px",
                  borderRadius: 8,
                  border: "1px solid #d6cebf",
                  fontSize: 13,
                  fontWeight: 600,
                  background: "#fff",
                  color: "#292524",
                }}
              >
                <option value="all">All Orders (Sabhi Orders - Paid, Shipped, Delivered)</option>
                <option value="paid">Paid & Confirmed Only (Ready for Packing)</option>
                <option value="processing">Processing in Atelier Only</option>
                <option value="shipped">In-Transit / Shipped with Mahavir Courier Only</option>
                <option value="delivered">Completed / Delivered Orders Only</option>
                <option value="pending_payment">Pending Payment Drafts Only</option>
              </select>
            </div>
          )}

          {/* Excel Format Note */}
          <div
            style={{
              padding: "12px 14px",
              background: "#f0fdf4",
              border: "1px solid #bbf7d0",
              borderRadius: 8,
              fontSize: 12,
              color: "#166534",
              display: "flex",
              alignItems: "center",
              gap: 8,
              marginBottom: 20,
            }}
          >
            <CheckCircle2 size={16} />
            <span>
              Excel Ready: Microsoft Excel, Google Sheets aur Phone me ek click me direct open hoga (UTF-8 BOM formatted).
            </span>
          </div>

          {/* Actions */}
          <div style={{ display: "flex", gap: 12, justifyContent: "flex-end" }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: "10px 18px",
                borderRadius: 8,
                border: "1px solid #d6cebf",
                background: "#fff",
                fontSize: 13,
                fontWeight: 600,
                color: "#44403c",
                cursor: "pointer",
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              style={{
                padding: "10px 24px",
                borderRadius: 8,
                border: "none",
                background: downloading ? "#16653499" : "#166534",
                fontSize: 13,
                fontWeight: 700,
                color: "#fff",
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                cursor: downloading ? "wait" : "pointer",
                boxShadow: "0 2px 4px rgba(22, 101, 52, 0.2)",
              }}
            >
              <Download size={16} />
              <span>{downloading ? "Preparing Excel..." : "Download Excel Sheet (.csv)"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
