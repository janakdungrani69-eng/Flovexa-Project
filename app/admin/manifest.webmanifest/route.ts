import { NextResponse } from "next/server";

export async function GET() {
  const manifest = {
    id: "/admin",
    name: "Flovexa Admin",
    short_name: "Flovexa Admin",
    description:
      "Flovexa Executive Control Center — Monitor live orders, sales analytics, exact-₹ coupons, sellers, and reviews on mobile.",
    start_url: "/admin?source=pwa",
    scope: "/admin",
    display: "standalone",
    orientation: "portrait",
    background_color: "#15120f",
    theme_color: "#15120f",
    categories: ["business", "shopping", "productivity"],
    icons: [
      {
        src: "/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
      {
        src: "/icon.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Live Orders",
        short_name: "Orders",
        description: "View and dispatch customer orders",
        url: "/admin?tab=orders",
        icons: [{ src: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
      },
      {
        name: "Create Coupon",
        short_name: "Coupons",
        description: "Create exact-₹ coupon codes",
        url: "/admin?tab=promotions",
        icons: [{ src: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
      },
      {
        name: "Sales & Graphs",
        short_name: "Sales",
        description: "View perfume & offer analytics",
        url: "/admin?tab=reports",
        icons: [{ src: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
      },
      {
        name: "Perfume Catalogue",
        short_name: "Products",
        description: "Manage perfumes and stock",
        url: "/admin?tab=products",
        icons: [{ src: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
      },
    ],
  };

  return NextResponse.json(manifest, {
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
