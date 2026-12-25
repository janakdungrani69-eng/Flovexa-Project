import { renderFlovexaBrandImage } from "@/lib/render-og-image";

export const runtime = "nodejs";
export const alt = "Flovexa Perfumes — Luxury Eau de Parfum | Scents That Stay";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default async function OpenGraphImage() {
  return renderFlovexaBrandImage();
}
