"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, RefreshCw, Share, Smartphone, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
  prompt(): Promise<void>;
}

const DISMISS_KEY = "flovexa_admin_pwa_dismissed_v1";

export function AdminSwRegistrar() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/admin/sw.js", { scope: "/admin" })
      .catch(() => {
        // Silent fallback when SW registration is unavailable
      });
  }, []);

  return null;
}

export function useAdminPwa() {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [dismissed, setDismissed] = useState(true);
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const standaloneMatch = window.matchMedia?.("(display-mode: standalone)").matches;
    const iosStandalone = Boolean((window.navigator as { standalone?: boolean }).standalone);
    const runningStandalone = Boolean(standaloneMatch || iosStandalone);
    const ua = window.navigator.userAgent || "";
    const iosDevice = /iPad|iPhone|iPod/.test(ua) && !(window as { MSStream?: unknown }).MSStream;
    const wasDismissed = window.localStorage.getItem(DISMISS_KEY) === "1";

    queueMicrotask(() => {
      setIsStandalone(runningStandalone);
      setIsIos(iosDevice);
      setDismissed(wasDismissed);
    });

    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };

    const onInstalled = () => {
      setIsStandalone(true);
      setInstallPrompt(null);
      setHelpOpen(false);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function triggerInstall() {
    if (installPrompt) {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setInstallPrompt(null);
        setIsStandalone(true);
      }
      return;
    }
    setHelpOpen(true);
  }

  function dismissBanner() {
    setDismissed(true);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(DISMISS_KEY, "1");
    }
  }

  return {
    installPrompt,
    isStandalone,
    isIos,
    dismissed,
    helpOpen,
    setHelpOpen,
    triggerInstall,
    dismissBanner,
  };
}

export function AdminTopbarAppTools() {
  const router = useRouter();
  const [refreshing, setRefreshing] = useState(false);
  const { isStandalone, isIos, helpOpen, setHelpOpen, triggerInstall, installPrompt } = useAdminPwa();

  function handleRefresh() {
    setRefreshing(true);
    router.refresh();
    window.setTimeout(() => setRefreshing(false), 750);
  }

  return (
    <>
      <button
        type="button"
        className="admin-topbar-portal-btn admin-app-refresh-btn"
        onClick={handleRefresh}
        title="Refresh live orders and stats"
        aria-label="Refresh live data"
      >
        <RefreshCw size={13} className={refreshing ? "admin-spin" : ""} />
        <span className="admin-hide-xs">Refresh</span>
      </button>

      {!isStandalone && (
        <button
          type="button"
          className="admin-topbar-install-btn"
          onClick={() => void triggerInstall()}
          title="Install Flovexa Admin App on your phone"
        >
          <Download size={13} />
          <span>{installPrompt ? "Install App" : "Phone App"}</span>
        </button>
      )}

      {helpOpen && (
        <AdminInstallModal
          isIos={isIos}
          canNativePrompt={Boolean(installPrompt)}
          onNativeInstall={() => void triggerInstall()}
          onClose={() => setHelpOpen(false)}
        />
      )}
    </>
  );
}

export function AdminMobileInstallBanner() {
  const { isStandalone, isIos, dismissed, helpOpen, setHelpOpen, triggerInstall, dismissBanner, installPrompt } =
    useAdminPwa();

  if (isStandalone || dismissed) return null;

  return (
    <>
      <div className="admin-pwa-banner" role="region" aria-label="Install Flovexa Admin Phone App">
        <div className="admin-pwa-banner-info">
          <div className="admin-pwa-banner-icon">
            <Smartphone size={18} />
          </div>
          <div>
            <strong>Flovexa Admin Phone App</strong>
            <span>Home screen par icon add karein — kabhi bhi 1 tap me live orders, coupons aur sales dekhein.</span>
          </div>
        </div>
        <div className="admin-pwa-banner-actions">
          <button type="button" className="admin-pwa-install-cta" onClick={() => void triggerInstall()}>
            <Download size={14} /> {installPrompt ? "Install App" : "Add to Phone"}
          </button>
          <button
            type="button"
            className="admin-pwa-dismiss-btn"
            onClick={dismissBanner}
            aria-label="Dismiss install banner"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      {helpOpen && (
        <AdminInstallModal
          isIos={isIos}
          canNativePrompt={Boolean(installPrompt)}
          onNativeInstall={() => void triggerInstall()}
          onClose={() => setHelpOpen(false)}
        />
      )}
    </>
  );
}

export function AdminInstallModal({
  isIos,
  canNativePrompt,
  onNativeInstall,
  onClose,
}: {
  isIos: boolean;
  canNativePrompt: boolean;
  onNativeInstall: () => void;
  onClose: () => void;
}) {
  return (
    <div className="admin-app-modal-backdrop" role="dialog" aria-modal="true" aria-label="Install Flovexa Admin App">
      <div className="admin-app-modal">
        <div className="admin-app-modal-head">
          <div className="admin-app-modal-title">
            <Smartphone size={18} />
            <div>
              <b>Install Flovexa Admin App</b>
              <span>Full-screen mobile app · No Play Store needed</span>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close install guide">
            <X size={18} />
          </button>
        </div>

        {canNativePrompt ? (
          <div className="admin-app-modal-body">
            <p>Aapke phone/browser me direct install available hai. Niche button par tap karke app install karein:</p>
            <button type="button" className="admin-primary" onClick={onNativeInstall} style={{ width: "100%" }}>
              <Download size={15} /> Install Flovexa Admin Now
            </button>
          </div>
        ) : isIos ? (
          <div className="admin-app-modal-body">
            <ol>
              <li>
                Safari ke bottom me <Share size={13} style={{ display: "inline", verticalAlign: "middle" }} />{" "}
                <strong>Share</strong> button par tap karein.
              </li>
              <li>
                Scroll karke <strong>&ldquo;Add to Home Screen&rdquo;</strong> choose karein.
              </li>
              <li>
                Top right me <strong>Add</strong> par tap karein — aapke iPhone par <strong>Flovexa Admin</strong> app ban jayegi.
              </li>
            </ol>
          </div>
        ) : (
          <div className="admin-app-modal-body">
            <ol>
              <li>
                Chrome browser ke top-right me <strong>⋮ (3 dots menu)</strong> par tap karein.
              </li>
              <li>
                <strong>&ldquo;Add to Home screen&rdquo;</strong> ya <strong>&ldquo;Install app&rdquo;</strong> select karein.
              </li>
              <li>
                <strong>Install</strong> par tap karein — home screen par <strong>Flovexa Admin</strong> app icon aa jayega.
              </li>
            </ol>
          </div>
        )}
      </div>
    </div>
  );
}
