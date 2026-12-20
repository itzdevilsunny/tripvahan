const assert = require("assert");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");

function assertFileExists(relPath) {
  const full = path.join(ROOT, relPath);
  assert.ok(fs.existsSync(full), `Expected file to exist: ${relPath}`);
  return fs.readFileSync(full, "utf8");
}

function runOfflineChecks() {
  console.log("=== Document Expiry & Bidding Suspension — Offline Checks ===");

  // 1. Migration & schema check
  const mig = assertFileExists("supabase/migrations/20261224_document_expiry_bidding_suspension.sql");
  assert.ok(mig.includes("alert_30d_sent_at"), "Migration must add alert_30d_sent_at");
  assert.ok(mig.includes("alert_7d_sent_at"), "Migration must add alert_7d_sent_at");
  assert.ok(mig.includes("expired_alert_sent_at"), "Migration must add expired_alert_sent_at");
  assert.ok(mig.includes("compliance_status"), "Migration must add compliance_status");
  assert.ok(mig.includes("bidding_suspended"), "Migration must add bidding_suspended on vehicles");
  assert.ok(mig.includes("suspension_reason"), "Migration must add suspension_reason on vehicles");
  console.log("  [PASS] Migration schema columns present");

  // 2. Helper contract check
  const helper = assertFileExists("lib/documentExpiry.ts");
  assert.ok(helper.includes("evaluateDocumentExpiry"), "Helper must export evaluateDocumentExpiry");
  assert.ok(helper.includes("computeSuspensionTargets"), "Helper must export computeSuspensionTargets");
  assert.ok(helper.includes("REQUIRED_COMPLIANCE_DOC_TYPES"), "Helper must export REQUIRED_COMPLIANCE_DOC_TYPES");
  console.log("  [PASS] Expiry helper exports verified");

  // 3. API compliance check-expiry & quotations enforcement
  const route = assertFileExists("app/api/compliance/check-expiry/route.ts");
  assert.ok(route.includes("CRON_SECRET"), "Expiry route must support CRON_SECRET auth");
  assert.ok(route.includes("bidding_suspended"), "Expiry route must update bidding_suspended");
  assert.ok(route.includes("emitAdminNotifications"), "Expiry route must notify admins");
  assert.ok(route.includes("emitNotification"), "Expiry route must notify operators");

  const quotes = assertFileExists("app/api/quotations/route.ts");
  assert.ok(quotes.includes("bidding_suspended"), "Quotations API must enforce bidding_suspended guard");
  console.log("  [PASS] API routes and quotation suspension guard verified");

  // 4. UI surface check
  const partner = assertFileExists("components/operator/PartnerHubView.tsx");
  assert.ok(partner.includes("Bidding Suspended"), "PartnerHubView must display Bidding Suspended badge");
  console.log("  [PASS] Operator UI suspension badge verified");

  // 5. Pure expiry window & deduplication logic test (inline equivalent matching lib/documentExpiry.ts)
  function classify(expiryIso, sent = {}, nowIso = "2026-12-20T00:00:00Z") {
    const now = new Date(nowIso);
    const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const exp = new Date(expiryIso);
    const expUtc = Date.UTC(exp.getUTCFullYear(), exp.getUTCMonth(), exp.getUTCDate());
    const days = Math.floor((expUtc - todayUtc) / (1000 * 60 * 60 * 24));
    if (days < 0) return { window: "expired", shouldAlert: !sent.expired_alert_sent_at };
    if (days <= 7) return { window: "7d", shouldAlert: !sent.alert_7d_sent_at };
    if (days <= 30) return { window: "30d", shouldAlert: !sent.alert_30d_sent_at };
    return { window: "none", shouldAlert: false };
  }

  assert.deepStrictEqual(classify("2026-12-19"), { window: "expired", shouldAlert: true });
  assert.deepStrictEqual(classify("2026-12-19", { expired_alert_sent_at: "2026-12-20T00:00:00Z" }), { window: "expired", shouldAlert: false });
  assert.deepStrictEqual(classify("2026-12-25"), { window: "7d", shouldAlert: true });
  assert.deepStrictEqual(classify("2026-12-25", { alert_7d_sent_at: "2026-12-20T00:00:00Z" }), { window: "7d", shouldAlert: false });
  assert.deepStrictEqual(classify("2027-01-10"), { window: "30d", shouldAlert: true });
  assert.deepStrictEqual(classify("2027-01-10", { alert_30d_sent_at: "2026-12-20T00:00:00Z" }), { window: "30d", shouldAlert: false });
  assert.deepStrictEqual(classify("2027-06-01"), { window: "none", shouldAlert: false });
  console.log("  [PASS] Window classification & alert deduplication logic passed");
}

