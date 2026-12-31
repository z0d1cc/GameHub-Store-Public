import { AlertTriangle, Inbox, Loader2, RefreshCw, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function PageHead({
  title,
  subtitle,
  actions,
}: {
  /** Kept for callers; section labels above headings are intentionally not shown. */
  eyebrow?: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="font-display text-[28px] font-extrabold leading-tight tracking-[-0.03em] text-white sm:text-[34px]">
          {title}
        </h1>
        {subtitle && <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/60">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  );
}

export function Badge({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-none ${
        className || "border-white/12 bg-white/[0.04] text-white/70"
      }`}
    >
      {children}
    </span>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  accent = "from-violet-600/35 to-fuchsia-500/15 text-fuchsia-200",
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon?: LucideIcon;
  accent?: string;
}) {
  return (
    <div className="plate relative overflow-hidden p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-white/55">{label}</p>
        {Icon && (
          <span
            className={`flex h-9 w-9 items-center justify-center rounded-[10px] border border-white/10 bg-gradient-to-b ${accent} shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_3px_0_rgba(4,3,10,0.85)]`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
        )}
      </div>
      <p className="mt-2.5 font-display text-[26px] font-extrabold leading-none tracking-[-0.02em] text-white tabular-nums">{value}</p>
      {hint && <p className="mt-2 text-xs leading-snug text-white/55">{hint}</p>}
    </div>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-rose-400/25 bg-rose-500/10 px-4 py-3.5 text-sm text-rose-100">
      <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1">{message}</span>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn-sm">
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Retry
        </button>
      )}
    </div>
  );
}

export function EmptyNote({ title, copy, icon: Icon = Inbox }: { title: string; copy: string; icon?: LucideIcon }) {
  return (
    <div className="rounded-xl border border-dashed border-white/[0.12] bg-white/[0.02] px-5 py-10 text-center">
      <Icon className="mx-auto h-7 w-7 text-white/35" aria-hidden="true" />
      <p className="mt-3 font-display text-base font-bold text-white">{title}</p>
      <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-white/55">{copy}</p>
    </div>
  );
}

export function LoadingBlock({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="plate flex items-center justify-center gap-2.5 px-5 py-12 text-sm text-white/60">
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> {label}
    </div>
  );
}

export function Panel({ title, actions, children, className = "" }: { title?: string; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`plate p-4 sm:p-5 ${className}`}>
      {(title || actions) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          {title && <h2 className="font-display text-base font-bold tracking-[-0.01em] text-white">{title}</h2>}
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}
