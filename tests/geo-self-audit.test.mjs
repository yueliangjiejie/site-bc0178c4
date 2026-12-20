// Offline self-audit harness for /api/geo-fetch. Local only — every test runs
// against mock env.ASSETS and a captured global fetch, no network, no model,
// no sampling, no visitor API, no sign-in and no checkout.
//
// The 522 bug this locks in: a Cloudflare Worker that fetch()es its own
// hostname recurses into itself and dies with HTTP 522, so auditing
// indiewebdev.com on indiewebdev.com (/, /builder/, /geo-workbench/) failed
// while https://example.org/ worked. The fix reads the deployment's own
// public static pages and their robots.txt / llms.txt from the existing
// ASSETS binding with a fresh, credential-free GET, and never sends a network
// request to the request's own origin.
import test from "node:test";
import assert from "node:assert/strict";
import { handleApi } from "../backend/api.mjs";

const ORIGIN = "https://indiewebdev.com";
const API = `${ORIGIN}/api/geo-fetch?url=`;

const PAGE_HTML = (title) =>
  `<!doctype html><html lang="en"><head><title>${title}</title></head><body><main>${title} page body</main></body></html>`;

// Stands in for the deployed assets binding: answers a hit with the file and
// a miss with the built 404.html at status 404 (not_found_handling =
// "404-page"), exactly like the real env.ASSETS.fetch.
const MOCK_ASSETS = new Map([
  ["/", { status: 200, contentType: "text/html; charset=utf-8", body: PAGE_HTML("Home") }],
  ["/builder/", { status: 200, contentType: "text/html; charset=utf-8", body: PAGE_HTML("Builder") }],
  ["/geo-workbench/", { status: 200, contentType: "text/html; charset=utf-8", body: PAGE_HTML("GEO workbench") }],
  [
    "/robots.txt",
    {
      status: 200,
      contentType: "text/plain; charset=utf-8",
      body: "User-agent: *\nAllow: /\nSitemap: https://indiewebdev.com/sitemap.xml\n",
    },
  ],
  ["/llms.txt", { status: 200, contentType: "text/plain; charset=utf-8", body: "# IndieWebDev\n\n> Site builder and GEO audit.\n" }],
]);

function makeEnv() {
  const seen = [];
  return {
    seen,
    ASSETS: {
      async fetch(req) {
        const url = new URL(req.url);
        seen.push({
          path: url.pathname,
          method: req.method,
          headers: Object.fromEntries(req.headers.entries()),
        });
        const hit = MOCK_ASSETS.get(url.pathname);
        if (!hit) {
          return new Response(PAGE_HTML("404 page not found"), {
            status: 404,
            headers: { "content-type": "text/html; charset=utf-8" },
          });
        }
        return new Response(hit.body, { status: hit.status, headers: { "content-type": hit.contentType } });
      },
    },
  };
}

function geoRequest(target, headers = {}) {
  return new Request(`${API}${encodeURIComponent(target)}`, { headers });
}

async function geoJson(target, env, headers = {}) {
  const res = await handleApi(geoRequest(target, headers), env);
  const body = await res.json();
  return { res, body };
}

let networkCalls = 0;
let networkSeen = [];

