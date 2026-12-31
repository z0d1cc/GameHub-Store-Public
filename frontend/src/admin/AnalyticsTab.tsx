import {
  BarChart3,
  CalendarDays,
  CircleDollarSign,
  CreditCard,
  ListChecks,
  RefreshCw,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { useState } from "react";
import { api } from "../lib/api";
import { formatDzd } from "../lib/format";
import type { Analytics } from "../types";
import { BarsChart } from "./charts";
import { useAsync } from "./useAsync";
import { EmptyNote, ErrorNote, LoadingBlock, PageHead, Panel, StatCard } from "./ui";

export function AnalyticsTab({ pin }: { pin: string }) {
  const [days, setDays] = useState(30);
  const { data, loading, error, reload } = useAsync(
    () => api.admin.analytics(pin, days),
    [pin, days],
    null as Analytics | null
  );

  const labelEvery = days > 60 ? 10 : days > 14 ? 5 : 1;

  return (
    <div>
      <PageHead
        eyebrow="Financial analytics"
        title="Revenue & best sellers"
        subtitle="Revenue is calculated only from payments staff record on orders (paid and partially paid). Confirmed orders alone never add revenue."
        actions={
          <>
            <div className="flex items-center gap-1 rounded-xl border border-white/[0.09] bg-white/[0.03] p-1">
              {[7, 30, 90].map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setDays(value)}
                  className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${days === value ? "bg-gradient-to-r from-violet-600 to-fuchsia-500 text-white" : "text-white/50 hover:text-white"}`}
                >
                  {value} days
                </button>
              ))}
            </div>
            <button type="button" onClick={() => void reload()} className="btn-sm">
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Refresh
            </button>
          </>
        }
      />

      {error && <div className="mb-4"><ErrorNote message={error} onRetry={() => void reload()} /></div>}

      {!data ? (
        loading ? <LoadingBlock label="Calculating analytics…" /> : null
      ) : (
        <div className="space-y-5">
          <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Total revenue" value={formatDzd(data.revenue.total)} hint={`All recorded payments · ${data.totals.orders} orders`} icon={CircleDollarSign} accent="from-emerald-600/25 to-teal-500/10 text-emerald-200" />
            <StatCard label="Revenue today" value={formatDzd(data.revenue.today)} hint="Payments recorded on today's orders" icon={Wallet} />
            <StatCard label="Last 7 days" value={formatDzd(data.revenue.week)} hint={`This month: ${formatDzd(data.revenue.month)}`} icon={CalendarDays} accent="from-fuchsia-600/30 to-violet-500/10 text-fuchsia-200" />
            <StatCard label="Average order value" value={formatDzd(data.revenue.average_order_value)} hint={`${data.revenue.orders_with_payment} orders with a recorded payment`} icon={TrendingUp} accent="from-sky-600/30 to-electric/10 text-sky-200" />
            <StatCard label="Paid orders" value={data.revenue.paid_orders} hint="Full payment recorded" icon={CreditCard} accent="from-emerald-600/25 to-lime-500/10 text-emerald-200" />
            <StatCard label="Partially paid" value={data.revenue.partially_paid_orders} hint={`${data.revenue.unpaid_orders} unpaid · ${data.revenue.refunded_orders} refunded`} icon={Wallet} accent="from-amber-600/25 to-orange-500/10 text-amber-200" />
            <StatCard label="Items sold" value={data.totals.items_sold} hint="Titles in orders with a recorded payment" icon={ListChecks} accent="from-violet-600/30 to-fuchsia-500/10 text-violet-200" />
            <StatCard label="Total orders" value={data.totals.orders} hint={`Window: last ${data.days} days for the chart`} icon={BarChart3} accent="from-rose-600/25 to-pink-500/10 text-rose-200" />
          </div>

          <Panel title={`Revenue by day · last ${data.days} days`}>
            <BarsChart
              data={data.revenue_by_day.map((day) => ({ label: day.label, value: day.revenue }))}
              formatValue={(value) => formatDzd(value)}
              labelEvery={labelEvery}
              height={220}
            />
          </Panel>

          <div className="grid gap-5 xl:grid-cols-2">
            <Panel title="Best-selling games">
              {data.best_sellers.length === 0 ? (
                <EmptyNote title="No sales recorded yet" copy="Record a payment on an order in Orders, then the best sellers list fills in." icon={BarChart3} />
              ) : (
                <div className="-mx-1 overflow-x-auto">
                  <table className="data-table min-w-[420px]">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Game</th>
                        <th className="text-right">Copies</th>
                        <th className="text-right">Revenue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.best_sellers.map((row, index) => (
                        <tr key={row.title}>
                          <td className="w-10 text-white/35">{index + 1}</td>
                          <td className="font-semibold text-white">{row.title}</td>
                          <td className="text-right">{row.quantity}</td>
                          <td className="text-right font-semibold text-emerald-200">{formatDzd(row.revenue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>

            <Panel title="Most requested games">
              {data.most_requested.length === 0 ? (
                <EmptyNote title="No requests yet" copy="Customer requests appear here, including unpaid ones." icon={ListChecks} />
              ) : (
                <ul className="space-y-2.5">
                  {data.most_requested.map((row, index) => {
                    const max = Math.max(1, ...data.most_requested.map((item) => item.count));
                    return (
                      <li key={row.title} className="flex items-center gap-3 text-sm">
                        <span className="w-5 shrink-0 text-right text-xs text-white/30">{index + 1}</span>
                        <span className="w-36 shrink-0 truncate text-white/70 sm:w-44">{row.title}</span>
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                          <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-400" style={{ width: `${Math.round((row.count / max) * 100)}%` }} />
                        </div>
                        <span className="w-7 shrink-0 text-right font-semibold text-white/75">{row.count}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Panel>
          </div>

          <p className="text-xs leading-relaxed text-white/35">
            How revenue is counted: a paid order adds its full total, a partially paid order adds the recorded amount,
            unpaid / refunded / cancelled payments add nothing. The chart window covers requests created in the last {data.days} days.
          </p>
        </div>
      )}
    </div>
  );
}
