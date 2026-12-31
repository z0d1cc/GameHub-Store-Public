// Checks the pricing, payment, analytics, customer, settings, backup and
// Multi-HDD scanner features against a THROWAWAY server (see README).
// Usage: API_URL=http://127.0.0.1:3101 ADMIN_PIN=4826 npm run upgrade-test

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const BASE = (process.env.API_URL || "http://127.0.0.1:3101").replace(/\/$/, "");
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
const section = (name) => console.log(`\n${name}`);

async function call(method, route, { body, pin, form } = {}) {
  const headers = {};
  if (pin) headers["X-Admin-Pin"] = pin;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const response = await fetch(`${BASE}${route}`, { method, headers, body: payload });
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: response.status, data, headers: response.headers };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForScan(jobId, timeoutMs = 20000) {
  const started = Date.now();
  let job = null;
  while (Date.now() - started < timeoutMs) {
    const result = await call("GET", `/api/storage/scan/${jobId}`, { pin: PIN });
    if (result.status !== 200) return null;
    job = result.data;
    if (job.status !== "scanning") return job;
    await sleep(150);
  }
  return job;
}

async function main() {
  console.log(`GAMEHUB upgrade test against ${BASE}`);

  const createdPartner = await call("POST", "/api/games", {
    pin: PIN,
    body: { title: "Upgrade Partner Game", genre: "Action", file_size_gb: 20 },
  });
  const createdLink = await call("POST", "/api/games", {
    pin: PIN,
    body: { title: "Upgrade Link Game", genre: "Adventure", file_size_gb: 30 },
  });
  const seedGame = createdPartner.data;
  const neon = createdLink.data;
  check(
    createdPartner.status === 201 && createdLink.status === 201 && Boolean(seedGame?.id) && Boolean(neon?.slug),
    "Test fixtures are created"
  );
  if (!seedGame?.id || !neon?.slug) {
    console.log("\nCannot continue without the test fixtures.");
    process.exitCode = 1;
    return;
  }

  section("Pricing · DZD");
  const badPromo = await call("POST", "/api/games", {
    pin: PIN,
    body: { title: "Bad Promo", genre: "Action", regular_price: 1000, promotional_price: 2000 },
  });
  check(badPromo.status === 422, "Promotional price above regular price returns 422");
  const negative = await call("POST", "/api/games", {
    pin: PIN,
    body: { title: "Negative Price", genre: "Action", regular_price: -5 },
  });
  check(negative.status === 422, "Negative price returns 422");

  const created = await call("POST", "/api/games", {
    pin: PIN,
    body: {
      title: "Pricing Test Game",
      genre: "Action",
      regular_price: 2000,
      promotional_price: 1500,
      file_size_gb: 12.5,
    },
  });
  const pricingGame = created.data;
  check(
    created.status === 201 &&
      pricingGame?.final_price === 1500 &&
      pricingGame?.price_status === "promotion" &&
      pricingGame?.currency === "DZD",
    "Game with promotion returns final price 1500 DZD and status promotion",
    JSON.stringify(pricingGame)
  );
  check(pricingGame?.regular_price === 2000 && pricingGame?.promotional_price === 1500, "Regular and promotional prices are stored");

  const badUpdate = await call("PUT", `/api/games/${pricingGame.id}`, {
    pin: PIN,
    body: { regular_price: 1000 },
  });
  check(badUpdate.status === 422, "Updating regular price below the active promotion returns 422");

  const raised = await call("PUT", `/api/games/${pricingGame.id}`, {
    pin: PIN,
    body: { regular_price: 2500 },
  });
  check(raised.status === 200 && raised.data?.final_price === 1500, "Final price still follows the promotion (1500)");

  const cleared = await call("PUT", `/api/games/${pricingGame.id}`, {
    pin: PIN,
    body: { regular_price: 1800, promotional_price: null },
  });
  check(cleared.status === 200 && cleared.data?.final_price === 1800 && cleared.data?.price_status === "regular", "Clearing the promotion returns the regular price 1800 DZD");

  const history = await call("GET", `/api/games/${pricingGame.id}/price-history`, { pin: PIN });
  check(history.status === 200 && Array.isArray(history.data) && history.data.length >= 3, "Price history records each price change", String(history.data?.length));
  const noPinHistory = await call("GET", `/api/games/${pricingGame.id}/price-history`);
  check(noPinHistory.status === 401, "Price history needs the admin PIN");

  section("Orders · snapshot & payment");
  const orderCreate = await call("POST", "/api/orders", {
    body: {
      customer_name: "Pricing Tester",
      customer_phone: "0555000000",
      items: [{ game_id: pricingGame.id }, { game_id: seedGame.id }],
    },
  });
  const order = orderCreate.data;
  check(orderCreate.status === 201, "Create order with priced game returns 201");
  check(order?.total_amount === 1800 && order?.currency === "DZD" && order?.payment_status === "unpaid", "Order total is set by the server from catalogue prices (1800 DZD)");
  check(order?.customer_phone === "0555000000", "Admin order view includes the customer phone");
  check(order?.items?.find((item) => item.title === "Pricing Test Game")?.unit_price === 1800, "Order item keeps a unit price snapshot");

  await call("PUT", `/api/games/${pricingGame.id}`, { pin: PIN, body: { regular_price: 2200 } });
  const tracked = await call("GET", `/api/orders/track/${order.order_number}`);
  check(tracked.status === 200 && tracked.data?.total_amount === 1800, "Changing a game price later does not change an existing order");
  check(tracked.data?.customer_name === undefined && tracked.data?.customer_phone === undefined, "Public tracking hides customer name and phone");

  const partialMissing = await call("PATCH", `/api/orders/${order.id}/payment`, { pin: PIN, body: { payment_status: "partially_paid" } });
  check(partialMissing.status === 422, "Partially paid without an amount returns 422");
  const tooMuch = await call("PATCH", `/api/orders/${order.id}/payment`, { pin: PIN, body: { payment_status: "partially_paid", paid_amount: 5000 } });
  check(tooMuch.status === 422, "Partially paid above the order total returns 422");
  const noPinPayment = await call("PATCH", `/api/orders/${order.id}/payment`, { body: { payment_status: "paid" } });
  check(noPinPayment.status === 401, "Payment update without PIN returns 401");

  const partial = await call("PATCH", `/api/orders/${order.id}/payment`, { pin: PIN, body: { payment_status: "partially_paid", paid_amount: 800 } });
  check(partial.status === 200 && partial.data?.payment_status === "partially_paid" && partial.data?.paid_amount === 800, "Partial payment 800 DZD is recorded");

  const analyticsPartial = await call("GET", "/api/admin/analytics?days=7", { pin: PIN });
  check(analyticsPartial.status === 200 && analyticsPartial.data?.revenue?.total === 800, "Analytics revenue counts only the recorded partial payment (800)", JSON.stringify(analyticsPartial.data?.revenue));
  check(analyticsPartial.data?.revenue_by_day?.length === 7 && analyticsPartial.data?.currency === "DZD", "Analytics returns a 7-day series in DZD");

  const paid = await call("PATCH", `/api/orders/${order.id}/payment`, { pin: PIN, body: { payment_status: "paid" } });
  check(paid.status === 200 && paid.data?.payment_status === "paid" && paid.data?.paid_amount === 1800, "Marking paid records the full order total (1800)");
  const analyticsPaid = await call("GET", "/api/admin/analytics?days=30", { pin: PIN });
  check(
    analyticsPaid.data?.revenue?.total === 1800 &&
      analyticsPaid.data?.revenue?.paid_orders === 1 &&
      analyticsPaid.data?.best_sellers?.some((row) => row.title === "Pricing Test Game" && row.revenue === 1800),
    "Analytics shows 1800 revenue and the game as best seller"
  );
  check(analyticsPaid.data?.most_requested?.some((row) => row.title === "Pricing Test Game"), "Most requested list includes the title");
  const badDays = await call("GET", "/api/admin/analytics?days=0", { pin: PIN });
  check(badDays.status === 400, "Analytics rejects an invalid days value");
  const noPinAnalytics = await call("GET", "/api/admin/analytics");
  check(noPinAnalytics.status === 401, "Analytics without PIN returns 401");

  const refunded = await call("PATCH", `/api/orders/${order.id}/payment`, { pin: PIN, body: { payment_status: "refunded" } });
  check(refunded.status === 200 && refunded.data?.payment_status === "refunded", "Refund is recorded");
  const analyticsRefund = await call("GET", "/api/admin/analytics", { pin: PIN });
  check(analyticsRefund.data?.revenue?.total === 0 && analyticsRefund.data?.revenue?.refunded_orders === 1, "Refunded payment adds no revenue");
  const unpaidAgain = await call("PATCH", `/api/orders/${order.id}/payment`, { pin: PIN, body: { payment_status: "unpaid" } });
  check(unpaidAgain.status === 200 && unpaidAgain.data?.paid_amount === 0, "Setting unpaid clears the recorded paid amount");

  section("Pricing filters & sorting");
  const range = await call("GET", "/api/games?min_price=1000&max_price=3000");
  check(
    range.status === 200 && range.data.length > 0 && range.data.every((game) => game.final_price >= 1000 && game.final_price <= 3000),
    "Price range filter returns only games within range"
  );
  check(range.data.some((game) => game.id === pricingGame.id), "Price range filter includes the 2200 DZD game");
  const desc = await call("GET", "/api/games?sort=price_desc");
  const prices = (desc.data || []).map((game) => game.final_price);
  check(desc.status === 200 && prices.every((value, index) => index === 0 || prices[index - 1] >= value), "Sort by price high to low works");
  const badPrice = await call("GET", "/api/games?min_price=abc");
  check(badPrice.status === 400, "Invalid price filter returns 400");

  section("Customers & settings");
  const customers = await call("GET", "/api/admin/customers", { pin: PIN });
  check(
    customers.status === 200 && customers.data.some((row) => row.name === "Pricing Tester" && row.phone === "0555000000"),
    "Customer record is created from the order"
  );
  const noPinCustomers = await call("GET", "/api/admin/customers");
  check(noPinCustomers.status === 401, "Customer list without PIN returns 401");

  const settings = await call("GET", "/api/admin/settings", { pin: PIN });
  check(settings.status === 200 && settings.data?.settings?.currency === "DZD" && settings.data?.info?.database?.includes("SQLite"), "Settings returns store values and database info");
  const saved = await call("PUT", "/api/admin/settings", {
    pin: PIN,
    body: { store_name: "Smoke Shop", store_tagline: "Test tagline", kiosk_notice: "Smoke notice", low_storage_warning_gb: 40 },
  });
  check(saved.status === 200 && saved.data?.settings?.store_name === "Smoke Shop", "Settings update is saved");
  const meta = await call("GET", "/api/meta");
  check(meta.status === 200 && meta.data?.store === "Smoke Shop" && meta.data?.currency === "DZD", "Public meta reflects the saved store name");
  const badCurrency = await call("PUT", "/api/admin/settings", { pin: PIN, body: { currency: "USD" } });
  check(badCurrency.status === 422, "Only DZD is accepted as currency");
  const emptySettings = await call("PUT", "/api/admin/settings", { pin: PIN, body: {} });
  check(emptySettings.status === 422, "Empty settings update returns 422");

  section("Backup & restore");
  const noPinBackup = await fetch(`${BASE}/api/admin/backup`);
  check(noPinBackup.status === 401, "Backup download without PIN returns 401");
  const backup = await fetch(`${BASE}/api/admin/backup`, { headers: { "X-Admin-Pin": PIN } });
  const backupBytes = new Uint8Array(await backup.arrayBuffer());
  const backupHeader = Buffer.from(backupBytes.subarray(0, 16)).toString("latin1");
  check(backup.status === 200 && backupHeader.startsWith("SQLite format 3"), "Backup download returns a SQLite database file");
  check(/attachment/i.test(backup.headers.get("content-disposition") || ""), "Backup is sent as a download");

  const badRestoreForm = new FormData();
  badRestoreForm.append("file", new Blob(["not a database"]), "fake.db");
  const badRestore = await call("POST", "/api/admin/restore", { pin: PIN, form: badRestoreForm });
  check(badRestore.status === 415, "Restoring a non-SQLite file returns 415");
  const restoreForm = new FormData();
  restoreForm.append("file", new Blob([backupBytes]), "backup.db");
  const restored = await call("POST", "/api/admin/restore", { pin: PIN, form: restoreForm });
  check(restored.status === 200 && restored.data?.saved === true, "Valid backup is saved for restore on the next start");
  fs.rmSync(path.resolve("prisma", "restore-pending.db"), { force: true });

  await call("PUT", "/api/admin/settings", {
    pin: PIN,
    body: { store_name: "GAMEHUB Store", store_tagline: "YOUR GAME. YOUR WORLD.", kiosk_notice: "Requests are confirmed and installed by staff at the counter.", low_storage_warning_gb: 50 },
  });

  section("Multi-HDD manager & PKG scanner");
  const noPinStorage = await call("GET", "/api/storage/drives");
  check(noPinStorage.status === 401, "Storage drives without PIN return 401");
  const detected = await call("GET", "/api/storage/detected", { pin: PIN });
  check(detected.status === 200 && Array.isArray(detected.data), "Drive detection endpoint returns a list");

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "gamehub-storage-test-"));
  const folderA = path.join(tmpRoot, "drive-a");
  const folderB = path.join(tmpRoot, "drive-b");
  fs.mkdirSync(path.join(folderA, "sub"), { recursive: true });
  fs.mkdirSync(folderB, { recursive: true });
  fs.writeFileSync(path.join(folderA, "Upgrade Link Game [CUSA00001].pkg"), "fake pkg placeholder");
  fs.writeFileSync(path.join(folderA, "sub", "Star Drift Demo.pkg"), "fake pkg placeholder 2");
  fs.writeFileSync(path.join(folderA, "notes.txt"), "not a package");
  fs.writeFileSync(path.join(folderB, "Star Drift Demo (USA).pkg"), "fake pkg placeholder 3");
  fs.writeFileSync(path.join(folderB, "Another_Quest_v1.00.pkg"), "fake pkg placeholder 4");

  const registerA = await call("POST", "/api/storage/drives", { pin: PIN, body: { root_path: folderA, custom_name: "Test HDD A" } });
  const driveA = registerA.data;
  check(registerA.status === 201 && driveA?.pkg_files === 0 && driveA?.connection_status === "connected", "Register folder drive A returns 201");
  const duplicate = await call("POST", "/api/storage/drives", { pin: PIN, body: { root_path: folderA, custom_name: "Dup" } });
  check(duplicate.status === 409, "Registering the same path again returns 409");
  const badLetter = await call("POST", "/api/storage/drives", { pin: PIN, body: { drive_letter: "1" } });
  check(badLetter.status === 422, "Invalid drive letter returns 422");
  const rename = await call("PATCH", `/api/storage/drives/${driveA.id}`, { pin: PIN, body: { custom_name: "GAME HDD 01" } });
  check(rename.status === 200 && rename.data?.display_name === "GAME HDD 01", "Drive can be renamed");

  const scanA = await call("POST", "/api/storage/scan", { pin: PIN, body: { drive_id: driveA.id } });
  check(scanA.status === 202 && scanA.data?.job?.id, "Start scan returns 202 with a job id");
  const jobA = await waitForScan(scanA.data.job.id);
  check(jobA?.status === "done" && jobA?.found_packages === 2 && jobA?.scanned_files >= 3, "Scan A indexes 2 PKG files and ignores other files", JSON.stringify(jobA));
  const concurrent = await call("POST", "/api/storage/scan-all", { pin: PIN });
  check(concurrent.status === 202 || concurrent.status === 409, "Scan-all starts or reports a running scan");

  const adminList = await call("GET", "/api/games?scope=admin", { pin: PIN });
  const scannedStar = adminList.data?.find((game) => game.title === "Star Drift Demo");
  check(
    Boolean(scannedStar) && scannedStar?.identification_status === "needs_identification" && scannedStar?.approved === false,
    "Scanned game is created as Needs identification and hidden from customers",
    JSON.stringify(scannedStar && { title: scannedStar.title, id: scannedStar.identification_status, approved: scannedStar.approved })
  );
  const publicList = await call("GET", "/api/games");
  check(!publicList.data?.some((game) => game.title === "Star Drift Demo"), "Scanned game is not in the public catalogue yet");
  const neonAfterScan = await call("GET", `/api/games/${neon.slug}`);
  const neonFiles = await call("GET", `/api/storage/game-files?game_id=${neon.id}`, { pin: PIN });
  check(
    neonAfterScan.status === 200 && neonFiles.status === 200 && neonFiles.data?.length === 1 && neonFiles.data[0].preferred === true,
    "PKG file with a matching title is linked to the existing game as its preferred copy"
  );
  const starFiles = await call("GET", `/api/storage/game-files?game_id=${scannedStar.id}`, { pin: PIN });
  check(starFiles.data?.length === 1 && starFiles.data[0].game_title === "Star Drift Demo", "File index shows the game title and drive");

  const blockedScanned = await call("POST", "/api/orders", { body: { items: [{ game_id: scannedStar.id }] } });
  check(blockedScanned.status === 409, "Unapproved scanned game cannot be ordered by customers");
  const approved = await call("PUT", `/api/games/${scannedStar.id}`, { pin: PIN, body: { approved: true, identification_status: "confirmed", regular_price: 1200 } });
  check(approved.status === 200 && approved.data?.approved === true, "Staff can confirm and approve a scanned game");
  const publicAfterApprove = await call("GET", "/api/games");
  check(publicAfterApprove.data?.some((game) => game.id === scannedStar.id && game.regular_price === 1200), "Approved scanned game appears in the public catalogue");

  const registerB = await call("POST", "/api/storage/drives", { pin: PIN, body: { root_path: folderB, custom_name: "Test HDD B" } });
  const driveB = registerB.data;
  check(registerB.status === 201, "Register folder drive B returns 201");
  const scanB = await call("POST", "/api/storage/scan-all", { pin: PIN });
  check(scanB.status === 202, "Scan all drives returns 202");
  const jobB = await waitForScan(scanB.data.job.id);
  check(jobB?.status === "done" && jobB?.found_packages === 4, "Scan all indexes PKG files on both drives (4 in total)", JSON.stringify(jobB));

  const adminAfterB = await call("GET", "/api/games?scope=admin", { pin: PIN });
  const starGames = adminAfterB.data?.filter((game) => game.title === "Star Drift Demo") || [];
  const starCopies = await call("GET", `/api/storage/game-files?game_id=${scannedStar.id}`, { pin: PIN });
  check(starGames.length === 1 && starCopies.data?.length === 2, "Same game on two drives stays one catalogue entry with two physical copies", `${starGames.length} games / ${starCopies.data?.length} files`);
  const another = adminAfterB.data?.find((game) => game.title === "Another Quest");
  check(Boolean(another), "Underscore/version filename is cleaned to a readable title");

  const copyB = starCopies.data?.find((file) => file.storage_drive_id === driveB.id);
  const setPreferred = await call("PATCH", `/api/storage/game-files/${copyB.id}/preferred`, { pin: PIN });
  check(setPreferred.status === 200 && setPreferred.data?.preferred === true, "Preferred source copy can be switched");
  const copiesAfter = await call("GET", `/api/storage/game-files?game_id=${scannedStar.id}`, { pin: PIN });
  check(copiesAfter.data?.find((file) => file.id === copyB.id)?.preferred === true && copiesAfter.data?.filter((file) => file.preferred).length === 1, "Only one copy is marked preferred");

  const drivesList = await call("GET", "/api/storage/drives", { pin: PIN });
  const listedA = drivesList.data?.find((drive) => drive.id === driveA.id);
  check(
    drivesList.status === 200 && listedA?.pkg_files === 2 && listedA?.catalog_games === 2 && Boolean(listedA?.last_scan_at),
    "Drive card shows PKG count, catalogue game count and last scan date"
  );

  // Disconnect drive A by moving the folder away.
  fs.renameSync(folderA, `${folderA}-offline`);
  const drivesOffline = await call("GET", "/api/storage/drives", { pin: PIN });
  const offlineA = drivesOffline.data?.find((drive) => drive.id === driveA.id);
  check(offlineA?.connection_status === "disconnected", "Disconnected drive is detected");
  const starAfterOffline = await call("GET", `/api/games/${scannedStar.id}`);
  check(starAfterOffline.data?.availability === "available", "Game stays available while another copy is on a connected drive");
  const neonAfterOffline = await call("GET", `/api/games/${neon.slug}`);
  check(neonAfterOffline.data?.availability === "unavailable", "Game with copies only on the disconnected drive becomes unavailable");
  const copiesOffline = await call("GET", `/api/storage/game-files?game_id=${scannedStar.id}`, { pin: PIN });
  check(
    copiesOffline.data?.find((file) => file.storage_drive_id === driveA.id)?.availability_status === "unavailable" &&
      copiesOffline.data?.find((file) => file.storage_drive_id === driveB.id)?.availability_status === "available",
    "Only copies on the disconnected drive are marked unavailable"
  );

  fs.renameSync(`${folderA}-offline`, folderA);
  const drivesOnline = await call("GET", "/api/storage/drives", { pin: PIN });
  const onlineA = drivesOnline.data?.find((drive) => drive.id === driveA.id);
  const neonRestored = await call("GET", `/api/games/${neon.slug}`);
  check(onlineA?.connection_status === "connected" && neonRestored.data?.availability === "available", "Reconnecting the drive restores its files and game availability");

  // Removed file detection after a complete scan.
  fs.rmSync(path.join(folderB, "Another_Quest_v1.00.pkg"));
  const rescanB = await call("POST", "/api/storage/scan", { pin: PIN, body: { drive_id: driveB.id } });
  const jobRescan = await waitForScan(rescanB.data.job.id);
  const adminAfterRescan = await call("GET", "/api/games?scope=admin", { pin: PIN });
  const anotherAfter = adminAfterRescan.data?.find((game) => game.id === another?.id);
  check(
    jobRescan?.status === "done" && jobRescan?.found_packages === 1 && Boolean(anotherAfter) && anotherAfter?.availability === "unavailable" && anotherAfter?.approved === false,
    "Removed PKG file is dropped from the index but the game record is kept as unavailable"
  );
  check(fs.existsSync(path.join(folderB, "Star Drift Demo (USA).pkg")), "Scanner never deletes original HDD files");

  const unknownJob = await call("GET", "/api/storage/scan/not-a-real-job", { pin: PIN });
  check(unknownJob.status === 404, "Unknown scan job returns 404");

  const removeB = await call("DELETE", `/api/storage/drives/${driveB.id}`, { pin: PIN });
  check(removeB.status === 204, "Drive registration can be removed");
  const starAfterRemoveB = await call("GET", `/api/games/${scannedStar.id}`);
  check(starAfterRemoveB.status === 200 && starAfterRemoveB.data?.availability === "available", "Removing one drive keeps the game record and its remaining copy");
  const anotherAfterRemove = another ? await call("GET", `/api/games/${another.id}`) : { status: 0 };
  check(anotherAfterRemove.status === 200, "Historic game records stay after drive removal");

  section("Cleanup");
  const noPinDelete = await call("DELETE", `/api/storage/drives/${driveA.id}`);
  check(noPinDelete.status === 401, "Removing a drive without PIN returns 401");
  await call("DELETE", `/api/storage/drives/${driveA.id}`, { pin: PIN });
  if (scannedStar) await call("DELETE", `/api/games/${scannedStar.id}`, { pin: PIN });
  if (another) await call("DELETE", `/api/games/${another.id}`, { pin: PIN });
  if (pricingGame) await call("DELETE", `/api/games/${pricingGame.id}`, { pin: PIN });
  await call("DELETE", `/api/games/${seedGame.id}`, { pin: PIN });
  await call("DELETE", `/api/games/${neon.id}`, { pin: PIN });
  fs.rmSync(tmpRoot, { recursive: true, force: true });

  console.log(`\nResult: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error("Upgrade test stopped with an error:", error);
  process.exitCode = 1;
});
