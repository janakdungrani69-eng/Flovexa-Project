import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { getActiveSeller } from "@/lib/supabase/seller-user";
import { getAdminUser } from "@/lib/supabase/admin-user";

export const runtime = "nodejs";

function resolveImageType(type: string, filename: string): { extension: string; mimeType: string } {
  const normalizedType = (type || "").toLowerCase().trim();
  const lowerName = (filename || "").toLowerCase().trim();

  // JPEG / JPG / JFIF
  if (
    normalizedType === "image/jpeg" ||
    normalizedType === "image/jpg" ||
    normalizedType === "image/pjpeg" ||
    normalizedType === "image/jfif" ||
    lowerName.endsWith(".jpg") ||
    lowerName.endsWith(".jpeg") ||
    lowerName.endsWith(".jfif")
  ) {
    return { extension: "jpg", mimeType: "image/jpeg" };
  }

  // PNG
  if (
    normalizedType === "image/png" ||
    normalizedType === "image/x-png" ||
    lowerName.endsWith(".png")
  ) {
    return { extension: "png", mimeType: "image/png" };
  }

  // WebP
  if (
    normalizedType === "image/webp" ||
    lowerName.endsWith(".webp")
  ) {
    return { extension: "webp", mimeType: "image/webp" };
  }

  // AVIF
  if (
    normalizedType === "image/avif" ||
    lowerName.endsWith(".avif")
  ) {
    return { extension: "avif", mimeType: "image/avif" };
  }

  // GIF
  if (
    normalizedType === "image/gif" ||
    lowerName.endsWith(".gif")
  ) {
    return { extension: "gif", mimeType: "image/gif" };
  }

  // SVG
  if (
    normalizedType === "image/svg+xml" ||
    lowerName.endsWith(".svg")
  ) {
    return { extension: "svg", mimeType: "image/svg+xml" };
  }

  // HEIC / HEIF (Apple format)
  if (
    normalizedType === "image/heic" ||
    normalizedType === "image/heif" ||
    lowerName.endsWith(".heic") ||
    lowerName.endsWith(".heif")
  ) {
    return { extension: "jpg", mimeType: "image/jpeg" };
  }

  // Any other image/*
  if (normalizedType.startsWith("image/")) {
    const sub = normalizedType.split("/")[1]?.replace(/[^a-z0-9]/g, "") || "jpg";
    return { extension: sub, mimeType: normalizedType };
  }

  // Default fallback for unformatted image uploads
  return { extension: "jpg", mimeType: "image/jpeg" };
}

export async function POST(request: Request) {
  let seller = await getActiveSeller();
  if (!seller) {
    const admin = await getAdminUser();
    if (admin) {
      seller = {
        user: admin,
        supabase: null as unknown as ReturnType<typeof createAdminSupabase>,
        profile: {
          user_id: admin.id,
          store_name: "FLOVEXA LUXURY",
          status: "active",
        },
      };
    }
  }

  if (!seller) {
    return NextResponse.json({ error: "Active seller or merchant access is required." }, { status: 403 });
  }

  try {
    const form = await request.formData();
    // Support multiple files from 'images' or 'image'
    const rawFiles = [...form.getAll("images"), ...form.getAll("image")].filter(
      (item): item is File => item instanceof File
    );

    if (rawFiles.length === 0) {
      return NextResponse.json({ error: "Choose at least one product photo to upload." }, { status: 400 });
    }

    const sellerId = seller.user?.id || "merchant";
    const uploadedUrls: string[] = [];

    for (const file of rawFiles) {
      // 20 MB maximum
      if (file.size < 1 || file.size > 20 * 1024 * 1024) {
        return NextResponse.json({ error: `Photo "${file.name}" exceeds the 20 MB limit. Please choose a smaller photo.` }, { status: 400 });
      }

      const resolved = resolveImageType(file.type, file.name);
      const bytes = new Uint8Array(await file.arrayBuffer());
      const fileName = `${randomUUID()}.${resolved.extension}`;
      const storagePath = `${sellerId}/${fileName}`;
      let finalUrl = "";

      // 1. Try uploading to Supabase Storage first
      try {
        const supabase = createAdminSupabase();
        try {
          await supabase.storage.createBucket("product-images", { public: true });
        } catch {
          // Bucket already exists
        }

        const { error: uploadError } = await supabase.storage.from("product-images").upload(storagePath, bytes, {
          contentType: resolved.mimeType,
          cacheControl: "31536000",
          upsert: true,
        });

        if (!uploadError) {
          const { data } = supabase.storage.from("product-images").getPublicUrl(storagePath);
          if (data?.publicUrl) {
            finalUrl = data.publicUrl;
          }
        } else {
          console.warn("[seller/products/image] Supabase storage upload notice:", uploadError.message);
        }
      } catch (sbErr) {
        console.warn("[seller/products/image] Supabase storage not reachable (using local storage fallback):", sbErr instanceof Error ? sbErr.message : sbErr);
      }

      // 2. Resilient Fallback: Save to local public/uploads/products/ folder if Supabase storage is offline
      if (!finalUrl) {
        try {
          const fs = await import("node:fs/promises");
          const pathModule = await import("node:path");
          const targetDir = pathModule.join(process.cwd(), "public", "uploads", "products", sellerId);
          await fs.mkdir(targetDir, { recursive: true });
          const targetFilePath = pathModule.join(targetDir, fileName);
          await fs.writeFile(targetFilePath, bytes);
          finalUrl = `/uploads/products/${sellerId}/${fileName}`;
        } catch (fsErr) {
          console.error("[seller/products/image] Local disk save fallback error:", fsErr);
          // 3. Last-resort fallback to Data URL so photo is never lost
          finalUrl = `data:${resolved.mimeType};base64,${Buffer.from(bytes).toString("base64")}`;
        }
      }

      uploadedUrls.push(finalUrl);
    }

    return NextResponse.json({
      success: true,
      imageUrl: uploadedUrls[0],
      imageUrls: uploadedUrls,
      count: uploadedUrls.length,
    });
  } catch (error) {
    console.error("Seller product image upload failed:", error);
    const msg = error instanceof Error ? error.message : "Could not upload photo.";
    return NextResponse.json({ error: `Upload failed: ${msg}` }, { status: 500 });
  }
}
