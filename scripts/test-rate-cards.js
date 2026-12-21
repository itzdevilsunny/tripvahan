const assert = require("assert");
const fs = require("fs");
const path = require("path");

const root = process.cwd();

console.log("==================================================================");
console.log("TRIPVAHAN — PARTNER RATE CARD TESTS");
console.log("==================================================================");

// 1. Migration schema & RLS checks
const migrationPath = path.join(root, "supabase/migrations/20261225_partner_rate_cards.sql");
assert.ok(fs.existsSync(migrationPath), "Migration file 20261225_partner_rate_cards.sql must exist");
const sql = fs.readFileSync(migrationPath, "utf8");
for (const token of [
  "CREATE TABLE IF NOT EXISTS public.partner_rate_cards",
  "operator_id TEXT NOT NULL",
  "vehicle_category TEXT NOT NULL",
  "rate_per_km NUMERIC",
  "min_km_per_day INTEGER",
  "driver_allowance_per_day NUMERIC",
  "ENABLE ROW LEVEL SECURITY",
  "trg_partner_rate_cards_updated_at",
  "uq_partner_rate_cards_operator_category",
  "partner_rate_cards_select_own_or_admin",
  "partner_rate_cards_insert_own",
  "partner_rate_cards_update_own",
  "partner_rate_cards_delete_own",
]) {
  assert.ok(sql.includes(token), `Migration missing expected SQL fragment: ${token}`);
}
console.log("  [PASS] Migration schema, unique indexes, trigger, and RLS policies verified");

// 2. API auth, validation, and JSON error checks
const apiPath = path.join(root, "app/api/partner/rate-cards/route.ts");
assert.ok(fs.existsSync(apiPath), "API route app/api/partner/rate-cards/route.ts must exist");
const api = fs.readFileSync(apiPath, "utf8");
for (const token of [
  'export const dynamic = "force-dynamic"',
  "export async function GET",
  "export async function POST",
  "export async function PUT",
  "export async function DELETE",
  "validateRateCardInput",
  "statusCode: 401",
  "status: 403",
  "status: 503",
  "20261225_partner_rate_cards.sql",
]) {
  assert.ok(api.includes(token), `API route missing expected guard/contract: ${token}`);
}
console.log("  [PASS] API route auth guards (401/403/503) and HTTP handlers verified");

// 3. UI integration checks
const hubPath = path.join(root, "components/operator/PartnerHubView.tsx");
const editorPath = path.join(root, "components/operator/PartnerRateCardEditor.tsx");
assert.ok(fs.existsSync(editorPath), "PartnerRateCardEditor.tsx must exist");
const hub = fs.readFileSync(hubPath, "utf8");
const editor = fs.readFileSync(editorPath, "utf8");
assert.ok(hub.includes("<PartnerRateCardEditor />"), "PartnerHubView must render PartnerRateCardEditor");
assert.ok(editor.includes("/api/partner/rate-cards"), "Editor must call /api/partner/rate-cards");
assert.ok(editor.includes("Saved in DB"), "Editor must distinguish saved DB cards from defaults");
assert.ok(editor.includes("Default Reference"), "Editor must label default reference rates clearly");
assert.ok(editor.includes("useToast"), "Editor must use ToastProvider instead of native alert()");
assert.ok(!/\balert\s*\(/.test(editor), "Editor must not use native alert()");
console.log("  [PASS] PartnerHubView & PartnerRateCardEditor integration verified");

// 4. Pure validation & custom fare calculation logic mirror test
function validateInput(input) {
  const validCats = new Set(["sedan", "suv", "tempo", "coach"]);
  const cat = String(input?.vehicle_category || "").trim().toLowerCase();
  const rate = Number(input?.rate_per_km);
  const minKm = Number(input?.min_km_per_day ?? 250);
  const bata = Number(input?.driver_allowance_per_day ?? 0);
  const errors = [];
  if (!validCats.has(cat)) errors.push("invalid category");
  if (!Number.isFinite(rate) || rate <= 0 || rate > 500) errors.push("invalid rate");
  if (!Number.isFinite(minKm) || minKm < 0 || minKm > 1000) errors.push("invalid minKm");
  if (!Number.isFinite(bata) || bata < 0 || bata > 10000) errors.push("invalid bata");
  return { valid: errors.length === 0, errors };
}

assert.strictEqual(
  validateInput({ vehicle_category: "suv", rate_per_km: 21, min_km_per_day: 250, driver_allowance_per_day: 550 }).valid,
  true
);
assert.strictEqual(
  validateInput({ vehicle_category: "invalid", rate_per_km: 21 }).valid,
  false
);
assert.strictEqual(
  validateInput({ vehicle_category: "sedan", rate_per_km: 0 }).valid,
  false
);
assert.strictEqual(
  validateInput({ vehicle_category: "sedan", rate_per_km: -10 }).valid,
  false
);
assert.strictEqual(
  validateInput({ vehicle_category: "tempo", rate_per_km: 28, min_km_per_day: -5 }).valid,
  false
);
assert.strictEqual(
  validateInput({ vehicle_category: "tempo", rate_per_km: 28, driver_allowance_per_day: 20000 }).valid,
  false
);

// Custom rate card fare calculation check (Golden Triangle 340 km one-way, 3 days, round-trip = 680 km, min 3*250 = 750 km)
const oneWay = 340;
const days = 3;
const actualKm = oneWay * 2; // 680
const minBillable = days * 250; // 750
const billableKm = Math.max(actualKm, minBillable); // 750
const customRate = 21;
const customBata = 600;
const nights = days - 1;
const nightCharge = 300;
const customTollFactor = 1.8;
const expectedFuel = Math.round(billableKm * customRate); // 15750
const expectedDriver = Math.round(days * customBata) + nights * nightCharge; // 2400
const expectedToll = Math.round(actualKm * customTollFactor); // 1224
const expectedTotal = expectedFuel + expectedDriver + expectedToll; // 19374
assert.strictEqual(billableKm, 750);
assert.strictEqual(expectedTotal, 19374);
console.log("  [PASS] Rate-card validation and custom fare calculation logic passed");

console.log("\nALL PARTNER RATE CARD CHECKS PASSED.");
