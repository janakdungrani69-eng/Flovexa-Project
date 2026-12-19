"use client";

import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Gift,
  ImagePlus,
  Link2,
  Pencil,
  Pause,
  Percent,
  Play,
  Plus,
  Save,
  Sparkles,
  Tag,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import {
  DEFAULT_BANNER_OFFER,
  formatBannerOfferSummary,
  getHeroBannerScheduleState,
  isHeroBannerActiveNow,
  normalizeBannerOffer,
  type BannerOffer,
  type HeroBanner,
} from "@/lib/hero-banners";

export type BannerProductOption = {
  id: string;
  name: string;
  slug: string;
  size: string;
  pricePaise: number;
  imageUrl?: string | null;
};

type BannerFormState = {
  imageUrl: string;
  durationSeconds: number;
  startsAt: string;
  endsAt: string;
  active: boolean;
  offer: BannerOffer;
};

const EMPTY_FORM: BannerFormState = {
  imageUrl: "",
  durationSeconds: 5,
  startsAt: "",
  endsAt: "",
  active: true,
  offer: { ...DEFAULT_BANNER_OFFER },
};

const DURATION_PRESETS = [
  { sec: 3, hint: "Fast" },
  { sec: 5, hint: "Best" },
  { sec: 8, hint: "Medium" },
  { sec: 12, hint: "Calm" },
  { sec: 15, hint: "Long" },
];

