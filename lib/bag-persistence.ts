export const BAG_STORAGE_KEY = "flovexa-cart";
export const BAG_REMINDER_KEY = "flovexa-bag-reminder-v1";
export const BAG_SESSION_TOUCH_KEY = "flovexa_bag_touched_session_v1";

export const BAG_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
export const MAX_BAG_POPUPS_PER_CYCLE = 2;

export type BagCartItem = {
  productId: string;
  quantity: number;
  variantId?: string;
  size?: string;
  isGift?: boolean;
  addedAt?: number;
  name?: string;
  pricePaise?: number;
  imageUrl?: string | null;
};

export type BagReminderState = {
  cycleStartedAt: number;
  shownCount: number;
  lastShownAt: number;
};

export type DueBagReminder = {
  reminderNumber: 1 | 2;
  totalReminders: 2;
  items: BagCartItem[];
  remainingLabel: string;
  expiresAt: number;
};

export function markBagSessionActivity(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(BAG_SESSION_TOUCH_KEY, "1");
  } catch {}
}

function wasBagTouchedThisSession(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(BAG_SESSION_TOUCH_KEY) === "1";
  } catch {
    return false;
  }
}

export function clearBagCompletely(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(BAG_STORAGE_KEY);
    window.localStorage.removeItem(BAG_REMINDER_KEY);
  } catch {}
}

export function normalizeBagItems(raw: unknown, now = Date.now()): {
  items: BagCartItem[];
  expiredCount: number;
  mutated: boolean;
} {
  if (!Array.isArray(raw)) {
    return { items: [], expiredCount: 0, mutated: false };
  }

  let expiredCount = 0;
  let mutated = false;
  const kept: BagCartItem[] = [];

  for (const entry of raw) {
    if (!entry || typeof entry !== "object") {
      mutated = true;
      continue;
    }
    const candidate = entry as BagCartItem;
    if (!candidate.productId || typeof candidate.productId !== "string") {
      mutated = true;
      continue;
    }
    const qty = Number(candidate.quantity) || 0;
    if (qty <= 0) {
      mutated = true;
      continue;
    }

    const validAddedAt =
      typeof candidate.addedAt === "number" && Number.isFinite(candidate.addedAt) && candidate.addedAt > 0
        ? candidate.addedAt
        : now;

    if (validAddedAt !== candidate.addedAt) {
      mutated = true;
    }

    if (now - validAddedAt >= BAG_EXPIRY_MS) {
      expiredCount += 1;
      mutated = true;
      continue;
    }

    kept.push({
      ...candidate,
      quantity: qty,
      addedAt: validAddedAt,
    });
  }

  // Never leave orphan complimentary gift items once paid fragrances expire
  const hasPaidItems = kept.some((it) => !it.isGift && it.productId !== "free-10ml-gift");
  const finalItems = hasPaidItems ? kept : [];
  if (!hasPaidItems && kept.length > 0) {
    mutated = true;
  }

  return { items: finalItems, expiredCount, mutated };
}

export function readValidBag(now = Date.now()): { items: BagCartItem[]; expiredCount: number } {
  if (typeof window === "undefined") {
    return { items: [], expiredCount: 0 };
  }

  try {
    const rawStr = window.localStorage.getItem(BAG_STORAGE_KEY);
    if (!rawStr) {
      window.localStorage.removeItem(BAG_REMINDER_KEY);
      return { items: [], expiredCount: 0 };
    }
    const parsed = JSON.parse(rawStr);
    const { items, expiredCount, mutated } = normalizeBagItems(parsed, now);

    if (mutated) {
      if (items.length === 0) {
        clearBagCompletely();
      } else {
        window.localStorage.setItem(BAG_STORAGE_KEY, JSON.stringify(items));
      }
    }

    return { items, expiredCount };
  } catch {
    return { items: [], expiredCount: 0 };
  }
}

export function writeValidBag(items: BagCartItem[], now = Date.now()): BagCartItem[] {
  const { items: normalized } = normalizeBagItems(items, now);
  if (typeof window !== "undefined") {
    try {
      if (normalized.length === 0) {
        clearBagCompletely();
      } else {
        window.localStorage.setItem(BAG_STORAGE_KEY, JSON.stringify(normalized));
      }
    } catch {}
  }
  return normalized;
}