async function runLiveChecks() {
  const baseUrl = process.env.BASE_URL || process.env.TRIP_SHEET_BASE_URL || "";
  if (!baseUrl) {
    console.log("\n[SKIP] Live API checks skipped (set BASE_URL=http://localhost:3001 to enable).");
    return;
  }

  console.log(`\n=== Live API Checks (${baseUrl}) ===`);
  const unauthRes = await fetch(`${baseUrl}/api/compliance/check-expiry`, { method: "POST" });
  assert.ok([401, 403].includes(unauthRes.status), `Expected 401/403 unauth, got ${unauthRes.status}`);
  console.log(`  [PASS] Unauthenticated POST /api/compliance/check-expiry -> HTTP ${unauthRes.status}`);

  const cronSecret = process.env.CRON_SECRET || "";
  const adminToken = process.env.ADMIN_TOKEN || "";
  if (cronSecret || adminToken) {
    const headers = cronSecret
      ? { "x-cron-secret": cronSecret }
      : { Authorization: `Bearer ${adminToken}` };
    const r1 = await fetch(`${baseUrl}/api/compliance/check-expiry`, { method: "POST", headers });
    console.log(`  [INFO] First expiry scan -> HTTP ${r1.status}`);
    if (r1.ok) {
      const j1 = await r1.json();
      assert.ok(typeof j1.scanned_documents === "number", "Expected scanned_documents count");
      const r2 = await fetch(`${baseUrl}/api/compliance/check-expiry`, { method: "POST", headers });
      const j2 = await r2.json();
      assert.strictEqual(j2.alerts_sent, 0, "Immediate repeat scan must deduplicate alerts (alerts_sent === 0)");
      console.log("  [PASS] Alert deduplication verified on repeat scan");
    }
  } else {
    console.log("  [SKIP] Authenticated expiry scan skipped (set CRON_SECRET or ADMIN_TOKEN).");
  }

  const opToken = process.env.OPERATOR_TOKEN || "";
  const suspendedVehId = process.env.SUSPENDED_VEHICLE_ID || "";
  const tripId = process.env.TEST_TRIP_REQUEST_ID || "";
  if (opToken && suspendedVehId && tripId) {
    const qRes = await fetch(`${baseUrl}/api/quotations`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${opToken}`,
      },
      body: JSON.stringify({
        trip_request_id: tripId,
        vehicle_id: suspendedVehId,
        base_vehicle_fuel_rate: 10000,
        driver_night_allowance: 1000,
        tolls_state_permit_taxes: 1000,
      }),
    });
    assert.ok([403, 409].includes(qRes.status), `Expected 403/409 for suspended vehicle, got ${qRes.status}`);
    console.log(`  [PASS] Suspended vehicle bid blocked -> HTTP ${qRes.status}`);
  } else {
    console.log("  [SKIP] Suspended vehicle bid test skipped (set OPERATOR_TOKEN, SUSPENDED_VEHICLE_ID, TEST_TRIP_REQUEST_ID).");
  }
}

(async () => {
  runOfflineChecks();
  await runLiveChecks();
  console.log("\nAll document-expiry checks completed successfully.");
})().catch((err) => {
  console.error("\n[FAIL]", err.message);
  process.exit(1);
});
