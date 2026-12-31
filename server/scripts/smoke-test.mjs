// End-to-end API smoke test for GAMEHUB Store.
// Run against a THROWAWAY database so test orders and devices do not mix with shop data:
//   set DATABASE_URL=file:./smoke.db, UPLOAD_DIR=<temp dir>, PORT=3101, then start the server,
//   then run: npm run smoke
// Environment: API_URL (default http://127.0.0.1:3001), ADMIN_PIN (default 4826).

const BASE = (process.env.API_URL || "http://127.0.0.1:3001").replace(/\/$/, "");
const PIN = process.env.ADMIN_PIN || "4826";

let passed = 0;
let failed = 0;

function check(condition, label, detail = "") {
  if (condition) {
    passed += 1;
    console.log(`  PASS  ${label}`);
  } else {
    failed += 1;
    console.log(`  FAIL  ${label}${detail ? ` -> ${detail}` : ""}`);
  }
}

async function call(method, path, { body, pin, form } = {}) {
  const headers = {};
  if (pin) headers["X-Admin-Pin"] = pin;
  let payload;
  if (form) {
    payload = form;
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const response = await fetch(`${BASE}${path}`, { method, headers, body: payload });
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: response.status, data, headers: response.headers };
}

const section = (name) => console.log(`\n${name}`);
const round1 = (value) => Math.round(value * 10) / 10;

