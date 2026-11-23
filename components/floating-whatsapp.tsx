"use client";

import { usePathname } from "next/navigation";
import { useState, useEffect } from "react";

export default function FloatingWhatsApp() {
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;

  // Don't show in admin or seller dashboards
  if (pathname.startsWith("/admin") || pathname.startsWith("/seller")) {
    return null;
  }

  const defaultMsg = encodeURIComponent(
    "Hello Flovexa! I am looking for luxury perfume recommendations / order assistance."
  );

  return (
    <aside
      className="floating-wa-container"
      aria-label="Flovexa WhatsApp Concierge"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <a
        href={`https://wa.me/919662765757?text=${defaultMsg}`}
        target="_blank"
        rel="noopener noreferrer"
        className="floating-wa-btn"
        title="Chat with Flovexa Fragrance Concierge on WhatsApp"
        aria-label="Chat on WhatsApp (+91 96627 65757)"
      >
        <span className="floating-wa-pulse" aria-hidden="true" />
        <svg
          viewBox="0 0 24 24"
          width="24"
          height="24"
          fill="currentColor"
          className="floating-wa-icon"
          aria-hidden="true"
        >
          <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91C2.13 13.66 2.59 15.36 3.45 16.86L2.05 22L7.3 20.62C8.75 21.41 10.38 21.83 12.04 21.83C17.5 21.83 21.95 17.38 21.95 11.92C21.95 9.27 20.92 6.78 19.05 4.91C17.18 3.03 14.69 2 12.04 2M12.05 3.67C14.25 3.67 16.31 4.53 17.87 6.09C19.42 7.65 20.28 9.72 20.28 11.92C20.28 16.46 16.58 20.15 12.04 20.15C10.56 20.15 9.11 19.76 7.85 19L7.55 18.83L4.43 19.65L5.26 16.61L5.06 16.29C4.24 15 3.8 13.47 3.8 11.91C3.81 7.37 7.5 3.67 12.05 3.67M9.11 7.44C8.94 7.44 8.68 7.5 8.46 7.74C8.24 7.97 7.62 8.56 7.62 9.76C7.62 10.96 8.5 12.12 8.62 12.28C8.75 12.45 10.34 14.9 12.78 15.96C13.36 16.21 13.81 16.36 14.16 16.47C14.74 16.66 15.28 16.63 15.7 16.57C16.16 16.5 17.13 15.99 17.33 15.42C17.53 14.86 17.53 14.37 17.47 14.27C17.41 14.17 17.25 14.11 17.01 13.99C16.76 13.86 15.55 13.27 15.32 13.19C15.1 13.1 14.93 13.06 14.77 13.3C14.6 13.54 14.13 14.11 13.99 14.27C13.85 14.43 13.71 14.45 13.46 14.33C13.22 14.21 12.44 13.95 11.51 13.13C10.79 12.49 10.3 11.69 10.16 11.45C10.02 11.21 10.15 11.08 10.27 10.96C10.38 10.85 10.52 10.67 10.64 10.53C10.76 10.39 10.8 10.29 10.88 10.13C10.96 9.97 10.92 9.83 10.86 9.71C10.8 9.59 10.32 8.41 10.12 7.92C9.92 7.45 9.72 7.51 9.57 7.5C9.43 7.5 9.27 7.44 9.11 7.44Z" />
        </svg>
        <span className={`floating-wa-label ${hovered ? "expanded" : ""}`}>
          Fragrance Concierge
        </span>
      </a>
    </aside>
  );
}
