import type {
  Activity,
  Analytics,
  Customer,
  Device,
  DetectedDrive,
  Game,
  GameFile,
  HandoffResult,
  InstallJob,
  Meta,
  Order,
  PaymentStatus,
  PkgBrowseResult,
  PkgShare,
  PkgStatus,
  PkgTestResult,
  PriceHistoryRow,
  ScanJob,
  SettingsPayload,
  StatsSummary,
  StorageDrive,
  TransferRow,
} from "../types";

const PIN_KEY = "gamehub.admin.pin.v1";

export function storedPin(): string {
  try {
    return sessionStorage.getItem(PIN_KEY) ?? "";
  } catch {
    return "";
  }
}

export function savePin(pin: string): void {
  try {
    sessionStorage.setItem(PIN_KEY, pin);
  } catch {
    /* storage may be blocked */
  }
}

export function clearPin(): void {
  try {
    sessionStorage.removeItem(PIN_KEY);
  } catch {
    /* storage may be blocked */
  }
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

type Query = Record<string, string | number | boolean | undefined>;

function withQuery(path: string, query?: Query): string {
  if (!query) return path;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `${path}?${text}` : path;
}

async function request<T>(
  path: string,
  options: { method?: string; body?: unknown; pin?: string; form?: FormData } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.pin) headers["X-Admin-Pin"] = options.pin;
  let body: BodyInit | undefined;
  if (options.form) {
    body = options.form;
  } else if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }
  let response: Response;
  try {
    response = await fetch(path, { method: options.method ?? "GET", headers, body });
  } catch {
    throw new ApiError(0, "Cannot reach the GAMEHUB server. Check that it is running.");
  }
  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  if (!response.ok) {
    const detail =
      (data as { detail?: string } | null)?.detail ?? `Request failed (HTTP ${response.status}).`;
    throw new ApiError(response.status, detail);
  }
  return data as T;
}

