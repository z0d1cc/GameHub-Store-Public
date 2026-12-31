import {
  ArrowRight,
  ClipboardList,
  CircleDollarSign,
  Gamepad2,
  HardDrive,
  Library,
  PackageCheck,
  RefreshCw,
  Server,
  Users,
  Wallet,
} from "lucide-react";
import { useEffect } from "react";
import { useToast } from "../context/ToastProvider";
import { api } from "../lib/api";
import {
  formatDateTime,
  formatDzd,
  formatGb,
  formatStorageGb,
  orderStatusTone,
  paymentTone,
} from "../lib/format";
import type { StatsSummary } from "../types";
import { BarsChart } from "./charts";
import { useAsync } from "./useAsync";
import { Badge, ErrorNote, LoadingBlock, PageHead, Panel, StatCard } from "./ui";

export function OverviewTab({ pin, onOpenOrders }: { pin: string; onOpenOrders: () => void }) {
  const { notify } = useToast();
  const { data, loading, error, reload } = useAsync(
    () => api.admin.stats(pin),
    [pin],
    null as StatsSummary | null
  );

  useEffect(() => {
    const timer = window.setInterval(() => void reload(true), 15000);
    return () => window.clearInterval(timer);
  }, [reload]);

  const copyPinNote = async () => {
    try {
      const meta = await fetch("/api/meta").then((r) => r.json() as Promise<{ store?: string }>);
      notify(`Storefront name: ${meta.store ?? "GAMEHUB Store"}.`, "info");
    } catch {
      notify("Could not read the storefront settings.", "error");
    }
  };

  return (
    <div>
      <PageHead
        eyebrow="Staff dashboard"
        title={data?.store.name ? `${data.store.name} · Overview` : "Overview"}
        subtitle="Live snapshot of the catalogue, storage, requests and recorded payments. Refreshes every 15 seconds."
        actions={
          <>
            <button type="button" onClick={copyPinNote} className="btn-sm">
              Store info
            </button>
            <button type="button" onClick={() => void reload()} className="btn-sm">
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Refresh
            </button>
          </>
        }
      />

      {error && <div className="mb-4"><ErrorNote message={error} onRetry={() => void reload()} /></div>}
      {!data ? (
        loading ? <LoadingBlock /> : null
      ) : (
        <div className="space-y-5">
          <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Catalogue games" value={data.games.total} hint={`${data.games.selectable} visible in the storefront · ${data.games.featured} featured`} icon={Library} />
            <StatCard label="PKG files indexed" value={data.storage.library.pkg_files} hint={`${formatGb(data.storage.library.catalog_size_gb)} total known size`} icon={PackageCheck} accent="from-fuchsia-600/30 to-violet-500/10 text-fuchsia-200" />
            <StatCard label="Game HDDs" value={`${data.storage.hdd.connected}/${data.storage.hdd.registered}`} hint={data.storage.hdd.registered > 0 ? `${formatStorageGb(data.storage.hdd.free_gb)} free of ${formatStorageGb(data.storage.hdd.total_gb)}` : "Register drives in the Multi-HDD manager"} icon={HardDrive} accent="from-sky-600/30 to-electric/10 text-sky-200" />
            <StatCard label="Orders" value={data.orders.total} hint={`${data.orders.active} active · ${data.orders.today} today`} icon={ClipboardList} accent="from-amber-600/25 to-orange-500/10 text-amber-200" />
            <StatCard label="Revenue today" value={formatDzd(data.revenue.today)} hint="From recorded payments only" icon={Wallet} accent="from-emerald-600/25 to-teal-500/10 text-emerald-200" />
            <StatCard label="Revenue this month" value={formatDzd(data.revenue.month)} hint={`All time: ${formatDzd(data.revenue.total)}`} icon={CircleDollarSign} accent="from-emerald-600/25 to-lime-500/10 text-emerald-200" />
            <StatCard label="Unpaid orders" value={data.orders.unpaid} hint={`${data.orders.paid} paid · ${data.orders.ready} ready for pickup`} icon={Users} accent="from-rose-600/25 to-pink-500/10 text-rose-200" />
            <StatCard label="Devices online" value={`${data.devices.online}/${data.devices.total}`} hint={`${data.devices.kiosk_online} kiosk online · ${data.devices.maintenance} in maintenance`} icon={Gamepad2} accent="from-violet-600/30 to-fuchsia-500/10 text-violet-200" />
          </div>

          <div className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
            <Panel title="Requests · last 7 days">
              <BarsChart data={data.orders_by_day.map((day) => ({ label: day.label, value: day.count }))} />
            </Panel>
            <Panel title="Catalogue by genre">
              <ul className="space-y-2.5">
                {data.genre_distribution.map((row) => {
                  const max = Math.max(1, ...data.genre_distribution.map((item) => item.count));
                  return (
                    <li key={row.genre} className="flex items-center gap-3 text-sm">
                      <span className="w-24 shrink-0 truncate text-white/55">{row.genre}</span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                        <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-400" style={{ width: `${Math.round((row.count / max) * 100)}%` }} />
                      </div>
                      <span className="w-7 shrink-0 text-right font-semibold text-white/75">{row.count}</span>
                    </li>
                  );
                })}
              </ul>
            </Panel>
          </div>

          <div className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
            <Panel
              title="Recent orders"
              actions={
                <button type="button" onClick={onOpenOrders} className="btn-sm">
                  Open orders <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              }
            >
              {data.recent_orders.length === 0 ? (
                <p className="text-sm text-white/40">No orders yet. New requests from the kiosk appear here.</p>
              ) : (
                <ul className="divide-y divide-white/[0.06]">
                  {data.recent_orders.map((order) => (
                    <li key={order.id} className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0">
                      <div className="min-w-0">
                        <p className="font-mono text-sm font-semibold tracking-[0.08em] text-white">{order.order_number}</p>
                        <p className="mt-0.5 text-xs text-white/40">
                          {order.customer_name || "Walk-in customer"} · {order.item_count} title(s) · {formatDateTime(order.created_at)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-white/70">
                          {order.total_amount > 0 ? formatDzd(order.total_amount) : "At counter"}
                        </span>
                        <Badge className={orderStatusTone(order.status)}>{order.status_label}</Badge>
                        <Badge className={paymentTone(order.payment_status)}>{order.payment_status_label}</Badge>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            <div className="space-y-5">
              <Panel title="Server storage">
                <div className="space-y-3 text-sm">
                  <div className="flex items-center gap-2 text-white/50">
                    <Server className="h-4 w-4 text-fuchsia-300" aria-hidden="true" /> PC upload disk
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-white/[0.06]">
                    <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-aqua" style={{ width: `${Math.min(100, data.storage.pc.percent_used)}%` }} />
                  </div>
                  <p className="text-xs text-white/40">
                    {formatStorageGb(data.storage.pc.used_gb)} used of {formatStorageGb(data.storage.pc.total_gb)} · {data.storage.pc.percent_used}%
                  </p>
                  <div className="grid grid-cols-2 gap-2.5 border-t border-white/[0.07] pt-3 text-xs">
                    <div>
                      <p className="text-white/35">Active requests</p>
                      <p className="mt-0.5 font-semibold text-white">{data.storage.active_requests.orders}</p>
                    </div>
                    <div>
                      <p className="text-white/35">Requested size</p>
                      <p className="mt-0.5 font-semibold text-white">{formatGb(data.storage.active_requests.requested_size_gb)}</p>
                    </div>
                    <div>
                      <p className="text-white/35">Console capacity</p>
                      <p className="mt-0.5 font-semibold text-white">{formatStorageGb(data.storage.console_storage.total_gb)}</p>
                    </div>
                    <div>
                      <p className="text-white/35">Reporting consoles</p>
                      <p className="mt-0.5 font-semibold text-white">{data.storage.console_storage.reporting_consoles}/{data.storage.console_storage.total_consoles}</p>
                    </div>
                  </div>
                </div>
              </Panel>

              <Panel title="PS4 integration">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className="border-fuchsia-400/30 bg-fuchsia-500/10 text-fuchsia-200">{data.integration.firmware}</Badge>
                  <Badge className={data.integration.installation_supported ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-200" : "border-white/12 bg-white/[0.04] text-white/60"}>
                    {data.integration.installation_supported ? "Handoff available (GoldHEN)" : "Request intake only"}
                  </Badge>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-white/45">{data.integration.message}</p>
                <p className="mt-2 text-xs leading-relaxed text-white/35">
                  Modified PS4: GoldHEN FTP server on TCP 2121. GAMEHUB uploads PKG files into /data/pkg; staff install
                  them in Package Installer on the console. “Upload complete” is never shown as installed.
                </p>
              </Panel>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
