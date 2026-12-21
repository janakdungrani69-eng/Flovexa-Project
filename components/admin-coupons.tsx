"use client";

import { useState, type FormEvent } from "react";
import { BadgePercent, Check, Copy, Pencil, Plus, Sparkles, Trash2 } from "lucide-react";

export type AdminCoupon = {
  id: string;
  code: string;
  discount_type: "percentage" | "fixed_amount";
  discount_value: number;
  minimum_order_paise: number;
  maximum_discount_paise: number | null;
  starts_at: string;
  expires_at: string | null;
  usage_limit: number | null;
  usage_count: number;
  active: boolean;
};

const money = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(paise / 100);

function nowLocalInputValue() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function createBlankForm() {
  return {
    code: "",
    discountType: "fixed_amount" as "fixed_amount" | "percentage",
    discountValue: "100",
    minimumOrder: "0",
    maximumDiscount: "",
    startsAt: "",
    expiresAt: "",
    usageLimit: "",
  };
}

export default function AdminCoupons({ initialCoupons }: { initialCoupons: AdminCoupon[] }) {
  const [coupons, setCoupons] = useState(initialCoupons);
  const [form, setForm] = useState(createBlankForm);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Quick Edit State for saved coupons
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editAmount, setEditAmount] = useState("");
  const [editMinOrder, setEditMinOrder] = useState("");

  function generateCodeFromValue() {
    const val = Math.max(1, Math.round(Number(form.discountValue) || 100));
    const suffix = Math.random().toString(36).slice(2, 5).toUpperCase();
    const prefix = form.discountType === "fixed_amount" ? `FLX${val}` : `SAVE${val}`;
    const candidate = coupons.some((c) => c.code === prefix) ? `${prefix}_${suffix}` : prefix;
    setForm((curr) => ({ ...curr, code: candidate.slice(0, 32) }));
  }

  async function createCoupon(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const startsAtIso = form.startsAt
        ? new Date(form.startsAt).toISOString()
        : new Date().toISOString();
      const expiresAtIso = form.expiresAt ? new Date(form.expiresAt).toISOString() : null;

      const response = await fetch("/api/admin/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: form.code.trim().toUpperCase(),
          discountType: form.discountType,
          discountValue: Number(form.discountValue),
          minimumOrder: Number(form.minimumOrder || 0),
          maximumDiscount:
            form.discountType === "percentage" && form.maximumDiscount
              ? Number(form.maximumDiscount)
              : null,
          startsAt: startsAtIso,
          expiresAt: expiresAtIso,
          usageLimit: form.usageLimit ? Number(form.usageLimit) : null,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not create the coupon.");
      setCoupons((current) => [result.coupon, ...current]);
      const createdLabel =
        result.coupon.discount_type === "fixed_amount"
          ? `₹${Math.round(result.coupon.discount_value / 100)} OFF`
          : `${result.coupon.discount_value}% OFF`;
      setForm(createBlankForm());
      setMessage(
        `Coupon "${result.coupon.code}" (${createdLabel}) ban gaya hai — customer checkout par ye code daalega toh seedha ${createdLabel} milega!`
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not create the coupon.");
    } finally {
      setBusy(false);
    }
  }

  async function toggle(coupon: AdminCoupon) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`/api/admin/coupons/${coupon.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !coupon.active }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not update coupon.");
      setCoupons((current) =>
        current.map((item) =>
          item.id === coupon.id ? { ...item, active: result.coupon.active } : item
        )
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not update coupon.");
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit(coupon: AdminCoupon) {
    const valNum = Math.round(Number(editAmount));
    if (!Number.isFinite(valNum) || valNum < 1) {
      setMessage("Enter a valid discount amount (minimum 1).");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`/api/admin/coupons/${coupon.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          discountType: coupon.discount_type,
          discountValue: valNum,
          minimumOrder: Math.max(0, Number(editMinOrder) || 0),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not update coupon.");
      setCoupons((current) =>
        current.map((item) => (item.id === coupon.id ? (result.coupon as AdminCoupon) : item))
      );
      setEditingId(null);
      setMessage(`Updated ${coupon.code} successfully.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not update coupon.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteCoupon(coupon: AdminCoupon) {
    if (
      typeof window !== "undefined" &&
      !window.confirm(`Delete coupon code "${coupon.code}" permanently?`)
    ) {
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch(`/api/admin/coupons/${coupon.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not delete coupon.");
      setCoupons((curr) => curr.filter((c) => c.id !== coupon.id));
      setMessage(`Coupon "${coupon.code}" deleted.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not delete coupon.");
    } finally {
      setBusy(false);
    }
  }

  function copyCode(coupon: AdminCoupon) {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(coupon.code);
      setCopiedId(coupon.id);
      window.setTimeout(() => setCopiedId((cur) => (cur === coupon.id ? null : cur)), 1800);
    }
  }

  const numericDiscount = Math.max(0, Math.round(Number(form.discountValue) || 0));

  return (
    <div className="admin-coupon-layout">
      <section className="admin-panel">
        <div className="admin-panel-tools">
          <div>
            <h2>Create Coupon Code (₹ Off)</h2>
            <span style={{ fontSize: 12, color: "#786d5f" }}>
              Jitne ₹ aap yahan dalenge, customer ko checkout par utne ₹ direct OFF milenge.
            </span>
          </div>
        </div>

        {message && (
          <p className="admin-inline-message" role="status">
            {message}
          </p>
        )}

        <form className="admin-coupon-form" onSubmit={createCoupon}>
          <label>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>Coupon Code *</span>
              <button
                type="button"
                onClick={generateCodeFromValue}
                style={{
                  border: "1px solid #d7c3a1",
                  background: "#fdf8ee",
                  color: "#7a5321",
                  borderRadius: 999,
                  padding: "2px 9px",
                  fontSize: 10.5,
                  fontWeight: 700,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                }}
              >
                <Sparkles size={10} /> Auto Code
              </button>
            </div>
            <input
              required
              minLength={3}
              maxLength={32}
              pattern="[A-Za-z0-9_-]{3,32}"
              value={form.code}
              onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase() })}
              placeholder="e.g. FLAT100 or VIP200"
            />
          </label>

          <label>
            Discount Type
            <select
              value={form.discountType}
              onChange={(event) =>
                setForm({
                  ...form,
                  discountType: event.target.value as "fixed_amount" | "percentage",
                  discountValue: event.target.value === "fixed_amount" ? "100" : "10",
                })
              }
            >
              <option value="fixed_amount">Exact ₹ Off (Flat Rupee Discount)</option>
              <option value="percentage">Percentage (% Off)</option>
            </select>
          </label>

          <label>
            {form.discountType === "percentage" ? "Discount (%)" : "Discount Amount (₹ Off) *"}
            <input
              required
              type="number"
              min="1"
              max={form.discountType === "percentage" ? 90 : 1000000}
              step="1"
              value={form.discountValue}
              onChange={(event) => setForm({ ...form, discountValue: event.target.value })}
              placeholder="e.g. 100"
            />
          </label>

          {form.discountType === "fixed_amount" && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, gridColumn: "1 / -1" }}>
              {[50, 100, 150, 200, 300, 500].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() =>
                    setForm((curr) => ({
                      ...curr,
                      discountValue: String(amt),
                    }))
                  }
                  style={{
                    padding: "5px 11px",
                    borderRadius: 999,
                    border:
                      numericDiscount === amt
                        ? "1.5px solid #aa8050"
                        : "1px solid #d8cab5",
                    background: numericDiscount === amt ? "#fdf5e4" : "#fff",
                    color: numericDiscount === amt ? "#7c521c" : "#4b4236",
                    fontSize: 11.5,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  ₹{amt} OFF
                </button>
              ))}
            </div>
          )}

          <div
            style={{
              gridColumn: "1 / -1",
              padding: "9px 12px",
              borderRadius: 8,
              background: "#f3faf4",
              border: "1px solid #c3e2c7",
              color: "#1e5b27",
              fontSize: 12,
              fontWeight: 700,
            }}
          >
            Preview:{" "}
            {form.code.trim() ? `"${form.code.trim()}"` : "Code"} lagane wale customer ko{" "}
            {form.discountType === "fixed_amount"
              ? `seedha ₹${numericDiscount} OFF milega`
              : `${numericDiscount}% OFF milega`}
            {Number(form.minimumOrder) > 0
              ? ` (min order ₹${form.minimumOrder})`
              : " (kisi bhi order par)"}
          </div>

          <label>
            Minimum Order (₹) <small>0 = no minimum</small>
            <input
              required
              type="number"
              min="0"
              step="1"
              value={form.minimumOrder}
              onChange={(event) => setForm({ ...form, minimumOrder: event.target.value })}
            />
          </label>

          {form.discountType === "percentage" && (
            <label>
              Maximum Discount (₹)
              <input
                type="number"
                min="1"
                step="1"
                value={form.maximumDiscount}
                onChange={(event) => setForm({ ...form, maximumDiscount: event.target.value })}
                placeholder="Optional cap"
              />
            </label>
          )}

          <label>
            Starts At <small>Optional (default: right now)</small>
            <input
              type="datetime-local"
              value={form.startsAt}
              onChange={(event) => setForm({ ...form, startsAt: event.target.value })}
              placeholder={nowLocalInputValue()}
            />
          </label>

          <label>
            Expires At <small>Optional</small>
            <input
              type="datetime-local"
              value={form.expiresAt}
              onChange={(event) => setForm({ ...form, expiresAt: event.target.value })}
            />
          </label>

          <label>
            Usage Limit <small>Optional (blank = unlimited)</small>
            <input
              type="number"
              min="1"
              step="1"
              value={form.usageLimit}
              onChange={(event) => setForm({ ...form, usageLimit: event.target.value })}
              placeholder="Unlimited"
            />
          </label>

          <button className="admin-primary" disabled={busy}>
            <Plus size={15} />
            {busy ? "Creating Coupon…" : "Create Coupon Code"}
          </button>
        </form>
      </section>

      <section className="admin-panel">
        <div className="admin-panel-tools">
          <h2>Saved Coupon Codes</h2>
          <span>{coupons.length} codes</span>
        </div>

        {!coupons.length ? (
          <div className="admin-empty">
            <BadgePercent size={24} />
            <b>No discount codes yet</b>
            <span>Enter any ₹ amount on the left to create your first coupon code.</span>
          </div>
        ) : (
          <div className="admin-coupon-list">
            {coupons.map((coupon) => {
              const isEditing = editingId === coupon.id;
              const isFixed = coupon.discount_type === "fixed_amount";
              const currentUnits = isFixed
                ? Math.round(coupon.discount_value / 100)
                : coupon.discount_value;

              return (
                <article className="admin-coupon-card" key={coupon.id}>
                  <div>
                    <b style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                      {coupon.code}
                      <button
                        type="button"
                        onClick={() => copyCode(coupon)}
                        title="Copy coupon code"
                        style={{
                          border: "1px solid #dfd3c0",
                          background: "#fff",
                          borderRadius: 6,
                          padding: "2px 6px",
                          fontSize: 10,
                          cursor: "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 3,
                        }}
                      >
                        {copiedId === coupon.id ? <Check size={10} color="#15803d" /> : <Copy size={10} />}
                        {copiedId === coupon.id ? "Copied" : "Copy"}
                      </button>
                    </b>
                    <span>
                      {isFixed
                        ? `${money(coupon.discount_value)} off`
                        : `${coupon.discount_value}% off`}
                    </span>
                  </div>

                  {isEditing ? (
                    <div
                      style={{
                        display: "flex",
                        gap: 8,
                        flexWrap: "wrap",
                        alignItems: "center",
                        margin: "8px 0",
                      }}
                    >
                      <label style={{ fontSize: 11, fontWeight: 600 }}>
                        {isFixed ? "Amount (₹):" : "Percent (%):"}
                        <input
                          type="number"
                          min="1"
                          value={editAmount}
                          onChange={(e) => setEditAmount(e.target.value)}
                          style={{
                            width: 90,
                            marginLeft: 6,
                            padding: "4px 8px",
                            border: "1px solid #cbbba4",
                            borderRadius: 6,
                          }}
                        />
                      </label>
                      <label style={{ fontSize: 11, fontWeight: 600 }}>
                        Min Order (₹):
                        <input
                          type="number"
                          min="0"
                          value={editMinOrder}
                          onChange={(e) => setEditMinOrder(e.target.value)}
                          style={{
                            width: 90,
                            marginLeft: 6,
                            padding: "4px 8px",
                            border: "1px solid #cbbba4",
                            borderRadius: 6,
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void saveEdit(coupon)}
                        style={{
                          padding: "5px 10px",
                          borderRadius: 6,
                          border: 0,
                          background: "#1c1610",
                          color: "#fff",
                          fontSize: 11,
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        style={{
                          padding: "5px 9px",
                          borderRadius: 6,
                          border: "1px solid #d1c6b4",
                          background: "#fff",
                          fontSize: 11,
                          cursor: "pointer",
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <p>
                      Minimum order {money(coupon.minimum_order_paise)}
                      {coupon.maximum_discount_paise
                        ? ` · Cap ${money(coupon.maximum_discount_paise)}`
                        : ""}
                    </p>
                  )}

                  <small>
                    {coupon.usage_count}
                    {coupon.usage_limit ? ` / ${coupon.usage_limit}` : ""} used · Starts{" "}
                    {new Date(coupon.starts_at).toLocaleDateString("en-IN")}
                    {coupon.expires_at
                      ? ` · Ends ${new Date(coupon.expires_at).toLocaleDateString("en-IN")}`
                      : " · No expiry"}
                  </small>

                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
                    <button
                      type="button"
                      disabled={busy}
                      className={coupon.active ? "coupon-active" : ""}
                      onClick={() => void toggle(coupon)}
                    >
                      {coupon.active ? "Active · Pause" : "Paused · Activate"}
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setEditingId(coupon.id);
                        setEditAmount(String(currentUnits));
                        setEditMinOrder(String(Math.round(coupon.minimum_order_paise / 100)));
                      }}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                        fontSize: 11,
                      }}
                    >
                      <Pencil size={11} /> Edit
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void deleteCoupon(coupon)}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                        fontSize: 11,
                        color: "#b91c1c",
                      }}
                      title="Delete coupon"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <p className="admin-report-scope">
          Customers checkout page par ye code apply karenge toh unhe exact ₹ discount turant mil jayega.
        </p>
      </section>
    </div>
  );
}