const money = (paise: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(
    paise / 100
  );

function toLocalDateTimeInput(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatDmyDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function parseDmyInput(raw: string): string | null {
  const match = raw.trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = match[3].length === 2 ? 2000 + Number(match[3]) : Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 2000 || year > 2100) return null;
  const check = new Date(year, month - 1, day);
  if (check.getFullYear() !== year || check.getMonth() !== month - 1 || check.getDate() !== day) {
    return null;
  }
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${year}-${pad(month)}-${pad(day)}`;
}

function ScheduleDateTimeField({
  label,
  value,
  defaultTime,
  onChange,
}: {
  label: string;
  value: string;
  defaultTime: string;
  onChange: (nextVal: string) => void;
}) {
  const pickerRef = useRef<HTMLInputElement>(null);
  const [draftText, setDraftText] = useState<string | null>(null);

  const [isoDate = "", timePart = ""] = value ? value.split("T") : [];
  const dmyDisplay =
    isoDate && /^\d{4}-\d{2}-\d{2}$/.test(isoDate)
      ? `${isoDate.slice(8, 10)}/${isoDate.slice(5, 7)}/${isoDate.slice(0, 4)}`
      : "";

  const shownDateText = draftText !== null ? draftText : dmyDisplay;

  return (
    <div className="seller-banner-date-field">
      <label>{label}</label>
      <div className="seller-banner-dmy-wrap">
        <div className="seller-banner-dmy-date-box">
          <input
            type="text"
            inputMode="numeric"
            placeholder="DD/MM/YYYY"
            maxLength={10}
            value={shownDateText}
            onChange={(e) => {
              const txt = e.target.value;
              setDraftText(txt);
              if (!txt.trim()) {
                onChange("");
                return;
              }
              const parsed = parseDmyInput(txt);
              if (parsed) {
                onChange(`${parsed}T${timePart || defaultTime}`);
              }
            }}
            onBlur={() => setDraftText(null)}
            aria-label={`${label} (DD/MM/YYYY)`}
          />
          <button
            type="button"
            className="seller-banner-cal-btn"
            title="Calendar se chunein"
            onClick={() => {
              const el = pickerRef.current as (HTMLInputElement & { showPicker?: () => void }) | null;
              if (el?.showPicker) {
                el.showPicker();
              } else {
                el?.click();
              }
            }}
          >
            <Calendar size={14} />
          </button>
          <input
            ref={pickerRef}
            type="date"
            value={isoDate}
            onChange={(e) => {
              const picked = e.target.value;
              setDraftText(null);
              if (!picked) {
                onChange("");
              } else {
                onChange(`${picked}T${timePart || defaultTime}`);
              }
            }}
            tabIndex={-1}
            aria-hidden="true"
            style={{ position: "absolute", opacity: 0, width: "1px", height: "1px", pointerEvents: "none" }}
          />
        </div>

        <input
          type="time"
          className="seller-banner-dmy-time"
          value={timePart}
          onChange={(e) => {
            const nextTime = e.target.value || defaultTime;
            const todayIso = toLocalDateTimeInput(new Date().toISOString()).split("T")[0];
            onChange(`${isoDate || todayIso}T${nextTime}`);
          }}
          aria-label={`${label} Time`}
        />

        {value && (
          <button
            type="button"
            className="seller-banner-dmy-clear"
            title="Clear date"
            onClick={() => {
              setDraftText(null);
              onChange("");
            }}
          >
            <X size={13} />
          </button>
        )}
      </div>
    </div>
  );
}

export default function SellerBanners({ products = [] }: { products?: BannerProductOption[] }) {
  const [banners, setBanners] = useState<HeroBanner[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [form, setForm] = useState<BannerFormState>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showSchedule, setShowSchedule] = useState(false);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/seller/banners", { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not load banners.");
        if (!cancelled) {
          setBanners(data.banners ?? []);
          setLoaded(true);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load banners.");
          setLoaded(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const availableSizes = useMemo(() => {
    const raw = products.map((p) => p.size?.trim()).filter((s): s is string => Boolean(s));
    const merged = Array.from(new Set(["50 ml", "10 ml", "100 ml", ...raw]));
    return merged;
  }, [products]);

  const liveSummary = useMemo(() => {
    const live = banners.filter((b) => isHeroBannerActiveNow(b));
    const totalSeconds = live.reduce((sum, b) => sum + (b.durationSeconds || 5), 0);
    return { count: live.length, totalSeconds };
  }, [banners]);

  const offerSummaryText = useMemo(
    () => formatBannerOfferSummary(form.offer, products),
    [form.offer, products]
  );

  function updateOffer(patch: Partial<BannerOffer>) {
    setForm((cur) => ({
      ...cur,
      offer: { ...cur.offer, ...patch },
    }));
  }

  function toggleOfferProduct(productId: string) {
    setForm((cur) => {
      const exists = cur.offer.productIds.includes(productId);
      const nextIds = exists
        ? cur.offer.productIds.filter((id) => id !== productId)
        : [...cur.offer.productIds, productId];
      return {
        ...cur,
        offer: { ...cur.offer, productIds: nextIds },
      };
    });
  }

  async function handleImageUpload(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);
    setError("");
    setMessage("");
    try {
      const body = new FormData();
      body.append("images", files[0]);
      const res = await fetch("/api/seller/products/image", { method: "POST", body });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not upload banner photo.");
      const url: string = Array.isArray(data.imageUrls) && data.imageUrls[0] ? data.imageUrls[0] : data.imageUrl || "";
      if (!url) throw new Error("Upload complete hua par image link nahi mila.");
      setForm((cur) => ({ ...cur, imageUrl: url }));
      setMessage("Photo upload ho gayi! Ab timing aur offer check karke niche Add button dabayein.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Banner photo upload failed.");
    } finally {
      setUploading(false);
    }
  }

  function handleDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleImageUpload(e.dataTransfer.files);
    }
  }

  function applyQuickSchedule(hours: number) {
    const start = new Date();
    const end = new Date(start.getTime() + hours * 3600 * 1000);
    setForm((cur) => ({
      ...cur,
      startsAt: toLocalDateTimeInput(start.toISOString()),
      endsAt: toLocalDateTimeInput(end.toISOString()),
    }));
  }

  function startEdit(banner: HeroBanner) {
    const hasDates = Boolean(banner.startsAt || banner.endsAt);
    setEditingId(banner.id);
    setShowSchedule(hasDates);
    setShowUrlInput(false);
    setForm({
      imageUrl: banner.imageUrl,
      durationSeconds: banner.durationSeconds || 5,
      startsAt: toLocalDateTimeInput(banner.startsAt),
      endsAt: toLocalDateTimeInput(banner.endsAt),
      active: banner.active,
      offer: normalizeBannerOffer(banner.offer),
    });
    setMessage("");
    setError("");
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function resetForm() {
    setEditingId(null);
    setShowSchedule(false);
    setShowUrlInput(false);
    setForm({ ...EMPTY_FORM, offer: { ...DEFAULT_BANNER_OFFER } });
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!form.imageUrl.trim()) {
      setError("Pehle ek banner photo upload karein.");
      return;
    }
    if (form.offer.type !== "none" && form.offer.scope === "specific" && form.offer.productIds.length === 0) {
      setError("Specific Perfumes select kiya hai — kam se kam 1 perfume tick karein.");
      return;
    }
    if (
      form.offer.type === "buy_x_get_y" &&
      form.offer.freeMode === "specific_free_product" &&
      !form.offer.freeProductId
    ) {
      setError("Free gift mein kaunsa perfume milega woh dropdown se chunein.");
      return;
    }
    if (
      showSchedule &&
      form.startsAt &&
      form.endsAt &&
      Date.parse(form.endsAt) <= Date.parse(form.startsAt)
    ) {
      setError("End Date/Time, Start Date/Time ke baad ki honi chahiye.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");
    try {
      const payload = {
        ...(editingId ? { id: editingId } : {}),
        imageUrl: form.imageUrl.trim(),
        title: "",
        subtitle: "",
        badge: "",
        ctaLabel: "",
        linkUrl: "#collection",
        durationSeconds: Math.max(2, Math.min(120, Number(form.durationSeconds) || 5)),
        startsAt: showSchedule && form.startsAt ? new Date(form.startsAt).toISOString() : null,
        endsAt: showSchedule && form.endsAt ? new Date(form.endsAt).toISOString() : null,
        active: form.active,
        offer: form.offer,
      };
      const res = await fetch("/api/seller/banners", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Banner save nahi ho paya.");
      setBanners(data.banners ?? []);
      setMessage(
        editingId
          ? "Banner aur offer update ho gaya! Home page par live ho chuka hai."
          : "Banner aur offer add ho gaya! Ab yeh home page par ghumega aur customer ke liye automatic kaam karega."
      );
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save banner.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(banner: HeroBanner) {
    setBusyId(banner.id);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/seller/banners", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: banner.id, active: !banner.active }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Status change nahi ho paya.");
      setBanners(data.banners ?? []);
      setMessage(!banner.active ? "Banner ab Home Page par Live hai." : "Banner pause kar diya gaya.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update banner.");
    } finally {
      setBusyId(null);
    }
  }

  async function moveBanner(banner: HeroBanner, moveDirection: "up" | "down") {
    setBusyId(banner.id);
    setError("");
    try {
      const res = await fetch("/api/seller/banners", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: banner.id, moveDirection }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Order change nahi ho paya.");
      setBanners(data.banners ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reorder banner.");
    } finally {
      setBusyId(null);
    }
  }

  async function deleteBanner(banner: HeroBanner) {
    if (!window.confirm("Kya aap yeh banner permanently delete karna chahte hain?")) return;
    setBusyId(banner.id);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/seller/banners", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: banner.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete nahi ho paya.");
      setBanners(data.banners ?? []);
      if (editingId === banner.id) resetForm();
      setMessage("Banner delete ho gaya.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete banner.");
    } finally {
      setBusyId(null);
    }
  }

  const safeSeconds = Math.max(2, Math.min(120, Number(form.durationSeconds) || 5));

  return (
    <div className="seller-banner-studio">
      {/* Studio Header Card */}
      <div className="seller-friendly-header">
        <div className="seller-friendly-title-group">
          <span className="seller-friendly-badge">
            <Sparkles size={11} style={{ marginRight: "5px" }} />
            HOME PAGE SLIDESHOW &amp; OFFERS
          </span>
          <h2 className="seller-friendly-title">
            {editingId ? "Edit Your Banner & Offer" : "Add & Manage Home Banners"}
          </h2>
          <p className="seller-friendly-subtitle">
            Banner photo lagayein, timer chunein, aur chaho to us par real automatic offer (Discount % ya Buy X Get Y Free) bhi set karein.
          </p>
        </div>

        <div className="seller-friendly-top-actions">
          {liveSummary.count > 0 && (
            <span
              style={{
                padding: "8px 14px",
                borderRadius: "9999px",
                background: "#edf7ed",
                border: "1px solid #c3e2c3",
                color: "#1e5b27",
                fontSize: "12px",
                fontWeight: 700,
              }}
            >
              ● {liveSummary.count} Live ({liveSummary.totalSeconds}s loop)
            </span>
          )}
          <Link href="/" target="_blank" rel="noopener noreferrer" className="seller-btn-secondary">
            <ExternalLink size={14} />
            <span>Preview Home</span>
          </Link>
        </div>
      </div>

      {(message || error) && (
        <div className={`seller-banner-toast ${error ? "is-error" : "is-success"}`}>
          {!error && <CheckCircle2 size={16} />}
          <span>{error || message}</span>
        </div>
      )}

      {/* Main Builder Card */}
      <form onSubmit={handleSubmit} className="seller-banner-card">
        {/* Step 1: Photo */}
        <div className="seller-banner-step">
          <div className="seller-banner-step-head">
            <div className="seller-banner-step-title">
              <span className="seller-banner-step-num">1</span>
              <span>Banner Photo Chunein</span>
            </div>
            <span className="seller-banner-step-hint">Wide landscape photo best dikhti hai (1600 × 600 px)</span>
          </div>

          {!form.imageUrl ? (
            <label
              className={`seller-banner-dropzone${dragging ? " is-dragging" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
            >
              <input
                type="file"
                accept="image/*,.jpg,.jpeg,.png,.webp,.avif"
                style={{ display: "none" }}
                disabled={uploading}
                onChange={(e) => {
                  void handleImageUpload(e.currentTarget.files);
                  e.currentTarget.value = "";
                }}
              />
              <div className="seller-banner-drop-icon">
                {uploading ? <UploadCloud size={24} /> : <ImagePlus size={24} />}
              </div>
              <strong>{uploading ? "Photo upload ho rahi hai…" : "Click karein ya banner photo yahan drop karein"}</strong>
              <span>JPG, PNG, WEBP support hai — turant ready ho jayega</span>
            </label>
          ) : (
            <div className="seller-banner-preview-box">
              <Image src={form.imageUrl} alt="Banner preview" fill unoptimized style={{ objectFit: "cover" }} />
              <div className="seller-banner-preview-actions">
                <label className="seller-banner-float-btn">
                  <input
                    type="file"
                    accept="image/*,.jpg,.jpeg,.png,.webp,.avif"
                    style={{ display: "none" }}
                    disabled={uploading}
                    onChange={(e) => {
                      void handleImageUpload(e.currentTarget.files);
                      e.currentTarget.value = "";
                    }}
                  />
                  <ImagePlus size={14} />
                  <span>{uploading ? "Uploading…" : "Change Photo"}</span>
                </label>
                <button
                  type="button"
                  className="seller-banner-float-btn is-danger"
                  onClick={() => setForm((cur) => ({ ...cur, imageUrl: "" }))}
                >
                  <X size={14} />
                  <span>Remove</span>
                </button>
              </div>
            </div>
          )}

          <div>
            <button
              type="button"
              className="seller-banner-url-toggle"
              onClick={() => setShowUrlInput((v) => !v)}
            >
              <Link2 size={12} style={{ verticalAlign: "middle", marginRight: "5px" }} />
              {showUrlInput ? "Image link box chhupayein" : "Ya direct image link paste karna hai?"}
            </button>
            {showUrlInput && (
              <input
                type="text"
                value={form.imageUrl}
                onChange={(e) => setForm((cur) => ({ ...cur, imageUrl: e.target.value }))}
                placeholder="https://... yahan banner image link paste karein"
                style={{
                  marginTop: "8px",
                  width: "100%",
                  height: "38px",
                  padding: "0 12px",
                  border: "1px solid #d5cab9",
                  borderRadius: "8px",
                  fontSize: "12.5px",
                }}
              />
            )}
          </div>
        </div>

        {/* Step 2: Display Time & Optional Schedule */}
        <div className="seller-banner-step">
          <div className="seller-banner-step-head">
            <div className="seller-banner-step-title">
              <span className="seller-banner-step-num">2</span>
              <span>Kitni Der Dikhana Hai? (Display Time)</span>
            </div>
            <span className="seller-banner-step-hint">
              Har round mein <b>{safeSeconds} seconds</b> tak dikhega
            </span>
          </div>

          <div className="seller-banner-timing-panel">
            <div className="seller-banner-duration-row">
              <div className="seller-banner-preset-group">
                {DURATION_PRESETS.map(({ sec, hint }) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setForm((cur) => ({ ...cur, durationSeconds: sec }))}
                    className={`seller-banner-preset-pill${safeSeconds === sec ? " is-selected" : ""}`}
                  >
                    <span>{sec}s</span>
                    <small>{hint}</small>
                  </button>
                ))}
              </div>

              <div className="seller-banner-stepper" aria-label="Custom seconds">
                <button
                  type="button"
                  onClick={() => setForm((cur) => ({ ...cur, durationSeconds: Math.max(2, safeSeconds - 1) }))}
                  aria-label="Decrease seconds"
                >
                  −
                </button>
                <input
                  type="number"
                  min={2}
                  max={120}
                  value={form.durationSeconds}
                  onChange={(e) => setForm((cur) => ({ ...cur, durationSeconds: Number(e.target.value) || 5 }))}
                />
                <span>sec</span>
                <button
                  type="button"
                  onClick={() => setForm((cur) => ({ ...cur, durationSeconds: Math.min(120, safeSeconds + 1) }))}
                  aria-label="Increase seconds"
                >
                  +
                </button>
              </div>
            </div>

            <div className="seller-banner-schedule-modes">
              <button
                type="button"
                className={`seller-banner-mode-btn${!showSchedule ? " is-active" : ""}`}
                onClick={() => {
                  setShowSchedule(false);
                  setForm((cur) => ({ ...cur, startsAt: "", endsAt: "" }));
                }}
              >
                <Clock size={13} />
                <span>Abhi se Hamesha Chalao (Always Live)</span>
              </button>
              <button
                type="button"
                className={`seller-banner-mode-btn${showSchedule ? " is-active" : ""}`}
                onClick={() => setShowSchedule(true)}
              >
                <Calendar size={13} />
                <span>Offer Date/Time Schedule Karein (Optional)</span>
              </button>
            </div>

            {showSchedule && (
              <>
                <div className="seller-banner-quick-dates">
                  <span style={{ fontSize: "11px", fontWeight: 700, color: "#6d6051" }}>Quick Set:</span>
                  <button type="button" className="seller-banner-quick-chip" onClick={() => applyQuickSchedule(24)}>
                    24 Hours Offer
                  </button>
                  <button type="button" className="seller-banner-quick-chip" onClick={() => applyQuickSchedule(72)}>
                    3 Days
                  </button>
                  <button type="button" className="seller-banner-quick-chip" onClick={() => applyQuickSchedule(168)}>
                    7 Days
                  </button>
                  <button
                    type="button"
                    className="seller-banner-quick-chip"
                    onClick={() => setForm((cur) => ({ ...cur, startsAt: "", endsAt: "" }))}
                  >
                    Clear Dates
                  </button>
                </div>

                <div className="seller-banner-dates-grid">
                  <ScheduleDateTimeField
                    label="Kab se Start hoga (DD/MM/YYYY)"
                    value={form.startsAt}
                    defaultTime="00:00"
                    onChange={(val) => setForm((cur) => ({ ...cur, startsAt: val }))}
                  />
                  <ScheduleDateTimeField
                    label="Kab Auto-Band hoga (DD/MM/YYYY)"
                    value={form.endsAt}
                    defaultTime="23:59"
                    onChange={(val) => setForm((cur) => ({ ...cur, endsAt: val }))}
                  />
                </div>
              </>
            )}
          </div>
        </div>

        {/* Step 3: Automatic Banner Offer Engine */}
        <div className="seller-banner-step">
          <div className="seller-banner-step-head">
            <div className="seller-banner-step-title">
              <span className="seller-banner-step-num">3</span>
              <span>Banner Offer Rule (Auto-Apply)</span>
            </div>
            <span className="seller-banner-step-hint">
              Jo offer banner mein dikhani hai woh yahan set karein — cart aur checkout mein khud kaam karegi
            </span>
          </div>

          <div className="seller-banner-offer-grid">
            <button
              type="button"
              className={`seller-banner-offer-card${form.offer.type === "none" ? " is-selected" : ""}`}
              onClick={() => updateOffer({ type: "none" })}
            >
              <strong>🖼️ Sirf Banner Photo</strong>
              <small>Koi discount rule nahi</small>
            </button>
            <button
              type="button"
              className={`seller-banner-offer-card${form.offer.type === "percent_off" ? " is-selected" : ""}`}
              onClick={() => updateOffer({ type: "percent_off", discountValue: form.offer.discountValue || 10 })}
            >
              <strong style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
                <Percent size={13} /> % Discount OFF
              </strong>
              <small>e.g. 10% OFF har perfume par</small>
            </button>
            <button
              type="button"
              className={`seller-banner-offer-card${form.offer.type === "flat_off" ? " is-selected" : ""}`}
              onClick={() => updateOffer({ type: "flat_off", discountValue: form.offer.discountValue >= 10 ? form.offer.discountValue : 100 })}
            >
              <strong style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
                <Tag size={13} /> Flat ₹ OFF
              </strong>
              <small>e.g. Seedha ₹100 / ₹200 kam</small>
            </button>
            <button
              type="button"
              className={`seller-banner-offer-card${form.offer.type === "buy_x_get_y" ? " is-selected" : ""}`}
              onClick={() => updateOffer({ type: "buy_x_get_y" })}
            >
              <strong style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
                <Gift size={13} /> Buy X Get Y Free
              </strong>
              <small>e.g. 3 (50ml) par 1 perfume FREE</small>
            </button>
          </div>

          {form.offer.type !== "none" && (
            <div className="seller-banner-timing-panel">
              {/* Offer value or Buy/Get Qty */}
              {form.offer.type === "percent_off" && (
                <div>
                  <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#3d342a", marginBottom: "8px" }}>
                    Kitna % Discount Dena Hai?
                  </label>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                    {[10, 15, 20, 25, 30, 50].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => updateOffer({ discountValue: pct })}
                        className={`seller-banner-preset-pill${form.offer.discountValue === pct ? " is-selected" : ""}`}
                      >
                        <span>{pct}% OFF</span>
                      </button>
                    ))}
                    <div className="seller-banner-stepper">
                      <input
                        type="number"
                        min={1}
                        max={95}
                        value={form.offer.discountValue}
                        onChange={(e) => updateOffer({ discountValue: Math.max(1, Math.min(95, Number(e.target.value) || 10)) })}
                      />
                      <span>%</span>
                    </div>
                  </div>
                </div>
              )}

              {form.offer.type === "flat_off" && (
                <div>
                  <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#3d342a", marginBottom: "8px" }}>
                    Kitne ₹ (Rupees) Discount Dena Hai?
                  </label>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                    {[50, 100, 150, 200, 300, 500].map((rs) => (
                      <button
                        key={rs}
                        type="button"
                        onClick={() => updateOffer({ discountValue: rs })}
                        className={`seller-banner-preset-pill${form.offer.discountValue === rs ? " is-selected" : ""}`}
                      >
                        <span>₹{rs}</span>
                      </button>
                    ))}
                    <div className="seller-banner-stepper">
                      <span style={{ paddingLeft: "10px", paddingRight: "2px" }}>₹</span>
                      <input
                        type="number"
                        min={1}
                        max={50000}
                        value={form.offer.discountValue}
                        onChange={(e) => updateOffer({ discountValue: Math.max(1, Number(e.target.value) || 50) })}
                      />
                    </div>
                  </div>
                </div>
              )}

              {form.offer.type === "buy_x_get_y" && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "14px" }}>
                  <div>
                    <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#3d342a", marginBottom: "6px" }}>
                      Kitne Perfumes Kharidne Par? (Buy Qty)
                    </label>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                      {[1, 2, 3, 4, 5].map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => updateOffer({ buyQty: q })}
                          className={`seller-banner-preset-pill${form.offer.buyQty === q ? " is-selected" : ""}`}
                        >
                          <span>Buy {q}</span>
                        </button>
                      ))}
                      <div className="seller-banner-stepper">
                        <input
                          type="number"
                          min={1}
                          max={20}
                          value={form.offer.buyQty}
                          onChange={(e) => updateOffer({ buyQty: Math.max(1, Math.min(20, Number(e.target.value) || 3)) })}
                        />
                        <span>qty</span>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#3d342a", marginBottom: "6px" }}>
                      Kitne FREE Milenge? (Get Free Qty)
                    </label>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                      {[1, 2, 3].map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => updateOffer({ freeQty: q })}
                          className={`seller-banner-preset-pill${form.offer.freeQty === q ? " is-selected" : ""}`}
                        >
                          <span>{q} FREE</span>
                        </button>
                      ))}
                      <div className="seller-banner-stepper">
                        <input
                          type="number"
                          min={1}
                          max={10}
                          value={form.offer.freeQty}
                          onChange={(e) => updateOffer({ freeQty: Math.max(1, Math.min(10, Number(e.target.value) || 1)) })}
                        />
                        <span>free</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Target Scope: All vs Size vs Specific Perfumes */}
              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#3d342a", marginBottom: "8px" }}>
                  Yeh Offer Kin Perfumes Par Lagegi?
                </label>
                <div className="seller-banner-schedule-modes">
                  <button
                    type="button"
                    className={`seller-banner-mode-btn${form.offer.scope === "all" ? " is-active" : ""}`}
                    onClick={() => updateOffer({ scope: "all" })}
                  >
                    <span>✨ Sabhi Perfumes (All Store)</span>
                  </button>
                  <button
                    type="button"
                    className={`seller-banner-mode-btn${form.offer.scope === "size" ? " is-active" : ""}`}
                    onClick={() => updateOffer({ scope: "size" })}
                  >
                    <span>🧴 Bottle Size se (e.g. 50 ml)</span>
                  </button>
                  <button
                    type="button"
                    className={`seller-banner-mode-btn${form.offer.scope === "specific" ? " is-active" : ""}`}
                    onClick={() => updateOffer({ scope: "specific" })}
                  >
                    <span>☑️ Chune Hue Perfumes (Combo / Select)</span>
                  </button>
                </div>

                {form.offer.scope === "size" && (
                  <div style={{ marginTop: "10px", display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                    <span style={{ fontSize: "11.5px", fontWeight: 700, color: "#5c5042" }}>Kaunsi Size:</span>
                    {availableSizes.map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => updateOffer({ sizeFilter: sz })}
                        className={`seller-banner-quick-chip`}
                        style={
                          form.offer.sizeFilter === sz
                            ? { background: "#231f19", color: "#fff", borderColor: "#231f19" }
                            : undefined
                        }
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                )}

                {form.offer.scope === "specific" && (
                  <div style={{ marginTop: "10px" }}>
                    <div style={{ fontSize: "11.5px", color: "#685c4e", marginBottom: "6px", fontWeight: 600 }}>
                      Jo perfumes offer / combo mein rakhne hain unpar click karein ({form.offer.productIds.length} selected):
                    </div>
                    <div className="seller-banner-product-picker">
                      {products.map((prod) => {
                        const picked = form.offer.productIds.includes(prod.id);
                        return (
                          <button
                            key={prod.id}
                            type="button"
                            onClick={() => toggleOfferProduct(prod.id)}
                            className={`seller-banner-pick-item${picked ? " is-picked" : ""}`}
                          >
                            <div
                              style={{
                                width: "36px",
                                height: "36px",
                                borderRadius: "7px",
                                overflow: "hidden",
                                background: "#ece5d8",
                                position: "relative",
                                flexShrink: 0,
                              }}
                            >
                              {prod.imageUrl ? (
                                <Image src={prod.imageUrl} alt={prod.name} fill unoptimized style={{ objectFit: "cover" }} />
                              ) : null}
                            </div>
                            <div className="seller-banner-pick-meta">
                              <strong>{prod.name}</strong>
                              <small>
                                {prod.size} · {money(prod.pricePaise)}
                              </small>
                            </div>
                            {picked && <Check size={16} color="#9e6d36" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Free Perfume Rule for Buy X Get Y */}
              {form.offer.type === "buy_x_get_y" && (
                <div>
                  <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#3d342a", marginBottom: "8px" }}>
                    Free Kaunsa Perfume Milega?
                  </label>
                  <div className="seller-banner-schedule-modes">
                    <button
                      type="button"
                      className={`seller-banner-mode-btn${form.offer.freeMode === "cheapest_qualifying" ? " is-active" : ""}`}
                      onClick={() => updateOffer({ freeMode: "cheapest_qualifying", freeProductId: "" })}
                    >
                      <span>💰 Customer ke Cart mein se sabse sasta {form.offer.freeQty} FREE</span>
                    </button>
                    <button
                      type="button"
                      className={`seller-banner-mode-btn${form.offer.freeMode === "specific_free_product" ? " is-active" : ""}`}
                      onClick={() => updateOffer({ freeMode: "specific_free_product" })}
                    >
                      <span>🎁 Fix Perfume Free Dena Hai (Choose Karein)</span>
                    </button>
                  </div>

                  {form.offer.freeMode === "specific_free_product" && (
                    <div style={{ marginTop: "10px" }}>
                      <select
                        value={form.offer.freeProductId}
                        onChange={(e) => updateOffer({ freeProductId: e.target.value })}
                        style={{
                          width: "100%",
                          height: "38px",
                          padding: "0 12px",
                          borderRadius: "8px",
                          border: "1px solid #d3c5b0",
                          background: "#ffffff",
                          fontSize: "13px",
                          fontWeight: 600,
                        }}
                      >
                        <option value="">-- Free Gift ke liye Perfume Chunein --</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.size} · {money(p.pricePaise)})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}

              {/* Auto-Add on Banner Click when specific perfumes are chosen */}
              {(form.offer.scope === "specific" || (form.offer.type === "buy_x_get_y" && form.offer.freeProductId)) && (
                <label className="seller-banner-switch" style={{ fontSize: "12.5px" }}>
                  <input
                    type="checkbox"
                    checked={form.offer.autoAddOnClick}
                    onChange={(e) => updateOffer({ autoAddOnClick: e.target.checked })}
                  />
                  <span>
                    Customer banner par click kare to linked perfumes khud Cart mein add ho jayein aur offer turant lag jaye
                  </span>
                </label>
              )}

              {offerSummaryText && (
                <div className="seller-banner-offer-live-pill">
                  <Sparkles size={14} />
                  <span>Active Rule Preview: {offerSummaryText}</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Action */}
        {(message || error) && (
          <div className={`seller-banner-toast ${error ? "is-error" : "is-success"}`}>
            {!error && <CheckCircle2 size={16} />}
            <span>{error || message}</span>
          </div>
        )}

        <div className="seller-banner-footer">
          <label className="seller-banner-switch">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm((cur) => ({ ...cur, active: e.target.checked }))}
            />
            <span>Save karte hi Home Page par Live dikhao</span>
          </label>

          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            {editingId && (
              <button type="button" className="seller-btn-secondary" onClick={resetForm}>
                Cancel Edit
              </button>
            )}
            <button type="submit" className="seller-banner-submit-btn" disabled={saving || uploading}>
              {editingId ? <Save size={15} /> : <Plus size={15} />}
              <span>
                {saving ? "Saving…" : editingId ? "Save Banner & Offer" : "Add Banner to Home Page"}
              </span>
            </button>
          </div>
        </div>
      </form>

      {/* Banners Queue */}
      <div className="seller-banner-card">
        <div className="seller-banner-step-head">
          <div className="seller-banner-step-title">
            <span>Aapke Uploaded Banners ({banners.length})</span>
          </div>
          <span className="seller-banner-step-hint">
            Order #1 se #{banners.length || 1} tak ek ke baad ek ghumenge
          </span>
        </div>

        {!loaded ? (
          <div className="seller-loading">Banners load ho rahe hain…</div>
        ) : banners.length === 0 ? (
          <div
            style={{
              padding: "28px 18px",
              textAlign: "center",
              background: "#faf7f0",
              border: "1px dashed #d5cab9",
              borderRadius: "12px",
              color: "#6e6255",
              fontSize: "13px",
            }}
          >
            Abhi koi banner add nahi hai. Upar step 1 mein apna pehla banner photo upload karein!
          </div>
        ) : (
          <div className="seller-banner-queue-list">
            {banners.map((banner, idx) => {
              const state = getHeroBannerScheduleState(banner);
              const stateColors: Record<typeof state, { bg: string; color: string; label: string }> = {
                live: { bg: "#edf7ed", color: "#1e5b27", label: "● Live" },
                scheduled: { bg: "#eef2ff", color: "#1d4ed8", label: "🕒 Scheduled" },
                expired: { bg: "#fef2f2", color: "#991b1b", label: "⌛ Time Over" },
                paused: { bg: "#f3f1ed", color: "#6b6257", label: "⏸ Paused" },
              };
              const st = stateColors[state];
              const offerLabel = formatBannerOfferSummary(banner.offer, products);
              return (
                <div key={banner.id} className="seller-banner-queue-item">
                  <div className="seller-banner-thumb">
                    <span className="seller-banner-order-badge">#{idx + 1}</span>
                    <Image
                      src={banner.imageUrl}
                      alt={`Banner ${idx + 1}`}
                      fill
                      unoptimized
                      style={{ objectFit: "cover" }}
                    />
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: "5px", minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                      <strong style={{ fontSize: "14px", color: "#1f1a14" }}>Banner #{idx + 1}</strong>
                      <span
                        style={{
                          fontSize: "11px",
                          fontWeight: 700,
                          padding: "2px 9px",
                          borderRadius: "9999px",
                          background: st.bg,
                          color: st.color,
                        }}
                      >
                        {st.label}
                      </span>
                      <span
                        style={{
                          fontSize: "11px",
                          fontWeight: 700,
                          padding: "2px 9px",
                          borderRadius: "6px",
                          background: "#f4ede1",
                          color: "#764f25",
                        }}
                      >
                        ⏱ {banner.durationSeconds}s har round mein
                      </span>
                      {offerLabel && (
                        <span
                          style={{
                            fontSize: "11px",
                            fontWeight: 700,
                            padding: "2px 9px",
                            borderRadius: "6px",
                            background: "#edf7ed",
                            color: "#1e5b27",
                            border: "1px solid #c3e2c3",
                          }}
                        >
                          🎁 {offerLabel}
                        </span>
                      )}
                    </div>
                    {(banner.startsAt || banner.endsAt) && (
                      <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", fontSize: "11.5px", color: "#786d5f" }}>
                        {banner.startsAt && <span>Start: {formatDmyDateTime(banner.startsAt)}</span>}
                        {banner.endsAt && <span>End: {formatDmyDateTime(banner.endsAt)}</span>}
                      </div>
                    )}
                  </div>

                  <div className="seller-banner-actions">
                    <button
                      type="button"
                      className="seller-banner-act-btn"
                      disabled={busyId === banner.id || idx === 0}
                      onClick={() => void moveBanner(banner, "up")}
                      title="Upar le jayein"
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      type="button"
                      className="seller-banner-act-btn"
                      disabled={busyId === banner.id || idx === banners.length - 1}
                      onClick={() => void moveBanner(banner, "down")}
                      title="Niche le jayein"
                    >
                      <ArrowDown size={13} />
                    </button>
                    <button
                      type="button"
                      className="seller-banner-act-btn"
                      disabled={busyId === banner.id}
                      onClick={() => void toggleActive(banner)}
                    >
                      {banner.active ? <Pause size={12} /> : <Play size={12} />}
                      <span>{banner.active ? "Pause" : "Live Karein"}</span>
                    </button>
                    <button
                      type="button"
                      className="seller-banner-act-btn is-edit"
                      onClick={() => startEdit(banner)}
                    >
                      <Pencil size={12} />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      className="seller-banner-act-btn is-delete"
                      disabled={busyId === banner.id}
                      onClick={() => void deleteBanner(banner)}
                      aria-label="Delete banner"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