export function getRemainingBagTimeLabel(items: BagCartItem[], now = Date.now()): string {
  const paid = items.filter((it) => !it.isGift && it.productId !== "free-10ml-gift");
  if (paid.length === 0) return "";
  const earliest = Math.min(...paid.map((it) => it.addedAt ?? now));
  const remainingMs = Math.max(0, earliest + BAG_EXPIRY_MS - now);
  const totalHours = Math.ceil(remainingMs / (60 * 60 * 1000));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days >= 1) {
    return hours > 0 ? `${days}d ${hours}h left` : `${days} day${days > 1 ? "s" : ""} left`;
  }
  return `${Math.max(1, totalHours)}h left`;
}

export function checkBagReminderDue(now = Date.now()): DueBagReminder | null {
  if (typeof window === "undefined") return null;

  const { items } = readValidBag(now);
  const paidItems = items.filter((it) => !it.isGift && it.productId !== "free-10ml-gift");
  if (paidItems.length === 0) return null;

  const cycleStartedAt = Math.min(...paidItems.map((it) => it.addedAt ?? now));
  const expiresAt = cycleStartedAt + BAG_EXPIRY_MS;
  const elapsed = now - cycleStartedAt;
  if (elapsed >= BAG_EXPIRY_MS) return null;

  let state: BagReminderState = { cycleStartedAt, shownCount: 0, lastShownAt: 0 };
  try {
    const rawState = window.localStorage.getItem(BAG_REMINDER_KEY);
    if (rawState) {
      const parsed = JSON.parse(rawState) as Partial<BagReminderState>;
      if (
        typeof parsed.cycleStartedAt === "number" &&
        Math.abs(parsed.cycleStartedAt - cycleStartedAt) <= 120_000
      ) {
        state = {
          cycleStartedAt: parsed.cycleStartedAt,
          shownCount: Number(parsed.shownCount) || 0,
          lastShownAt: Number(parsed.lastShownAt) || 0,
        };
      }
    }
  } catch {}

  if (state.shownCount >= MAX_BAG_POPUPS_PER_CYCLE) {
    return null;
  }

  const touchedNow = wasBagTouchedThisSession();
  const remainingLabel = getRemainingBagTimeLabel(paidItems, now);

  // Reminder 1 of 2: Show on a return visit (new session after adding) OR once 12 hours have elapsed
  if (state.shownCount === 0) {
    const dueByReturn = !touchedNow && elapsed >= 5_000;
    const dueByTime = elapsed >= 12 * 60 * 60 * 1000;
    if (dueByReturn || dueByTime) {
      return {
        reminderNumber: 1,
        totalReminders: 2,
        items: paidItems,
        remainingLabel,
        expiresAt,
      };
    }
    return null;
  }

  // Reminder 2 of 2 (Final Warning before 7-day bag auto-expiry):
  // Fires in the second half of the 7-day window (>= Day 3.5) and at least 24h after Reminder 1
  if (state.shownCount === 1) {
    const sinceLast = now - state.lastShownAt;
    const inSecondHalf = elapsed >= 3.5 * 24 * 60 * 60 * 1000;
    if (inSecondHalf && sinceLast >= 24 * 60 * 60 * 1000) {
      return {
        reminderNumber: 2,
        totalReminders: 2,
        items: paidItems,
        remainingLabel,
        expiresAt,
      };
    }
  }

  return null;
}

export function markBagReminderShown(now = Date.now()): void {
  if (typeof window === "undefined") return;
  const { items } = readValidBag(now);
  const paidItems = items.filter((it) => !it.isGift && it.productId !== "free-10ml-gift");
  if (paidItems.length === 0) return;

  const cycleStartedAt = Math.min(...paidItems.map((it) => it.addedAt ?? now));
  let prevCount = 0;

  try {
    const rawState = window.localStorage.getItem(BAG_REMINDER_KEY);
    if (rawState) {
      const parsed = JSON.parse(rawState) as Partial<BagReminderState>;
      if (
        typeof parsed.cycleStartedAt === "number" &&
        Math.abs(parsed.cycleStartedAt - cycleStartedAt) <= 120_000
      ) {
        prevCount = Number(parsed.shownCount) || 0;
      }
    }
    const nextState: BagReminderState = {
      cycleStartedAt,
      shownCount: Math.min(MAX_BAG_POPUPS_PER_CYCLE, prevCount + 1),
      lastShownAt: now,
    };
    window.localStorage.setItem(BAG_REMINDER_KEY, JSON.stringify(nextState));
  } catch {}
}
