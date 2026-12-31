import { ArrowLeft, Check, Copy, Loader2, RefreshCw, XCircle } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { GameCover } from "../components/GameCover";
import { useToast } from "../context/ToastProvider";
import { api } from "../lib/api";
import { formatDateTime, formatDzd, formatGb, orderStatusTone, paymentTone } from "../lib/format";
import type { Order } from "../types";

const FLOW = [
  { status: "pending", label: "Request received", hint: "The counter has your list." },
  { status: "queued", label: "In queue", hint: "You are in the working queue." },
  { status: "preparing", label: "Preparing", hint: "Staff are getting your titles ready." },
  { status: "ready", label: "Ready", hint: "Ready for you at the counter." },
  { status: "completed", label: "Collected", hint: "Order handed over. Enjoy!" },
];

export default function OrderStatus() {
  const { orderNumber = "" } = useParams();
  const location = useLocation();
  const { notify } = useToast();
  const initialOrder = (location.state as { order?: Order } | null)?.order;
  const [order, setOrder] = useState<Order | null>(
    initialOrder && initialOrder.order_number === orderNumber.toUpperCase() ? initialOrder : null
  );
  const [loading, setLoading] = useState(!order);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const data = await api.orders.track(orderNumber);
        setOrder(data);
        setError(null);
      } catch (err) {
        if (!silent) setError((err as Error).message);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [orderNumber]
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!order) return;
    if (!["pending", "queued", "preparing"].includes(order.status)) return;
    const timer = window.setInterval(() => void load(true), 8000);
    return () => window.clearInterval(timer);
  }, [order, load]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(orderNumber.toUpperCase());
      setCopied(true);
      notify("Order code copied.", "success");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      notify("Could not copy the code. Select it by hand.", "error");
    }
  };

  if (loading && !order) {
    return (
      <div className="mx-auto max-w-3xl px-4 pt-14 sm:px-6">
        <div className="plate flex items-center justify-center gap-3 p-14 text-white/65">
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> Loading your request…
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="mx-auto max-w-2xl px-4 pt-14 text-center sm:px-6">
        <div className="rounded-2xl border border-rose-400/25 bg-rose-500/[0.08] p-10">
          <XCircle className="mx-auto h-10 w-10 text-rose-300" aria-hidden="true" />
          <h1 className="mt-4 font-display text-2xl font-extrabold text-white">Request not found</h1>
          <p className="mx-auto mt-2 max-w-md text-sm text-white/65">{error ?? "Check the order code and try again."}</p>
          <Link to="/track" className="btn-secondary mt-6 inline-flex">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Look up another code
          </Link>
        </div>
      </div>
    );
  }

  const cancelled = order.status === "cancelled";
  const currentIndex = FLOW.findIndex((step) => step.status === order.status);

  return (
    <div className="mx-auto max-w-[1180px] px-4 pt-8 sm:px-6 sm:pt-12 lg:px-10">
      <div className="flex flex-col gap-4 rounded-2xl border border-fuchsia-400/20 bg-gradient-to-br from-ink-750 via-ink-850 to-ink-900 p-5 shadow-plate sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-sm font-medium text-fuchsia-200">Order confirmation</p>
            <h1 className="mt-1.5 font-display text-[32px] font-extrabold leading-tight tracking-[-0.03em] text-white sm:text-[42px]">
              Show this code at the counter
            </h1>
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <span className="rounded-xl border border-fuchsia-400/30 bg-fuchsia-500/10 px-4 py-2.5 font-mono text-xl font-semibold tracking-[0.1em] text-fuchsia-100 sm:text-2xl">
                {order.order_number}
              </span>
              <button type="button" onClick={copy} className="btn-sm-accent !min-h-[44px] !rounded-xl !px-4">
                {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                {copied ? "Copied" : "Copy code"}
              </button>
            </div>
            <p className="mt-3 text-xs text-white/50">Created {formatDateTime(order.created_at)}</p>
          </div>
          <div className="flex flex-col items-start gap-2 sm:items-end">
            <span className={`rounded-full border px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.12em] ${orderStatusTone(order.status)}`}>
              {order.status_label}
            </span>
            <span className={`rounded-full border px-3 py-1 text-[11px] font-semibold ${paymentTone(order.payment_status)}`}>
              Payment: {order.payment_status_label}
            </span>
            {order.queue_position !== null && (
              <span className="text-xs text-white/60">
                Queue position <span className="font-semibold text-white">#{order.queue_position}</span>
              </span>
            )}
            <button type="button" onClick={() => void load(true)} className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/55 transition hover:text-white">
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Refresh
            </button>
          </div>
        </div>

        {cancelled ? (
          <div className="rounded-2xl border border-rose-400/25 bg-rose-500/10 px-4 py-3.5 text-sm text-rose-100">
            This request was cancelled. Ask the counter team if you need help.
          </div>
        ) : (
          <ol className="mt-2 grid gap-2.5 sm:grid-cols-5">
            {FLOW.map((step, index) => {
              const done = index < currentIndex;
              const current = index === currentIndex;
              return (
                <li
                  key={step.status}
                  className={`relative rounded-xl border px-3.5 py-3 transition ${
                    current
                      ? "border-fuchsia-400/45 bg-gradient-to-b from-fuchsia-500/25 to-fuchsia-500/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_14px_26px_-14px_rgba(217,70,239,0.7)]"
                      : done
                        ? "border-emerald-400/20 bg-emerald-500/[0.06]"
                        : "border-white/[0.06] bg-white/[0.02] opacity-70"
                  }`}
                >
                  <span className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${done ? "bg-emerald-400/20 text-emerald-200" : current ? "bg-fuchsia-500 text-white" : "bg-white/10 text-white/50"}`}>
                    {done ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : index + 1}
                  </span>
                  <p className="mt-2 text-sm font-semibold text-white">{step.label}</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-white/55">{step.hint}</p>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      <div className="mt-6 grid gap-6 pb-8 lg:grid-cols-[1.45fr_0.85fr]">
        <section className="plate p-5 sm:p-6">
          <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-white">Your titles</h2>
          <ul className="mt-4 space-y-3">
            {order.items.map((item, index) => (
              <li key={`${item.title}-${index}`} className="flex items-center gap-4 rounded-xl border border-white/[0.06] bg-white/[0.025] p-3">
                <div className="shrink-0 overflow-hidden rounded-xl shadow-[0_10px_18px_-10px_rgba(0,0,0,0.9)]">
                  <GameCover title={item.title} coverUrl={item.cover_url} genre={item.genre} className="h-20 w-[60px]" rounded="rounded-xl" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-fuchsia-300/90">{item.genre}</p>
                  <h3 className="truncate font-display text-base font-bold text-white">{item.title}</h3>
                  <p className="mt-0.5 text-xs text-white/55">{formatGb(item.file_size_gb)}</p>
                </div>
                <div className="text-right text-sm font-semibold text-white">
                  {item.unit_price > 0 ? formatDzd(item.unit_price) : <span className="text-white/45">At counter</span>}
                </div>
              </li>
            ))}
          </ul>
          {order.note && (
            <div className="mt-4 rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-3 text-sm text-white/65">
              <span className="font-semibold text-white/85">Note: </span>
              {order.note}
            </div>
          )}
        </section>

        <aside className="plate h-fit p-5 sm:p-6">
          <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-white">Summary</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-white/60">Titles</dt>
              <dd className="font-semibold text-white">{order.item_count}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-white/60">Install size</dt>
              <dd className="font-semibold text-white">{order.total_size_gb ? `${formatGb(order.total_size_gb)}${order.size_complete ? "" : " +"}` : "Not set"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-white/60">Payment</dt>
              <dd className="font-semibold text-white">{order.payment_status_label}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-3 border-t border-white/[0.08] pt-3.5">
              <dt className="text-white/55">Order total</dt>
              <dd className="font-display text-2xl font-extrabold tracking-[-0.02em] text-white">
                {order.total_amount > 0 ? formatDzd(order.total_amount) : "At counter"}
              </dd>
            </div>
            {order.paid_amount > 0 && (
              <div className="flex justify-between gap-3 text-xs text-white/60">
                <dt>Paid so far</dt>
                <dd className="font-semibold text-emerald-200">{formatDzd(order.paid_amount)}</dd>
              </div>
            )}
          </dl>
          <p className="mt-4 text-xs leading-relaxed text-white/50">
            This page refreshes while your request is active. Keep the order code to check the status later.
          </p>
          <div className="mt-5 flex flex-col gap-2.5">
            <Link to="/games" className="btn-secondary w-full !min-h-[48px] text-sm">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to the library
            </Link>
            <Link to="/track" className="btn-ghost w-full !min-h-[44px] text-sm">
              Track another order
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
