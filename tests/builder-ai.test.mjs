// Offline unit tests for backend/builder-ai.mjs.
// No real network: every test injects a fake fetchImpl and a fake apiKey.
// The production route (backend/api.mjs) is also covered: it is hard-off.
import test from "node:test";
import assert from "node:assert/strict";
import {
  BUILDER_AI_URL,
  BUILDER_AI_MODEL,
  proposeSite,
  handleBuilderAI,
  validatePatch,
} from "../backend/builder-ai.mjs";

let calls = [];

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

function upstream(patch, summary = "Updated the draft.") {
  return async (url, init) => {
    calls.push({ url, init });
    return jsonResponse({
      choices: [{ finish_reason: "stop", message: { content: JSON.stringify({ patch, summary }) } }],
    });
  };
}

function reset() {
  calls = [];
}

const DEPS = { fetchImpl: null, apiKey: "test-key" };

test("create: whitelist-only patch, fixed endpoint/model/flags, redacted prompt", async () => {
  reset();
  DEPS.fetchImpl = upstream({
    brand: "Harbor Studio",
    tagline: "Compact gardens, designed for busy families",
    description: "A garden design studio serving Seattle families.",
    serviceArea: "Seattle and the Eastside",
    services: [{ name: "Rain gardens", body: "Install rain gardens that absorb storm runoff." }],
    faqs: [{ q: "How long does a design take?", a: "Two to three weeks." }],
    colors: { accent: "#0F766E" },
  });
  const r = await proposeSite(
    {
      mode: "create",
      message: 'Make a website for Harbor Studio. My phone is (555) 010-2861, email me at hi@example.com, site https://old.example',
      spec: { brand: "", services: [] },
    },
    DEPS,
  );
  assert.equal(r.ok, true);
  assert.equal(r.patch.brand, "Harbor Studio");
  assert.equal(r.patch.colors.accent, "#0f766e");
  assert.ok(!/\(555\) 010-2861|@example\.com|https?:\/\//.test(JSON.stringify(r.patch)), "no contact or URL survives into the patch");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, BUILDER_AI_URL);
  assert.equal(calls[0].init.method, "POST");
  const body = JSON.parse(calls[0].init.body);
  assert.equal(body.model, BUILDER_AI_MODEL);
  assert.equal(body.stream, false);
  assert.deepEqual(body.thinking, { type: "disabled" });
  assert.deepEqual(body.response_format, { type: "json_object" });
  const userMsg = body.messages[1].content;
  assert.ok(!userMsg.includes("(555) 010-2861") && !userMsg.includes("@example.com") && !userMsg.includes("https://old.example"), "prompt is redacted");
  assert.ok(!JSON.stringify(body).includes("test-key"), "the key never goes into a payload field other than auth header");
  assert.equal(calls[0].init.headers.authorization, "Bearer test-key");
});

test("revise chain: two successive revises, patch only touches named fields", async () => {
  reset();
  DEPS.fetchImpl = upstream({ tagline: "Rain gardens for Seattle families" });
  const spec = { brand: "Harbor Studio", tagline: "Compact gardens", services: [{ name: "Design", body: "Plans." }] };
  const r1 = await proposeSite({ mode: "revise", message: "Change the tagline", spec }, DEPS);
  assert.equal(r1.ok, true);
  assert.deepEqual(Object.keys(r1.patch), ["tagline"], "revise patch carries only the changed field");
  const spec2 = { ...spec, tagline: r1.patch.tagline };
  DEPS.fetchImpl = upstream({ services: [{ name: "Design", body: "Plans and permits." }] });
  const r2 = await proposeSite({ mode: "revise", message: "Update the service body", spec: spec2 }, DEPS);
  assert.equal(r2.ok, true);
  assert.deepEqual(Object.keys(r2.patch), ["services"]);
  assert.ok(JSON.parse(calls[1].init.body).messages[1].content.includes("Rain gardens for Seattle families"), "the carried draft reaches the model");
});

test("upstream errors: 500, truncation, invalid JSON, empty response — never raw upstream text", async () => {
  reset();
  DEPS.fetchImpl = async () => jsonResponse({ error: "Internal secret detail" }, 500);
  let r = await proposeSite({ mode: "revise", message: "x", spec: {} }, DEPS);
  assert.equal(r.ok, false);
  assert.equal(r.error, "upstream_error");
  assert.ok(!JSON.stringify(r).includes("secret"), "no upstream raw text leaks");

  DEPS.fetchImpl = async () => jsonResponse({ choices: [{ finish_reason: "length", message: { content: '{"patch":' } }] });
  r = await proposeSite({ mode: "revise", message: "x", spec: {} }, DEPS);
  assert.equal(r.error, "response_truncated");

  DEPS.fetchImpl = async () => jsonResponse({ choices: [{ finish_reason: "stop", message: { content: "not json at all" } }] });
  r = await proposeSite({ mode: "revise", message: "x", spec: {} }, DEPS);
  assert.equal(r.error, "invalid_json");

  DEPS.fetchImpl = async () => jsonResponse({ choices: [] });
  r = await proposeSite({ mode: "revise", message: "x", spec: {} }, DEPS);
  assert.equal(r.error, "empty_response");

  DEPS.fetchImpl = async () => { throw new Error("network down"); };
  r = await proposeSite({ mode: "revise", message: "x", spec: {} }, DEPS);
  assert.equal(r.error, "ai_unreachable");
});

test("guardrails: no deps, bad mode, empty/oversized message — zero network calls", async () => {
  reset();
  DEPS.fetchImpl = upstream({});
  assert.deepEqual(await proposeSite({ mode: "revise", message: "x" }, {}), { ok: false, error: "ai_disabled" });
  assert.deepEqual(await proposeSite({ mode: "revise", message: "x" }, { fetchImpl: DEPS.fetchImpl }), { ok: false, error: "ai_disabled" });
  assert.deepEqual(await proposeSite({ mode: "revise", message: "x" }, { apiKey: "k" }), { ok: false, error: "ai_disabled" });
  assert.equal((await proposeSite({ mode: "nuke", message: "x", spec: {} }, DEPS)).error, "invalid_mode");
  assert.equal((await proposeSite({ mode: "revise", message: "", spec: {} }, DEPS)).error, "missing_message");
  assert.equal((await proposeSite({ mode: "revise", message: "x".repeat(5000), spec: {} }, DEPS)).error, "message_too_long");
  assert.equal(calls.length, 0, "no upstream request was made for any rejection");
});

test("validatePatch rejects contact, HTML, URLs and unknown keys (fail closed)", () => {
  assert.equal(validatePatch({ tagline: 'Call <script>alert(1)</script> now' }).ok, false);
  assert.equal(validatePatch({ description: "Visit https://spam.example" }).ok, false);
  assert.equal(validatePatch({ serviceArea: "Email me at a@b.co" }).ok, false);
  assert.equal(validatePatch({ colors: { accent: "red; drop table" } }).ok, false);
  assert.equal(validatePatch({ colors: { accent: "#0F766E", rogue: "#111111" } }).ok, false, "unknown color key rejected");
  assert.equal(validatePatch({ rogueKey: "whatever", tagline: "Fine" }).ok, false, "an unknown key rejects the whole patch");
  assert.equal(validatePatch({ price_usd: 9 }).ok, false, "the model cannot set a price");
  assert.equal(validatePatch({ reviews: [{ stars: 5 }] }).ok, false, "the model cannot invent reviews");
  assert.equal(validatePatch({ phone: "555-0100" }).ok, false, "the model cannot set contact fields");
  const ok = validatePatch({ tagline: "Compact gardens, designed well" });
  assert.equal(ok.ok, true);
});

function jsonRoute(body, init) {
  return new Response(JSON.stringify(body ?? null), {
    status: init?.status ?? 200,
    headers: { "content-type": "application/json" },
  });
}

test("handleBuilderAI: GET reports enabled, POST without deps is 503 ai_disabled", async () => {
  const get = await handleBuilderAI(new Request("https://site.example/api/builder-ai", { method: "GET" }));
  assert.equal(get.status, 200);
  assert.deepEqual(await get.json(), { ok: true, enabled: false });

  const post = await handleBuilderAI(
    new Request("https://site.example/api/builder-ai", {
      method: "POST",
      headers: { origin: "https://site.example" },
      body: JSON.stringify({ mode: "create", message: "hi" }),
    }),
  );
  assert.equal(post.status, 503);
  assert.equal((await post.json()).error, "ai_disabled");
});

test("handleBuilderAI: nothing a visitor sends can enable the route", async () => {
  const bases = [
    "https://site.example/api/builder-ai",
    "https://site.example/api/builder-ai?enable=1&deps=1",
  ];
  for (const url of bases) {
    for (const extra of [
      { "x-builder-ai-key": "k" },
      { origin: "https://site.example", "x-enable-ai": "1" },
    ]) {
      const res = await handleBuilderAI(
        new Request(url, {
          method: "POST",
          headers: extra,
          body: JSON.stringify({ mode: "create", message: "hi", deps: { apiKey: "k", fetchImpl: "x" }, enable: true }),
        }),
      );
      assert.equal(res.status, 503, `hard-off for ${url} ${JSON.stringify(extra)}`);
    }
  }
  assert.equal((await handleBuilderAI(new Request("https://site.example/api/builder-ai", { method: "PUT" }))).status, 405);
});

test("handleBuilderAI with injected deps: same-origin POST reaches proposeSite", async () => {
  reset();
  const deps = { apiKey: "test-key", fetchImpl: upstream({ tagline: "New tagline" }) };
  const res = await handleBuilderAI(
    new Request("https://site.example/api/builder-ai", {
      method: "POST",
      headers: { origin: "https://site.example", "content-type": "application/json" },
      body: JSON.stringify({ mode: "revise", message: "Change the tagline", spec: { brand: "B" } }),
    }),
    deps,
  );
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.patch.tagline, "New tagline");
  const cross = await handleBuilderAI(
    new Request("https://site.example/api/builder-ai", {
      method: "POST",
      headers: { origin: "https://evil.example" },
      body: JSON.stringify({ mode: "revise", message: "x" }),
    }),
    deps,
  );
  assert.equal(cross.status, 403);
});

test("deps.url and deps.model override the approved-provider defaults", async () => {
  reset();
  DEPS.fetchImpl = upstream({ tagline: "Override works" });
  const r = await proposeSite(
    { mode: "revise", message: "Change the tagline", spec: { brand: "B" } },
    { ...DEPS, url: "https://mock.invalid/v1/chat/completions", model: "mock-model-1" },
  );
  assert.equal(r.ok, true);
  assert.equal(calls[0].url, "https://mock.invalid/v1/chat/completions");
  assert.equal(JSON.parse(calls[0].init.body).model, "mock-model-1");
});
