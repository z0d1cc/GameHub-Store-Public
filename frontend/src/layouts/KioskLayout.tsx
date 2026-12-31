import { AnimatePresence, motion } from "framer-motion";
import { useLocation, useOutlet } from "react-router-dom";
import { Footer } from "../components/Footer";
import { Header } from "../components/Header";
import { IntroLoader } from "../components/IntroLoader";
import { MobileNav } from "../components/MobileNav";
import { useMotionPrefs } from "../context/MotionProvider";
import { useKioskHeartbeat } from "../hooks/useKioskHeartbeat";

/** Shell for every customer-facing page. */
export function KioskLayout() {
  const location = useLocation();
  const outlet = useOutlet();
  const { lite } = useMotionPrefs();
  useKioskHeartbeat(true);

  return (
    <div className="relative flex min-h-[100dvh] flex-col">
      <IntroLoader />
      <Header />
      <main className="flex-1 pb-24 pt-[72px] md:pb-0">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={location.pathname}
            initial={lite ? { opacity: 0 } : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={lite ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={{ duration: lite ? 0.12 : 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            {outlet}
          </motion.div>
        </AnimatePresence>
      </main>
      <Footer />
      <MobileNav />
    </div>
  );
}
