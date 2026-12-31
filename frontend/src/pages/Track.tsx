import { ArrowRight, Clock3, Search } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { formatDateTime } from "../lib/format";

const RECENT_KEY = "gamehub.recent.orders.v1";

type RecentOrder = { number: string; at: string };

function readRecent(): RecentOrder[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RecentOrder =>
        Boolean(item) && typeof (item as RecentOrder).number === "string"
    );
  } catch {
    return [];
  }
}

export default function Track() {
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [recent, setRecent] = useState<RecentOrder[]>(() => readRecent());

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const value = code.trim().toUpperCase();
    if (!value) return;
    navigate(`/order/${encodeURIComponent(value)}`);
  };

  const clearRecent = () => {
    try {
      localStorage.removeItem(RECENT_KEY);
    } catch {
      /* ignore */
    }
    setRecent([]);
  };

  return (
    <div className="mx-auto max-w-2xl px-4 pt-10 sm:px-6 sm:pt-16">
      <div className="plate p-6 sm:p-9">
        <span className="flex h-14 w-14 items-center justify-center rounded-[16px] border border-fuchsia-400/25 bg-gradient-to-b from-fuchsia-500/30 to-fuchsia-500/10 text-fuchsia-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_4px_0_rgba(4,3,10,0.85)]">
          <Search className="h-6 w-6" aria-hidden="true" />
        </span>
        <h1 className="mt-5 font-display text-[32px] font-extrabold leading-none tracking-[-0.03em] text-white sm:text-[40px]">
          Track your order
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-white/65">
          Enter the order code you received after sending your list at the kiosk. It looks like
          <span className="mx-1 font-mono text-fuchsia-200">GH-XXXXXX</span>.
        </p>

        <form onSubmit={submit} className="mt-6 flex flex-col gap-3 sm:flex-row">
          <input
            value={code}
            onChange={(event) => setCode(event.target.value)}
            placeholder="GH-XXXXXX"
            maxLength={24}
            autoCapitalize="characters"
            autoComplete="off"
            className="field !h-[54px] flex-1 font-mono uppercase tracking-[0.14em]"
            aria-label="Order code"
          />
          <button type="submit" disabled={!code.trim()} className="btn-primary sm:min-w-[150px]">
            Track <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>

        {recent.length > 0 && (
          <div className="mt-8">
            <div className="flex items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-white/60">
                <Clock3 className="h-3.5 w-3.5" aria-hidden="true" /> Recent codes on this tablet
              </h2>
              <button type="button" onClick={clearRecent} className="text-xs font-semibold text-white/55 transition hover:text-rose-200">
                Clear
              </button>
            </div>
            <ul className="mt-3 space-y-2">
              {recent.map((item) => (
                <li key={item.number}>
                  <Link
                    to={`/order/${encodeURIComponent(item.number)}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 shadow-inner-line transition hover:border-fuchsia-400/35 hover:bg-white/[0.06]"
                  >
                    <span className="font-mono text-sm font-semibold tracking-[0.08em] text-fuchsia-100">{item.number}</span>
                    <span className="text-xs text-white/55">{formatDateTime(item.at)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}

        <p className="mt-7 text-xs leading-relaxed text-white/50">
          The order code is your only key to this page. Anyone with the code can see the titles and status,
          so keep it private if you want.
        </p>
      </div>
    </div>
  );
}
