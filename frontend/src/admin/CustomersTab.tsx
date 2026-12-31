import { Phone, RefreshCw, Users } from "lucide-react";
import { api } from "../lib/api";
import { formatDate, formatDzd } from "../lib/format";
import type { Customer } from "../types";
import { useAsync } from "./useAsync";
import { EmptyNote, ErrorNote, LoadingBlock, PageHead, Panel } from "./ui";

export function CustomersTab({ pin }: { pin: string }) {
  const { data: customers, loading, error, reload } = useAsync(
    () => api.admin.customers(pin),
    [pin],
    [] as Customer[]
  );

  return (
    <div>
      <PageHead
        eyebrow="Customer records"
        title="Customers"
        subtitle="Customers are created automatically when a kiosk order includes a name. Phone numbers stay optional."
        actions={
          <button type="button" onClick={() => void reload()} className="btn-sm">
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Refresh
          </button>
        }
      />

      {error && <div className="mb-4"><ErrorNote message={error} onRetry={() => void reload()} /></div>}

      <Panel title={`Customer records (${customers.length})`}>
        {loading && customers.length === 0 ? (
          <LoadingBlock label="Loading customers…" />
        ) : customers.length === 0 ? (
          <EmptyNote icon={Users} title="No customer records yet" copy="When a customer adds a name to an order at the kiosk, their record appears here with order count and recorded spending." />
        ) : (
          <div className="-mx-1 overflow-x-auto">
            <table className="data-table min-w-[680px]">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Phone</th>
                  <th className="text-right">Orders</th>
                  <th className="text-right">Recorded spending</th>
                  <th>Last order</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((customer) => (
                  <tr key={customer.id}>
                    <td>
                      <p className="font-semibold text-white">{customer.name}</p>
                      <p className="mt-0.5 text-xs text-white/35">First seen {formatDate(customer.created_at)}</p>
                    </td>
                    <td>
                      {customer.phone ? (
                        <span className="inline-flex items-center gap-1.5 text-xs text-white/70">
                          <Phone className="h-3.5 w-3.5 text-fuchsia-300" aria-hidden="true" /> {customer.phone}
                        </span>
                      ) : (
                        <span className="text-xs text-white/30">No phone</span>
                      )}
                    </td>
                    <td className="text-right">{customer.orders_count}</td>
                    <td className="text-right font-semibold text-emerald-200">{formatDzd(customer.total_spent)}</td>
                    <td className="whitespace-nowrap text-xs">{customer.last_order_at ? formatDate(customer.last_order_at) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-4 text-xs leading-relaxed text-white/35">
          Customer names and phone numbers are staff-only. The public order tracking page never shows them.
        </p>
      </Panel>
    </div>
  );
}
