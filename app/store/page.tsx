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
  title: "Flovexa Perfumes — Official Customer Store | Luxury Perfumes India",
  description: "Official customer storefront for Flovexa luxury Eau de Parfums. 100% authentic, long-lasting luxury perfumes crafted in India with fast pan-India delivery.",
  keywords: [
    "Flovexa",
    "Flovexa Store",
    "Flovexa Customer Store",
    "Flovexa Perfumes",
    "Flovexa Fragrance",
    "Buy Perfume Online India",
    "Luxury Perfumes India",
    "Flovexa Official Store",
    "Flovexa Buyer Store",
    "Eau de Parfum India",
    "Pure fragrance oils India",
  ],
  alternates: { canonical: canonicalUrl("/") },
  openGraph: {
    title: "Flovexa Perfumes — Official Customer Store",
    description: "Shop official Flovexa luxury Eau de Parfums. 100% authentic long-lasting perfumes.",
    url: canonicalUrl("/store"),
    type: "website",
  },
  robots: { index: true, follow: true },
};

export default async function StorePage() {
  // Browsing is public - buyers can view all products without login
  const [products, content, metrics, bannerSnapshot, reviewsConfig] = await Promise.all([
    getProducts(),
    getStorefrontContent(),
    getStorefrontMetrics(),
    getHeroBannerSnapshot(),
    getReviewsShowcaseConfig(),
  ]);
  const heroBanners = bannerSnapshot.banners;
  const initialNowMs = bannerSnapshot.nowMs;
  const featuredReviews = metrics.featuredReviews;

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "WebSite",
              name: "Flovexa",
              alternateName: ["Flovexa Perfumes", "Flovexa Official Store", "Flovexa Store", "Flovexa Fragrance"],
              url: canonicalUrl("/"),
              description: "Flovexa official luxury fragrance and customer shopping destination in India.",
            },
            {
              "@type": "Organization",
              name: "Flovexa",
              legalName: "Flovexa Perfumes",
              url: canonicalUrl("/"),
              logo: canonicalUrl("/icon.png"),
            },
          ],
        }}
      />
      <Storefront
        products={products}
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
