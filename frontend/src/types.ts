export const GENRES = [
  "Action",
  "Adventure",
  "Sports",
  "Racing",
  "Fighting",
  "Open World",
  "Horror",
  "RPG",
] as const;

export type Genre = (typeof GENRES)[number];
export type Availability = "available" | "limited" | "unavailable";

export interface Game {
  id: number;
  slug: string;
  title: string;
  genre: string;
  tagline: string;
  description: string;
  cover_url: string;
  file_size_gb: number | null;
  compatibility: string;
  players: string;
  developer: string;
  release_year: number | null;
  rating: number;
  availability: string;
  featured: boolean;
  pkg_url: string | null;
  regular_price: number;
  promotional_price: number | null;
  final_price: number;
  currency: string;
  price_status: "promotion" | "regular" | "not_set";
  identification_status: "confirmed" | "needs_identification";
  approved: boolean;
  created_at: string;
  updated_at: string;
}

export interface PriceHistoryRow {
  id: number;
  game_id: number;
  old_regular_price: number;
  new_regular_price: number;
  old_promotional_price: number | null;
  new_promotional_price: number | null;
  currency: string;
  created_at: string;
}

export interface OrderItem {
  game_id: number | null;
  title: string;
  genre: string;
  cover_url: string;
  file_size_gb: number | null;
  unit_price: number;
  line_total: number;
}

export type PaymentStatus = "unpaid" | "partially_paid" | "paid" | "refunded" | "cancelled";

export interface Order {
  id: number;
  order_number: string;
  note: string | null;
  status: string;
  status_label: string;
  item_count: number;
  total_size_gb: number | null;
  size_complete: boolean;
  total_amount: number;
  currency: string;
  payment_status: PaymentStatus;
  payment_status_label: string;
  paid_amount: number;
  payment_updated_at: string | null;
  queue_position: number | null;
  created_at: string;
  updated_at: string;
  items: OrderItem[];
  customer_name?: string | null;
  customer_phone?: string | null;
}

export interface InstallJob {
  id: number;
  order_id: number;
  device_id: string;
  task_id: number | null;
  status: string;
  progress: number;
  message: string;
  console_reachable: boolean | null;
  all_console_steps_done: boolean;
  install_confirmed: false;
  created_at: string;
  updated_at: string;
}

export interface HandoffResult {
  accepted: boolean;
  supported: boolean;
  order_number: string;
  device_id: string;
  task_id: number | null;
  job: InstallJob;
  message: string;
}

export interface PkgShare {
  id: number;
  game_id: number | null;
  filename: string;
  file_path: string;
  file_size_bytes: number;
  file_size_gb: number;
  token: string;
  exists: boolean;
  created_at: string;
}

export interface PkgStatus {
  method: "ftp";
  port: number;
  directory: string;
  shares: number;
}

export interface PkgTestResult {
  device_id: string;
  ok: boolean;
  ip: string | null;
  port: number;
  message: string;
}

export interface PkgBrowseEntry {
  kind: "drive" | "folder" | "pkg";
  name: string;
  path: string;
  size_bytes?: number;
  modified_at?: string | null;
}

export interface PkgBrowseResult {
  path: string;
  parent: string | null;
  entries: PkgBrowseEntry[];
  total: number;
  truncated: boolean;
}

export interface Device {
  id: string;
  name: string;
  kind: string;
  status: string;
  firmware: string | null;
  storage_total_gb: number | null;
  storage_free_gb: number | null;
  supported_operation: string;
  ip_address: string | null;
  last_seen: string | null;
  created_at: string;
}

export interface StorageDrive {
  id: number;
  drive_letter: string;
  root_path: string;
  volume_label: string;
  volume_identity: string | null;
  custom_name: string;
  display_name: string;
  total_capacity_gb: number | null;
  free_capacity_gb: number | null;
  used_capacity_gb: number;
  connection_status: "connected" | "disconnected";
  last_scan_at: string | null;
  created_at: string;
  pkg_files: number;
  catalog_games: number;
}

