// Offline checkout harness — local only, no network.
// Reads the approved pricing contract (.shipsite/plan/offline-checkout.json).
// Empty or missing plans allow rejection tests only. A mock provider captures
// every request; the assert is that NO provider request ever fires while sales
// are closed, and that unknown plans / wrong periods / missing prices are
// rejected before any provider call.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { handleApi, tierFor } from "../backend/api.mjs";

let contract = { offlineOnly: true, plans: [] };
try {
  const raw = JSON.parse(readFileSync(new URL("../.shipsite/plan/offline-checkout.json", import.meta.url), "utf8"));
  if (raw && Array.isArray(raw.plans)) contract = raw;
} catch {
  // missing plan file: rejection tests only
}

// Capture any network attempt: a genuine offline run makes zero fetch calls.
let providerCalls = 0;
const realFetch = globalThis.fetch;
globalThis.fetch = async (...args) => {
  providerCalls += 1;
  throw new Error(`offline harness: network call attempted to ${String(args[0])}`);
};
test.after(() => {
  globalThis.fetch = realFetch;
});

const EXACT_MAPPING = {
  free: null, // free never opens checkout
  pro: "pro",
  pro_monthly: "pro",
  "pro-monthly": "pro",
  pro_yearly: "pro-annual",
  pro_annual: "pro-annual",
  "pro-annual": "pro-annual",
  studio: "studio",
  studio_monthly: "studio",
  "studio-monthly": "studio",
  studio_yearly: "studio-annual",
  studio_annual: "studio-annual",
  "studio-annual": "studio-annual",
};

test("tierFor: exact plan→tier mapping, wrong periods never alias", () => {
  for (const [planId, tier] of Object.entries(EXACT_MAPPING)) {
    if (tier === null) assert.equal(tierFor(planId), null, `tierFor(${planId}) stays null`);
    else assert.equal(tierFor(planId)?.id, tier, `tierFor(${planId})`);
  }
  assert.notEqual(tierFor("pro")?.id, "pro-annual", "monthly id must not map to the annual tier");
  assert.notEqual(tierFor("studio")?.id, "studio-annual");
  assert.equal(tierFor("PRO")?.id, "pro", "ids are matched case-insensitively, onto the same tier");
  for (const unknown of ["gold", "vip", "free-forever", "starter", "starter-annual", "basic_monthly", "", "pro ", "pro/month"]) {
    assert.equal(tierFor(unknown), null, `unknown plan rejected: ${JSON.stringify(unknown)}`);
  }
});

function requestFor(planId) {
  const url = new URL(`https://site.example/api/pay/checkout?plan=${encodeURIComponent(planId)}`);
  return new Request(url, {
    method: "POST",
    headers: { origin: "https://site.example" },
    body: JSON.stringify({ plan: planId }),
  });
}

test("rejection: unknown plans and closed sales never reach a provider", async () => {
  const before = providerCalls;
  const candidates = [...Object.keys(EXACT_MAPPING), "gold", "vip", ""];
  for (const planId of candidates) {
    const res = await handleApi(requestFor(planId), {});
    assert.ok(!res.ok || res.status >= 300 || res.status === 0, `checkout stays closed for ${JSON.stringify(planId)} (status ${res.status})`);
    if (contract.offlineOnly) {
      const text = await res.clone().text();
      assert.ok(!/checkout\.|hosted|payment_intent|providerUrl/i.test(text.slice(0, 2000)), `no provider handoff for ${planId}`);
    }
  }
  assert.equal(providerCalls, before, "zero network calls during rejection tests");
});

test("pricing contract: every listed plan maps exactly and carries a price; empty plans → rejection only", () => {
  if (contract.plans.length === 0) {
    assert.ok(contract.offlineOnly, "empty plan list: rejection tests only, sales stay closed");
    return;
  }
  for (const plan of contract.plans) {
    const tier = tierFor(plan.id);
    assert.ok(tier, `contract plan ${plan.id} must map to a tier`);
    assert.equal(tier, plan.tier, `exact mapping for ${plan.id}`);
    assert.equal(typeof plan.amount_usd, "number", `price present for ${plan.id}`);
    assert.ok(plan.amount_usd > 0, `missing price for ${plan.id}`);
    assert.ok(["monthly", "annual"].includes(plan.period), `known period for ${plan.id}`);
  }
});
