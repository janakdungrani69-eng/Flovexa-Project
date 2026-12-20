import type { Metadata } from "next";
import JsonLd from "@/components/json-ld";
import Storefront from "@/components/storefront";
import { getProducts, getStorefrontMetrics } from "@/lib/catalog";
import { canonicalUrl } from "@/lib/seo";
import { getStorefrontContent } from "@/lib/storefront-content-server";
import { getHeroBannerSnapshot } from "@/lib/hero-banners-server";
import { getReviewsShowcaseConfig } from "@/lib/reviews-config-server";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Flovexa — Luxury Eau de Parfums | Official Store",
  description:
    "Official website of Flovexa. Discover luxury artisanal Eau de Parfums crafted in Surat, India with pure European extracts. Fast pan-India delivery.",
  keywords: [
    "Flovexa",
    "Flovexa Perfumes",
    "Flovexa Official",
    "Flovexa India",
    "Buy Perfume Online India",
    "Luxury Perfumes India",
    "Flovexa Fragrance",
    "Eau de Parfum India",
    "Pure fragrance oils India",
    "flovexa.in",
  ],
  alternates: { canonical: canonicalUrl("/") },
  openGraph: {
    title: "Flovexa — Luxury Artisanal Eau de Parfums",
    description:
      "Official website of Flovexa. Discover luxury artisanal Eau de Parfums crafted in India with pure European extracts.",
    url: canonicalUrl("/"),
    type: "website",
    siteName: "Flovexa",
    images: [
      {
        url: canonicalUrl("/icon.png"),
        width: 512,
        height: 512,
        alt: "Flovexa Luxury Perfumes",
      },
    ],
  },
  robots: { index: true, follow: true },
};

export default async function RootHomePage() {
  const [products, content, metrics, bannerSnapshot, reviewsConfig] = await Promise.all([
    getProducts(),
    getStorefrontContent(),
    getStorefrontMetrics(),
    getHeroBannerSnapshot(),
    getReviewsShowcaseConfig(),
  ]);
  const heroBanners = bannerSnapshot.banners;
  const initialNowMs = bannerSnapshot.nowMs;

  // Dynamic Sales Volume: Cached Supabase orders aggregated by product + baseline count
  const baseSales: Record<string, number> = {
    "flovexa-dhukan-eau-de-perfume-50ml": 384,
    "flovexa-aqua-blue-premium-fragrance-oil": 242,
    "flovexa-noir-royale-eau-de-parfum": 186,
  };

  // Attach dynamic real-time salesCount to each product
  const enrichedProducts = products.map((prod) => {
    const base = baseSales[prod.slug] || 120;
    const realByPid = metrics.salesByKey[prod.id] || 0;
    const realByName = metrics.salesByKey[prod.name.trim().toLowerCase()] || 0;
    const realSales = Math.max(realByPid, realByName);
    return {
      ...prod,
      salesCount: base + realSales,
    };
  });

  const featuredReviews = metrics.featuredReviews;

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "WebSite",
              "@id": `${canonicalUrl("/")}#website`,
              name: "Flovexa",
              alternateName: ["Flovexa Perfumes", "Flovexa Official Store", "Flovexa India", "flovexa.in"],
              url: canonicalUrl("/"),
              description: "Official luxury fragrance and customer shopping destination for Flovexa Perfumes.",
            },
            {
              "@type": "Organization",
              "@id": `${canonicalUrl("/")}#organization`,
              name: "Flovexa",
              legalName: "Flovexa Perfumes",
              url: canonicalUrl("/"),
              logo: canonicalUrl("/icon.png"),
            },
          ],
        }}
      />
      <Storefront
        products={enrichedProducts}
        categories={content.categories}
        settings={content.settings}
        featuredReviews={featuredReviews}
        reviewsConfig={reviewsConfig}
        heroBanners={heroBanners}
        initialNowMs={initialNowMs}
      />
    </>
  );
}
