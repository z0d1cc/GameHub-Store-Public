import {
  ArrowLeftRight,
  BarChart3,
  ClipboardList,
  Gamepad2,
  HardDrive,
  History,
  LayoutDashboard,
  Library,
  Lock,
  Settings2,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ActivityTab } from "../admin/ActivityTab";
import { AnalyticsTab } from "../admin/AnalyticsTab";
import { CatalogueTab } from "../admin/CatalogueTab";
import { CustomersTab } from "../admin/CustomersTab";
import { DevicesTab } from "../admin/DevicesTab";
import { OrdersTab } from "../admin/OrdersTab";
import { OverviewTab } from "../admin/OverviewTab";
import { SettingsTab } from "../admin/SettingsTab";
import { StorageTab } from "../admin/StorageTab";
import { TransfersTab } from "../admin/TransfersTab";
import { Header } from "../components/Header";
import { api, clearPin, savePin, storedPin } from "../lib/api";

const TABS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "orders", label: "Orders", icon: ClipboardList },
  { id: "catalogue", label: "Catalogue & pricing", icon: Library },
  { id: "storage", label: "Multi-HDD manager", icon: HardDrive },
  { id: "transfers", label: "Transfers", icon: ArrowLeftRight },
  { id: "analytics", label: "Financial analytics", icon: BarChart3 },
  { id: "customers", label: "Customers", icon: Users },
  { id: "devices", label: "PS4 devices", icon: Gamepad2 },
  { id: "activity", label: "Activity", icon: History },
  { id: "settings", label: "Settings", icon: Settings2 },
] as const;

type TabId = (typeof TABS)[number]["id"];

function PinGate({ onUnlocked }: { onUnlocked: (pin: string) => void }) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!value || busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.admin.session(value);
      onUnlocked(value);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-[100dvh]">
      <Header />
      <div className="mx-auto flex max-w-md flex-col items-center px-4 pb-16 pt-[128px]">
        <div className="plate w-full p-6 sm:p-8">
          <span className="flex h-14 w-14 items-center justify-center rounded-[14px] bg-gradient-to-b from-fuchsia-400 via-fuchsia-600 to-violet-700 shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_5px_0_#3c1060,0_18px_28px_-12px_rgba(217,70,239,0.6)]">
            <ShieldCheck className="h-6 w-6 text-white" aria-hidden="true" />
          </span>
          <h1 className="mt-5 font-display text-[28px] font-extrabold leading-tight tracking-[-0.03em] text-white">
            Staff dashboard
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-white/65">
            Desktop app: menu <code className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-xs text-fuchsia-200">GAMEHUB → Show staff PIN…</code>.{" "}
            Browser mode: <code className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-xs text-fuchsia-200">ADMIN_PIN</code>{" "}
            in <code className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-xs text-fuchsia-200">server/.env</code>.
            The session stays in this browser tab only.
          </p>
          <form onSubmit={submit} className="mt-6 space-y-3">
            <div>
              <label htmlFor="admin-pin" className="label">Staff PIN</label>
              <input
                id="admin-pin"
                type="password"
                inputMode="numeric"
                autoComplete="off"
                value={value}
                onChange={(event) => setValue(event.target.value)}
                className="field text-center font-mono !text-xl tracking-[0.3em]"
                placeholder="••••"
                autoFocus
              />
            </div>
            {error && (
              <div className="rounded-2xl border border-rose-400/25 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">{error}</div>
            )}
            <button type="submit" disabled={busy || !value} className="btn-primary w-full">
              {busy ? "Checking…" : "Unlock dashboard"}
            </button>
          </form>
          <Link to="/" className="btn-ghost mt-3 w-full !min-h-[44px] text-sm">
            Back to the storefront
          </Link>
        </div>
        <p className="mt-5 max-w-sm text-center text-xs leading-relaxed text-white/50">
          Wrong PIN attempts are limited to 8 per 10 minutes for each visitor address.
        </p>
      </div>
    </div>
  );
}

export default function AdminPage() {
  const [pin, setPin] = useState(() => storedPin());
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<TabId>("overview");

  useEffect(() => {
    const existing = storedPin();
    if (!existing) {
      setReady(true);
      return;
    }
    api.admin
      .session(existing)
      .then(() => setReady(true))
      .catch(() => {
        clearPin();
        setPin("");
        setReady(true);
      });
  }, []);

  if (!ready) {
    return (
      <div className="min-h-[100dvh]">
        <Header />
        <div className="mx-auto max-w-md px-4 pt-[160px] text-center text-sm text-white/60">Checking your dashboard session…</div>
      </div>
    );
  }

  if (!pin) {
    return (
      <PinGate
        onUnlocked={(value) => {
          savePin(value);
          setPin(value);
        }}
      />
    );
  }

  const lock = () => {
    clearPin();
    setPin("");
  };

  return (
    <div className="min-h-[100dvh]">
      <Header />
      <div className="mx-auto max-w-[1500px] px-4 pb-20 pt-[92px] sm:px-6 lg:px-8">
        <div className="flex flex-col gap-5 lg:flex-row">
          <aside className="lg:w-[224px] lg:shrink-0">
            <div className="plate p-2.5">
              <p className="px-3 pb-2 pt-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/50">
                Staff dashboard
              </p>
              <nav aria-label="Dashboard sections" className="flex gap-1 overflow-x-auto no-scrollbar lg:flex-col">
                {TABS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTab(item.id)}
                      className={`admin-nav-item shrink-0 ${tab === item.id ? "admin-nav-item-active" : ""}`}
                      aria-current={tab === item.id ? "page" : undefined}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {item.label}
                    </button>
                  );
                })}
              </nav>
              <button
                type="button"
                onClick={lock}
                className="admin-nav-item mt-1 !text-rose-200/75 hover:!bg-rose-500/10 hover:!text-rose-100"
              >
                <Lock className="h-4 w-4 shrink-0" aria-hidden="true" /> Lock dashboard
              </button>
            </div>
          </aside>

          <div className="min-w-0 flex-1">
            {tab === "overview" && <OverviewTab pin={pin} onOpenOrders={() => setTab("orders")} />}
            {tab === "orders" && <OrdersTab pin={pin} />}
            {tab === "catalogue" && <CatalogueTab pin={pin} />}
            {tab === "storage" && <StorageTab pin={pin} />}
            {tab === "transfers" && <TransfersTab pin={pin} />}
            {tab === "analytics" && <AnalyticsTab pin={pin} />}
            {tab === "customers" && <CustomersTab pin={pin} />}
            {tab === "devices" && <DevicesTab pin={pin} />}
            {tab === "activity" && <ActivityTab pin={pin} />}
            {tab === "settings" && <SettingsTab pin={pin} />}
          </div>
        </div>
      </div>
    </div>
  );
}
