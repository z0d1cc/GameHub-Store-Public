import { Home, Library, ListPlus, Search } from "lucide-react";
import { NavLink } from "react-router-dom";
import { useSelection } from "../context/SelectionProvider";

const ITEMS = [
  { to: "/", label: "Home", icon: Home, end: true },
  { to: "/games", label: "Games", icon: Library, end: false },
  { to: "/selection", label: "My list", icon: ListPlus, end: false },
  { to: "/track", label: "Track", icon: Search, end: false },
];

export function MobileNav() {
  const { count } = useSelection();
  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-[80] border-t border-white/[0.08] bg-ink-900/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-2xl md:hidden"
    >
      <div className="grid grid-cols-4">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `relative flex min-h-[62px] flex-col items-center justify-center gap-1 text-[11px] font-semibold transition ${
                  isActive ? "text-fuchsia-200" : "text-white/45"
                }`
              }
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              {item.label}
              {item.to === "/selection" && count > 0 && (
                <span className="absolute right-[28%] top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-fuchsia-500 px-1 text-[10px] font-bold text-white">
                  {count}
                </span>
              )}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}
