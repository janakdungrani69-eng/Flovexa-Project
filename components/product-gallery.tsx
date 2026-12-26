"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from "lucide-react";
import type { Product } from "@/lib/products";

interface GalleryImage {
  url: string;
  label: string;
}

interface ProductGalleryProps {
  product: Product;
}

export default function ProductGallery({ product }: ProductGalleryProps) {
  const galleryImages: GalleryImage[] = useMemo(() => {
    const userImages =
      product.images && product.images.length > 0
        ? product.images
        : product.imageUrl
        ? [product.imageUrl]
        : [];
    return userImages.length > 0
      ? userImages.map((url, idx) => ({
          url,
          label: idx === 0 ? "Signature Bottle" : `View 0${idx + 1}`,
        }))
      : [
          {
            url: "/products/flovexa-luxury-box.jpg",
            label: "Signature Packaging",
          },
        ];
  }, [product.images, product.imageUrl]);

  const [activeIndex, setActiveIndex] = useState(0);
  const [startIndex, setStartIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxZoomed, setLightboxZoomed] = useState(false);
  const [variantSizeOverride, setVariantSizeOverride] = useState<string | null>(null);
  const selectedSize = variantSizeOverride ?? (product.variants?.[0]?.size || product.size || "50 ml");
  const touchStartXRef = useRef<number | null>(null);
  const didSwipeRef = useRef(false);

  const totalImages = galleryImages.length;
  const maxStartIndex = Math.max(0, totalImages - 3);

  const selectImage = useCallback(
    (index: number) => {
      setActiveIndex(index);
      setLightboxZoomed(false);
      if (totalImages > 3) {
        setStartIndex((curStart) => {
          if (index < curStart) return index;
          if (index > curStart + 2) return Math.min(maxStartIndex, index - 2);
          return curStart;
        });
      }
    },
    [totalImages, maxStartIndex]
  );

  // Keyboard navigation, scroll lock & body class when lightbox is open
  useEffect(() => {
    if (!lightboxOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.body.classList.add("flovexa-lightbox-open");

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightboxOpen(false);
        setLightboxZoomed(false);
      } else if (e.key === "ArrowRight" && totalImages > 1) {
        selectImage((activeIndex + 1) % totalImages);
      } else if (e.key === "ArrowLeft" && totalImages > 1) {
        selectImage((activeIndex - 1 + totalImages) % totalImages);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.classList.remove("flovexa-lightbox-open");
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [lightboxOpen, activeIndex, totalImages, selectImage]);

  // Sync activeIndex & selected size with custom events from purchase panel
  useEffect(() => {
    const handler = (e: Event) => {
      const custom = e as CustomEvent<{ imageUrl?: string }>;
      if (custom.detail?.imageUrl) {
        const found = galleryImages.findIndex((img) => img.url === custom.detail?.imageUrl);
        selectImage(found !== -1 ? found : 0);
      } else {
        selectImage(0);
      }
    };

    const variantHandler = (e: Event) => {
      const custom = e as CustomEvent<{ size?: string; imageUrl?: string }>;
      if (custom.detail?.size) {
        setVariantSizeOverride(custom.detail.size);
      }
      if (custom.detail?.imageUrl) {
        const found = galleryImages.findIndex((img) => img.url === custom.detail?.imageUrl);
        selectImage(found !== -1 ? found : 0);
      } else {
        selectImage(0);
      }
    };

    window.addEventListener("flovexa-select-image", handler);
    window.addEventListener("flovexa-select-variant", variantHandler);
    return () => {
      window.removeEventListener("flovexa-select-image", handler);
      window.removeEventListener("flovexa-select-variant", variantHandler);
    };
  }, [galleryImages, selectImage]);

  // Any arrow (thumbnail or main view) advances strictly 1 photo at a time (line-by-line)
  const handleStepNext = () => {
    if (totalImages <= 1) return;
    selectImage((activeIndex + 1) % totalImages);
  };

  const handleStepPrev = () => {
    if (totalImages <= 1) return;
    selectImage((activeIndex - 1 + totalImages) % totalImages);
  };

  const handleNext = handleStepNext;
  const handlePrev = handleStepPrev;

  // Mobile Touch Swipe
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0].clientX;
    didSwipeRef.current = false;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null) return;
    const diff = e.changedTouches[0].clientX - touchStartXRef.current;
    if (diff < -35) {
      didSwipeRef.current = true;
      handleNext();
    } else if (diff > 35) {
      didSwipeRef.current = true;
      handlePrev();
    }
    touchStartXRef.current = null;
  };

  const openLightbox = () => {
    if (didSwipeRef.current) {
      didSwipeRef.current = false;
      return;
    }
    setLightboxZoomed(false);
    setLightboxOpen(true);
  };

  const closeLightbox = () => {
    setLightboxOpen(false);
    setLightboxZoomed(false);
  };

  const activeImage = galleryImages[activeIndex] || galleryImages[0];

  const badgeLabels = galleryImages.map((img, idx) =>
    idx === 0 ? `Signature Bottle · ${selectedSize}` : `Photo View 0${idx + 1}`
  );

  return (
    <div className="product-visual-panel">
      {/* Main Large Image — Click anywhere to enlarge in Fullscreen Lightbox */}
      <div
        className="product-bottle-wrap product-bottle-wrap--clickable"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onClick={openLightbox}
        role="button"
        tabIndex={0}
        aria-label={`Enlarge ${product.name} photo (${activeImage.label})`}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            openLightbox();
          }
        }}
      >
        <Image
          src={activeImage.url}
          alt={`${product.name} - ${activeImage.label}`}
          width={1024}
          height={1024}
          className="product-real-image"
          unoptimized
          priority
        />
        <span className="gallery-zoom-hint" aria-hidden="true">
          <ZoomIn size={14} strokeWidth={2.2} />
          <span>Zoom</span>
        </span>
        <span className="gallery-view-badge">
          {badgeLabels[activeIndex] || activeImage.label}
          {totalImages > 1 && (
            <span className="gallery-counter-pill">
              {activeIndex + 1}/{totalImages}
            </span>
          )}
        </span>

        {/* Floating navigation arrows on large product view */}
        {totalImages > 1 && (
          <>
            <button
              type="button"
              className="main-image-arrow main-image-arrow-prev"
              onClick={(e) => {
                e.stopPropagation();
                handleStepPrev();
              }}
              aria-label="Previous view"
            >
              <ChevronLeft size={18} strokeWidth={2.5} />
            </button>
            <button
              type="button"
              className="main-image-arrow main-image-arrow-next"
              onClick={(e) => {
                e.stopPropagation();
                handleStepNext();
              }}
              aria-label="Next view"
            >
              <ChevronRight size={18} strokeWidth={2.5} />
            </button>
          </>
        )}
      </div>

      {/* Compact 3-Thumbnail Carousel with Navigation Icons on Both Sides */}
      {totalImages > 1 && (
        <div className="mini-gallery-carousel-wrap">
          {/* Left Navigation Icon */}
          <button
            type="button"
            className="gallery-nav-btn prev"
            onClick={handlePrev}
            aria-label="Previous view"
            title="Previous view"
          >
            <ChevronLeft size={18} strokeWidth={2.4} />
          </button>

          {/* Viewport showing exactly 3 thumbnail boxes */}
          <div
            className="mini-gallery-viewport"
            role="tablist"
            aria-label="Product image gallery"
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
          >
            <div
              className="mini-gallery-track"
              style={{
                transform: `translateX(calc(-${startIndex} * ((100% + var(--thumb-gap, 10px)) / 3)))`,
              }}
            >
              {galleryImages.map((item, idx) => {
                const isSelected = activeIndex === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    className={`mini-card ${isSelected ? "active" : ""}`}
                    onClick={() => selectImage(idx)}
                  >
                    <div className="mini-thumb-wrap">
                      <Image
                        src={item.url}
                        alt={`${product.name} ${item.label}`}
                        width={240}
                        height={240}
                        className="mini-thumb-img"
                        unoptimized
                      />
                    </div>
                    <span className="mini-thumb-label">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Navigation Icon */}
          <button
            type="button"
            className="gallery-nav-btn next"
            onClick={handleNext}
            aria-label="Next view"
            title="Next view"
          >
            <ChevronRight size={18} strokeWidth={2.4} />
          </button>
        </div>
      )}

      {/* Dots Indicator when there are more than 3 images */}
      {totalImages > 3 && (
        <div className="gallery-dots-indicator" aria-hidden="true">
          {galleryImages.map((_, idx) => (
            <button
              key={idx}
              type="button"
              className={`gallery-dot ${activeIndex === idx ? "active" : ""}`}
              onClick={() => selectImage(idx)}
              aria-label={`Go to photo ${idx + 1}`}
            />
          ))}
        </div>
      )}

      {/* Fullscreen Image Lightbox Modal */}
      {lightboxOpen && (
        <div
          className="gallery-lightbox-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`${product.name} enlarged photo viewer`}
          onClick={closeLightbox}
        >
          <div className="gallery-lightbox-topbar" onClick={(e) => e.stopPropagation()}>
            <div className="gallery-lightbox-title">
              <strong>{product.name}</strong>
              <span>
                {badgeLabels[activeIndex] || activeImage.label}
                {totalImages > 1 ? ` · ${activeIndex + 1}/${totalImages}` : ""}
              </span>
            </div>
            <div className="gallery-lightbox-actions">
              <button
                type="button"
                className="gallery-lightbox-tool-btn"
                onClick={() => setLightboxZoomed((z) => !z)}
                aria-label={lightboxZoomed ? "Reset zoom" : "Zoom in"}
                title={lightboxZoomed ? "Reset zoom" : "Zoom in"}
              >
                {lightboxZoomed ? <ZoomOut size={17} /> : <ZoomIn size={17} />}
                <span>{lightboxZoomed ? "1x Fit" : "Zoom"}</span>
              </button>
              <button
                type="button"
                className="gallery-lightbox-close-btn"
                onClick={closeLightbox}
                aria-label="Close enlarged view"
              >
                <X size={20} />
              </button>
            </div>
          </div>

          <div
            className={`gallery-lightbox-stage${lightboxZoomed ? " is-zoomed" : ""}`}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            onClick={(e) => e.stopPropagation()}
          >
            {totalImages > 1 && (
              <button
                type="button"
                className="gallery-lightbox-nav prev"
                onClick={(e) => {
                  e.stopPropagation();
                  handleStepPrev();
                }}
                aria-label="Previous photo"
              >
                <ChevronLeft size={24} />
              </button>
            )}

            <div
              className={`gallery-lightbox-img-scroll${lightboxZoomed ? " is-zoomed" : ""}`}
              onClick={() => setLightboxZoomed((z) => !z)}
              title={lightboxZoomed ? "Click to fit screen" : "Click to zoom in closer"}
            >
              <Image
                src={activeImage.url}
                alt={`${product.name} - ${activeImage.label}`}
                width={1600}
                height={1600}
                className={`gallery-lightbox-img${lightboxZoomed ? " is-zoomed" : ""}`}
                unoptimized
                priority
              />
            </div>

            {totalImages > 1 && (
              <button
                type="button"
                className="gallery-lightbox-nav next"
                onClick={(e) => {
                  e.stopPropagation();
                  handleStepNext();
                }}
                aria-label="Next photo"
              >
                <ChevronRight size={24} />
              </button>
            )}
          </div>

          {totalImages > 1 && (
            <div className="gallery-lightbox-thumbs" onClick={(e) => e.stopPropagation()}>
              {galleryImages.map((item, idx) => (
                <button
                  key={idx}
                  type="button"
                  className={`gallery-lightbox-thumb${activeIndex === idx ? " active" : ""}`}
                  onClick={() => selectImage(idx)}
                  aria-label={`View ${item.label}`}
                >
                  <Image
                    src={item.url}
                    alt={`${product.name} ${item.label}`}
                    width={120}
                    height={120}
                    className="gallery-lightbox-thumb-img"
                    unoptimized
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
