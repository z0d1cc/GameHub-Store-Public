import type { Game } from "../types";

const numberFormat = new Intl.NumberFormat("en-US");

export function formatDzd(amount: number | null | undefined): string {
  const value = typeof amount === "number" && Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return `${numberFormat.format(value)} DZD`;
}

export function formatGb(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return "Size not set";
  return `${value.toFixed(1)} GB`;
}

export function formatStorageGb(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  if (value >= 1024) return `${(value / 1024).toFixed(2)} TB`;
  return `${value.toFixed(value >= 100 ? 0 : 1)} GB`;
}

export function formatBytes(bytes: number | null | undefined): string {
  if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  return `${value.toFixed(index === 0 ? 0 : value >= 100 ? 0 : 1)} ${units[index]}`;
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "Never";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Never";
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export function priceLabel(game: Pick<Game, "final_price">): string {
  return game.final_price > 0 ? formatDzd(game.final_price) : "Price at counter";
}

export function availabilityLabel(value: string): string {
  if (value === "available") return "Available";
  if (value === "limited") return "Limited copies";
  if (value === "unavailable") return "Unavailable";
  return value;
}

export function availabilityTone(value: string): string {
  if (value === "available") return "border-emerald-400/30 bg-emerald-500/10 text-emerald-200";
  if (value === "limited") return "border-amber-400/30 bg-amber-500/10 text-amber-200";
  return "border-rose-400/30 bg-rose-500/10 text-rose-200";
}

export function orderStatusTone(value: string): string {
  switch (value) {
    case "pending":
      return "border-fuchsia-400/30 bg-fuchsia-500/10 text-fuchsia-200";
    case "queued":
      return "border-violet-400/30 bg-violet-500/10 text-violet-200";
    case "preparing":
      return "border-sky-400/30 bg-sky-500/10 text-sky-200";
    case "ready":
      return "border-emerald-400/30 bg-emerald-500/10 text-emerald-200";
    case "completed":
      return "border-teal-400/30 bg-teal-500/10 text-teal-200";
    case "cancelled":
      return "border-rose-400/30 bg-rose-500/10 text-rose-200";
    default:
      return "border-white/15 bg-white/5 text-white/70";
  }
}

export function paymentTone(value: string): string {
  switch (value) {
    case "paid":
      return "border-emerald-400/30 bg-emerald-500/10 text-emerald-200";
    case "partially_paid":
      return "border-amber-400/30 bg-amber-500/10 text-amber-200";
    case "refunded":
      return "border-sky-400/30 bg-sky-500/10 text-sky-200";
    case "cancelled":
      return "border-rose-400/30 bg-rose-500/10 text-rose-200";
    default:
      return "border-white/15 bg-white/5 text-white/65";
  }
}

export function transferStatusLabel(value: string): string {
  switch (value) {
    case "sent":
      return "Upload queued";
    case "receiving":
      return "Uploading to PS4";
    case "console_done":
      return "Upload complete — install on PS4";
    case "failed":
      return "Failed";
    default:
      return value;
  }
}