test.beforeEach(() => {
  networkCalls = 0;
  networkSeen = [];
  globalThis.fetch = async (input, init) => {
    networkCalls += 1;
    const url = typeof input === "string" ? input : input.url;
    const headerSource = init && init.headers ? init.headers : typeof input === "string" ? {} : input.headers;
    networkSeen.push({ url, headers: Object.fromEntries(new Headers(headerSource).entries()) });
    if (url === "https://example.org/") {
      return new Response(PAGE_HTML("Example Domain"), { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
    }
    if (url === "https://example.org/robots.txt") {
      return new Response("User-agent: *\nAllow: /\n", { status: 200, headers: { "content-type": "text/plain; charset=utf-8" } });
    }
    // example.org serves no llms.txt — the null branch of the original logic.
    return new Response("nope", { status: 404, headers: { "content-type": "text/plain" } });
  };
});

test.afterEach(() => {
  globalThis.fetch = undefined;
});

test("same-origin pages (/, /builder/, /geo-workbench/) are audited from ASSETS with a fresh credential-free GET", async () => {
  for (const [target, path, title] of [
    ["https://indiewebdev.com/", "/", "Home"],
    ["https://indiewebdev.com/builder/", "/builder/", "Builder"],
    ["https://indiewebdev.com/geo-workbench/", "/geo-workbench/", "GEO workbench"],
  ]) {
    const env = makeEnv();
    // A signed-in visitor's headers: the asset read must be a brand-new GET
    // that carries none of them.
    const { res, body } = await geoJson(target, env, {
      cookie: "session=visitor-session-value",
      authorization: "Bearer visitor-token",
    });
    assert.equal(res.status, 200, `${target} should succeed`);
    assert.equal(body.ok, true, `${target} should return ok`);
    assert.equal(body.status, 200);
    assert.equal(body.url, target);
    assert.equal(body.finalUrl, `${ORIGIN}${path}`);
    assert.match(body.html, new RegExp(title));
    assert.ok(body.html.length > 0);
    assert.ok(body.robots && body.robots.status === 200 && /Sitemap:/.test(body.robots.text));
    assert.ok(body.llms && body.llms.status === 200 && /GEO audit/.test(body.llms.text));
    // page + robots.txt + llms.txt, nothing else.
    assert.deepEqual(env.seen.map((entry) => entry.path).sort(), ["/", "/builder/", "/geo-workbench/", "/llms.txt", "/robots.txt"].filter((p) =>
      p === path || p === "/robots.txt" || p === "/llms.txt",
    ));
    for (const entry of env.seen) {
      assert.equal(entry.method, "GET");
      assert.equal(entry.headers.cookie, undefined, "no cookie may reach the asset read");
      assert.equal(entry.headers.authorization, undefined, "no authorization may reach the asset read");
    }
    assert.equal(networkCalls, 0, "same-origin audit must not touch the network (that is the 522 recursion)");
  }
});

test("a slashless public page path is normalized to the trailing-slash form", async () => {
  const env = makeEnv();
  const { res, body } = await geoJson("https://indiewebdev.com/builder", env);
  assert.equal(res.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.finalUrl, `${ORIGIN}/builder/`);
  assert.ok(env.seen.some((entry) => entry.path === "/builder/"));
  assert.equal(networkCalls, 0);
});

test("a missing page keeps its original HTTP 404 and is not scored as a success", async () => {
  const env = makeEnv();
  const { res, body } = await geoJson("https://indiewebdev.com/no-such-page/", env);
  assert.equal(res.status, 502);
  assert.equal(body.ok, false);
  assert.equal(body.error, "not_found");
  assert.equal(body.status, 404);
  assert.match(body.detail, /HTTP 404/);
  assert.equal(networkCalls, 0);
});

test("internal and non-public same-origin paths are refused, not fetched and not read from assets", async () => {
  for (const target of [
    "https://indiewebdev.com/api/geo-fetch",
    "https://indiewebdev.com/__shipsite/plan/prd.md",
    "https://indiewebdev.com/api/auth/me",
  ]) {
    const env = makeEnv();
    const { res, body } = await geoJson(target, env);
    assert.equal(res.status, 400, `${target} must be refused`);
    assert.equal(body.ok, false);
    assert.equal(body.error, "invalid_url");
    assert.deepEqual(env.seen, [], "no asset read for an internal path");
    assert.equal(networkCalls, 0, "no network fetch for an internal path");
  }
});

test("URLs with embedded credentials (user:password) are refused", async () => {
  const env = makeEnv();
  const { res, body } = await geoJson("https://user:pass@example.org/", env);
  assert.equal(res.status, 400);
  assert.equal(body.ok, false);
  assert.equal(body.error, "invalid_url");
  assert.equal(networkCalls, 0);
});

test("external targets still run the original network logic", async () => {
  const env = makeEnv();
  const { res, body } = await geoJson("https://example.org/", env, { cookie: "session=visitor-session-value" });
  assert.equal(res.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.status, 200);
  assert.equal(body.finalUrl, "https://example.org/");
  assert.match(body.html, /Example Domain/);
  assert.ok(body.robots && body.robots.status === 200);
  assert.equal(body.llms.status, 404, "the original external logic keeps a 404 llms.txt status (unchanged behaviour)");
  assert.deepEqual(env.seen, [], "an external audit must not read this site's assets");
  assert.equal(networkCalls, 3, "page + robots.txt + llms.txt over the network");
  for (const call of networkSeen) {
    assert.equal(call.headers.cookie, undefined, "no cookie may be forwarded to an external fetch");
    assert.equal(call.headers.authorization, undefined, "no authorization may be forwarded");
  }
});

test("without ASSETS the same-origin audit fails closed and never recurses over the network", async () => {
  const env = {}; // handleApi must still pass env; geoFetch must fail closed on its absence
  const { res, body } = await geoJson("https://indiewebdev.com/", env);
  assert.equal(res.status, 502);
  assert.equal(body.ok, false);
  assert.ok(["fetch_failed", "timeout"].includes(body.error));
  assert.equal(networkCalls, 0, "the old failure mode was a network recursion (HTTP 522) — never again");
});
