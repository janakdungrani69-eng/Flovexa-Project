export const DEFAULT_COURIER = "Mahavir Express";
export const SELF_DELIVERY_CARRIER = "Hand Delivery (Self)";
export const MAHAVIR_TRACKING_PORTAL = "https://shreemahavircourier.com/";

/**
 * Checks whether the given carrier name represents direct hand-to-hand / self delivery
 * (which does not use a courier tracking ID).
 */
export function isSelfDeliveryCarrier(carrier?: string | null): boolean {
  const normalized = (carrier || "").trim().toLowerCase();
  if (!normalized) return false;
  return (
    normalized === SELF_DELIVERY_CARRIER.toLowerCase() ||
    normalized.includes("hand delivery") ||
    normalized.includes("hand-to-hand") ||
    normalized.includes("self delivery") ||
    normalized === "self"
  );
}

/**
 * Returns the customer-facing tracking URL for a courier consignment,
 * or an empty string for self / hand-to-hand deliveries.
 */
export function buildTrackingUrl(carrier: string = DEFAULT_COURIER, trackingNumber?: string | null): string {
  if (isSelfDeliveryCarrier(carrier)) return "";
  const normCarrier = (carrier || "").toLowerCase();
  if (normCarrier.includes("mahavir") || normCarrier.includes("shree")) {
    return trackingNumber
      ? `${MAHAVIR_TRACKING_PORTAL}?cn=${encodeURIComponent(trackingNumber)}`
      : MAHAVIR_TRACKING_PORTAL;
  }
  return trackingNumber ? MAHAVIR_TRACKING_PORTAL : "";
}