export const api = {
  meta: () => request<Meta>("/api/meta"),
  games: {
    list: (query?: Query) => request<Game[]>(withQuery("/api/games", query)),
    get: (ref: string | number) => request<Game>(`/api/games/${ref}`),
    priceHistory: (pin: string, id: number) =>
      request<PriceHistoryRow[]>(`/api/games/${id}/price-history`, { pin }),
    create: (pin: string, body: unknown) =>
      request<Game>("/api/games", { method: "POST", pin, body }),
    update: (pin: string, id: number, body: unknown) =>
      request<Game>(`/api/games/${id}`, { method: "PUT", pin, body }),
    remove: (pin: string, id: number) =>
      request<null>(`/api/games/${id}`, { method: "DELETE", pin }),
  },
  orders: {
    create: (body: unknown) => request<Order>("/api/orders", { method: "POST", body }),
    track: (orderNumber: string) =>
      request<Order>(`/api/orders/track/${encodeURIComponent(orderNumber)}`),
    list: (pin: string, query?: Query) => request<Order[]>(withQuery("/api/orders", query), { pin }),
    get: (pin: string, id: number) => request<Order>(`/api/orders/${id}`, { pin }),
    setStatus: (pin: string, id: number, status: string) =>
      request<Order>(`/api/orders/${id}/status`, { method: "PATCH", pin, body: { status } }),
    setPayment: (pin: string, id: number, body: { payment_status: PaymentStatus; paid_amount?: number }) =>
      request<Order>(`/api/orders/${id}/payment`, { method: "PATCH", pin, body }),
    dispatch: (pin: string, id: number, deviceId: string) =>
      request<HandoffResult>(`/api/orders/${id}/dispatch`, {
        method: "POST",
        pin,
        body: { device_id: deviceId },
      }),
    install: (pin: string, id: number) =>
      request<{ job: InstallJob | null }>(`/api/orders/${id}/install`, { pin }),
  },
  devices: {
    list: (pin: string) => request<Device[]>("/api/devices", { pin }),
    update: (
      pin: string,
      id: string,
      body: { name?: string; ip_address?: string; maintenance?: boolean; firmware?: string; supported_operation?: string }
    ) => request<Device>(`/api/devices/${encodeURIComponent(id)}`, { method: "PATCH", pin, body }),
  },
  storage: {
    drives: (pin: string) => request<StorageDrive[]>("/api/storage/drives", { pin }),
    detected: (pin: string) => request<DetectedDrive[]>("/api/storage/detected", { pin }),
    register: (pin: string, body: { drive_letter?: string; root_path?: string; custom_name?: string }) =>
      request<StorageDrive>("/api/storage/drives", { method: "POST", pin, body }),
    rename: (pin: string, id: number, customName: string) =>
      request<StorageDrive>(`/api/storage/drives/${id}`, {
        method: "PATCH",
        pin,
        body: { custom_name: customName },
      }),
    remove: (pin: string, id: number) =>
      request<null>(`/api/storage/drives/${id}`, { method: "DELETE", pin }),
    scan: (pin: string, driveId?: number) =>
      request<{ job: ScanJob }>("/api/storage/scan", {
        method: "POST",
        pin,
        body: driveId ? { drive_id: driveId } : {},
      }),
    scanAll: (pin: string) =>
      request<{ job: ScanJob }>("/api/storage/scan-all", { method: "POST", pin }),
    scanJobs: (pin: string) => request<ScanJob[]>("/api/storage/scan", { pin }),
    scanJob: (pin: string, jobId: string) =>
      request<ScanJob>(`/api/storage/scan/${encodeURIComponent(jobId)}`, { pin }),
    cancelScan: (pin: string, jobId: string) =>
      request<{ cancelled: boolean; job: ScanJob }>(
        `/api/storage/scan/${encodeURIComponent(jobId)}/cancel`,
        { method: "POST", pin }
      ),
    gameFiles: (pin: string, gameId?: number) =>
      request<GameFile[]>(withQuery("/api/storage/game-files", { game_id: gameId }), { pin }),
    setPreferred: (pin: string, fileId: number) =>
      request<GameFile>(`/api/storage/game-files/${fileId}/preferred`, { method: "PATCH", pin }),
  },
  pkg: {
    status: (pin: string) => request<PkgStatus>("/api/pkg/status", { pin }),
    browse: (pin: string, path?: string) =>
      request<PkgBrowseResult>(withQuery("/api/pkg/browse", { path }), { pin }),
    shares: (pin: string, gameId?: number) =>
      request<PkgShare[]>(withQuery("/api/pkg/shares", { game_id: gameId }), { pin }),
    addShare: (pin: string, filePath: string, gameId?: number) =>
      request<{ share: PkgShare }>("/api/pkg/shares", {
        method: "POST",
        pin,
        body: { file_path: filePath, game_id: gameId ?? null },
      }),
    removeShare: (pin: string, id: number) =>
      request<null>(`/api/pkg/shares/${id}`, { method: "DELETE", pin }),
    test: (pin: string, deviceId: string) =>
      request<PkgTestResult>("/api/pkg/test", {
        method: "POST",
        pin,
        body: { device_id: deviceId },
      }),
  },
  admin: {
    session: (pin: string) => request<{ ok: boolean }>("/api/admin/session", { method: "POST", body: { pin } }),
    stats: (pin: string) => request<StatsSummary>("/api/admin/stats", { pin }),
    analytics: (pin: string, days: number) =>
      request<Analytics>(withQuery("/api/admin/analytics", { days }), { pin }),
    activity: (pin: string, limit = 120) =>
      request<Activity[]>(withQuery("/api/admin/activity", { limit }), { pin }),
    customers: (pin: string) => request<Customer[]>("/api/admin/customers", { pin }),
    transfers: (pin: string) => request<TransferRow[]>("/api/admin/transfers", { pin }),
    settings: (pin: string) => request<SettingsPayload>("/api/admin/settings", { pin }),
    updateSettings: (pin: string, body: Record<string, string | number>) =>
      request<{ settings: Record<string, string> }>("/api/admin/settings", { method: "PUT", pin, body }),
    uploadCover: (pin: string, file: File) => {
      const form = new FormData();
      form.append("file", file);
      return request<{ url: string; filename: string }>("/api/admin/uploads/cover", {
        method: "POST",
        pin,
        form,
      });
    },
    restore: (pin: string, file: File) => {
      const form = new FormData();
      form.append("file", file);
      return request<{ saved: boolean; message: string }>("/api/admin/restore", {
        method: "POST",
        pin,
        form,
      });
    },
    downloadBackup: async (pin: string) => {
      const response = await fetch("/api/admin/backup", { headers: { "X-Admin-Pin": pin } });
      if (!response.ok) {
        let detail = `Backup failed (HTTP ${response.status}).`;
        try {
          const body = (await response.json()) as { detail?: string };
          if (body.detail) detail = body.detail;
        } catch {
          /* ignore */
        }
        throw new ApiError(response.status, detail);
      }
      const blob = await response.blob();
      const disposition = response.headers.get("content-disposition") ?? "";
      const match = /filename="?([^";]+)"?/i.exec(disposition);
      const filename = match?.[1] ?? "gamehub-backup.db";
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      return filename;
    },
  },
};
