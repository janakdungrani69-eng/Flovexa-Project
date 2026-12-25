"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Clock, ShoppingBag, Sparkles, X } from "lucide-react";
import {
  checkBagReminderDue,
  markBagReminderShown,
  readValidBag,
  type DueBagReminder,
} from "@/lib/bag-persistence";

const money = (paise: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(
    paise / 100
  );

export default function BagReminderPopup() {
  const pathname = usePathname();
  const [reminder, setReminder] = useState<DueBagReminder | null>(null);

  const isHiddenRoute =
    !pathname ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/seller") ||
    pathname.startsWith("/checkout") ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/signup");

  useEffect(() => {
    if (isHiddenRoute) return;

    const evaluateBag = () => {
      const { expiredCount } = readValidBag();
      if (expiredCount > 0) {
        window.dispatchEvent(new Event("flovexa-cart-updated"));
      }
      const due = checkBagReminderDue();
      if (due) {
        markBagReminderShown();
        setReminder(due);
      }
    };

    const initialTimer = window.setTimeout(evaluateBag, 1400);
    const interval = window.setInterval(evaluateBag, 60_000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
    };
  }, [isHiddenRoute]);

  if (isHiddenRoute || !reminder) return null;

  const totalBottles = reminder.items.reduce((sum, it) => sum + (it.quantity || 1), 0);
  const checkoutPayload = encodeURIComponent(
    JSON.stringify(
      reminder.items.map((it) => ({
        productId: it.productId,
        variantId: it.variantId,
        size: it.size,
        quantity: it.quantity,
      }))
    )
  );

  return (
    <div
      className="bag-reminder-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping Bag Order Reminder"
      onClick={() => setReminder(null)}
    >
      <div className="bag-reminder-card" onClick={(e) => e.stopPropagation()}>
        <div className="bag-reminder-head">
          <div className="bag-reminder-badge">
            <Sparkles size={13} />
            <span>
              {reminder.reminderNumber === 2
                ? "FINAL REMINDER (2 / 2) · EXPIRING SOON"
                : "BAG REMINDER (1 / 2)"}
            </span>
          </div>
          <button
            type="button"
            className="bag-reminder-close"
            onClick={() => setReminder(null)}
            aria-label="Close reminder"
          >
            <X size={18} />
          </button>
        </div>

        <div className="bag-reminder-body">
          <div className="bag-reminder-hero">
            <div className="bag-reminder-icon">
              <ShoppingBag size={22} />
            </div>
            <div>
              <h3>Complete Your Perfume Order</h3>
              <p>
                Aapke Add to Bag me <b>{totalBottles} perfume{totalBottles > 1 ? "s" : ""}</b> ready hain.
                Bag ke items 7 din baad automatically remove ho jaate hain — abhi order confirm karein.
              </p>
            </div>
          </div>

          <div className="bag-reminder-timer">
            <Clock size={14} />
            <span>
              7-Day Bag Reserve: <b>{reminder.remainingLabel}</b> (uske baad bag se nikal jayega)
            </span>
          </div>

          <div className="bag-reminder-items">
            {reminder.items.map((item, idx) => (
              <div key={`${item.productId}-${idx}`} className="bag-reminder-item-row">
                <div>
                  <b>{item.name || "Flovexa Signature Perfume"}</b>
                  <small>
                    {item.size ? `${item.size} · ` : ""}Qty {item.quantity}
                  </small>
                </div>
                {item.pricePaise ? <strong>{money(item.pricePaise * item.quantity)}</strong> : null}
              </div>
            ))}
          </div>

          <div className="bag-reminder-actions">
            <Link
              href={`/checkout?items=${checkoutPayload}`}
              className="bag-reminder-cta"
              onClick={() => setReminder(null)}
            >
              Order Now · Checkout <ArrowRight size={16} />
            </Link>
            <button
              type="button"
              className="bag-reminder-later"
              onClick={() => setReminder(null)}
            >
              Baad Me Dekhege
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
