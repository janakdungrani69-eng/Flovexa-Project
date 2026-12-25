/* eslint-disable @next/next/no-img-element */
import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const OG_IMAGE_SIZE = {
  width: 1200,
  height: 630,
};

export const OG_IMAGE_ALT = "Flovexa Perfumes — Luxury Eau de Parfum | Scents That Stay";

async function loadPublicDataUrl(relativePath: string, mime: string): Promise<string> {
  try {
    const buf = await readFile(join(process.cwd(), "public", relativePath));
    return `data:${mime};base64,${buf.toString("base64")}`;
  } catch {
    return "";
  }
}

export async function renderFlovexaBrandImage() {
  const [emblemDataUrl, showcaseBoxUrl] = await Promise.all([
    loadPublicDataUrl("flovexa-emblem-gold.png", "image/png"),
    loadPublicDataUrl("products/flovexa-luxury-box.jpg", "image/jpeg"),
  ]);

  return new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          background: "linear-gradient(135deg, #120e0a 0%, #1e1711 55%, #120e0a 100%)",
          color: "#f5ecdd",
          position: "relative",
          padding: "54px 58px",
        }}
      >
        {/* Outer Gold Frame */}
        <div
          style={{
            position: "absolute",
            top: "22px",
            left: "22px",
            right: "22px",
            bottom: "22px",
            border: "1px solid rgba(215, 178, 121, 0.42)",
            borderRadius: "16px",
            display: "flex",
          }}
        />

        {/* Left Brand Editorial Column */}
        <div
          style={{
            width: showcaseBoxUrl ? "590px" : "100%",
            display: "flex",
            flexDirection: "column",
            alignItems: showcaseBoxUrl ? "flex-start" : "center",
            justifyContent: "center",
            textAlign: showcaseBoxUrl ? "left" : "center",
          }}
        >
          {emblemDataUrl ? (
            <img
              src={emblemDataUrl}
              alt="Flovexa Emblem"
              width={78}
              height={78}
              style={{ marginBottom: "18px", objectFit: "contain" }}
            />
          ) : null}

          <div
            style={{
              fontSize: "14px",
              fontWeight: 700,
              letterSpacing: "6px",
              color: "#d4a96a",
              marginBottom: "10px",
              display: "flex",
            }}
          >
            OFFICIAL LUXURY ATELIER · INDIA
          </div>

          <div
            style={{
              fontSize: "68px",
              fontWeight: 700,
              letterSpacing: "10px",
              color: "#faf2e4",
              lineHeight: 1.02,
              marginBottom: "6px",
              display: "flex",
            }}
          >
            FLOVEXA
          </div>

          <div
            style={{
              fontSize: "20px",
              fontWeight: 600,
              letterSpacing: "11px",
              color: "#dbb47a",
              marginBottom: "22px",
              display: "flex",
            }}
          >
            PERFUMES
          </div>

          <div
            style={{
              width: "120px",
              height: "2px",
              background: "rgba(215, 178, 121, 0.65)",
              marginBottom: "20px",
              display: "flex",
            }}
          />

          <div
            style={{
              fontSize: "27px",
              fontWeight: 500,
              color: "#f2e7d6",
              marginBottom: "10px",
              display: "flex",
            }}
          >
            Scents That Stay · Eau de Parfum
          </div>

          <div
            style={{
              fontSize: "18px",
              color: "#c7b8a1",
              marginBottom: "26px",
              display: "flex",
            }}
          >
            Crafted with Pure European Extracts · Free 10ml Tester
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "14px",
              padding: "10px 24px",
              borderRadius: "9999px",
              border: "1px solid rgba(215, 178, 121, 0.45)",
              background: "rgba(215, 178, 121, 0.14)",
              color: "#f4d9ac",
              fontSize: "16px",
              fontWeight: 700,
              letterSpacing: "2px",
            }}
          >
            <span>FLOVEXA.IN</span>
            <span>·</span>
            <span>PAN-INDIA EXPRESS</span>
          </div>
        </div>

        {/* Right Luxury Velvet Box & Flacon Showcase */}
        {showcaseBoxUrl ? (
          <div
            style={{
              width: "470px",
              height: "470px",
              borderRadius: "20px",
              border: "2px solid rgba(215, 178, 121, 0.55)",
              overflow: "hidden",
              display: "flex",
              boxShadow: "0 20px 50px rgba(0, 0, 0, 0.55)",
            }}
          >
            <img
              src={showcaseBoxUrl}
              alt="Flovexa Luxury Perfume Gift Box"
              width={470}
              height={470}
              style={{ width: "470px", height: "470px", objectFit: "cover" }}
            />
          </div>
        ) : null}
      </div>
    ),
    {
      ...OG_IMAGE_SIZE,
    }
  );
}
