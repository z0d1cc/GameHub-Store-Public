import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

type MotionCtx = { lite: boolean; toggle: () => void; setLite: (value: boolean) => void };

const Ctx = createContext<MotionCtx>({ lite: false, toggle: () => {}, setLite: () => {} });
const KEY = "gamehub.motion.v1";

function detectLite(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const prefers = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const nav = navigator as Navigator & {
      deviceMemory?: number;
      connection?: { saveData?: boolean };
    };
    const lowCpu = typeof nav.hardwareConcurrency === "number" && nav.hardwareConcurrency <= 2;
    const lowMem = typeof nav.deviceMemory === "number" && nav.deviceMemory <= 2;
    const saveData = Boolean(nav.connection?.saveData);
    let webgl = true;
    try {
      const canvas = document.createElement("canvas");
      webgl = Boolean(
        canvas.getContext("webgl") || canvas.getContext("experimental-webgl")
      );
    } catch {
      webgl = false;
    }
    return Boolean(prefers || lowCpu || lowMem || saveData || !webgl);
  } catch {
    return false;
  }
}

export function MotionProvider({ children }: { children: ReactNode }) {
  const [lite, setLite] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem(KEY);
      if (stored === "lite") return true;
      if (stored === "full") return false;
    } catch {
      /* ignore */
    }
    return detectLite();
  });

  useEffect(() => {
    document.documentElement.dataset.motion = lite ? "lite" : "full";
    try {
      localStorage.setItem(KEY, lite ? "lite" : "full");
    } catch {
      /* ignore */
    }
  }, [lite]);

  const value = useMemo<MotionCtx>(
    () => ({ lite, setLite, toggle: () => setLite((current) => !current) }),
    [lite]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useMotionPrefs(): MotionCtx {
  return useContext(Ctx);
}
