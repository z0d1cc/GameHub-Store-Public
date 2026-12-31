import { CheckCircle2, CreditCard, Loader2, RefreshCw, Send, Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import { useToast } from "../context/ToastProvider";
import { api } from "../lib/api";
import {
  formatDateTime,
  formatDzd,
  formatGb,
  orderStatusTone,
  paymentTone,
  transferStatusLabel,
} from "../lib/format";
import type { Device, InstallJob, Order, PaymentStatus } from "../types";
import { useAsync } from "./useAsync";
import { Badge, EmptyNote, ErrorNote, LoadingBlock, PageHead, Panel } from "./ui";

const NEXT_STATUS: Record<string, string[]> = {
  pending: ["queued", "cancelled"],
  queued: ["preparing", "cancelled"],
  preparing: ["ready", "cancelled"],
  ready: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
};

const STATUS_LABELS: Record<string, string> = {
  pending: "Request received",
  queued: "In queue",
  preparing: "Preparing",
  ready: "Ready for customer",
  completed: "Collected",
  cancelled: "Cancelled",
};

const PAY_OPTIONS: { value: PaymentStatus; label: string }[] = [
  { value: "unpaid", label: "Unpaid" },
  { value: "partially_paid", label: "Partially paid" },
  { value: "paid", label: "Paid in full" },
  { value: "refunded", label: "Refunded" },
  { value: "cancelled", label: "Payment cancelled" },
];

export function OrdersTab({ pin }: { pin: string }) {
  const { notify } = useToast();
  const { data: orders, setData: setOrders, loading, error, reload } = useAsync(
    () => api.orders.list(pin),
    [pin],
    [] as Order[]
  );
  const { data: devices } = useAsync(() => api.devices.list(pin), [pin], [] as Device[]);
  const [filter, setFilter] = useState("all");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [job, setJob] = useState<InstallJob | null>(null);
  const [jobLoading, setJobLoading] = useState(false);
  const [deviceId, setDeviceId] = useState("");
  const [payStatus, setPayStatus] = useState<PaymentStatus>("unpaid");
  const [partialAmount, setPartialAmount] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const ps4Devices = devices.filter((device) => device.kind === "ps4");
  const selected = orders.find((order) => order.id === selectedId) ?? null;

  const applyOrder = (updated: Order) => {
    setOrders((list) => list.map((entry) => (entry.id === updated.id ? updated : entry)));
  };

  const selectOrder = async (order: Order) => {
    setSelectedId(order.id);
    setJob(null);
    setPayStatus(order.payment_status);
    setPartialAmount(order.paid_amount > 0 ? String(order.paid_amount) : "");
    setDeviceId((current) => current || ps4Devices[0]?.id || "");
    setJobLoading(true);
    try {
      const result = await api.orders.install(pin, order.id);
      setJob(result.job);
    } catch {
      setJob(null);
    } finally {
      setJobLoading(false);
    }
  };

  const changeStatus = async (status: string) => {
    if (!selected || busy) return;
    setBusy(`status-${status}`);
    try {
      const updated = await api.orders.setStatus(pin, selected.id, status);
      applyOrder(updated);
      notify(`Order ${updated.order_number}: ${updated.status_label}.`, "success");
    } catch (err) {
      notify((err as Error).message, "error");
    } finally {
      setBusy(null);
    }
  };

  const savePayment = async () => {
    if (!selected || busy) return;
    let amount: number | undefined;
    if (payStatus === "partially_paid") {
      amount = Math.round(Number(partialAmount));
      if (!Number.isFinite(amount) || amount <= 0) {
        notify("Enter the amount the customer has paid, in DZD.", "error");
        return;
      }
    }
    setBusy("payment");
    try {
      const body: { payment_status: PaymentStatus; paid_amount?: number } = { payment_status: payStatus };
      if (amount !== undefined) body.paid_amount = amount;
      const updated = await api.orders.setPayment(pin, selected.id, body);
      applyOrder(updated);
      setPayStatus(updated.payment_status);
      setPartialAmount(updated.paid_amount > 0 ? String(updated.paid_amount) : "");
      notify(`Payment saved: ${updated.payment_status_label} (${formatDzd(updated.paid_amount)} recorded).`, "success");
    } catch (err) {
      notify((err as Error).message, "error");
    } finally {
      setBusy(null);
    }
  };

  const dispatch = async () => {
    if (!selected || !deviceId || busy) return;
    setBusy("dispatch");
    try {
      const result = await api.orders.dispatch(pin, selected.id, deviceId);
      setJob(result.job);
      notify(result.message, result.accepted ? "success" : "error");
    } catch (err) {
      notify((err as Error).message, "error");
    } finally {
      setBusy(null);
    }
  };

  const checkProgress = async () => {
    if (!selected || busy) return;
    setBusy("progress");
    try {
      const result = await api.orders.install(pin, selected.id);
      setJob(result.job);
      if (result.job) {
        notify(result.job.message || "Progress updated.", result.job.status === "failed" ? "error" : "info");
      } else {
        notify("No install task exists for this order yet.", "info");
      }
    } catch (err) {
      notify((err as Error).message, "error");
    } finally {
      setBusy(null);
    }
  };

  // While an FTP upload is running, refresh its progress from this PC.
  const jobStatus = job?.status;
  useEffect(() => {
    if (!selectedId || (jobStatus !== "sent" && jobStatus !== "receiving")) return;
    const timer = setInterval(() => {
      api.orders
        .install(pin, selectedId)
        .then((result) => setJob(result.job))
        .catch(() => undefined);
    }, 2000);
    return () => clearInterval(timer);
  }, [pin, selectedId, jobStatus]);

  const filters = ["all", "pending", "queued", "preparing", "ready", "completed", "cancelled"];
  const visible = filter === "all" ? orders : orders.filter((order) => order.status === filter);

  return (
    <div>
      <PageHead
        eyebrow="Orders & payments"
        title="Orders"
        subtitle="Move orders through the counter flow, record payments and upload PKG files to a modified PS4 over FTP (port 2121). Order status is always changed by staff."
        actions={
          <button type="button" onClick={() => void reload()} className="btn-sm">
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Refresh
          </button>
        }
      />

      {error && <div className="mb-4"><ErrorNote message={error} onRetry={() => void reload()} /></div>}

      <div className="grid gap-5 xl:grid-cols-[380px_1fr]">
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {filters.map((value) => (
              <button key={value} type="button" onClick={() => setFilter(value)} className={`chip-sm ${filter === value ? "chip-active" : ""}`}>
                {value === "all" ? "All" : STATUS_LABELS[value] ?? value}
              </button>
            ))}
          </div>

          {loading && orders.length === 0 ? (
            <LoadingBlock label="Loading orders…" />
          ) : visible.length === 0 ? (
            <EmptyNote title="No orders here" copy="New customer requests from the kiosk appear in this list." />
          ) : (
            <div className="space-y-2.5 xl:max-h-[72vh] xl:overflow-y-auto xl:pr-1.5">
              {visible.map((order) => (
                <button
                  key={order.id}
                  type="button"
                  onClick={() => void selectOrder(order)}
                  className={`w-full rounded-2xl border p-4 text-left transition ${
                    selectedId === order.id
                      ? "border-fuchsia-400/45 bg-fuchsia-500/[0.08] shadow-glow-magenta"
                      : "border-white/[0.07] bg-ink-850/80 hover:border-white/20"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-sm font-semibold tracking-[0.08em] text-white">{order.order_number}</span>
                    <Badge className={orderStatusTone(order.status)}>{order.status_label}</Badge>
                  </div>
                  <p className="mt-2 text-xs text-white/45">
                    {order.customer_name || "Walk-in customer"} · {order.item_count} title(s) · {formatDateTime(order.created_at)}
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-bold text-white">
                      {order.total_amount > 0 ? formatDzd(order.total_amount) : "Price at counter"}
                    </span>
                    <Badge className={paymentTone(order.payment_status)}>{order.payment_status_label}</Badge>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="min-w-0">
          {!selected ? (
            <EmptyNote title="Choose an order" copy="Select a request on the left to see its titles, payment and PS4 installation controls." />
          ) : (
            <div className="space-y-4">
              <Panel>
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-2xl font-extrabold tracking-[-0.03em] text-white">{selected.order_number}</h2>
                      <Badge className={orderStatusTone(selected.status)}>{selected.status_label}</Badge>
                      <Badge className={paymentTone(selected.payment_status)}>{selected.payment_status_label}</Badge>
                    </div>
                    <p className="mt-2 text-sm text-white/45">
                      {selected.customer_name || "Walk-in customer"}
                      {selected.customer_phone ? ` · ${selected.customer_phone}` : ""} · {formatDateTime(selected.created_at)}
                    </p>
                    {selected.note && <p className="mt-2 rounded-xl border border-white/[0.06] bg-white/[0.025] px-3.5 py-2.5 text-sm text-white/60">Note: {selected.note}</p>}
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/35">Order total</p>
                    <p className="mt-1 font-display text-2xl font-extrabold tracking-[-0.02em] text-white">
                      {selected.total_amount > 0 ? formatDzd(selected.total_amount) : "At counter"}
                    </p>
                    <p className="mt-1 text-xs text-white/40">{selected.item_count} title(s) · {selected.total_size_gb ? formatGb(selected.total_size_gb) : "size not set"}</p>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-white/[0.07] pt-4">
                  <span className="mr-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/35">Move order</span>
                  {(NEXT_STATUS[selected.status] ?? []).length === 0 ? (
                    <span className="text-xs text-white/40">No further status changes for this order.</span>
                  ) : (
                    (NEXT_STATUS[selected.status] ?? []).map((next) => (
                      <button
                        key={next}
                        type="button"
                        onClick={() => void changeStatus(next)}
                        disabled={Boolean(busy)}
                        className={`${next === "cancelled" ? "btn-sm-danger" : "btn-sm-accent"} !min-h-[40px]`}
                      >
                        {busy === `status-${next}` && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                        {next === "cancelled" ? "Cancel order" : `Move to ${STATUS_LABELS[next] ?? next}`}
                      </button>
                    ))
                  )}
                </div>
              </Panel>

              <Panel title={`Titles (${selected.items.length})`}>
                <ul className="divide-y divide-white/[0.06]">
                  {selected.items.map((item, index) => (
                    <li key={`${item.title}-${index}`} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">{item.title}</p>
                        <p className="text-xs text-white/40">{item.genre} · {item.file_size_gb ? formatGb(item.file_size_gb) : "size not set"}</p>
                      </div>
                      <span className="shrink-0 text-sm font-semibold text-white/80">
                        {item.unit_price > 0 ? formatDzd(item.unit_price) : "At counter"}
                      </span>
                    </li>
                  ))}
                </ul>
              </Panel>

              <div className="grid gap-4 lg:grid-cols-2">
                <Panel title="Payment">
                  <div className="space-y-3">
                    <div>
                      <label htmlFor="pay-status" className="label">Payment status</label>
                      <select
                        id="pay-status"
                        value={payStatus}
                        onChange={(event) => setPayStatus(event.target.value as PaymentStatus)}
                        className="field-sm"
                      >
                        {PAY_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value} className="bg-ink-800">
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    {payStatus === "partially_paid" && (
                      <div>
                        <label htmlFor="pay-amount" className="label">Amount paid so far (DZD)</label>
                        <input
                          id="pay-amount"
                          type="number"
                          min={0}
                          inputMode="numeric"
                          value={partialAmount}
                          onChange={(event) => setPartialAmount(event.target.value)}
                          className="field-sm"
                          placeholder="Example: 1000"
                        />
                      </div>
                    )}
                    <p className="text-xs leading-relaxed text-white/35">
                      {payStatus === "paid"
                        ? `Saving marks the full order total (${formatDzd(selected.total_amount)}) as paid.`
                        : "Only paid and partially paid amounts count as revenue in Financial analytics."}
                    </p>
                    <button type="button" onClick={() => void savePayment()} disabled={Boolean(busy)} className="btn-sm-accent !min-h-[42px]">
                      {busy === "payment" ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />}
                      Save payment
                    </button>
                    <p className="flex items-center gap-1.5 text-xs text-white/40">
                      <Wallet className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                      Recorded: {formatDzd(selected.paid_amount)}
                    </p>
                  </div>
                </Panel>

                <Panel title="PS4 upload · GoldHEN FTP (port 2121)">
                  <div className="space-y-3">
                    <div>
                      <label htmlFor="station" className="label">PS4 station</label>
                      <select
                        id="station"
                        value={deviceId}
                        onChange={(event) => setDeviceId(event.target.value)}
                        className="field-sm"
                      >
                        <option value="" className="bg-ink-800">Choose a station…</option>
                        {ps4Devices.map((device) => (
                          <option key={device.id} value={device.id} className="bg-ink-800">
                            {device.name}{device.ip_address ? ` · ${device.ip_address}` : " · no IP"}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => void dispatch()} disabled={Boolean(busy) || !deviceId} className="btn-sm-accent !min-h-[42px]">
                        {busy === "dispatch" ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Send className="h-3.5 w-3.5" aria-hidden="true" />}
                        Send PKG to PS4
                      </button>
                      <button type="button" onClick={() => void checkProgress()} disabled={Boolean(busy)} className="btn-sm !min-h-[42px]">
                        {busy === "progress" ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                        Refresh upload progress
                      </button>
                    </div>

                    {jobLoading ? (
                      <p className="text-xs text-white/40">Checking the latest install task…</p>
                    ) : job ? (
                      <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-white/75">{transferStatusLabel(job.status)}</span>
                          <span className="font-mono text-xs text-fuchsia-200">{job.progress}%</span>
                        </div>
                        <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/[0.07]">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${job.status === "failed" ? "bg-rose-500" : "bg-gradient-to-r from-violet-500 via-fuchsia-500 to-aqua"}`}
                            style={{ width: `${Math.max(3, job.progress)}%` }}
                          />
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-white/45">{job.message}</p>
                        {job.console_reachable === false && (
                          <p className="mt-1.5 text-xs text-amber-200/80">Console did not answer. The last known state is shown.</p>
                        )}
                        <p className="mt-2 text-[11px] leading-relaxed text-white/35">
                          Upload #{job.id} · GAMEHUB uploads the file only. Install it on the PS4 in Package Installer and verify by hand.
                        </p>
                      </div>
                    ) : (
                      <p className="text-xs leading-relaxed text-white/40">
                        No upload yet. On the modified PS4 enable GoldHEN FTP Server (port 2121), set the station IP in
                        Devices, add a PKG file to each title in the Catalogue, then press “Send PKG to PS4”.
                      </p>
                    )}
                    <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-white/35">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300/70" aria-hidden="true" />
                      Sending uploads the PKG files over FTP into /data/pkg on the PS4. It never changes the order status. A finished upload is not an installed game — finish it in Package Installer on the console.
                    </p>
                  </div>
                </Panel>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