export interface DetectedDrive {
  drive_letter: string;
  volume_label: string;
  volume_identity: string | null;
  total_gb: number;
  free_gb: number;
  used_gb: number;
  root_path: string;
  registered: boolean;
}

export interface ScanJob {
  id: string;
  status: "scanning" | "done" | "cancelled" | "failed";
  drive_ids: number[];
  scanned_files: number;
  found_packages: number;
  current_path: string;
  errors: string[];
  cancel_requested: boolean;
  started_at: string;
  finished_at: string | null;
}

export interface GameFile {
  id: number;
  game_id: number | null;
  game_title?: string | null;
  storage_drive_id: number;
  filename: string;
  file_path: string;
  file_size_bytes: number;
  file_size_gb: number;
  last_modified: string;
  availability_status: string;
  file_identity: string | null;
  preferred: boolean;
  drive: { id: number; name: string; drive_letter: string } | null;
}

export interface Customer {
  id: number;
  name: string;
  phone: string;
  created_at: string;
  orders_count: number;
  total_spent: number;
  last_order_at: string | null;
}

export interface Activity {
  id: number;
  kind: string;
  message: string;
  created_at: string;
}

export interface TransferRow extends InstallJob {
  order_number: string;
  customer_name: string | null;
  order_status: string;
  device_name: string;
  device_ip: string | null;
  ftp_port: number;
}

export interface Analytics {
  generated_at: string;
  days: number;
  currency: string;
  revenue: {
    total: number;
    today: number;
    week: number;
    month: number;
    average_order_value: number;
    paid_orders: number;
    partially_paid_orders: number;
    unpaid_orders: number;
    refunded_orders: number;
    orders_with_payment: number;
  };
  totals: { orders: number; items_sold: number };
  revenue_by_day: { date: string; label: string; revenue: number; orders: number }[];
  best_sellers: { title: string; quantity: number; revenue: number }[];
  most_requested: { title: string; count: number }[];
}

export interface SettingsPayload {
  settings: Record<string, string>;
  info: {
    version: string;
    database: string;
    database_path: string;
    database_size_bytes: number;
    games: number;
    orders: number;
    drives: number;
    pkg_files: number;
    currency: string;
    admin_pin_source: string;
    uploads_dir: string;
  };
}

export interface Meta {
  store: string;
  tagline: string;
  settings: Record<string, string>;
  currency: string;
  currencies: string[];
  genres: string[];
  availabilities: string[];
  order_statuses: { value: string; label: string }[];
  order_transitions: Record<string, string[]>;
  payment_statuses: { value: PaymentStatus; label: string }[];
  device_heartbeat_seconds: number;
  firmware: string;
}

export interface AdapterDescription {
  firmware: string;
  adapter: string;
  installation_supported: boolean;
  supported_operations: string[];
  unsupported_operations: string[];
  message: string;
}

export interface StatsSummary {
  generated_at: string;
  store: { name: string; currency: string };
  games: { total: number; selectable: number; featured: number };
  orders: {
    total: number;
    active: number;
    ready: number;
    completed: number;
    cancelled: number;
    today: number;
    paid: number;
    unpaid: number;
  };
  revenue: { today: number; month: number; total: number; currency: string };
  status_counts: Record<string, number>;
  status_labels: Record<string, string>;
  transitions: Record<string, string[]>;
  genre_distribution: { genre: string; count: number }[];
  orders_by_day: { date: string; label: string; count: number }[];
  recent_orders: Order[];
  devices: { total: number; online: number; offline: number; maintenance: number; kiosk_online: number };
  storage: {
    pc: { total_gb: number; used_gb: number; free_gb: number; percent_used: number };
    library: {
      total_games: number;
      selectable_games: number;
      catalog_size_gb: number;
      pkg_files: number;
    };
    hdd: { registered: number; connected: number; total_gb: number; free_gb: number };
    active_requests: { orders: number; requested_size_gb: number };
    console_storage: {
      total_consoles: number;
      reporting_consoles: number;
      total_gb: number;
      free_gb: number;
    };
  };
  integration: AdapterDescription;
}
