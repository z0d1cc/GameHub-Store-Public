import { useEffect } from "react";

/** Registers this browser as a kiosk device and keeps its status online. */
export function useKioskHeartbeat(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    const KEY = "gamehub.kiosk.id.v1";
    let id = "";
    try {
      id = sessionStorage.getItem(KEY) ?? "";
      if (!id) {
        id = `kiosk-${Math.random().toString(36).slice(2, 10)}`;
        sessionStorage.setItem(KEY, id);
      }
    } catch {
      id = `kiosk-${Math.random().toString(36).slice(2, 10)}`;
    }

    let stopped = false;
    const register = async () => {
      try {
        await fetch("/api/devices/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id,
            name: "Kiosk browser",
            kind: "kiosk",
            supported_operation: "Customer storefront",
          }),
        });
      } catch {
        /* offline: try again on the next beat */
      }
    };
    const beat = async () => {
      if (stopped) return;
      try {
        await fetch(`/api/devices/${encodeURIComponent(id)}/heartbeat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });
      } catch {
        /* ignore */
      }
    };

    void (async () => {
      await register();
      await beat();
    })();
    const timer = window.setInterval(() => void beat(), 20000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [enabled]);
}
