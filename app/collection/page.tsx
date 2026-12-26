import type { Metadata } from "next";
import JsonLd from "@/components/json-ld";
import Storefront from "@/components/storefront";
import { attachSalesCounts, getProducts, getStorefrontMetrics } from "@/lib/catalog";
import { canonicalUrl } from "@/lib/seo";
import { getStorefrontContent } from "@/lib/storefront-content-server";
import { getHeroBannerSnapshot } from "@/lib/hero-banners-server";
import { getReviewsShowcaseConfig } from "@/lib/reviews-config-server";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "All Perfumes — Flovexa Luxury Fragrance Collection",
  description:
    "Explore the complete Flovexa fragrance archive. Browse all authentic luxury Eau de Parfums for Him, Her, and Unisex with instant cart & pan-India express delivery.",
  alternates: { canonical: canonicalUrl("/collection") },
  openGraph: {
    title: "All Perfumes — Flovexa Luxury Collection",
    description: "Browse the complete collection of Flovexa luxury Eau de Parfums.",
    url: canonicalUrl("/collection"),
    type: "website",
    siteName: "Flovexa Perfumes",
  },
  robots: { index: true, follow: true },
};

export default async function CollectionPage() {
  const [products, content, metrics, bannerSnapshot, reviewsConfig] = await Promise.all([
    getProducts(),
    getStorefrontContent(),
    getStorefrontMetrics(),
    getHeroBannerSnapshot(),
    getReviewsShowcaseConfig(),
  ]);

  const enrichedProducts = attachSalesCounts(products, metrics.salesByKey);

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: "All Perfumes — Flovexa Collection",
          url: canonicalUrl("/collection"),
          description: "Complete catalogue of Flovexa luxury Eau de Parfums.",
          mainEntity: {
            "@type": "ItemList",
            numberOfItems: enrichedProducts.length,
            itemListElement: enrichedProducts.map((product, idx) => ({
              "@type": "ListItem",
              position: idx + 1,
              url: canonicalUrl(`/products/${product.slug}`),
              name: product.name,
            })),
          },
        }}
      />
      <Storefront
        mode="collection"
        products={enrichedProducts}
        categories={content.categories}
        settings={content.settings}
        featuredReviews={metrics.featuredReviews}
        reviewsConfig={reviewsConfig}
        heroBanners={bannerSnapshot.banners}
        initialNowMs={bannerSnapshot.nowMs}
      />
    </>
  );
}
