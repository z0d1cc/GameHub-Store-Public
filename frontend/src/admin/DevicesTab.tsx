import { Gamepad2, Loader2, Monitor, RefreshCw, Server, Wifi, Wrench } from "lucide-react";
import { useEffect, useState } from "react";
import { useToast } from "../context/ToastProvider";
import { api } from "../lib/api";
import { formatDateTime, formatStorageGb } from "../lib/format";
import type { Device, PkgStatus, PkgTestResult } from "../types";
import { useAsync } from "./useAsync";
import { Badge, EmptyNote, ErrorNote, LoadingBlock, PageHead, Panel } from "./ui";

function statusTone(status: string): string {
  if (status === "online") return "border-emerald-400/30 bg-emerald-500/10 text-emerald-200";
  if (status === "maintenance") return "border-amber-400/30 bg-amber-500/10 text-amber-200";
  return "border-white/12 bg-white/[0.04] text-white/50";
}

function DeviceCard({ pin, device, onSaved }: { pin: string; device: Device; onSaved: () => void }) {
  const { notify } = useToast();
  const [name, setName] = useState(device.name);
  const [ip, setIp] = useState(device.ip_address ?? "");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setName(device.name);
    setIp(device.ip_address ?? "");
  }, [device.name, device.ip_address]);

  const save = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await api.devices.update(pin, device.id, {
        name: name.trim() || device.name,
        ip_address: ip.trim(),
      });
      notify(`${name.trim() || device.name} saved.`, "success");
      onSaved();
    } catch (err) {
      notify((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  const toggleMaintenance = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await api.devices.update(pin, device.id, { maintenance: device.status !== "maintenance" });
      notify(device.status !== "maintenance" ? `${device.name} placed in maintenance.` : `${device.name} returned to service.`, "success");
      onSaved();
    } catch (err) {
      notify((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  const isPs4 = device.kind === "ps4";

  return (
    <article className="rounded-2xl border border-white/[0.07] bg-ink-850/80 p-4 shadow-inner-line sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border ${isPs4 ? "border-fuchsia-400/25 bg-gradient-to-br from-violet-600/35 to-fuchsia-500/15 text-fuchsia-200" : "border-sky-400/25 bg-sky-500/10 text-sky-200"}`}>
            {isPs4 ? <Gamepad2 className="h-5 w-5" aria-hidden="true" /> : <Monitor className="h-5 w-5" aria-hidden="true" />}
          </span>
          <div className="min-w-0">
            <h3 className="truncate font-display text-lg font-bold tracking-[-0.02em] text-white">{device.name}</h3>
            <p className="truncate text-xs text-white/40">{device.id} · {isPs4 ? `PS4${device.firmware ? ` · Firmware ${device.firmware}` : ""}` : "Customer kiosk"}</p>
          </div>
        </div>
        <Badge className={statusTone(device.status)}>{device.status}</Badge>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
        <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] px-3.5 py-2.5">
          <dt className="text-white/35">Last contact</dt>
          <dd className="mt-1 font-semibold text-white/75">{formatDateTime(device.last_seen)}</dd>
        </div>
        <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] px-3.5 py-2.5">
          <dt className="text-white/35">Storage</dt>
          <dd className="mt-1 font-semibold text-white/75">
            {device.storage_total_gb != null ? `${formatStorageGb(device.storage_total_gb)}${device.storage_free_gb != null ? ` · ${formatStorageGb(device.storage_free_gb)} free` : " · free not reported"}` : "Not reported"}
          </dd>
        </div>
      </dl>

      {device.supported_operation && (
        <p className="mt-3 text-xs leading-relaxed text-white/45">{device.supported_operation}</p>
      )}

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor={`dev-name-${device.id}`}>Name</label>
          <input id={`dev-name-${device.id}`} value={name} onChange={(event) => setName(event.target.value)} maxLength={80} className="field-sm" />
        </div>
        <div>
          <label className="label" htmlFor={`dev-ip-${device.id}`}>{isPs4 ? "Console IP address" : "IP address (optional)"}</label>
          <input
            id={`dev-ip-${device.id}`}
            value={ip}
            onChange={(event) => setIp(event.target.value)}
            maxLength={64}
            placeholder="192.168.1.50"
            className="field-sm font-mono !text-xs"
            inputMode="decimal"
          />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={() => void save()} disabled={busy} className="btn-sm-accent !min-h-[38px]">
          {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
          Save changes
        </button>
        <button type="button" onClick={() => void toggleMaintenance()} disabled={busy} className="btn-sm !min-h-[38px]">
          <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
          {device.status === "maintenance" ? "Return to service" : "Maintenance mode"}
        </button>
      </div>
    </article>
  );
}

function PkgSharePanel({ pin, devices }: { pin: string; devices: Device[] }) {
  const { notify } = useToast();
  const { data: status, loading, error, reload } = useAsync(
    () => api.pkg.status(pin),
    [pin],
    null as PkgStatus | null
  );
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, PkgTestResult>>({});

  const test = async (device: Device) => {
    setTestingId(device.id);
    try {
      const result = await api.pkg.test(pin, device.id);
      setTestResults((current) => ({ ...current, [device.id]: result }));
      notify(result.message, result.ok ? "success" : "error");
    } catch (err) {
      notify((err as Error).message, "error");
    } finally {
      setTestingId(null);
    }
  };

  const port = status?.port ?? 2121;
  const directory = status?.directory ?? "/data/pkg";

  return (
    <Panel title="PS4 setup · FTP upload method" className="!border-fuchsia-400/15 !bg-fuchsia-500/[0.05]">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-fuchsia-400/25 bg-gradient-to-br from-violet-600/35 to-fuchsia-500/15 text-fuchsia-200">
          <Server className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          {loading && !status ? (
            <p className="text-xs text-white/45">Checking the upload method…</p>
          ) : error && !status ? (
            <ErrorNote message={error} onRetry={() => void reload()} />
          ) : status ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-display text-sm font-semibold text-white">
                  FTP upload to the PS4 (port {port})
                </p>
                <Badge className="border-emerald-400/30 bg-emerald-500/10 text-emerald-200">FTP method</Badge>
              </div>
              <p className="mt-1.5 break-all text-xs leading-relaxed text-white/55">
                GAMEHUB uploads PKG files to the console's GoldHEN FTP server on port{" "}
                <span className="font-mono text-fuchsia-200">{port}</span> and saves them in{" "}
                <span className="font-mono text-fuchsia-200">{directory}</span> · {status.shares}{" "}
                {status.shares === 1 ? "file added" : "files added"} in the Catalogue.
              </p>
            </>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => void reload(true)}
          className="btn-sm shrink-0 !min-h-[34px] !px-2.5"
          aria-label="Refresh upload method status"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
        </button>
      </div>

      {devices.length > 0 && (
        <div className="mt-4 space-y-2">
          {devices.map((device) => {
            const result = testResults[device.id];
            return (
              <div
                key={device.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-white/[0.025] px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white">{device.name}</p>
                  <p className="text-xs text-white/45">
                    {device.ip_address ? `${device.ip_address}:${port} · GoldHEN FTP` : "No IP address set above"}
                  </p>
                  {result && (
                    <p className={`mt-1 text-xs leading-relaxed ${result.ok ? "text-emerald-200/85" : "text-rose-200/85"}`}>
                      {result.message}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void test(device)}
                  disabled={testingId === device.id || !device.ip_address}
                  className="btn-sm shrink-0 !min-h-[34px]"
                >
                  {testingId === device.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Test FTP connection
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-4 rounded-xl border border-white/[0.06] bg-white/[0.025] px-4 py-3.5 text-xs leading-relaxed text-white/55">
        <p className="font-display text-sm font-semibold text-white">Steps — all inside GAMEHUB, no extra tools</p>
        <ol className="mt-2 list-decimal space-y-1.5 pl-4">
          <li>On the PS4: start GoldHEN, open Server Settings and enable FTP Server (port {port}). Connect the PS4 to the same router as this PC.</li>
          <li>Enter the console IP address above and press “Save changes”. Press “Test FTP connection” to check it.</li>
          <li>Catalogue → Edit a game → “Add PKG file” → choose a .pkg file you legally own on this PC.</li>
          <li>Orders → open an order → choose this station → “Send PKG to PS4”. GAMEHUB uploads the file over FTP into {directory} and shows the progress.</li>
          <li>On the PS4: GoldHEN → Debug Settings → Package Installer → set Package Source to Hdd [hdd:{directory}/] or All → install the package. Then move the order status by hand.</li>
        </ol>
        <p className="mt-2.5 text-white/40">
          GAMEHUB is the FTP client, so this PC needs no extra tool or firewall rule. The PS4 needs free internal storage for the copy in {directory};
          delete the file on the PS4 after installing it. Unmodified firmware 12.02 consoles cannot receive packages this way.
        </p>
      </div>
    </Panel>
  );
}

export function DevicesTab({ pin }: { pin: string }) {
  const { data: devices, loading, error, reload } = useAsync(
    () => api.devices.list(pin),
    [pin],
    [] as Device[]
  );

  const ps4 = devices.filter((device) => device.kind === "ps4");
  const kiosks = devices.filter((device) => device.kind !== "ps4");

  return (
    <div>
      <PageHead
        eyebrow="Console registry"
        title="PS4 devices & kiosks"
        subtitle="Each PS4 station stores its console IP for the GoldHEN FTP upload method (port 2121, folder /data/pkg). A heartbeat only proves the device is online — it does not prove package receiving or installation support."
        actions={
          <button type="button" onClick={() => void reload()} className="btn-sm">
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Refresh
          </button>
        }
      />

      {error && <div className="mb-4"><ErrorNote message={error} onRetry={() => void reload()} /></div>}

      {loading && devices.length === 0 ? (
        <LoadingBlock label="Loading devices…" />
      ) : (
        <div className="space-y-5">
          <Panel title={`PS4 stations (${ps4.length})`} className="!bg-transparent !p-0 !border-0 !shadow-none">
            {ps4.length === 0 ? (
              <EmptyNote icon={Gamepad2} title="No PS4 stations" copy="PS4 stations are seeded on a fresh database." />
            ) : (
              <div className="grid gap-4 xl:grid-cols-2">
                {ps4.map((device) => (
                  <DeviceCard key={device.id} pin={pin} device={device} onSaved={() => void reload(true)} />
                ))}
              </div>
            )}
          </Panel>

          <div>
            <h2 className="mb-3 font-display text-base font-bold text-white">Kiosk browsers ({kiosks.length})</h2>
            {kiosks.length === 0 ? (
              <EmptyNote icon={Monitor} title="No kiosk browsers registered" copy="Open the storefront on a tablet and it registers itself as a kiosk, then sends a heartbeat every 20 seconds." />
            ) : (
              <div className="grid gap-4 xl:grid-cols-2">
                {kiosks.map((device) => (
                  <DeviceCard key={device.id} pin={pin} device={device} onSaved={() => void reload(true)} />
                ))}
              </div>
            )}
          </div>

          <PkgSharePanel pin={pin} devices={ps4} />
        </div>
      )}
    </div>
  );
}
