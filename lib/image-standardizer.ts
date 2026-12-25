export const PRODUCT_IMAGE_SPEC = {
  width: 1200,
  height: 1200,
  ratio: "1:1",
  format: "WebP",
} as const;

function sampleBackgroundColor(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): string {
  try {
    const samples = [
      ctx.getImageData(2, 2, 1, 1).data,
      ctx.getImageData(Math.max(0, width - 3), 2, 1, 1).data,
      ctx.getImageData(2, Math.max(0, height - 3), 1, 1).data,
      ctx.getImageData(Math.max(0, width - 3), Math.max(0, height - 3), 1, 1).data,
    ];
    let r = 0;
    let g = 0;
    let b = 0;
    let valid = 0;
    for (const px of samples) {
      if (px[3] > 200) {
        r += px[0];
        g += px[1];
        b += px[2];
        valid += 1;
      }
    }
    if (valid > 0) {
      return `rgb(${Math.round(r / valid)}, ${Math.round(g / valid)}, ${Math.round(b / valid)})`;
    }
  } catch {}
  return "#f8f5ef";
}

/**
 * Standardizes any uploaded product photo to exact 1200 x 1200 px (1:1) WebP
 * without cropping bottles or adding dark borders.
 */
export async function standardizeProductImageToWebP(
  file: File,
  targetSize = 1200,
  quality = 0.9
): Promise<File> {
  if (typeof window === "undefined") return file;
  if (file.type === "image/svg+xml" || file.name.toLowerCase().endsWith(".svg")) {
    return file;
  }

  return new Promise((resolve) => {
    try {
      const img = new window.Image();
      const objectUrl = URL.createObjectURL(file);

      img.onload = () => {
        URL.revokeObjectURL(objectUrl);

        const srcW = img.naturalWidth || img.width;
        const srcH = img.naturalHeight || img.height;
        if (!srcW || !srcH) {
          resolve(file);
          return;
        }

        // Probe edge color when input is non-square so the 1:1 pad blends seamlessly
        const isSquare = Math.abs(srcW - srcH) <= Math.max(4, srcW * 0.01);
        let padFill = "#f8f5ef";

        if (!isSquare) {
          const probe = document.createElement("canvas");
          probe.width = Math.min(200, srcW);
          probe.height = Math.min(200, srcH);
          const pCtx = probe.getContext("2d");
          if (pCtx) {
            pCtx.drawImage(img, 0, 0, probe.width, probe.height);
            padFill = sampleBackgroundColor(pCtx, probe.width, probe.height);
          }
        }

        const canvas = document.createElement("canvas");
        canvas.width = targetSize;
        canvas.height = targetSize;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(file);
          return;
        }

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";

        if (isSquare) {
          ctx.drawImage(img, 0, 0, targetSize, targetSize);
        } else {
          ctx.fillStyle = padFill;
          ctx.fillRect(0, 0, targetSize, targetSize);
          const scale = Math.min(targetSize / srcW, targetSize / srcH);
          const drawW = Math.round(srcW * scale);
          const drawH = Math.round(srcH * scale);
          const dx = Math.round((targetSize - drawW) / 2);
          const dy = Math.round((targetSize - drawH) / 2);
          ctx.drawImage(img, dx, dy, drawW, drawH);
        }

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              resolve(file);
              return;
            }
            const baseName = file.name.replace(/\.[^.]+$/, "") || "perfume";
            resolve(
              new File([blob], `${baseName}.webp`, {
                type: "image/webp",
                lastModified: Date.now(),
              })
            );
          },
          "image/webp",
          quality
        );
      };

      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      };
      img.src = objectUrl;
    } catch {
      resolve(file);
    }
  });
}
