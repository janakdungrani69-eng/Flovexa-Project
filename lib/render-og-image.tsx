/* eslint-disable @next/next/no-img-element */
import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const OG_IMAGE_SIZE = {
  width: 1200,
  height: 630,
};

export const OG_IMAGE_ALT = "Flovexa Perfumes — Luxury Eau de Parfum | Scents That Stay";

export async function renderFlovexaBrandImage() {
  let emblemDataUrl = "";
  try {
    const emblemBuf = await readFile(join(process.cwd(), "public", "flovexa-emblem-gold.png"));
    emblemDataUrl = `data:image/png;base64,${emblemBuf.toString("base64")}`;
  } catch {
    emblemDataUrl = "";
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(145deg, #120e0a 0%, #1e1711 50%, #120e0a 100%)",
          color: "#f5ecdd",
          position: "relative",
          padding: "46px",
        }}
      >
        <div
          style={{
            position: "absolute",
            top: "26px",
            left: "26px",
            right: "26px",
            bottom: "26px",
            border: "1px solid rgba(215, 178, 121, 0.45)",
            borderRadius: "14px",
            display: "flex",
          }}
        />

        <div
          style={{
            position: "absolute",
            top: "36px",
            left: "36px",
            right: "36px",
            bottom: "36px",
            border: "1px solid rgba(215, 178, 121, 0.16)",
            borderRadius: "10px",
            display: "flex",
          }}
        />

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            textAlign: "center",
          }}
        >
          {emblemDataUrl ? (
            <img
              src={emblemDataUrl}
              alt="Flovexa Emblem"
              width={116}
              height={116}
              style={{ marginBottom: "22px", objectFit: "contain" }}
            />
          ) : null}

          <div
            style={{
              fontSize: "16px",
              fontWeight: 600,
              letterSpacing: "8px",
              color: "#d4a96a",
              marginBottom: "14px",
              display: "flex",
            }}
          >
            OFFICIAL LUXURY ATELIER · INDIA
          </div>

          <div
            style={{
              fontSize: "76px",
              fontWeight: 700,
              letterSpacing: "14px",
              color: "#faf2e4",
              lineHeight: 1.05,
              marginBottom: "10px",
              display: "flex",
            }}
          >
            FLOVEXA
          </div>

          <div
            style={{
              fontSize: "22px",
              fontWeight: 600,
              letterSpacing: "14px",
              color: "#dbb47a",
              marginBottom: "26px",
              display: "flex",
            }}
          >
            PERFUMES
          </div>

          <div
            style={{
              width: "160px",
              height: "1px",
              background: "rgba(215, 178, 121, 0.55)",
              marginBottom: "24px",
              display: "flex",
            }}
          />

          <div
            style={{
              fontSize: "28px",
              fontWeight: 500,
              color: "#ede1ce",
              letterSpacing: "1.5px",
              marginBottom: "28px",
              display: "flex",
            }}
          >
            Scents That Stay · Luxury Eau de Parfum
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "18px",
              padding: "10px 26px",
              borderRadius: "9999px",
              border: "1px solid rgba(215, 178, 121, 0.4)",
              background: "rgba(215, 178, 121, 0.1)",
              color: "#f2d6a7",
              fontSize: "17px",
              fontWeight: 600,
              letterSpacing: "2px",
            }}
          >
            <span>PURE EUROPEAN EXTRACTS</span>
            <span>·</span>
            <span>FLOVEXA.IN</span>
          </div>
        </div>
      </div>
    ),
    {
      ...OG_IMAGE_SIZE,
    }
  );
}
