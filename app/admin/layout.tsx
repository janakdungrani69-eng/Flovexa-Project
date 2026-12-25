import type { Metadata, Viewport } from "next";
import { AdminSwRegistrar } from "@/components/admin-pwa-controls";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: "#15120f",
};

export const metadata: Metadata = {
  title: {
    default: "Flovexa Admin",
    template: "%s | Flovexa Admin",
  },
  description: "Flovexa Executive Control Center — Live orders, coupons, sales analytics, and store operations.",
  applicationName: "Flovexa Admin",
  manifest: "/admin/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Flovexa Admin",
    statusBarStyle: "black-translucent",
  },
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <AdminSwRegistrar />
      {children}
    </>
  );
}
