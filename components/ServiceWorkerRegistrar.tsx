"use client";

import { useEffect } from "react";

// Registers the service worker, once, in production only.
//
// In development a cached shell hides the change you are looking at, which is a worse problem than no offline support. It
// also unregisters anything left behind by a previous build, so a stale worker cannot outlive the code it belongs to.

export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;

    if (process.env.NODE_ENV !== "production") {
      navigator.serviceWorker.getRegistrations().then((registrations) => {
        registrations.forEach((registration) => void registration.unregister());
      });
      return;
    }

    const register = () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Offline support is an enhancement; a failure to register must not break the app.
      });
    };

    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
  }, []);

  return null;
}