async function main() {
  console.log(`GAMEHUB smoke test against ${BASE}`);

  section("System");
  const health = await call("GET", "/api/health");
  check(health.status === 200 && health.data?.status === "ok" && health.data?.database === "ok", "GET /api/health is ok");
  const home = await fetch(`${BASE}/`);
  const homeType = home.headers.get("content-type") || "";
  check(home.status === 200 && homeType.includes("text/html"), "GET / serves the built kiosk page");
  const integration = await call("GET", "/api/integrations/ps4");
  check(
    integration.status === 200 &&
      integration.data?.installation_supported === false &&
      integration.data?.adapters?.[0]?.installation_supported === false,
    "PS4 firmware 12.02 adapter reports installation unsupported"
  );
  section("Catalogue reads");
  const featuredFixture = await call("POST", "/api/games", {
    pin: PIN,
    body: {
      title: "Smoke Featured Racer",
      genre: "Racing",
      tagline: "Temporary test entry",
      description: "Fixture created by the smoke test and removed at the end.",
      file_size_gb: 20,
      availability: "available",
      featured: true,
    },
  });
  const blockedFixture = await call("POST", "/api/games", {
    pin: PIN,
    body: {
      title: "Smoke Blocked Title",
      genre: "Horror",
      tagline: "Temporary test entry",
      description: "Fixture created by the smoke test and removed at the end.",
      file_size_gb: 5,
      availability: "unavailable",
      featured: false,
    },
  });
  check(featuredFixture.status === 201 && blockedFixture.status === 201, "Smoke fixtures are created");
  const all = await call("GET", "/api/games");
  check(all.status === 200 && Array.isArray(all.data) && all.data.length >= 2, "GET /api/games returns the public catalogue");
  const games = all.data || [];
  const featured = await call("GET", "/api/games?featured=true&sort=featured");
  check(
    featured.status === 200 && featured.data.length > 0 && featured.data.every((game) => game.featured),
    "Featured filter returns only featured games"
  );
  const racing = await call("GET", "/api/games?genre=Racing");
  check(racing.status === 200 && racing.data.length > 0 && racing.data.every((game) => game.genre === "Racing"), "Genre filter works");
  const search = await call("GET", "/api/games?search=featured");
  check(search.status === 200 && search.data.some((game) => game.title === "Smoke Featured Racer"), "Search finds Smoke Featured Racer");
  const badGenre = await call("GET", "/api/games?genre=Unknown");
  check(badGenre.status === 400 && typeof badGenre.data?.detail === "string", "Unknown genre returns 400 with {detail}");
  const unavailable = games.find((game) => game.availability === "unavailable");
  const available = games.filter((game) => game.availability !== "unavailable");
  check(Boolean(unavailable) && available.length >= 1, "Catalogue has available and unavailable games");

  section("Admin authentication");
  const noPin = await call("GET", "/api/admin/stats");
  check(noPin.status === 401, "Admin stats without PIN returns 401");
  const wrongPin = await call("POST", "/api/admin/session", { body: { pin: "0000" } });
  check(wrongPin.status === 401 && typeof wrongPin.data?.detail === "string", "Wrong PIN returns 401");
  const session = await call("POST", "/api/admin/session", { body: { pin: PIN } });
  check(session.status === 200 && session.data?.ok === true, "Correct PIN opens an admin session");
  const stats = await call("GET", "/api/admin/stats", { pin: PIN });
  check(
    stats.status === 200 &&
      stats.data?.games?.total >= 2 &&
      stats.data?.genre_distribution?.length === 8 &&
      Array.isArray(stats.data?.orders_by_day) &&
      stats.data.orders_by_day.length === 7,
    "Admin stats returns games, genres, 7-day chart and status counts"
  );
  check(stats.data?.integration?.installation_supported === false, "Admin stats reports installation unsupported");
  const noPinOrders = await call("GET", "/api/orders");
  check(noPinOrders.status === 401, "Admin order list without PIN returns 401");
  const noPinDevices = await call("GET", "/api/devices");
  check(noPinDevices.status === 401, "Admin device list without PIN returns 401");

  section("Catalogue management");
  const createGame = await call("POST", "/api/games", {
    pin: PIN,
    body: {
      title: "Smoke Test Title",
      genre: "RPG",
      tagline: "Temporary test entry",
      description: "Created by the smoke test and removed at the end.",
      cover_url: "/uploads/cover-smoke.png",
      file_size_gb: 42.5,
      compatibility: "PlayStation 4 · Firmware 12.02",
      players: "1 player",
      developer: "Smoke Lab",
      release_year: 2026,
      rating: 4.2,
      availability: "available",
      featured: false,
    },
  });
  check(createGame.status === 201 && typeof createGame.data?.id === "number", "Create game returns 201 with an id");
  const smokeGame = createGame.data;
  check(String(smokeGame?.slug || "").startsWith("smoke-test-title"), "New game gets a slug from its title", smokeGame?.slug);
  const noPinCreate = await call("POST", "/api/games", { body: { title: "No Pin", genre: "RPG" } });
  check(noPinCreate.status === 401, "Create game without PIN returns 401");
  const invalidCreate = await call("POST", "/api/games", { pin: PIN, body: { title: "", genre: "Not A Genre" } });
  check(invalidCreate.status === 422 && typeof invalidCreate.data?.detail === "string", "Invalid game returns 422");
  const updateGame = await call("PUT", `/api/games/${smokeGame.id}`, {
    pin: PIN,
    body: { file_size_gb: 45, tagline: "Updated by smoke test", rating: 4.5 },
  });
  check(updateGame.status === 200 && updateGame.data?.file_size_gb === 45 && updateGame.data?.tagline === "Updated by smoke test", "Update game changes fields");
  const bySlug = await call("GET", `/api/games/${smokeGame.slug}`);
  check(bySlug.status === 200 && bySlug.data?.id === smokeGame.id, "GET /api/games/:slug finds the game");
  const missingGame = await call("GET", "/api/games/does-not-exist");
  check(missingGame.status === 404, "GET missing game returns 404");

  section("Orders");
  const emptyOrder = await call("POST", "/api/orders", { body: { items: [] } });
  check(emptyOrder.status === 422, "Order with no items returns 422");
  const dupOrder = await call("POST", "/api/orders", { body: { items: [{ game_id: smokeGame.id }, { game_id: smokeGame.id }] } });
  check(dupOrder.status === 422, "Order with duplicate game ids returns 422");
  const blockedOrder = await call("POST", "/api/orders", { body: { items: [{ game_id: unavailable.id }] } });
  check(blockedOrder.status === 409 && /not available/i.test(blockedOrder.data?.detail || ""), "Order with unavailable game returns 409");
  const ghostOrder = await call("POST", "/api/orders", { body: { items: [{ game_id: 999999 }] } });
  check(ghostOrder.status === 404, "Order with unknown game returns 404");

  const partner = available.find((game) => game.id !== smokeGame.id && game.file_size_gb !== null) || available[0];
  const expectedTotal = round1(45 + (partner.file_size_gb ?? 0));
  const createdOrder = await call("POST", "/api/orders", {
    body: {
      customer_name: "Smoke Tester",
      note: "Smoke test order",
      status: "completed",
      total_size_gb: 0.1,
      items: [{ game_id: smokeGame.id }, { game_id: partner.id }],
    },
  });
  const order = createdOrder.data;
  check(createdOrder.status === 201, "Create order returns 201");
  check(order?.status === "pending" && order?.queue_position === 1, "New order starts pending at queue position 1");
  check(order?.item_count === 2 && order?.items?.length === 2, "Order stores two item snapshots");
  check(order?.total_size_gb === expectedTotal && order?.size_complete === true, "Order total size is computed by the server", `${order?.total_size_gb} vs ${expectedTotal}`);
  check(Boolean(order?.order_number), "Order has an order number", order?.order_number);

  const tracked = await call("GET", `/api/orders/track/${order.order_number}`);
  check(tracked.status === 200 && tracked.data?.status === "pending", "Track order by number returns pending");
  check(tracked.data?.customer_name === undefined, "Public tracking does not expose customer name");
  const trackedLower = await call("GET", `/api/orders/track/${order.order_number.toLowerCase()}`);
  check(trackedLower.status === 200, "Order lookup is case-insensitive");
  const missingTrack = await call("GET", "/api/orders/track/GH-NOPE-0000");
  check(missingTrack.status === 404, "Unknown order number returns 404");

  const adminOrders = await call("GET", "/api/orders", { pin: PIN });
  check(adminOrders.status === 200 && adminOrders.data.some((entry) => entry.order_number === order.order_number), "Admin order list includes the new order");
  const filteredOrders = await call("GET", "/api/orders?status=pending", { pin: PIN });
  check(filteredOrders.status === 200 && filteredOrders.data.every((entry) => entry.status === "pending"), "Admin order status filter works");

  section("Status flow and installation policy");
  const illegal = await call("PATCH", `/api/orders/${order.id}/status`, { pin: PIN, body: { status: "completed" } });
  check(illegal.status === 409, "pending -> completed is rejected with 409");
  const dispatchNoDevice = await call("POST", `/api/orders/${order.id}/dispatch`, { pin: PIN });
  check(dispatchNoDevice.status === 422, "Dispatch without a PS4 station returns 422");
  const dispatchUnknown = await call("POST", `/api/orders/${order.id}/dispatch`, {
    pin: PIN,
    body: { device_id: "no-such-ps4" },
  });
  check(dispatchUnknown.status === 404, "Dispatch to an unknown PS4 returns 404");
  const dispatch = await call("POST", `/api/orders/${order.id}/dispatch`, {
    pin: PIN,
    body: { device_id: "ps4-station-01" },
  });
  check(
    dispatch.status === 409 && /IP address/.test(dispatch.data?.detail ?? ""),
    "Dispatch to a PS4 without an IP address returns 409"
  );
  const afterDispatch = await call("GET", `/api/orders/track/${order.order_number}`);
  check(afterDispatch.data?.status === "pending", "Failed dispatch does not change order status");
  const noPinStatus = await call("PATCH", `/api/orders/${order.id}/status`, { body: { status: "queued" } });
  check(noPinStatus.status === 401, "Status update without PIN returns 401");

  let current = afterDispatch.data;
  for (const next of ["queued", "preparing", "ready", "completed"]) {
    const step = await call("PATCH", `/api/orders/${order.id}/status`, { pin: PIN, body: { status: next } });
    check(step.status === 200 && step.data?.status === next, `Status advances to ${next}`);
    if (next === "ready") check(step.data?.queue_position === null, "Ready order leaves the queue");
    current = step.data;
  }
  check(current?.queue_position === null, "Completed order has no queue position");
  const closed = await call("PATCH", `/api/orders/${order.id}/status`, { pin: PIN, body: { status: "cancelled" } });
  check(closed.status === 409, "Completed order cannot be cancelled");
  const badStatus = await call("PATCH", `/api/orders/${order.id}/status`, { pin: PIN, body: { status: "lost" } });
  check(badStatus.status === 422, "Unknown status value returns 422");

  const secondOrder = await call("POST", "/api/orders", {
    body: { items: [{ game_id: partner.id }], customer_name: "Cancel Tester" },
  });
  check(secondOrder.status === 201 && secondOrder.data?.queue_position === 1, "Second active order takes queue position 1");
  const queueCheck = await call("POST", "/api/orders", {
    body: { items: [{ game_id: partner.id }], customer_name: "Queue Tester" },
  });
  check(queueCheck.data?.queue_position === 2, "Following active order takes queue position 2", String(queueCheck.data?.queue_position));
  const cancelled = await call("PATCH", `/api/orders/${secondOrder.data.id}/status`, { pin: PIN, body: { status: "cancelled" } });
  check(cancelled.status === 200 && cancelled.data?.status === "cancelled", "pending -> cancelled is allowed");
  const afterCancel = await call("GET", `/api/orders/track/${queueCheck.data.order_number}`);
  check(afterCancel.data?.queue_position === 1, "Queue position moves up after a cancellation");
  await call("PATCH", `/api/orders/${queueCheck.data.id}/status`, { pin: PIN, body: { status: "cancelled" } });

  section("Devices");
  const deviceId = "smoke-agent-01";
  const registered = await call("POST", "/api/devices/register", {
    body: {
      id: deviceId,
      name: "Smoke PS4 Agent",
      kind: "ps4",
      firmware: "12.02",
      storage_total_gb: 500,
      storage_free_gb: 310,
      supported_operation: "Status reporting only",
      ip_address: "192.168.1.50",
    },
  });
  check(
    registered.status === 201 && registered.data?.status === "online" && registered.data?.storage_free_gb === 310,
    "Device register returns an online device with reported storage"
  );
  const beat = await call("POST", `/api/devices/${deviceId}/heartbeat`, { body: { storage_free_gb: 308.5 } });
  check(beat.status === 200 && beat.data?.status === "online" && beat.data?.storage_free_gb === 308.5, "Heartbeat updates storage and last contact");
  const beatMissing = await call("POST", "/api/devices/no-such-device/heartbeat", { body: {} });
  check(beatMissing.status === 404, "Heartbeat for unknown device returns 404");
  const maint = await call("PATCH", `/api/devices/${deviceId}`, { pin: PIN, body: { maintenance: true, name: "Smoke PS4 Agent (bench)" } });
  check(maint.status === 200 && maint.data?.status === "maintenance" && maint.data?.name === "Smoke PS4 Agent (bench)", "Maintenance mode can be enabled and the name changed");
  const beatMaint = await call("POST", `/api/devices/${deviceId}/heartbeat`, { body: {} });
  check(beatMaint.status === 200 && beatMaint.data?.status === "maintenance", "Heartbeat keeps a device in maintenance");
  const restore = await call("PATCH", `/api/devices/${deviceId}`, { pin: PIN, body: { maintenance: false } });
  check(restore.status === 200 && restore.data?.status === "online", "Leaving maintenance with a fresh heartbeat returns to online");
  const deviceList = await call("GET", "/api/devices", { pin: PIN });
  const listedDevice = deviceList.data?.find((device) => device.id === deviceId);
  check(deviceList.status === 200 && listedDevice?.status === "online", "Admin device list includes the device");
  check((deviceList.data || []).some((device) => device.kind === "ps4" && device.id.startsWith("ps4-station")), "Seeded PS4 stations are listed");
  const noPinDevicePatch = await call("PATCH", `/api/devices/${deviceId}`, { body: { maintenance: true } });
  check(noPinDevicePatch.status === 401, "Device update without PIN returns 401");

  section("Cover uploads");
  const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
  const form = new FormData();
  form.append("file", new Blob([pngBytes], { type: "image/png" }), "cover.png");
  const upload = await call("POST", "/api/admin/uploads/cover", { pin: PIN, form });
  check(upload.status === 201 && /^\/uploads\/cover-[\w-]+\.png$/.test(upload.data?.url || ""), "PNG cover upload returns 201 and a /uploads URL");
  if (upload.status === 201) {
    const uploaded = await fetch(`${BASE}${upload.data.url}`);
    check(uploaded.status === 200, "Uploaded cover is served from /uploads");
  }
  const badForm = new FormData();
  badForm.append("file", new Blob(["this is not an image"], { type: "image/png" }), "fake.png");
  const badUpload = await call("POST", "/api/admin/uploads/cover", { pin: PIN, form: badForm });
  check(badUpload.status === 415, "Non-image upload is rejected with 415");
  const noPinForm = new FormData();
  noPinForm.append("file", new Blob([pngBytes], { type: "image/png" }), "cover.png");
  const noPinUpload = await call("POST", "/api/admin/uploads/cover", { form: noPinForm });
  check(noPinUpload.status === 401, "Cover upload without PIN returns 401");

  section("Cleanup and history");
  const deleteNoPin = await call("DELETE", `/api/games/${smokeGame.id}`);
  check(deleteNoPin.status === 401, "Delete game without PIN returns 401");
  const deleted = await call("DELETE", `/api/games/${smokeGame.id}`, { pin: PIN });
  check(deleted.status === 204, "Delete test game returns 204");
  if (featuredFixture.data?.id) await call("DELETE", `/api/games/${featuredFixture.data.id}`, { pin: PIN });
  if (blockedFixture.data?.id) await call("DELETE", `/api/games/${blockedFixture.data.id}`, { pin: PIN });
  const gone = await call("GET", `/api/games/${smokeGame.id}`);
  check(gone.status === 404, "Deleted game returns 404");
  const snapshot = await call("GET", `/api/orders/track/${order.order_number}`);
  check(snapshot.data?.items?.some((item) => item.title === "Smoke Test Title"), "Existing orders keep an item snapshot after catalogue delete");
  const activity = await call("GET", "/api/admin/activity?limit=100", { pin: PIN });
  const messages = (activity.data || []).map((entry) => entry.message).join("\n");
  check(
    activity.status === 200 &&
      messages.includes(order.order_number) &&
      messages.includes("Smoke Test Title"),
    "Activity history records order and catalogue events"
  );
  const statsAfter = await call("GET", "/api/admin/stats", { pin: PIN });
  check(statsAfter.status === 200 && statsAfter.data?.orders?.total >= 3, "Admin stats reflects created orders");

  console.log(`\nResult: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error("Smoke test stopped with an error:", error.message);
  process.exitCode = 1;
});
