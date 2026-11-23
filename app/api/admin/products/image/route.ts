import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { getAdminUser } from "@/lib/supabase/admin-user";

export const runtime = "nodejs";

function resolveImageType(type: string, filename: string): { extension: string; mimeType: string } {
  const normalizedType = (type || "").toLowerCase().trim();
  const lowerName = (filename || "").toLowerCase().trim();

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

  if (
    normalizedType === "image/png" ||
    normalizedType === "image/x-png" ||
    lowerName.endsWith(".png")
  ) {
    return { extension: "png", mimeType: "image/png" };
  }

  if (normalizedType === "image/webp" || lowerName.endsWith(".webp")) {
    return { extension: "webp", mimeType: "image/webp" };
  }

  if (normalizedType === "image/avif" || lowerName.endsWith(".avif")) {
    return { extension: "avif", mimeType: "image/avif" };
  }

  if (normalizedType === "image/gif" || lowerName.endsWith(".gif")) {
    return { extension: "gif", mimeType: "image/gif" };
  }

  if (normalizedType === "image/svg+xml" || lowerName.endsWith(".svg")) {
    return { extension: "svg", mimeType: "image/svg+xml" };
  }

  if (normalizedType.startsWith("image/")) {
    const sub = normalizedType.split("/")[1]?.replace(/[^a-z0-9]/g, "") || "jpg";
    return { extension: sub, mimeType: normalizedType };
  }

  return { extension: "jpg", mimeType: "image/jpeg" };
}

export async function POST(request: Request) {
  if (!(await getAdminUser())) {
    return NextResponse.json({ error: "Administrator access is required." }, { status: 401 });
  }

  try {
    const form = await request.formData();
    const rawFiles = [...form.getAll("images"), ...form.getAll("image")].filter(
      (item): item is File => item instanceof File
    );

    if (rawFiles.length === 0) {
      return NextResponse.json({ error: "Choose at least one product photo to upload." }, { status: 400 });
    }

    const uploadedUrls: string[] = [];

    for (const file of rawFiles) {
      if (file.size < 1 || file.size > 20 * 1024 * 1024) {
        return NextResponse.json({ error: `Photo "${file.name}" exceeds the 20 MB limit.` }, { status: 400 });
      }

      const resolved = resolveImageType(file.type, file.name);
      const bytes = new Uint8Array(await file.arrayBuffer());
      const fileName = `${randomUUID()}.${resolved.extension}`;
      const storagePath = `admin/${fileName}`;
      let finalUrl = "";

      // 1. Try Supabase storage
      try {
        const supabase = createAdminSupabase();
        try {
          await supabase.storage.createBucket("product-images", { public: true });
        } catch {}

        const { error: uploadError } = await supabase.storage.from("product-images").upload(storagePath, bytes, {
          contentType: resolved.mimeType,
          cacheControl: "31536000",
          upsert: true,
        });

        if (!uploadError) {
          const { data } = supabase.storage.from("product-images").getPublicUrl(storagePath);
          if (data?.publicUrl) finalUrl = data.publicUrl;
        }
      } catch (err) {
        console.warn("[admin/products/image] Supabase storage offline, using local fallback:", err);
      }

      // 2. Local public fallback
      if (!finalUrl) {
        try {
          const fs = await import("node:fs/promises");
          const pathModule = await import("node:path");
          const targetDir = pathModule.join(process.cwd(), "public", "uploads", "products", "admin");
          await fs.mkdir(targetDir, { recursive: true });
          const targetFilePath = pathModule.join(targetDir, fileName);
          await fs.writeFile(targetFilePath, bytes);
          finalUrl = `/uploads/products/admin/${fileName}`;
        } catch (fsErr) {
          console.error("[admin/products/image] Local file save failed:", fsErr);
          finalUrl = `data:${resolved.mimeType};base64,${Buffer.from(bytes).toString("base64")}`;
        }
      }

      uploadedUrls.push(finalUrl);
    }

    return NextResponse.json({
      success: true,
      imageUrl: uploadedUrls[0],
      imageUrls: uploadedUrls,
    });
  } catch (error) {
    console.error("Admin product image upload failed:", error);
    const msg = error instanceof Error ? error.message : "Could not upload image.";
    return NextResponse.json({ error: `Upload failed: ${msg}` }, { status: 500 });
  }
}
