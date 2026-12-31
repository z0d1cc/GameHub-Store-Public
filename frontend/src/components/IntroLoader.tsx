import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { useMotionPrefs } from "../context/MotionProvider";

const KEY = "gamehub.intro.seen.v1";

/** Short cinematic welcome on the first kiosk visit in a browser session. */
export function IntroLoader() {
  const { lite } = useMotionPrefs();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (lite) return;
    let seen = false;
    try {
      seen = sessionStorage.getItem(KEY) === "1";
      sessionStorage.setItem(KEY, "1");
    } catch {
      seen = true;
    }
    if (seen) return;
    setVisible(true);
    const timer = window.setTimeout(() => setVisible(false), 1700);
    return () => window.clearTimeout(timer);
  }, [lite]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.45 } }}
          className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-ink-950 px-6 text-center"
          aria-hidden="true"
        >
          <motion.div
            initial={{ scale: 0.94, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          >
            <h1 className="font-display text-[38px] font-extrabold leading-none tracking-[-0.03em] text-white sm:text-6xl">
              GAMEHUB <span className="text-fuchsia-300">STORE</span>
            </h1>
            <p className="mt-4 text-xs font-semibold uppercase tracking-[0.32em] text-white/55 sm:text-sm">
              Your game. Your world.
            </p>
            <div className="mx-auto mt-8 h-1.5 w-56 overflow-hidden rounded-full bg-white/10 shadow-[inset_0_1px_2px_rgba(0,0,0,0.6)]">
              <motion.div
                initial={{ x: "-100%" }}
                animate={{ x: "0%" }}
                transition={{ duration: 1.5, ease: "easeInOut" }}
                className="h-full w-full rounded-full bg-gradient-to-r from-violet-500 via-fuchsia-500 to-aqua"
              />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
