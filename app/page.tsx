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
  title: "Flovexa Perfumes — Luxury Eau de Parfum | Scents That Stay",
  description:
    "Official website of Flovexa Perfumes. Shop long-lasting luxury Eau de Parfums crafted with pure European extracts. Express pan-India delivery & complimentary 10ml tester.",
  keywords: [
    "Flovexa",
    "Flovexa Perfumes",
    "Flovexa Official",
    "Flovexa India",
    "Buy Perfume Online India",
    "Luxury Perfumes India",
    "Eau de Parfum India",
    "Long Lasting Perfumes",
    "flovexa.in",
  ],
  alternates: { canonical: canonicalUrl("/") },
  openGraph: {
    title: "Flovexa Perfumes — Luxury Eau de Parfum | Scents That Stay",
    description:
      "Official website of Flovexa Perfumes. Shop long-lasting luxury Eau de Parfums crafted with pure European extracts.",
    url: canonicalUrl("/"),
    type: "website",
    siteName: "Flovexa Perfumes",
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
  const ratedReviews = featuredReviews.filter((r) => typeof r.rating === "number" && r.rating > 0);
  const avgRating =
    ratedReviews.length > 0
      ? Number((ratedReviews.reduce((sum, r) => sum + r.rating, 0) / ratedReviews.length).toFixed(1))
      : 0;

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "WebSite",
              "@id": `${canonicalUrl("/")}#website`,
              name: "Flovexa Perfumes",
              alternateName: ["Flovexa", "Flovexa Official Store", "Flovexa India", "flovexa.in"],
              url: canonicalUrl("/"),
              description: "Official luxury Eau de Parfum store — Scents That Stay.",
            },
            {
              "@type": "WebPage",
              "@id": `${canonicalUrl("/")}#webpage`,
              url: canonicalUrl("/"),
              name: "Flovexa Perfumes — Luxury Eau de Parfum | Scents That Stay",
              thumbnailUrl: canonicalUrl("/products/flovexa-luxury-box.jpg"),
              primaryImageOfPage: canonicalUrl("/products/flovexa-luxury-box.jpg"),
            },
            {
              "@type": "OnlineStore",
              "@id": `${canonicalUrl("/")}#organization`,
              name: "Flovexa Perfumes",
              legalName: "Flovexa Perfumes",
              url: canonicalUrl("/"),
              logo: canonicalUrl("/icon.png"),
              image: [
                canonicalUrl("/products/flovexa-luxury-box.jpg"),
                canonicalUrl("/opengraph-image"),
              ],
              telephone: "+91-9662765757",
              priceRange: "₹₹",
              address: {
                "@type": "PostalAddress",
                streetAddress: "21, Ramdev Row-House Shopping, Rajmandir Rd",
                addressLocality: "Surat",
                addressRegion: "GJ",
                postalCode: "395006",
                addressCountry: "IN",
              },
              ...(ratedReviews.length > 0
                ? {
                    aggregateRating: {
                      "@type": "AggregateRating",
                      ratingValue: avgRating,
                      reviewCount: ratedReviews.length,
                      bestRating: 5,
                      worstRating: 1,
                    },
                  }
                : {}),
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
