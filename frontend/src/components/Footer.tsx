import { Gamepad2 } from "lucide-react";
import { Link } from "react-router-dom";

export function Footer() {
  return (
    <footer className="mt-24 border-t border-white/[0.07] bg-ink-950/70">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-10">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-gradient-to-b from-fuchsia-400 via-fuchsia-600 to-violet-700 shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_3px_0_#3c1060]">
              <Gamepad2 className="h-4 w-4 text-white" aria-hidden="true" />
            </span>
            <span className="font-display text-base font-extrabold tracking-[-0.02em] text-white">
              GAMEHUB <span className="text-fuchsia-300">STORE</span>
            </span>
          </div>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-white/55">
            PlayStation 4 lounge store. Pick your titles on the kiosk, show your order code at the counter,
            and the team prepares your games.
          </p>
        </div>
        <div className="flex flex-col gap-2 text-sm text-white/60 md:items-end">
          <div className="flex items-center gap-4">
            <Link to="/games" className="transition hover:text-white">Games</Link>
            <Link to="/selection" className="transition hover:text-white">My list</Link>
            <Link to="/track" className="transition hover:text-white">Track order</Link>
            <Link to="/admin" className="transition hover:text-white">Staff</Link>
          </div>
          <p className="text-xs text-white/45">Requests are confirmed at the counter. Prices in DZD.</p>
        </div>
      </div>
    </footer>
  );
}
