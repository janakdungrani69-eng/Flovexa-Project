import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { canonicalUrl, noIndexMetadata } from "@/lib/seo";

const pages = {
  shipping: {
    title: "Shipping & delivery",
    label: "DELIVERY",
    description: "Pan-India insured shipping via Mahavir Express and local hand-to-hand delivery from Flovexa Perfumes, Surat.",
  },
  returns: {
    title: "Returns & refunds",
    label: "ORDER CARE",
    description: "24-hour order cancellation window, strict no-return fragrance policy, and 24-hour transit damage protection.",
  },
  contact: {
    title: "Contact us",
    label: "WE’RE HERE TO HELP",
    description: "Reach Flovexa Perfumes concierge in Surat (+91 96627 65757 · flovexaenterprises@gmail.com).",
  },
  privacy: {
    title: "Privacy policy",
    label: "YOUR PRIVACY",
    description: "How Flovexa Perfumes protects your personal contact, delivery address, and Razorpay payment information.",
  },
  terms: {
    title: "Terms of service",
    label: "THE DETAILS",
    description: "Terms of service for ordering luxury perfumes and fragrance oils from Flovexa Perfumes.",
  },
  about: {
    title: "Our story",
    label: "FLOVEXA PERFUMES",
    description: "Discover Flovexa® Parfum — luxury Eau de Parfums and pure concentrated fragrance oils crafted in Surat, India.",
  },
} as const;

type PageSlug = keyof typeof pages;

export function generateStaticParams() {
  return Object.keys(pages).map((slug) => ({ slug }));
}

export function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  return params.then(({ slug }) => {
    if (!(slug in pages)) return noIndexMetadata("Page not found", true);
    const page = pages[slug as PageSlug];
    return {
      title: page.title,
      description: page.description,
      alternates: { canonical: canonicalUrl(`/${slug}`) },
      robots: { index: true, follow: true },
    };
  });
}

