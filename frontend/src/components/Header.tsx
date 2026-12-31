import { Gamepad2, Home, Library, ListPlus, MonitorCog, Search, ShieldCheck, Zap } from "lucide-react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useMotionPrefs } from "../context/MotionProvider";
import { useSelection } from "../context/SelectionProvider";

const LINKS = [
  { to: "/", label: "Home", icon: Home, end: true },
  { to: "/games", label: "Games", icon: Library, end: false },
  { to: "/track", label: "Track order", icon: Search, end: false },
];

export function Header() {
  const { count } = useSelection();
  const { lite, toggle } = useMotionPrefs();
  const location = useLocation();
  const inAdmin = location.pathname.startsWith("/admin");

  return (
    <header className="fixed inset-x-0 top-0 z-[80] border-b border-white/[0.07] bg-ink-950/85 backdrop-blur-xl">
      <div className="mx-auto flex h-[68px] max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-10">
        <Link to="/" className="group flex items-center gap-3" aria-label="GAMEHUB Store home">
          <span className="relative flex h-[42px] w-[42px] items-center justify-center rounded-[12px] bg-gradient-to-b from-fuchsia-400 via-fuchsia-600 to-violet-700 shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_4px_0_#3c1060,0_14px_22px_-10px_rgba(217,70,239,0.6)] transition-transform duration-200 group-active:translate-y-[2px]">
            <Gamepad2 className="h-5 w-5 text-white" aria-hidden="true" />
          </span>
          <span className="leading-none">
            <span className="block font-display text-[17px] font-extrabold tracking-[-0.02em] text-white">
              GAMEHUB <span className="text-fuchsia-300">STORE</span>
            </span>
            <span className="mt-1 hidden text-[10px] font-semibold uppercase tracking-[0.18em] text-white/50 sm:block">
              Your game. Your world.
            </span>
          </span>
        </Link>

        {!inAdmin && (
          <nav className="hidden items-center gap-1 rounded-[12px] border border-white/[0.07] bg-white/[0.025] p-1 md:flex" aria-label="Main navigation">
            {LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={({ isActive }) =>
                  `rounded-[9px] px-4 py-2 text-sm font-semibold transition ${
                    isActive
                      ? "bg-gradient-to-b from-white/[0.14] to-white/[0.05] text-white shadow-inner-line"
                      : "text-white/60 hover:bg-white/[0.05] hover:text-white"
                  }`
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggle}
            className="btn-sm hidden sm:inline-flex"
            title="Switch between Lite and Full motion"
          >
            <Zap className="h-3.5 w-3.5" aria-hidden="true" />
            Motion: {lite ? "Lite" : "Full"}
          </button>

          <Link
            to={inAdmin ? "/" : "/admin"}
            className="btn-sm"
            title={inAdmin ? "Back to storefront" : "Staff dashboard"}
          >
            {inAdmin ? <MonitorCog className="h-3.5 w-3.5" aria-hidden="true" /> : <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />}
            <span className="hidden sm:inline">{inAdmin ? "Storefront" : "Staff"}</span>
          </Link>

          {!inAdmin && (
            <Link
              to="/selection"
              className="btn-primary relative !min-h-[40px] !gap-2 !rounded-[10px] !px-3.5 !text-[13px]"
              aria-label={`My list, ${count} items`}
            >
              <ListPlus className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">My list</span>
              {count > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1.5 text-[11px] font-extrabold text-fuchsia-700">
                  {count}
                </span>
              )}
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
