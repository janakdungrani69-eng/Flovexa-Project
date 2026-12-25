import type { Metadata, Viewport } from "next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { siteUrl } from "@/lib/seo";
import JsonLd from "@/components/json-ld";
import FloatingWhatsApp from "@/components/floating-whatsapp";
import BagReminderPopup from "@/components/bag-reminder-popup";
import "./globals.css";
import "./checkout.css";
import "./product-detail.css";
import "./operations.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#14110d",
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Flovexa Perfumes — Luxury Eau de Parfum | Scents That Stay",
    template: "%s | Flovexa Perfumes",
  },
  description:
    "Official website of Flovexa Perfumes. Shop long-lasting luxury Eau de Parfums crafted with pure European extracts. Express pan-India delivery & complimentary 10ml tester.",
  applicationName: "Flovexa Perfumes",
  authors: [{ name: "Flovexa Perfumes", url: siteUrl }],
  creator: "Flovexa Perfumes",
  publisher: "Flovexa Perfumes",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon-32x32.png", type: "image/png", sizes: "32x32" },
      { url: "/favicon-48x48.png", type: "image/png", sizes: "48x48" },
      { url: "/icon.png", type: "image/png", sizes: "512x512" },
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
    shortcut: ["/favicon.ico"],
  },
  manifest: "/site.webmanifest",
  verification: {
    google: [
      "LwmiJLqerPJvkf9ceFsTzovdSgqr19EaSwFIHtPXoMc",
      "20d9c24f02fb7094",
    ],
  },
  openGraph: {
    title: "Flovexa Perfumes — Luxury Eau de Parfum | Scents That Stay",
    description:
      "Official store of Flovexa Perfumes. Discover long-lasting luxury Eau de Parfums crafted in India with pure European extracts.",
    type: "website",
    locale: "en_IN",
    siteName: "Flovexa Perfumes",
    url: "/",
  },
  twitter: {
    card: "summary_large_image",
    title: "Flovexa Perfumes — Luxury Eau de Parfum | Scents That Stay",
    description:
      "Discover long-lasting luxury Eau de Parfums crafted with pure European extracts. Scents That Stay.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN">
      <head>
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="icon" href="/favicon-48x48.png" type="image/png" sizes="48x48" />
        <link rel="icon" href="/icon.svg" type="image/svg+xml" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" sizes="180x180" />
        <meta name="thumbnail" content={`${siteUrl}/products/flovexa-luxury-box.jpg`} />
      </head>
      <body>
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "WebSite",
                "@id": `${siteUrl}/#website`,
                name: "Flovexa Perfumes",
                alternateName: ["Flovexa", "Flovexa Official", "Flovexa India", "flovexa.in"],
                url: `${siteUrl}/`,
                inLanguage: "en-IN",
              },
              {
                "@type": "Organization",
                "@id": `${siteUrl}/#organization`,
                name: "Flovexa Perfumes",
                legalName: "Flovexa Perfumes",
                url: `${siteUrl}/`,
                logo: {
                  "@type": "ImageObject",
                  url: `${siteUrl}/icon.png`,
                  width: 512,
                  height: 512,
                },
                contactPoint: {
                  "@type": "ContactPoint",
                  telephone: "+91-9662765757",
                  contactType: "customer service",
                  areaServed: "IN",
                  availableLanguage: ["en", "hi", "gu"],
                },
                sameAs: ["https://www.instagram.com/flovexa_perfume"],
              },
            ],
          }}
        />
        {children}
        <BagReminderPopup />
        <FloatingWhatsApp />
        <SpeedInsights />
      </body>
    </html>
  );
}