export default async function InformationPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!(slug in pages)) notFound();
  const page = pages[slug as PageSlug];

  return <main className="orders-page">
    <header className="checkout-header"><Link href="/store" className="checkout-back">← Back to Flovexa</Link><Link href="/store" className="wordmark">FLOVEXA<span>PERFUMES</span></Link><span className="secure-label">INFORMATION</span></header>
    <section className="orders-content">
      <span className="eyebrow">{page.label}</span>
      <h1>{page.title}</h1>
      {slug === "returns" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px", marginTop: "16px", lineHeight: "1.8", color: "#50473e", fontSize: "12px" }}>
          <p>
            <strong>1. Cancellation Window (Within 24 Hours Only):</strong>
            <br />
            Customers can cancel their perfume order directly from their account dashboard within <strong>24 hours</strong> of placing the order. Once 24 hours have elapsed, the order enters active bottling and packaging at our atelier and cannot be cancelled.
          </p>
          <p>
            <strong>2. Strict No-Return Policy:</strong>
            <br />
            Due to the intimate personal nature of fine fragrance extracts, attars, and sealed crystal flacons, Flovexa Perfumes maintains a strict <strong>No-Return Policy</strong> once an order has been dispatched or delivered. We do not accept returns or exchanges.
          </p>
          <p>
            <strong>3. Transit Protection &amp; Broken Seal Claims:</strong>
            <br />
            All packages are dispatched via <strong>Priority Insured Express Logistics</strong> in tamper-evident packaging. In the rare event of transit damage or shattered glass during shipment, notify our concierge within 24 hours of delivery with photographic parcel proof for an immediate replacement.
          </p>
        </div>
      ) : slug === "contact" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "18px", marginTop: "18px", lineHeight: "1.7", color: "#453c33", fontSize: "13px" }}>
          <p>
            Have a question regarding our artisanal fragrance formulations, batch curation, bespoke gifting, or an existing order? Our concierge is at your service.
          </p>

          <div style={{
            background: "#fffdf9",
            border: "1px solid #e8decb",
            borderRadius: "10px",
            padding: "20px 24px",
            display: "flex",
            flexDirection: "column",
            gap: "14px"
          }}>
            <div>
              <strong style={{ display: "block", fontSize: "11px", letterSpacing: "0.12em", textTransform: "uppercase", color: "#927b68", marginBottom: "4px" }}>
                Registered Office &amp; Atelier
              </strong>
              <div style={{ fontSize: "14px", fontWeight: 700, color: "#1f1812", letterSpacing: "0.05em" }}>
                FLOVEXA® PARFUM
                <span style={{ display: "block", fontSize: "10.5px", letterSpacing: "0.22em", color: "#aa8050", fontWeight: 600, marginTop: "2px" }}>
                  SCENTS THAT STAY
                </span>
              </div>
              <div style={{ color: "#564b40", marginTop: "4px" }}>
                <strong>Packed &amp; Marketed by:</strong> FLOVEXA<br />
                <strong>Address:</strong> Surat, Gujarat – 395006<br />
                <span style={{ fontSize: "11px", color: "#7a6e60" }}>
                  21, Ramdev Row-House Shopping, Opp. Shivdhara Society, Rajmandir Road
                </span>
              </div>
            </div>

            <div style={{ borderTop: "1px solid #f0e6d6", paddingTop: "12px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "12px" }}>
              <div>
                <strong style={{ display: "block", fontSize: "11px", letterSpacing: "0.08em", textTransform: "uppercase", color: "#927b68", marginBottom: "2px" }}>
                  Customer Helpline / Phone
                </strong>
                <a href="tel:+919662765757" style={{ color: "#74512e", fontWeight: 600, textDecoration: "none" }}>
                  +91 96627 65757
                </a>
              </div>
              <div>
                <strong style={{ display: "block", fontSize: "11px", letterSpacing: "0.08em", textTransform: "uppercase", color: "#927b68", marginBottom: "2px" }}>
                  Official Email
                </strong>
                <a href="mailto:flovexaenterprises@gmail.com" style={{ color: "#74512e", fontWeight: 600, textDecoration: "none" }}>
                  flovexaenterprises@gmail.com
                </a>
              </div>
              <div>
                <strong style={{ display: "block", fontSize: "11px", letterSpacing: "0.08em", textTransform: "uppercase", color: "#927b68", marginBottom: "2px" }}>
                  Official Instagram
                </strong>
                <a href="https://www.instagram.com/flovexa_perfume" target="_blank" rel="noreferrer" style={{ color: "#74512e", fontWeight: 600, textDecoration: "none" }}>
                  @flovexa_perfume ↗
                </a>
              </div>
              <div>
                <strong style={{ display: "block", fontSize: "11px", letterSpacing: "0.08em", textTransform: "uppercase", color: "#927b68", marginBottom: "2px" }}>
                  Concierge Operating Hours
                </strong>
                <span style={{ color: "#564b40" }}>
                  Mon – Sat · 10:00 AM – 7:00 PM IST
                </span>
              </div>
            </div>

            <div style={{ borderTop: "1px solid #f0e6d6", paddingTop: "12px" }}>
              <a
                href="https://wa.me/919662765757?text=Hello%20Flovexa%20Concierge,%20I%20have%20an%20inquiry%20regarding%20my%20perfume%20order"
                target="_blank"
                rel="noreferrer"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "8px",
                  background: "#25d366",
                  color: "#fff",
                  fontWeight: 600,
                  fontSize: "12.5px",
                  padding: "10px 18px",
                  borderRadius: "6px",
                  textDecoration: "none"
                }}
              >
                💬 Chat with Concierge on WhatsApp (+91 96627 65757)
              </a>
            </div>
          </div>
        </div>
      ) : slug === "shipping" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px", marginTop: "16px", lineHeight: "1.8", color: "#50473e", fontSize: "12.5px" }}>
          <p>
            <strong>1. Dispatch Timeline:</strong>
            <br />
            Every confirmed prepaid order is carefully hand-packed at our Surat atelier (Surat, Gujarat – 395006) in protective tamper-evident luxury packaging and dispatched within <strong>24–48 business hours</strong>.
          </p>
          <p>
            <strong>2. Pan-India Courier Partner (Mahavir Express):</strong>
            <br />
            Outstation orders across India are shipped via <strong>Mahavir Express</strong>. Once dispatched, your consignment tracking ID is shared by email and updated live in your <Link href="/account" style={{ color: "#8a6639", textDecoration: "underline" }}>Customer Account</Link> and <Link href="/orders" style={{ color: "#8a6639", textDecoration: "underline" }}>Order Tracking</Link> page. Estimated delivery is <strong>2–5 business days</strong> depending on destination pin code.
          </p>
          <p>
            <strong>3. Local Hand-to-Hand Delivery (Surat):</strong>
            <br />
            Eligible nearby orders within Surat may be delivered directly hand-to-hand by our team without requiring a courier tracking number, and confirmed as delivered once handed over.
          </p>
          <p>
            <strong>4. Consolidated Combo Packaging:</strong>
            <br />
            Multi-bottle orders are packed together in a single insured presentation parcel to prevent transit breakage.
          </p>
        </div>
      ) : slug === "privacy" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px", marginTop: "16px", lineHeight: "1.8", color: "#50473e", fontSize: "12.5px" }}>
          <p>
            <strong>1. Information We Collect:</strong>
            <br />
            When you create an account or place an order on Flovexa, we collect your name, email address, phone number, and delivery address solely to process orders, arrange courier/hand delivery, and provide order support.
          </p>
          <p>
            <strong>2. Payment Security (Razorpay):</strong>
            <br />
            All online payments are processed securely through <strong>Razorpay</strong>. Flovexa never stores your card numbers, CVV, netbanking credentials, or UPI PINs on our servers.
          </p>
          <p>
            <strong>3. Data Sharing &amp; Storage:</strong>
            <br />
            Your shipping details are shared only with our delivery partner (such as Mahavir Express) to complete your delivery. We never sell or rent customer data to third parties.
          </p>
          <p>
            <strong>4. Contact for Privacy Requests:</strong>
            <br />
            To update or request deletion of your account information, write to <a href="mailto:flovexaenterprises@gmail.com" style={{ color: "#8a6639", textDecoration: "underline" }}>flovexaenterprises@gmail.com</a> or call <a href="tel:+919662765757" style={{ color: "#8a6639", textDecoration: "underline" }}>+91 96627 65757</a>.
          </p>
        </div>
      ) : slug === "terms" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px", marginTop: "16px", lineHeight: "1.8", color: "#50473e", fontSize: "12.5px" }}>
          <p>
            <strong>1. Online Prepaid Orders Only:</strong>
            <br />
            Flovexa accepts confirmed prepaid online payments via Razorpay (UPI, cards, netbanking). Cash on Delivery (COD) is currently not offered. Prices displayed are in Indian Rupees (INR) and inclusive of applicable GST unless stated otherwise at checkout.
          </p>
          <p>
            <strong>2. Order Acceptance &amp; Cancellations:</strong>
            <br />
            Orders may be cancelled within <strong>24 hours</strong> of placement prior to dispatch from your <Link href="/account" style={{ color: "#8a6639", textDecoration: "underline" }}>Customer Account</Link>. Once packed or handed over for delivery, orders cannot be cancelled.
          </p>
          <p>
            <strong>3. Returns &amp; Transit Damage:</strong>
            <br />
            Due to fragrance hygiene and sealed-flacon standards, all fine fragrance sales are final once dispatched. In case of transit glass breakage or leakage, share parcel photos within 24 hours of delivery with our concierge at <a href="mailto:flovexaenterprises@gmail.com" style={{ color: "#8a6639", textDecoration: "underline" }}>flovexaenterprises@gmail.com</a> or WhatsApp <a href="https://wa.me/919662765757" target="_blank" rel="noreferrer" style={{ color: "#8a6639", textDecoration: "underline" }}>+91 96627 65757</a> for a replacement.
          </p>
          <p>
            <strong>4. Governing Law:</strong>
            <br />
            Operated by <strong>FLOVEXA® PARFUM</strong> (21, Ramdev Row-House Shopping, Opp. Shivdhara Society, Rajmandir Road, Surat – 395006, Gujarat, India). All disputes are subject to Surat, Gujarat jurisdiction.
          </p>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px", marginTop: "16px", lineHeight: "1.8", color: "#50473e", fontSize: "12.5px" }}>
          <p>
            <strong>FLOVEXA® PARFUM — SCENTS THAT STAY:</strong>
            <br />
            Crafted in Surat, Gujarat, Flovexa composes artisanal Eau de Parfums and 100% pure concentrated fragrance oils formulated with fine European extracts for enduring sillage in Indian weather.
          </p>
          <p>
            <strong>Our Craft &amp; Promise:</strong>
            <br />
            Every flacon is bottled with care at our Surat atelier (21, Ramdev Row-House Shopping, Opp. Shivdhara Society, Rajmandir Road, Surat – 395006), packed in signature presentation boxes, and delivered across India with insured tracking.
          </p>
          <p>
            Explore our latest collection or reach our fragrance concierge on WhatsApp at{" "}
            <a href="https://wa.me/919662765757" target="_blank" rel="noreferrer" style={{ color: "#8a6639", textDecoration: "underline" }}>
              +91 96627 65757
            </a>{" "}
            or Instagram{" "}
            <a href="https://www.instagram.com/flovexa_perfume" target="_blank" rel="noreferrer" style={{ color: "#8a6639", textDecoration: "underline" }}>
              @flovexa_perfume
            </a>.
          </p>
        </div>
      )}
      <div style={{ marginTop: "24px" }}>
        <Link className="primary-button" href="/store">Return to the collection</Link>
      </div>
    </section>
    <footer className="checkout-footer"><span>© {new Date().getFullYear()} FLOVEXA PERFUMES</span><Link href="/orders">Order care</Link><Link href="/store">Shop</Link></footer>
  </main>;
}
