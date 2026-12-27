import { projectPack } from "./project-pack.mjs";
// The site's own /api surface, imported by worker.mjs.
//
// Everything here runs on the site's D1 database (binding DB). The Worker
// answers a human page, never raw JSON, whenever a visitor navigates to an
// address that is waiting for the owner (payment keys not added yet, sign-in
// not configured yet): the plan's rule is that a visitor who opens a backend
// address gets a page, a file or a redirect; a JSON body is only for the
// site's own fetch() calls.

// Builder AI (筑页云端改稿): wired hard-off. handleBuilderAI only ever runs
// with server-side dependencies injected in-process (unit tests); the
// production route below passes none, so GET always answers {enabled:false}
// and POST always answers 503 ai_disabled — nothing in a request (header,
// path, query or body) can turn it on.
import { checkDocumentText, payStatus, firstPurchase, needsPortal, refreshPayment, startCheckout, portal, webhook } from "./waffo.mjs";
import { documentModel, zhipuReady, generateSections } from "./zhipu.mjs";
import { handleBuilderAI } from "./builder-ai.mjs";

const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };

function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...extra } });
}


// The OAuth handshake cookies: the random anti-forgery state and the validated
// return path. Both live minutes only and are cleared on every callback
// outcome, success or failure.
const OAUTH_COOKIES = ["shipsite_oauth_state", "shipsite_oauth_next"];

function clearCookie(name) {
  return `${name}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

// A redirect target must stay on this site: a relative path that starts with a
// single slash, never a protocol-relative "//", a scheme or a backslash. Query
// and hash ride along, so a signed-in visitor lands back on the exact view —
// including the workbench tab they had open — that they left.
function sameOriginPath(value) {
  const path = String(value ?? "");
  if (!path.startsWith("/") || path.startsWith("//") || path.startsWith("/\\")) return false;
  if (path.includes("\\") || /[\u0000-\u001f\u007f]/.test(path)) return false;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(path)) return false;
  return true;
}

function sanitizeNext(value) {
  const path = String(value ?? "");
  return sameOriginPath(path) ? path : "/";
}

// Human-facing auth and checkout pages. English throughout — the site serves
// overseas visitors. A failure page names what happened in plain words, never
// a provider's raw error, credential or token, and gives the visitor a way
// back: the page they came from when that is known, else the home page.
function html(body, status = 200, options = {}) {
  const backHref = sanitizeNext(body.back || "/");
  const backLabel = backHref === "/" ? "← Back to home" : "← Back to the page you were on";
  const headers = new Headers({ "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
  if (options.clearOAuth) for (const name of OAUTH_COOKIES) headers.append("Set-Cookie", clearCookie(name));
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${escapeHtml(body.title)}</title><style>body{margin:0;background:#1f2618;color:#eff1e7;font:17px/1.7 system-ui,sans-serif}main{max-width:640px;margin:0 auto;padding:64px 24px}a{color:#e0b661}h1{font-size:28px;line-height:1.3;margin:0 0 16px}p{margin:0 0 16px}.back{display:inline-block;margin-top:8px;font-weight:600}</style></head><body><main><h1>${escapeHtml(body.title)}</h1><p>${escapeHtml(body.body)}</p><p><a class="back" href="${escapeHtml(backHref)}">${escapeHtml(backLabel)}</a></p></main></body></html>`,
    { status, headers },
  );
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function parseCookies(request) {
  const header = request.headers.get("Cookie") ?? "";
  const out = {};
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    const name = part.slice(0, index).trim();
    if (!name) continue;
    out[name] = decodeURIComponent(part.slice(index + 1).trim());
  }
  return out;
}

export async function sha256Hex(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function hasDb(env) {
  return Boolean(env && env.DB && typeof env.DB.prepare === "function");
}

// ---------------------------------------------------------------- plans
//
// The numbers QA reads in GET /api/pay/plan. They are the pricing contract's
// tiers (plan/pricing.md §4.1) and match lib/pricing.ts on the pages.
const PLANS = {
  free: {
    id: "free",
    name: "免费",
    price_usd: 0,
    billing_period: null,
    limits: { cloud_proposals_per_month: 3, anonymous_daily: 0, saved_plans: 0, card_fee_presets: 25 },
    checkout: "disabled",
  },
  project: {
    id: "project", name: "单次项目包", price_usd: 9, billing_period: null,
    limits: { projects: 1 }, checkout: "enabled",
  },
  pro: {
    id: "pro",
    name: "专业版（月付）",
    price_usd: 19,
    intro_price_usd: 9,
    intro_periods: 1,
    billing_period: "month",
    limits: { cloud_proposals_per_month: 60, saved_plans: 100, card_fee_presets: null },
    checkout: "enabled",
  },
  "pro-annual": {
    id: "pro-annual",
    name: "专业版（年付）",
    price_usd: 190,
    billing_period: "year",
    annual_of: "pro",
    limits: { cloud_proposals_per_month: 60, saved_plans: 100, card_fee_presets: null },
    checkout: "enabled",
  },
  studio: {
    id: "studio",
    name: "工作室版（月付）",
    price_usd: 49,
    billing_period: "month",
    limits: { cloud_proposals_per_month: 150, saved_plans: null, card_fee_presets: null },
    checkout: "enabled",
  },
  "studio-annual": {
    id: "studio-annual",
    name: "工作室版（年付）",
    price_usd: 490,
    billing_period: "year",
    annual_of: "studio",
    limits: { cloud_proposals_per_month: 150, saved_plans: null, card_fee_presets: null },
    checkout: "enabled",
  },
};

// The pricing contract's own tier ids, so a checkout link written with either
// spelling reaches the same tier.
const PLAN_ALIASES = {
  project: "project",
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

const OFFERS = {
  intro_first_period: {
    tier_ids: ["pro"],
    price_usd: 9,
    regular_price_usd: 19,
    periods: 1,
    first_time_customers_only: true,
  },
};

export function tierFor(planId) {
  const key = PLAN_ALIASES[String(planId ?? "").toLowerCase()];
  return key ? PLANS[key] : null;
}

// ---------------------------------------------------------------- sessions
export async function readSession(request, env) {
  if (!hasDb(env)) return null;
  const cookies = parseCookies(request);
  const token = cookies.shipsite_session;
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  try {
    const row = await env.DB.prepare(
      "SELECT id, user_sub, user_email, expires_at FROM shipsite_sessions WHERE token_hash = ? LIMIT 1",
    )
      .bind(tokenHash)
      .first();
    if (!row) return null;
    const expires = String(row.expires_at ?? "");
    if (expires && Date.parse(expires) <= Date.now()) return null;
    return { id: row.id, sub: row.user_sub, email: row.user_email, tokenHash };
  } catch {
    return null;
  }
}

async function createSession(env, user) {
  const token = randomToken(32);
  const tokenHash = await sha256Hex(token);
  const id = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30).toISOString();
  await env.DB.prepare(
    "INSERT INTO shipsite_sessions (id, token_hash, user_sub, user_email, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)",
  )
    .bind(id, tokenHash, user.sub ?? null, user.email ?? null, expiresAt, new Date().toISOString())
    .run();
  return { token, expiresAt };
}

function randomToken(bytes) {
  const buffer = new Uint8Array(bytes);
  crypto.getRandomValues(buffer);
  return [...buffer].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function entitlementFor(env, session) {
  if (!session || !hasDb(env)) return null;
  try {
    const row = await env.DB.prepare(
      "SELECT plan, status, current_period_end FROM shipsite_entitlements WHERE user_sub = ? AND status='active' AND current_period_end > ? ORDER BY current_period_end DESC LIMIT 1",
    )
      .bind(session.sub, new Date().toISOString())
      .first();
    if (!row && env.SHIPSITE_ENVIRONMENT === "production") {
      const trial = await env.DB.prepare("SELECT expires_at FROM reviewer_access WHERE subject=? AND email=? AND expires_at>?")
        .bind(session.sub,(session.email || "").toLowerCase(),new Date().toISOString()).first();
      if (trial) return {plan:"studio",trial:true,current_period_end:trial.expires_at};
    }
    if (!row) return null;
    if (String(row.status ?? "") !== "active") return null;
    const end = String(row.current_period_end ?? "");
    if (row.plan==="project" || !tierFor(row.plan) || !(Date.parse(end) > Date.now())) return null;
    return row;
  } catch {
    return null;
  }
}

function availablePlans(env) {
  const { enabled } = payStatus(env);
  return Object.fromEntries(Object.values(PLANS).map(p => [p.id, enabled ? p : { ...p, checkout: "disabled" }]));
}

async function availablePacks(env,session) {
  if (!session) return [];
  const rows = await env.DB.prepare("SELECT id FROM shipsite_orders WHERE tier='project' AND user_sub=? AND status='paid' AND NOT EXISTS (SELECT 1 FROM delivery_packs WHERE order_ref=shipsite_orders.id) ORDER BY created_at")
    .bind(session.sub).all();
  return rows.results;
}

async function planPayload(request, env) {
  const session = await readSession(request, env);
  const entitlement = await entitlementFor(env, session);
  const planId = entitlement ? String(entitlement.plan) : "free";
  const tier = PLANS[PLAN_ALIASES[planId] ?? "free"] ?? PLANS.free;
  return {
    packs: (await availablePacks(env,session)).length,
    trialUntil: entitlement?.trial ? entitlement.current_period_end : null,
    paid: Boolean(entitlement),
    plan: entitlement ? tier.id : null,
    subscription: !!entitlement || !!session && await needsPortal(env.DB, session.sub),
    signedIn: Boolean(session),
    user: session ? { sub: session.sub, email: session.email } : null,
    limits: tier.limits,
    used: { cloud_proposals_per_month: session ? await usageCount(env, session.sub, "", monthPeriod()) : 0 },
    plans: availablePlans(env),
    mode: payStatus(env).mode,
    introEligible: !session || await firstPurchase(env.DB, session.sub),
    offers: OFFERS,
  };
}

// ---------------------------------------------------------------- handlers
async function notifyOwner(env, id, at, payload, email, message) {
  const type = payload.service === "geo" ? "GEO" : payload.service === "launch" ? "Launch" : "Contact";
  const field = value => String(value ?? "").replace(/[\r\n]+/g, " ").slice(0, 300);
  try {
    await env.INQUIRY_MAIL.send({
      from: "hello@indiewebdev.com",
      to: env.INQUIRY_OWNER,
      subject: `[Indie Web Dev] ${type} inquiry · ${id}`,
      text: [
        `询盘编号 ${id}  ·  ${at}`,
        "以下内容由访客填写，请核实后再联系。",
        `邮箱  ${field(email)}`,
        `市场  ${field(payload.market)}`,
        `网站  ${field(payload.website)}`,
        `来源  ${field(payload.page)}  ${field(payload.source)}`,
        "", message,
      ].join("\n"),
    });
    console.info("inquiry_mail_accepted", id);
  } catch (err) {
    console.error("inquiry_mail_failed", id, err?.code ?? "send_error");
  }
}

async function handleContact(request, env, ctx) {
  if (request.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  let payload = {};
  try {
    payload = await request.json();
  } catch {
    return json({ ok: false, error: "invalid_json" }, 400);
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return json({ ok: false, error: "invalid_request" }, 400);
  const email = String(payload.email ?? "").trim();
  const message = String(payload.message ?? "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ ok: false, error: "invalid_email" }, 400);
  if (message.length < 4) return json({ ok: false, error: "missing_message" }, 400);
  if (message.length > 8000) return json({ ok: false, error: "message_too_long" }, 400);
  const consult = payload.service === "launch" || payload.service === "geo";
  if (consult) {
    const site = String(payload.website ?? "").trim();
    const market = String(payload.market ?? "").trim();
    if (!market || market.length > 200 || email.length > 200 ||
        !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(payload.submissionId)) {
      return json({ ok: false, error: "invalid_request" }, 400);
    }
    if (site || payload.service === "geo") {
      const u = URL.canParse(site) ? new URL(site) : null;
      if (!u || site.length > 300 || !/^https?:$/.test(u.protocol) || !u.hostname.includes(".") || u.username || u.password) {
        return json({ ok: false, error: "invalid_website" }, 400);
      }
    }
  }
  // The message is kept durably: D1 when the site has it bound, else the
  // site's own R2 bucket (this account is at its D1 database limit, so the
  // bucket is the store the site runs on -- see wrangler.toml). Either way
  // the message is stored and the status line the visitor reads is true.
  if (!hasDb(env) && !env.MESSAGES) return json({ ok: false, error: "storage_unavailable" }, 503);
  try {
    const detail = {};
    for (const [key, value] of Object.entries(payload)) {
      if (key === "email" || key === "message" || value === null || value === undefined) continue;
      detail[key] = String(value).slice(0, 400);
    }
    const stored = JSON.stringify({ ...detail, email, message });
    const id = consult ? "help_" + payload.submissionId : "msg_" + crypto.randomUUID().replace(/-/g, "").slice(0, 16);
    const at = new Date().toISOString();
    function saved(isNew) {
      if (isNew && env.SHIPSITE_ENVIRONMENT === "production" && env.INQUIRY_MAIL && env.INQUIRY_OWNER) {
        ctx.waitUntil(notifyOwner(env, id, at, payload, email, message));
      }
      return json({ ok: true });
    }
    if (hasDb(env)) {
      // D1 writes occasionally fail transiently (queue/lease hand-off), and a
      // bare catch used to swallow the real error into a 503 — a submitted
      // message was then lost. Retry the insert once, log every failure, and
      // only then fall back to the site's R2 bucket so the owner still
      // receives the message.
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const result = await env.DB.prepare(
            "INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?, ?, ?, ?)" +
            (consult ? " ON CONFLICT(id) DO NOTHING" : ""),
          )
            .bind(id, String(payload.page ?? "").slice(0, 300), stored, at)
            .run();
          return saved((result.meta?.changes ?? result.changes) > 0);
        } catch (err) {
          console.error(
            `contact_insert_failed attempt=${attempt} id=${id}`,
            err instanceof Error ? `${err.name}: ${err.message}` : String(err),
          );
          if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 250));
        }
      }
      if (!env.MESSAGES) return json({ ok: false, error: "storage_unavailable" }, 503);
    }
    const written = await env.MESSAGES.put(`contact/${at.slice(0, 10)}/${id}.json`, stored, {
      httpMetadata: { contentType: "application/json" },
      onlyIf: { etagDoesNotMatch: "*" },
    });
    return saved(written !== null);
  } catch (err) {
    console.error("contact_store_failed", err instanceof Error ? `${err.name}: ${err.message}` : String(err));
    return json({ ok: false, error: "storage_unavailable" }, 503);
  }
}

// The event log's schema is in migrations/0001_init.sql, but nothing ran it on
// the server: a D1 database the migration had not been applied to silently
// dropped every event write (the INSERT below swallows the error — an event is
// never worth failing a page view over). growth action
// strat-2026-12-11-d8301923: create the table on server init too — idempotent,
// once per isolate, before the first event write or read.
let eventsSchemaReady = null;
function ensureEventsSchema(env) {
  if (!eventsSchemaReady) {
    eventsSchemaReady = env.DB
      .batch([
        env.DB.prepare(
          "CREATE TABLE IF NOT EXISTS shipsite_events (id TEXT PRIMARY KEY, name TEXT NOT NULL, path TEXT, props TEXT, occurred_at TEXT NOT NULL, sid TEXT)",
        ),
        env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_shipsite_events_name ON shipsite_events(name, occurred_at)"),
      ])
      .then(() => true)
      .catch(() => {
        eventsSchemaReady = null;
        return false;
      });
  }
  return eventsSchemaReady;
}

async function handleEvents(request, env) {
  if (request.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  let payload = {};
  try {
    payload = await request.json();
  } catch {
    return json({ ok: false, error: "invalid_json" }, 400);
  }
  // The funnel's own events (purchase, refund, checkout_started,
  // checkout_completed) are written only by the Worker's own payment code,
  // with ids "evs_" + 16 lowercase hex (owner-accounts.md, Events). A client
  // POST claiming one of those names is refused outright: it would forge the
  // owner's revenue. Anything else whose name is not a plain event name is
  // dropped (the answer is still 204; a bad name is noise, not an attack).
  const RESERVED_EVENT_NAMES = new Set(["purchase", "refund", "checkout_started", "checkout_completed"]);
  const raw = Array.isArray(payload?.events) ? payload.events : [payload];
  const events = [];
  for (const event of raw.slice(0, 20)) {
    const name = String(event?.name ?? "");
    if (RESERVED_EVENT_NAMES.has(name)) return json({ ok: false, error: "reserved_event_name" }, 400);
    if (!/^[a-z][a-z0-9_]{1,39}$/.test(name)) continue;
    events.push(event);
  }
  if (!events.length) return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  if (hasDb(env)) {
    try {
      // Make sure the table exists before the first insert (see
      // ensureEventsSchema): a missing table used to lose every event write.
      await ensureEventsSchema(env);
      const statement = env.DB.prepare(
        "INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, ?)",
      );
      const occurredAt = new Date().toISOString();
      const batch = events.map((event) =>
        statement.bind(
          `evt_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`,
          String(event?.name ?? "").slice(0, 80),
          String(event?.path ?? "").slice(0, 300),
          // The beacon's environment marker is archived inside props so every
          // stored funnel row carries it (strat-2026-12-11-d8301923).
          JSON.stringify({
            ...(event?.props && typeof event.props === "object" && !Array.isArray(event.props) ? event.props : {}),
            environment: String(event?.environment ?? "production").slice(0, 20),
          }),
          occurredAt,
          String(event?.sid ?? "").slice(0, 64),
        ),
      );
      if (batch.length) await env.DB.batch(batch);
    } catch {
      // An event is not worth failing a page view over.
    }
  } else if (env.MESSAGES) {
    try {
      const at = new Date().toISOString();
      const key = `events/${at.slice(0, 10)}/${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}.json`;
      await env.MESSAGES.put(key, JSON.stringify({ at, events: events.slice(0, 20) }), {
        httpMetadata: { contentType: "application/json" },
      });
    } catch {
      // same: an event is never worth failing a page view over.
    }
  }
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}

// 近 7 天真实测算结果数（价格页报价旁的信任行）。真实数据，绝不编造：数事件
// 日志里 task_complete 的条数——本站每个工具每次算出真实结果恰好记一条
// （即时工具在每页面加载里只记一次）。表缺失时先建表（ensureEventsSchema）。
async function handleResultsWeek(request, env) {
  if (request.method !== "GET") return json({ ok: false, error: "method_not_allowed" }, 405);
  if (!hasDb(env)) return json({ ok: false, error: "storage_unavailable" }, 503);
  if (!(await ensureEventsSchema(env))) return json({ ok: false, error: "storage_unavailable" }, 503);
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  try {
    const row = await env.DB.prepare(
      `SELECT COUNT(*) AS n FROM shipsite_events WHERE name = 'task_complete' AND occurred_at >= ?
      AND CASE WHEN json_valid(props) THEN
        lower(COALESCE(CAST(json_extract(props, '$.probe') AS TEXT), '0')) NOT IN ('1','true')
        AND lower(COALESCE(CAST(json_extract(props, '$.test_mode') AS TEXT), '0')) NOT IN ('1','true')
        AND lower(COALESCE(CAST(json_extract(props, '$.environment') AS TEXT), 'production')) NOT IN ('test','sandbox','preview')
      ELSE 0 END`,
    )
      .bind(since)
      .first();
    return json({ ok: true, count: Number(row?.n ?? 0), since });
  } catch {
    return json({ ok: false, error: "storage_unavailable" }, 503);
  }
}

function googleConfigured(env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

function originOf(request) {
  const url = new URL(request.url);
  return `${url.protocol}//${url.host}`;
}


function authStart(request, env) {
  if (request.method !== "GET") return json({ ok: false, error: "method_not_allowed" }, 405);
  const url = new URL(request.url);
  // The page may pass the target as returnTo (workbench) or next (older
  // links); both mean the same thing and both are validated the same way. The
  // hash rides along percent-encoded, so the visitor returns to the exact tab.
  const requested = url.searchParams.get("returnTo") ?? url.searchParams.get("next") ?? "/";
  const next = sanitizeNext(requested);
  if (!googleConfigured(env)) {
    return html(
      {
        title: "Sign-in is not connected yet",
        body: "This site has not finished setting up Google sign-in, so you cannot sign in right now. The free tools do not need an account and keep working; anything that needs sign-in opens once it is connected.",
        back: next,
      },
      503,
    );
  }
  // The state parameter carries a random one-time value, never the return
  // path: the path travels in its own short-lived HttpOnly cookie and is
  // checked against the state on the way back (authCallback).
  const state = randomToken(16);
  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
  authUrl.searchParams.set("redirect_uri", `${originOf(request)}/api/auth/google/callback`);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("prompt", "select_account");
  authUrl.searchParams.set("state", state);
  const headers = new Headers({ Location: authUrl.toString(), "Cache-Control": "no-store" });
  headers.append("Set-Cookie", `shipsite_oauth_state=${state}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`);
  headers.append("Set-Cookie", `shipsite_oauth_next=${encodeURIComponent(next)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`);
  return new Response(null, { status: 302, headers });
}



async function authCallback(request, env) {
  if (request.method !== "GET") return json({ ok: false, error: "method_not_allowed" }, 405);
  const url = new URL(request.url);
  const cookies = parseCookies(request);
  // The return path travels in its own short-lived cookie, never through
  // Google, and is validated again here.
  const next = sanitizeNext(cookies.shipsite_oauth_next);
  // The visitor cancelled or Google refused the request: say so plainly,
  // clear the handshake cookies, never surface the provider's raw message.
  if (url.searchParams.get("error")) {
    return html(
      {
        title: "Sign-in was cancelled",
        body: "You cancelled the Google sign-in, or Google stopped it, so nothing was signed in. You can try again from the page you came from.",
        back: next,
      },
      400,
      { clearOAuth: true },
    );
  }
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const expectedState = cookies.shipsite_oauth_state ?? "";
  // The state must be the random value this site handed out minutes ago: a
  // mismatch means the link was forged, replayed or stale, and no session is
  // ever created from one.
  if (!code || !state || !expectedState || state !== expectedState) {
    return html(
      {
        title: "This sign-in link has expired",
        body: "The sign-in handshake did not match the request this site sent, so for your safety nothing was signed in. Please go back and click the sign-in button once more.",
        back: next,
      },
      400,
      { clearOAuth: true },
    );
  }
  if (!googleConfigured(env) || !hasDb(env)) {
    return html(
      {
        title: "Sign-in is not connected yet",
        body: "This site has not finished setting up Google sign-in, so you cannot sign in right now. The free tools do not need an account and keep working.",
        back: next,
      },
      503,
      { clearOAuth: true },
    );
  }
  try {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: `${originOf(request)}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!tokenResponse.ok) {
      return html(
        {
          title: "Sign-in did not complete",
          body: "Google did not accept this sign-in attempt. Please go back and try once more.",
          back: next,
        },
        400,
        { clearOAuth: true },
      );
    }
    const tokens = await tokenResponse.json().catch(() => null);
    const accessToken = String(tokens?.access_token ?? "");
    if (!accessToken) {
      return html(
        {
          title: "Sign-in did not complete",
          body: "Google did not return an access token, so nothing was signed in. Please go back and try once more.",
          back: next,
        },
        400,
        { clearOAuth: true },
      );
    }
    // The account is only trusted after Google's own OpenID UserInfo endpoint
    // vouches for it over an authenticated call with the exchanged access
    // token. Decoding the id_token alone proves nothing and is never used to
    // sign anyone in.
    const infoResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(15000),
    });
    if (!infoResponse.ok) {
      return html(
        {
          title: "Sign-in did not complete",
          body: "Google did not confirm the account details, so nothing was signed in. Please go back and try once more.",
          back: next,
        },
        400,
        { clearOAuth: true },
      );
    }
    const info = await infoResponse.json().catch(() => null);
    const sub = String(info?.sub ?? "");
    const email = String(info?.email ?? "");
    if (!sub || info?.email_verified !== true) {
      return html(
        {
          title: "A verified email is needed",
          body: "Sign-in needs a Google account with a verified email address. Verify the address in your Google account settings, then try again.",
          back: next,
        },
        403,
        { clearOAuth: true },
      );
    }
    if (env.SHIPSITE_ENVIRONMENT === "production") {
      await env.DB.prepare("UPDATE reviewer_access SET subject=?, expires_at=? WHERE email=? AND subject IS NULL AND activate_by>?")
        .bind(sub,new Date(Date.now()+14*86400000).toISOString(),email.toLowerCase(),new Date().toISOString()).run();
    }
    // Keep Google account identifiers and real email addresses out of sandbox orders.
    const alias = env.SHIPSITE_ENVIRONMENT === "preview" && env.DOCUMENT_AI
      ? "qa-" + (await sha256Hex("indiewebdev-preview:" + sub)).slice(0, 32) : null;
    const session = await createSession(env, alias ? { sub: alias, email: alias + "@example.com" } : { sub, email });
    const headers = new Headers({ Location: next, "Cache-Control": "no-store" });
    headers.append("Set-Cookie", `shipsite_session=${session.token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000`);
    // Readable hint: "this browser may hold a session", so pages only ask
    // /api/auth/me for visitors who signed in at least once.
    headers.append("Set-Cookie", "shipsite_session_hint=1; Path=/; SameSite=Lax; Max-Age=2592000");
    for (const name of OAUTH_COOKIES) headers.append("Set-Cookie", clearCookie(name));
    return new Response(null, { status: 302, headers });
  } catch {
    return html(
      {
        title: "Sign-in did not complete",
        body: "The sign-in request timed out or failed part-way, so nothing was signed in. Please go back and try once more.",
        back: next,
      },
      502,
      { clearOAuth: true },
    );
  }
}


async function authLogout(request, env) {
  // Signing out is a state change, so only POST clears the server session.
  // The page's fetch gets JSON; a plain browser navigation goes home instead.
  if (request.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  const cookies = parseCookies(request);
  const token = cookies.shipsite_session;
  if (token && hasDb(env)) {
    try {
      const tokenHash = await sha256Hex(token);
      await env.DB.prepare("DELETE FROM shipsite_sessions WHERE token_hash = ?").bind(tokenHash).run();
    } catch {
      // Clearing the browser cookie is what signs the visitor out; a storage
      // hiccup must not leave them stuck on an error page.
    }
  }
  const wantsJson =
    (request.headers.get("Sec-Fetch-Mode") ?? "") === "cors" ||
    String(request.headers.get("Accept") ?? "").includes("application/json");
  const headers = wantsJson
    ? new Headers(JSON_HEADERS)
    : new Headers({ Location: "/", "Cache-Control": "no-store" });
  headers.append("Set-Cookie", clearCookie("shipsite_session"));
  headers.append("Set-Cookie", clearCookie("shipsite_session_hint"));
  return new Response(wantsJson ? JSON.stringify({ ok: true }) : null, {
    status: wantsJson ? 200 : 303,
    headers,
  });
}

// The visitor's own extra requirements ride along with the summary. The model
// may treat them as requirements but must not invent prices or sources around
// them (PROPOSAL_SYSTEM already forbids that).
function withNotes(summary, body) {
  const notes = String(body?.notes ?? "").trim().slice(0, 600);
  if (!notes) return summary;
  return `${summary}\n\n补充要求（只作为要求，不改变摘要里的数字）：${notes}`;
}

// The brief is written by the site's own text model. Without a key there is no
// document at all: a rules-built template would be a fake deliverable.
const PROPOSAL_SYSTEM = [
  "你是给跨境电商卖家写建站需求书的中文编辑。",
  "只使用用户摘要里的数字与事实，不要编造价格、来源或取数日期。",
  "输出五节，每节一行标题（站点范围 / 功能清单 / 技术要求 / 预算区间与来源 / 上线步骤），标题下写正文。",
  "预算区间与来源一节必须逐行写两条路线的首年与三年金额、来源网址与取数日期。",
].join("\n");

function splitBrief(text) {
  const lines = String(text).split(/\r?\n/);
  const sections = [];
  let current = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const heading = line.replace(/^#+\s*/, "").replace(/[:：]$/, "");
    if (/^(站点范围|功能清单|技术要求|预算区间与来源|上线步骤)$/.test(heading)) {
      current = { title: heading, body: "" };
      sections.push(current);
      continue;
    }
    if (!current) {
      current = { title: "站点范围", body: "" };
      sections.push(current);
    }
    current.body = current.body ? current.body + "\n" + line : line;
  }
  return sections.filter((s) => s.body.trim().length > 0);
}

// ---------- 云端扩写需求书（/api/expand，plan/backend-contract.md） ----------
//
function monthPeriod(now = new Date()) {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

function dayPeriod(now = new Date()) {
  return monthPeriod(now) + "-" + String(now.getUTCDate()).padStart(2, "0");
}

async function usageCount(env, accountId, visitorId, period) {
  if (!hasDb(env)) return 0;
  try {
    const row = await env.DB.prepare(
      "SELECT used FROM usage_counters WHERE account_id = ? AND visitor_id = ? AND period = ? LIMIT 1",
    )
      .bind(accountId ?? "", visitorId ?? "", period)
      .first();
    return Number(row?.used ?? 0);
  } catch {
    return 0;
  }
}

function planForEntitlement(env, entitlement) {
  return entitlement ? PLANS[PLAN_ALIASES[String(entitlement.plan)] ?? "free"] ?? PLANS.free : PLANS.free;
}

function expandBrief(payload) {
  const calc = payload?.calc;
  if (!calc || typeof calc !== "object") return null;
  const biz = String(calc.biz ?? "").trim();
  const mkt = String(calc.mkt ?? "").trim();
  const aov = Number(calc.aov);
  const sku = Number(calc.sku);
  const mo = Number(calc.mo);
  const lines = Array.isArray(calc.lines)
    ? calc.lines.map((line) => String(line).trim()).filter(Boolean).slice(0, 80)
    : [];
  const fields = [];
  if (biz) fields.push(`业务类型：${biz}`);
  if (mkt) fields.push(`目标市场：${mkt}`);
  if (Number.isFinite(aov) && aov > 0) fields.push(`客单价：US$${aov}`);
  if (Number.isFinite(sku) && sku > 0) fields.push(`SKU 数量：${sku}`);
  if (Number.isFinite(mo) && mo > 0) fields.push(`预计月订单：${mo}`);
  if (!fields.length && !lines.length) return null;
  let brief = "成本测算输入：\n" + fields.join("；") + "\n";
  if (lines.length) {
    brief +=
      "测算明细（预算区间必须逐条保留这些数字，并原样保留每条后面的来源网址与取数日期）：\n" + lines.join("\n") + "\n";
  }
  const extra = String(payload?.extra ?? "").trim();
  if (extra) brief += `补充要求：\n${extra}\n`;
  return brief;
}

const EXPAND_SYSTEM =
  "你是独立站（跨境电商品牌站）建站需求书撰写助手，把成本测算输入与补充要求扩写成一份可以直接发给" +
  "建站服务商或开发方的中文需求书。文档必须依次包含五个小节，小节标题一行一个，顺序不变：" +
  "站点范围、功能清单、技术要求、预算区间与来源、上线步骤。" +
  "预算区间一节必须逐条保留测算明细里的数字，并且每条数字都要带着它的来源网址与取数日期，不得改动、省略或另造来源。" +
  "除这五个小节外不要输出任何寒暄、解释、标题或 Markdown 围栏。";

async function expand(request, env) {
  if (request.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  let payload = {};
  try {
    payload = await request.json();
  } catch {
    return json({ ok: false, error: "invalid_json" }, 400);
  }
  let brief = expandBrief(payload);
  if (!brief) {
    // 兼容旧客户端：只传 {summary, notes} 也收。
    const summary = typeof payload?.summary === "string" ? payload.summary.trim() : "";
    const notes = typeof payload?.notes === "string" ? payload.notes.trim() : "";
    if (summary.length < 12) return json({ ok: false, error: "calc_required" }, 400);
    brief = `成本测算摘要：\n${summary}\n${notes ? `补充要求：\n${notes}\n` : ""}`;
  }
  const session = await readSession(request, env);
  const tier = planForEntitlement(env, await entitlementFor(env, session));
  if (!session) return json({ok:false,error:"sign_in_required"},401);
  if (request.headers.get("Origin") !== new URL(request.url).origin || payload.consent !== true)
    return json({ok:false,error:"consent_required"},403);
  const headers = {};
  const single = payload.useProject === true;
  const order = single && (await availablePacks(env,session))[0];
  if (single && !order) return json({ok:false,error:"no_project_credit"},409);
  const premium = single || tier.id !== "free";
  const period = monthPeriod();
  const periodKind = single ? "project" : "monthly";
  const limit = single ? 1 : tier.limits.cloud_proposals_per_month;
  const used = single ? 0 : await usageCount(env,session.sub,"",period);
  const offer = tier.id.startsWith("studio") ? null : tier.id.startsWith("pro") ? "studio" : "pro";
  function exhausted() {
    return json(
      {
        ok: false,
        error: "quota_exceeded",
        limit: `${limit}/${single ? "project" : "month"}`,
        used,
        period: periodKind,
        offer,
      },
      429,
      headers,
    );
  }
  if (used >= limit) return exhausted();
  // Isolate preview inference from both production and the GEO sampling budget.
  const previewAI = env.SHIPSITE_ENVIRONMENT === "preview" && env.DOCUMENT_AI;
  const glm = zhipuReady(env);
  if (env.SHIPSITE_ENVIRONMENT === "production" && !glm) return json({ok:false,error:"api_key_missing"},503,headers);
  const key = String(env.LLM_API_KEY || "").trim();
  if (!previewAI && !glm && !key) return json({ ok: false, error: "openrouter_not_connected" }, 503, headers);
  const base = String(env.LLM_BASE_URL || "https://openrouter.ai/api/v1").replace(/\/+$/, "");
  const model = glm ? documentModel : previewAI ? "@cf/meta/llama-3.3-70b-instruct-fp8-fast" : String(env.LLM_MODEL || "google/gemini-2.0-flash-001");
  let text = "";
  let inputCheck;
  const terms = (await env.DB.prepare("SELECT term FROM moderation_terms WHERE length(term)>?").bind(0).all()).results;
  const blocked = value => {
    const normalized = value.normalize("NFKC").toLowerCase().replace(/[\s\u200b-\u200f]/gu,"");
    return terms.some(({term})=>normalized.includes(term.toLowerCase().replace(/\s/g,"")));
  };
  if (blocked(brief)) return json({ok:false,error:"content_blocked"},422);
  function withheld(check) {
    return check.action === "block"
      ? json({ok:false,error:"content_blocked"},422,headers)
      : json({ok:false,error:"safety_unavailable"},503,headers);
  }
  try {
    if (previewAI || glm) {
      if (new TextEncoder().encode(brief).length > 10000) return json({ok:false,error:"brief_too_long"},413,headers);
      if (previewAI) {
        // Cap attempts across all preview users, including failures. This is separate from document usage.
        const attempt = await env.DB.prepare(
          "INSERT INTO usage_counters (visitor_id,account_id,period,used,updated_at) VALUES ('','',?,1,?) " +
          "ON CONFLICT(visitor_id,account_id,period) DO UPDATE SET used=used+1,updated_at=excluded.updated_at WHERE used<6"
        ).bind("preview-ai:" + dayPeriod(),new Date().toISOString()).run();
        if (!attempt.meta.changes) return json({ok:false,error:"preview_ai_limit"},503,headers);
      }
      const rows = Array.isArray(payload.calc?.lines) ? payload.calc.lines.map(v=>String(v).trim()).filter(Boolean).slice(0,80) : [];
      // Use structured fields, never infer section boundaries from model punctuation.
      const sections = {scope:"站点范围",features:"功能清单",technical:"技术要求",budget:"预算区间与来源",launch:"上线步骤"};
      const keys = Object.keys(sections).filter(k=>k!=="budget" || !rows.length);
      const messages = [
          {role:"system",content:"你是跨境电商独立站的需求分析师。输出简体中文建站需求书，用 JSON 字符串字段返回各节正文，合计约600字。" +
            "scope 写站点范围、目标市场和订单规模，features 逐条写功能和可操作的验收标准，technical 写移动端、库存和支付的技术要求，launch 写上线步骤。" +
            "逐条覆盖用户补充要求，不要编造业务、价格或来源。各节内用换行分条，不要重复标题。" +
            (rows.length ? "测算明细将由系统原样附上，不必重写预算。" : "budget 仅使用原文预算和来源，缺失时标明待确认。")},
          {role:"user",content:brief + "\n仅输出 JSON 对象，字段为 " + keys.join(", ") + "，每个字段的值为非空字符串。"},
      ];
      if (glm) {
        inputCheck = await checkDocumentText(env,brief);
        if (inputCheck.action !== "allow") return withheld(inputCheck);
      }
      const result = glm ? await generateSections(env,messages) : await previewAI.run(model, {
        messages,
        response_format:{type:"json_schema",json_schema:{type:"object",required:keys,
          properties:Object.fromEntries(keys.map(k=>[k,{type:"string",description:sections[k]}]))}},
        temperature:0.2, max_tokens:2000,
      });
      if (result.error === 429) return json({ok:false,error:"model_busy"},503,headers);
      if (result.error) return json({ok:false,error:"model_failed",status:result.error},502,headers);
      const parts = typeof result.response === "string" ? JSON.parse(result.response) : result.response;
      for (const key of keys) {
        if (typeof parts?.[key] === "string") parts[key] = parts[key].trim().replace(/^[:：]\s*/, "");
      }
      if (keys.some(k=>typeof parts?.[k]!=="string" || !parts[k]) ||
          keys.map(k=>parts[k].trim()).join("").length<200 || result.usage?.completion_tokens>=2000)
        return json({ok:false,error:"incomplete_document"},502,headers);
      const requested = String(payload.extra ?? "").trim();
      if (requested && !parts.scope.includes(requested)) parts.scope += "\n补充要求　" + requested;
      text = Object.entries(sections).map(([key,title]) =>
        title + "\n" + (key==="budget" && rows.length ? rows.join("\n") : parts[key].trim())).join("\n\n");
    } else {
      const upstream = await fetch(base + "/chat/completions", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer " + key },
        body: JSON.stringify({
          model,
          temperature: 0.4,
          max_tokens: 4000,
          messages: [
            { role: "system", content: EXPAND_SYSTEM },
            { role: "user", content: brief },
          ],
        }),
      });
      if (!upstream.ok) return json({ ok: false, error: "model_failed", status: upstream.status }, 502, headers);
      const data = await upstream.json().catch(() => null);
      // An answer the model hit its token cap on is incomplete: refuse it instead
      // of storing a half document, so the attempt never counts as a success.
      if (String(data?.choices?.[0]?.finish_reason ?? "") === "length") {
        return json({ ok: false, error: "answer_truncated" }, 502, headers);
      }
      text = String(data?.choices?.[0]?.message?.content ?? "").trim();
    }
  } catch {
    return json({ ok: false, error: "model_unreachable" }, 502, headers);
  }
  if (text.length < 200) return json({ ok: false, error: "model_failed" }, 502, headers);
  if (!hasDb(env)) return json({ ok: false, error: "storage_unavailable" }, 503, headers);
  if (blocked(text)) return withheld({action:"block"});
  const pack = premium ? projectPack(text) : null;
  const documentId = `doc_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
  const at = new Date().toISOString();
  try {
    // All statements run in one D1 transaction. Concurrent successes cannot
    // save an extra document or charge for a document that failed to save.
    const sub = session.sub;
    const gate = single
      ? "EXISTS (SELECT 1 FROM shipsite_orders WHERE id=? AND user_sub=? AND tier='project' AND status='paid' AND NOT EXISTS (SELECT 1 FROM delivery_packs WHERE order_ref=?))"
      : "COALESCE((SELECT used FROM usage_counters WHERE account_id=? AND visitor_id='' AND period=?),0) < ?";
    const [saved] = await env.DB.batch([
      env.DB.prepare("INSERT INTO documents (id,account_id,text,created_at) SELECT ?,?,?,? WHERE "+gate)
        .bind(documentId,sub,text,at,...(single ? [order.id,sub,order.id] : [sub,period,limit])),
      ...(!single ? [env.DB.prepare("INSERT INTO usage_counters (visitor_id,account_id,period,used,updated_at) " +
        "SELECT '',?,?,1,? WHERE EXISTS (SELECT 1 FROM documents WHERE id=?) " +
        "ON CONFLICT (visitor_id,account_id,period) DO UPDATE SET used=used+1, updated_at=excluded.updated_at")
        .bind(sub,period,at,documentId)] : []),
      ...(premium ? [env.DB.prepare("INSERT INTO delivery_packs (document_id,order_ref) SELECT id,? FROM documents WHERE id=?")
        .bind(single ? order.id : null,documentId)] : []),
      ...(glm ? [env.DB.prepare("INSERT INTO document_checks (document_id,input_id,output_id) " +
        "SELECT id,?,? FROM documents WHERE id=?").bind(inputCheck.id,"local-v1-allow",documentId)] : []),
    ]);
    if (!saved.meta.changes) return single ? json({ok:false,error:"no_project_credit"},409) : exhausted();
  } catch {
    return json({ ok: false, error: "storage_unavailable" }, 503, headers);
  }
  return json(
    {
      ok: true,
      document_id: documentId, pack,
      text,
      engine: glm ? "zhipu" : previewAI ? "workers-ai" : "openrouter",
      model,
      at,
      used: used + 1,
      limit: `${limit}/${single ? "project" : "month"}`,
      period: periodKind,
    },
    200,
    headers,
  );
}

// GET /api/expand/usage：只读探测，不设 Cookie、不计数（合同 probe_safe）。
async function expandUsage(request, env) {
  const session = await readSession(request, env);
  if (session) {
    const tier = planForEntitlement(env, await entitlementFor(env, session));
    const period = monthPeriod();
    return json({
      ok: true,
      signed_in: true,
      tier: tier.id,
      packs: (await availablePacks(env,session)).length,
      used: await usageCount(env, session.sub, "", period),
      limit: tier.limits.cloud_proposals_per_month,
      period: "monthly",
      anonymous_daily: PLANS.free.limits.anonymous_daily,
    });
  }
  return json({ok:true,signed_in:false,tier:"free",used:0,limit:0,period:"sign_in_required",anonymous_daily:0});
}

async function documentHistory(request, env) {
  const session = await readSession(request, env);
  if (!session) return json({ error: "sign_in_required" }, 401);
  const tier = planForEntitlement(env, await entitlementFor(env, session));
  const studio = tier.id === "studio" || tier.id === "studio-annual";
  if (request.method === "POST") {
    if (!studio || request.headers.get("Origin") !== new URL(request.url).origin) return json({error:"forbidden"},403);
    const body = await request.json().catch(() => null);
    if (typeof body?.id !== "string" || typeof body.client !== "string" || body.client.length > 80)
      return json({error:"invalid_label"},400);
    const saved = await env.DB.prepare("INSERT OR REPLACE INTO document_clients (document_id,client) " +
      "SELECT id, ? FROM documents WHERE account_id=? AND id=?").bind(body.client.trim(),session.sub,body.id).run();
    return saved.meta.changes ? json({ok:true}) : json({error:"not_found"},404);
  }
  if (request.method !== "GET") return json({error:"method_not_allowed"},405);
  const rows = await env.DB.prepare("SELECT d.id,d.created_at,c.client FROM documents d " +
    "LEFT JOIN document_clients c ON c.document_id=d.id WHERE d.account_id=? ORDER BY c.client,d.created_at DESC")
    .bind(session.sub).all();
  return json({studio, documents:rows.results});
}

// GET /api/expand/:id：登录后属主取回自己的文档（合同 auth_required, owner-only）。
async function expandDocument(request, env, id) {
  const session = await readSession(request, env);
  if (!session) return json({ ok: false, error: "sign_in_required" }, 401);
  if (!hasDb(env)) return json({ ok: false, error: "storage_unavailable" }, 503);
  let row = null;
  try {
    row = await env.DB.prepare("SELECT id, account_id, text, created_at FROM documents WHERE id = ? LIMIT 1")
      .bind(String(id))
      .first();
  } catch {
    return json({ ok: false, error: "storage_unavailable" }, 503);
  }
  if (!row) return json({ ok: false, error: "not_found" }, 404);
  if (String(row.account_id ?? "") !== session.sub) return json({ ok: false, error: "forbidden" }, 403);
  const paid = await env.DB.prepare("SELECT 1 FROM delivery_packs p LEFT JOIN shipsite_orders o ON o.id=p.order_ref WHERE p.document_id=? AND (p.order_ref IS NULL OR o.status='paid')")
    .bind(row.id).first();
  return json({ ok: true, id: row.id, text: row.text, pack: paid ? projectPack(row.text) : null, created_at: row.created_at });
}

async function proposalsRoute(request, env, rest) {
  const session = await readSession(request, env);
  if (!session) return json({ ok: false, error: "sign_in_required" }, 401);
  if (!hasDb(env)) return json({ ok: false, error: "storage_unavailable" }, 503);
  if (!rest) {
    const rows = await env.DB.prepare(
      "SELECT id, brief, answer, created_at FROM cloud_proposals WHERE user_sub = ? ORDER BY created_at DESC LIMIT 50",
    )
      .bind(session.sub)
      .all();
    return json({ ok: true, proposals: rows?.results ?? [] });
  }
  if (request.method === "DELETE") {
    await env.DB.prepare("DELETE FROM cloud_proposals WHERE id = ? AND user_sub = ?").bind(rest, session.sub).run();
    return json({ ok: true });
  }
  const row = await env.DB.prepare("SELECT id, brief, answer, created_at FROM cloud_proposals WHERE id = ? AND user_sub = ?")
    .bind(rest, session.sub)
    .first();
  if (!row) return json({ ok: false, error: "not_found" }, 404);
  return json({ ok: true, proposal: row });
}

async function savedPlansRoute(request, env, rest) {
  const session = await readSession(request, env);
  if (!session) return json({ ok: false, error: "sign_in_required" }, 401);
  if (!hasDb(env)) return json({ ok: false, error: "storage_unavailable" }, 503);
  if (request.method !== "GET" && request.headers.get("Origin") !== new URL(request.url).origin) return json({ok:false,error:"forbidden"},403);
  if (request.method === "POST" && !rest) {
    let body = {};
    try {
      body = await request.json();
    } catch {
      return json({ ok: false, error: "invalid_json" }, 400);
    }
    const id = crypto.randomUUID();
    const payload = JSON.stringify(body?.payload ?? {});
    if (payload.length > 20000) return json({ok:false,error:"plan_too_large"},413);
    const limit = planForEntitlement(env, await entitlementFor(env, session)).limits.saved_plans;
    const saved = await env.DB.prepare("INSERT INTO saved_plans (id, user_sub, name, payload, created_at) SELECT ?, ?, ?, ?, ? WHERE ? IS NULL OR (SELECT COUNT(*) FROM saved_plans WHERE user_sub=?) < ?")
      .bind(id, session.sub, String(body?.name ?? "").slice(0, 120), payload, new Date().toISOString(), limit, session.sub, limit)
      .run();
    if (!saved.meta.changes) return json({ ok: false, error: "plan_limit" }, 403);
    return json({ ok: true, id });
  }
  if (request.method === "DELETE" && rest) {
    await env.DB.prepare("DELETE FROM saved_plans WHERE id = ? AND user_sub = ?").bind(rest, session.sub).run();
    return json({ ok: true });
  }
  const rows = await env.DB.prepare("SELECT id, name, payload, created_at FROM saved_plans WHERE user_sub = ? ORDER BY created_at DESC")
    .bind(session.sub)
    .all();
  return json({ ok: true, plans: rows?.results ?? [] });
}

// ---------- GEO Audit 取页接口（/api/geo-fetch） ----------
// 代取目标页 HTML 与同域 robots.txt / llms.txt 交给浏览器打分（PRD F1）；
// 不存档、不转发。无参数直接打开时给一页人话说明，不是原始 JSON。
const GEO_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

function geoFetchExplainer() {
  return html(
    `<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GEO Audit 取页接口</title></head><body style="font-family:system-ui,sans-serif;background:#EDF2EE;color:#17262C;margin:0;display:grid;place-items:center;min-height:100vh"><main style="max-width:420px;background:#fff;border:1px solid #C9D6CE;border-radius:12px;padding:28px"><h1 style="font-size:20px;margin-top:0">GEO Audit 取页接口</h1><p style="line-height:1.6">这个地址是 GEO Audit 工作台的取页接口，直接打开没有可看的结果。</p><p><a href="/geo-workbench/">回到 GEO Audit 工作台</a></p></main></body></html>`,
  );
}

function isForbiddenHost(hostname) {
  const h = String(hostname).toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || h === "0.0.0.0") return true;
  if (/^(127|10)\./.test(h)) return true;
  if (/^192\.168\./.test(h)) return true;
  if (/^169\.254\./.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
  if (h === "::1" || h.startsWith("fc") || h.startsWith("fd") || h.startsWith("fe80")) return true;
  return false;
}

async function fetchCapped(url, timeoutMs, maxBytes) {
  const res = await fetch(url, {
    redirect: "follow",
    signal: AbortSignal.timeout(timeoutMs),
    headers: { "user-agent": GEO_UA, accept: "text/html,application/xhtml+xml;q=0.9,text/plain;q=0.8,*/*;q=0.5" },
  });
  return readCapped(res, maxBytes, String(url));
}

// Shared body reader for both fetch paths: the same size cap and UTF-8 decode,
// the same result shape, so a network response and an ASSETS response are
// indistinguishable to the caller.
async function readCapped(res, maxBytes, fallbackUrl) {
  const buf = await res.arrayBuffer();
  const sliced = buf.byteLength > maxBytes ? buf.slice(0, maxBytes) : buf;
  return {
    status: res.status,
    contentType: res.headers.get("content-type") || "",
    finalUrl: res.url || fallbackUrl,
    text: new TextDecoder("utf-8").decode(sliced),
    bytes: buf.byteLength,
  };
}

// Same-origin targets are never fetched back over the network: on Cloudflare a
// Worker that fetch()es its own hostname recurses into itself and dies with
// HTTP 522 (auditing indiewebdev.com on indiewebdev.com failed exactly that
// way while example.org worked). The deployment's own public static pages, and
// their /robots.txt and /llms.txt, are read from the ASSETS binding instead.
// The read is a fresh GET built from scratch — no cookies, no authorization,
// no credentials, only normalized public page paths — so the audit sees what a
// first-time visitor's browser sees, and a missing page or an unfollowed
// redirect keeps its original status instead of being scored as a success.
function isInternalAssetPath(pathname) {
  return /^\/(api|__shipsite)(\/|$)/i.test(pathname);
}

function isPublicAssetPath(pathname) {
  if (!pathname.startsWith("/") || pathname.includes("//")) return false;
  // No percent-encoding tricks, no dot segments, no dotfiles, no query or
  // fragment characters: a normalized public path only.
  if (/[%?#\u0000-\u001f\u007f]/.test(pathname)) return false;
  if (pathname.split("/").some((segment) => segment === ".." || segment === "." || segment.startsWith("."))) return false;
  if (!/^\/[A-Za-z0-9._/-]*$/.test(pathname)) return false;
  return !isInternalAssetPath(pathname);
}

// Pages ship as <path>/index.html with the canonical trailing slash, so a
// slashless public page path is normalized to that form; real files such as
// robots.txt keep their name as typed.
function publicAssetPath(pathname) {
  if (pathname === "" || pathname === "/") return "/";
  if (!/\.[A-Za-z0-9]+$/.test(pathname) && !pathname.endsWith("/")) return `${pathname}/`;
  return pathname;
}

function isSameOriginAssetTarget(requestUrl, parsed) {
  let here;
  try {
    here = new URL(requestUrl);
  } catch {
    return false;
  }
  return (
    here.protocol === "https:" &&
    parsed.protocol === "https:" &&
    here.origin === parsed.origin &&
    isPublicAssetPath(parsed.pathname)
  );
}

// One failure mapping for both paths, so the API's error codes stay identical:
// blocked (401/403), not_found (404/410), fetch_failed otherwise. A 3xx from
// the asset binding is an unfollowed redirect and lands on fetch_failed with
// its original status — never an empty success.
function geoFetchFailure(status) {
  const error =
    status === 403 || status === 401
      ? "blocked"
      : status === 404 || status === 410
        ? "not_found"
        : "fetch_failed";
  return json({ ok: false, error, status, detail: `Target page returned HTTP ${status}` }, 502);
}

async function assetFetchCapped(env, origin, path, timeoutMs, maxBytes) {
  // A brand-new Request each time: only method GET and an accept header — the
  // visitor's cookies, authorization and any other credential never ride along.
  const request = new Request(`${origin}${path}`, {
    method: "GET",
    headers: { accept: "text/html,application/xhtml+xml;q=0.9,text/plain;q=0.8,*/*;q=0.5" },
  });
  let timer;
  const res = await Promise.race([
    env.ASSETS.fetch(request),
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`asset read timed out after ${timeoutMs} ms`)), timeoutMs);
    }),
  ]).finally(() => clearTimeout(timer));
  return readCapped(res, maxBytes, `${origin}${path}`);
}

async function geoFetch(request, env) {
  const target = (new URL(request.url).searchParams.get("url") || "").trim();
  if (!target) return geoFetchExplainer();
  let parsed;
  try {
    parsed = new URL(/^https?:\/\//i.test(target) ? target : `https://${target}`);
  } catch {
    return json({ ok: false, error: "invalid_url", detail: "The URL could not be parsed." }, 400);
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return json({ ok: false, error: "invalid_url", detail: "Only http(s) URLs are supported." }, 400);
  }
  if (isForbiddenHost(parsed.hostname)) {
    return json({ ok: false, error: "invalid_url", detail: "Private or internal addresses cannot be fetched." }, 400);
  }
  if (parsed.username || parsed.password) {
    return json(
      { ok: false, error: "invalid_url", detail: "URLs with embedded credentials (user:password) are not audited." },
      400,
    );
  }
  if (parsed.origin === new URL(request.url).origin && !isSameOriginAssetTarget(request.url, parsed)) {
    // Same origin but not a readable public static page (an /api route, an
    // internal path, a non-https scheme): refuse instead of fetching this
    // Worker back into itself — that recursion is what answered HTTP 522.
    return json({ ok: false, error: "invalid_url", detail: "Only public pages of this site can be audited." }, 400);
  }
  if (isSameOriginAssetTarget(request.url, parsed)) {
    // The deployment's own page is read from ASSETS: a fresh credential-free
    // GET, the same 20 s timeout and 3 MB byte cap as the network path, and
    // the original status kept. Never a network fetch to this own origin —
    // that recursion is exactly what failed with HTTP 522.
    try {
      const origin = parsed.origin;
      const assetPath = publicAssetPath(parsed.pathname);
      const page = await assetFetchCapped(env, origin, assetPath, 20000, 3000000);
      if (page.status < 200 || page.status >= 300) return geoFetchFailure(page.status);
      const readMeta = async (name) => {
        try {
          const meta = await assetFetchCapped(env, origin, `/${name}`, 8000, 262144);
          return meta.status >= 200 && meta.status < 300 ? { status: meta.status, text: meta.text } : null;
        } catch {
          return null;
        }
      };
      const [robots, llms] = await Promise.all([readMeta("robots.txt"), readMeta("llms.txt")]);
      return json({
        ok: true,
        url: parsed.href,
        finalUrl: page.finalUrl,
        status: page.status,
        contentType: page.contentType,
        html: page.text,
        bytes: page.bytes,
        robots,
        llms,
      });
    } catch (err) {
      const msg = String((err && err.message) || err);
      const timedOut = /abort|timeout/i.test(msg);
      return json(
        { ok: false, error: timedOut ? "timeout" : "fetch_failed", detail: timedOut ? "The fetch timed out (20 seconds)." : msg.slice(0, 160) },
        timedOut ? 504 : 502,
      );
    }
  }
  try {
    const page = await fetchCapped(parsed.href, 20000, 3000000);
    if (page.status >= 400) return geoFetchFailure(page.status);
    const origin = `${parsed.protocol}//${parsed.host}`;
    const [robots, llms] = await Promise.all([
      fetchCapped(`${origin}/robots.txt`, 8000, 262144).catch(() => null),
      fetchCapped(`${origin}/llms.txt`, 8000, 262144).catch(() => null),
    ]);
    return json({
      ok: true,
      url: parsed.href,
      finalUrl: page.finalUrl,
      status: page.status,
      contentType: page.contentType,
      html: page.text,
      bytes: page.bytes,
      robots: robots ? { status: robots.status, text: robots.text } : null,
      llms: llms ? { status: llms.status, text: llms.text } : null,
    });
  } catch (err) {
    const msg = String((err && err.message) || err);
    const timedOut = /abort|timeout/i.test(msg);
    return json(
      { ok: false, error: timedOut ? "timeout" : "fetch_failed", detail: timedOut ? "The fetch timed out (20 seconds)." : msg.slice(0, 160) },
      timedOut ? 504 : 502,
    );
  }
}

// ------------------------------------------------- AI Search Visibility (/api/geo-search)
// One question, one live web search. The target brand and domain never enter
// the prompt: only the question text is sent. Authentication uses the site's
// own session (readSession); the daily counter is a separate, atomic table
// (geo_search_usage) that shares nothing with the paid or document quotas.
const GEO_SEARCH_DAILY_LIMIT = 10;

let geoSearchSchemaReady = null;
function ensureGeoSearchSchema(env) {
  if (!geoSearchSchemaReady) {
    geoSearchSchemaReady = env.DB
      .prepare(
        "CREATE TABLE IF NOT EXISTS geo_search_usage (user_sub TEXT NOT NULL, day TEXT NOT NULL, used INTEGER NOT NULL DEFAULT 0, updated_at TEXT, PRIMARY KEY (user_sub, day))",
      )
      .run()
      .then(() =>
        env.DB.prepare(
          "CREATE TABLE IF NOT EXISTS geo_search_requests (user_sub TEXT NOT NULL, request_id TEXT NOT NULL, outcome TEXT, created_at TEXT, PRIMARY KEY (user_sub, request_id))",
        )
          .run()
          .then(() => true),
      )
      .then(() => true)
      .catch(() => {
        geoSearchSchemaReady = null;
        return false;
      });
  }
  return geoSearchSchemaReady;
}

// Atomic reserve: the INSERT ... ON CONFLICT ... WHERE used < limit RETURNING
// bumps the day's counter only while it is still under the limit, so two
// concurrent requests can never pass the limit together. Returns the new
// count, or null when the visitor's day is used up. Runs only after the key
// and session checks, so nothing is charged anonymously or without config.
async function consumeGeoSearchQuota(env, sub) {
  const day = new Date().toISOString().slice(0, 10);
  const now = new Date().toISOString();
  const row = await env.DB.prepare(
    "INSERT INTO geo_search_usage (user_sub, day, used, updated_at) VALUES (?, ?, 1, ?) " +
      "ON CONFLICT(user_sub, day) DO UPDATE SET used = geo_search_usage.used + 1, updated_at = ? " +
      "WHERE geo_search_usage.used < ? RETURNING used",
  )
    .bind(sub, day, now, now, GEO_SEARCH_DAILY_LIMIT)
    .first();
  return row ? Number(row.used) : null;
}

// A failed, interrupted or non-sampled attempt must never eat the visitor's
// daily budget: the atomic reserve is given straight back before the failure
// answer leaves the server. Only counted successes keep their slot.
async function releaseGeoSearchQuota(env, sub) {
  const day = new Date().toISOString().slice(0, 10);
  const now = new Date().toISOString();
  await env.DB.prepare(
    "UPDATE geo_search_usage SET used = used - 1, updated_at = ? WHERE user_sub = ? AND day = ? AND used > 0",
  )
    .bind(now, sub, day)
    .run()
    .catch(() => {});
}

// The (user, request id) pair is stored before anything is charged — never the
// question or the answer. A pair that is already there means the same
// operation was submitted twice.
async function reserveGeoSearchRequest(env, sub, requestId) {
  const now = new Date().toISOString();
  // A retry of the same operation (the client reuses its request id) may run
  // again only when the stored attempt ended in a failure outcome whose quota
  // was already released; a stored 'reserved' or 'sampled' pair still means a
  // duplicate submission and is refused.
  const row = await env.DB.prepare(
    "INSERT INTO geo_search_requests (user_sub, request_id, outcome, created_at) VALUES (?, ?, 'reserved', ?) " +
      "ON CONFLICT(user_sub, request_id) DO UPDATE SET outcome = 'reserved', created_at = ? " +
      "WHERE geo_search_requests.outcome IN ('sampling_failed', 'no_web_search', 'no_answer', 'answer_truncated', 'sampling_unreachable', 'quota_exceeded') " +
      "RETURNING request_id",
  )
    .bind(sub, requestId, now, now)
    .first()
    .catch(() => null);
  return Boolean(row);
}

async function markGeoSearchRequest(env, sub, requestId, outcome) {
  await env.DB.prepare("UPDATE geo_search_requests SET outcome = ? WHERE user_sub = ? AND request_id = ?")
    .bind(String(outcome).slice(0, 40), sub, requestId)
    .run()
    .catch(() => {});
}

// A citation is a real url_citation annotation that carries evidence: the URL
// appears in the answer text, or the annotation has an explicit citation
// position (start_index/end_index). Candidate web pages the model merely
// consulted are never counted as citations.
function collectCitations(message, answer) {
  const out = [];
  const seen = new Set();
  const answerText = String(answer ?? "");
  for (const ann of Array.isArray(message?.annotations) ? message.annotations : []) {
    const c = ann?.url_citation;
    if (!c || typeof c !== "object") continue;
    const url = String(c?.url ?? "").trim();
    if (!/^https?:\/\//i.test(url) || seen.has(url)) continue;
    let host = "";
    try {
      host = new URL(url).hostname.toLowerCase();
    } catch {
      continue;
    }
    if (!host) continue;
    const hasPosition = Number.isFinite(c.start_index) || Number.isFinite(c.end_index);
    const quotedInAnswer = url.length > 0 && answerText.includes(url);
    if (!hasPosition && !quotedInAnswer) continue;
    seen.add(url);
    out.push({ url, title: String(c?.title ?? "").slice(0, 200) || host, host });
  }
  return out.slice(0, 30);
}

async function geoSearch(request, env) {
  if (request.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  // Same-origin only: the tool's own page calls this route with fetch, so the
  // Origin header (or Referer on the same-origin referrer policy) must name
  // this deployment's own host. A cross-site form post or fetch is refused
  // before anything is read, reserved or charged.
  const requestUrl = new URL(request.url);
  const originHeader = String(request.headers.get("origin") ?? "");
  const refererHeader = String(request.headers.get("referer") ?? "");
  let sameOrigin = false;
  try {
    if (originHeader) sameOrigin = new URL(originHeader).host === requestUrl.host;
    else if (refererHeader) sameOrigin = new URL(refererHeader).host === requestUrl.host;
  } catch {
    sameOrigin = false;
  }
  if (!sameOrigin) return json({ ok: false, error: "cross_origin_forbidden" }, 403);
  let payload = {};
  try {
    payload = await request.json();
  } catch {
    return json({ ok: false, error: "invalid_json" }, 400);
  }
  // Only the question travels to the engine — never the brand, the domain or
  // anything the visitor pasted.
  const question = String(payload?.question ?? "").trim();
  if (!question) return json({ ok: false, error: "missing_question" }, 400);
  if (question.length < 8) return json({ ok: false, error: "question_too_short" }, 400);
  if (question.length > 500) return json({ ok: false, error: "question_too_long" }, 400);
  // One operation, one UUID: every new run (a re-test included) arrives with a
  // fresh id the client generates. The server refuses anything else, so a
  // retried fetch with the same id can never spend a second sample.
  const requestId = String(payload?.requestId ?? "").trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestId)) {
    return json({ ok: false, error: "missing_request_id" }, 400);
  }
  const session = await readSession(request, env);
  if (!session || !hasDb(env)) return json({ ok: false, error: "auth_required" }, 401);
  // The sampling key only ever powers live sampling: document generation keeps
  // its own LLM_API_KEY and never falls back to this one, so a sampling run can
  // never trigger the paid proposal path or any other spend.
  const key = String(env.OPENROUTER_API_KEY ?? "").trim();
  if (!key) {
    return json({ ok: false, error: "openrouter_not_connected" }, 503);
  }
  await ensureGeoSearchSchema(env);
  // Deduplicate on (user, request id) BEFORE reserving quota or calling the
  // engine: the same operation submitted twice answers duplicate_request and
  // spends nothing.
  const fresh = await reserveGeoSearchRequest(env, session.sub, requestId);
  if (!fresh) return json({ ok: false, error: "duplicate_request" }, 409);
  const used = await consumeGeoSearchQuota(env, session.sub).catch(() => null);
  if (used === null) {
    await markGeoSearchRequest(env, session.sub, requestId, "quota_exceeded");
    return json({ ok: false, error: "quota_exceeded", limit: `${GEO_SEARCH_DAILY_LIMIT}/day` }, 429);
  }
  const base = String(env.LLM_BASE_URL ?? "https://openrouter.ai/api/v1").replace(/\/+$/, "");
  const model = String(env.GEO_SEARCH_MODEL ?? "openai/gpt-4.1-mini");
  try {
    const upstream = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(40000),
      body: JSON.stringify({
        model,
        max_tokens: 1200,
        messages: [
          {
            role: "system",
            content:
              "You are a search-visibility sampler. You MUST run a live web search before answering and cite the sources you used as url citations. Answer in plain English, under 400 words. Never answer from memory alone: if the live search did not run, say so instead of answering.",
          },
          { role: "user", content: question },
        ],
        tools: [
          {
            type: "openrouter:web_search",
            parameters: { engine: "exa", max_results: 3, max_total_results: 3 },
          },
        ],
      }),
    });
    if (!upstream.ok) {
      await releaseGeoSearchQuota(env, session.sub);
      await markGeoSearchRequest(env, session.sub, requestId, "sampling_failed");
      return json({ ok: false, error: "sampling_failed", status: upstream.status }, 502);
    }
    const data = await upstream.json().catch(() => null);
    const message = data?.choices?.[0]?.message;
    const answer = String(message?.content ?? "").trim();
    // finish_reason=length means the model hit its token cap mid-answer: the
    // sample is incomplete evidence, so the quota goes back, the attempt is
    // marked truncated and nothing is stored or counted.
    if (String(data?.choices?.[0]?.finish_reason ?? "") === "length") {
      await releaseGeoSearchQuota(env, session.sub);
      await markGeoSearchRequest(env, session.sub, requestId, "answer_truncated");
      return json(
        { ok: false, error: "answer_truncated", detail: "The engine's answer was cut off before it finished, so it is not usable evidence." },
        502,
      );
    }
    // A sample only counts when the engine really searched: the usage block
    // must carry a positive whole number of web-search requests. Anything else
    // — a cached answer, a tool-less fallback, a zero — releases the quota and
    // never enters the visitor's denominator.
    const rawSearches = data?.usage?.server_tool_use_details?.web_search_requests;
    const webSearches = Number.isInteger(rawSearches) && rawSearches > 0 ? rawSearches : 0;
    if (!webSearches) {
      await releaseGeoSearchQuota(env, session.sub);
      await markGeoSearchRequest(env, session.sub, requestId, "no_web_search");
      return json(
        { ok: false, error: "no_web_search", detail: "The engine did not run a live web search, so nothing was measured." },
        502,
      );
    }
    if (!answer) {
      await releaseGeoSearchQuota(env, session.sub);
      await markGeoSearchRequest(env, session.sub, requestId, "no_answer");
      return json({ ok: false, error: "no_answer" }, 502);
    }
    await markGeoSearchRequest(env, session.sub, requestId, "sampled");
    return json({
      ok: true,
      answer,
      citations: collectCitations(message, answer),
      model: String(data?.model ?? model),
      webSearches,
      sampledAt: new Date().toISOString(),
    });
  } catch {
    await releaseGeoSearchQuota(env, session.sub);
    await markGeoSearchRequest(env, session.sub, requestId, "sampling_unreachable");
    return json({ ok: false, error: "sampling_unreachable" }, 502);
  }
}

export async function handleApi(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/api";
  if (path === "/api/site/contact" || path === "/api/contact" || path === "/api/_site/contact") return handleContact(request, env, ctx);
  if (path === "/api/_site/events") return handleEvents(request, env);
  if (path === "/api/_site/results-week") return handleResultsWeek(request, env);
  if (path === "/api/geo-fetch") // env reaches geoFetch so a same-origin audit can read the deployed pages
  // from ASSETS instead of fetching this Worker back into itself (HTTP 522).
  return geoFetch(request, env);
  if (path === "/api/geo-search") return geoSearch(request, env);
  // Hard-off in both environments: no deps are passed, ever. A visitor's
  // draft never leaves the browser while this route answers enabled:false.
  if (path === "/api/builder-ai") return handleBuilderAI(request);
  if (path === "/api/pay/plan") return json(await planPayload(request, env));
  if (path === "/api/pay/status") return json(payStatus(env));
  if (path === "/api/plans") return json(await planPayload(request, env));
  if (path === "/api/pay/checkout") return startCheckout(request, env, await readSession(request, env), tierFor(url.searchParams.get("plan")), html);
  if (path === "/api/pay/refresh") return refreshPayment(request,env,await readSession(request,env));
  if (path === "/api/pay/portal") return portal(env, await readSession(request, env), html);
  if (path === "/api/pay/webhook") return webhook(request, env);
  if (path === "/api/auth/config") {
    // Booleans only: a page asks whether sign-in and live sampling are wired
    // on this deployment. No capability detail, no error text, no keys.
    return json({
      ok: true,
      sign_in_ready: googleConfigured(env),
      sampling_ready: Boolean(String(env.OPENROUTER_API_KEY ?? "").trim()),
    });
  }
  if (path === "/api/auth/me") {
    const session = await readSession(request, env);
    const payload = await planPayload(request, env);
    return json({ ok: true, signedIn: Boolean(session), user: payload.user, plan: payload.plan, paid: payload.paid, subscription: payload.subscription, limits: payload.limits, used: payload.used });
  }
  if (path === "/api/auth/google/start") return authStart(request, env);
  if (path === "/api/auth/google/callback") return authCallback(request, env);
  if (path === "/api/auth/logout") return authLogout(request, env);
  if (path === "/api/expand" || path === "/api/proposal") return expand(request, env);
  if (path === "/api/expand/usage") return expandUsage(request, env);
  if (path === "/api/expand/history") return documentHistory(request, env);
  if (path.startsWith("/api/expand/")) return expandDocument(request, env, path.slice("/api/expand/".length));
  if (path === "/api/proposal/limits") {
    const payload = await planPayload(request, env);
    return json({ ok: true, limits: payload.limits, used: payload.used, paid: payload.paid, plan: payload.plan });
  }
  if (path.startsWith("/api/proposals")) return proposalsRoute(request, env, path.slice("/api/proposals".length).replace(/^\//, ""));
  if (path.startsWith("/api/saved-plans")) return savedPlansRoute(request, env, path.slice("/api/saved-plans".length).replace(/^\//, ""));
  if (path.startsWith("/api/plans/")) {
    const id = path.slice("/api/plans/".length);
    const plan = tierFor(id);
    if (!plan) return json({ ok: false, error: "not_found" }, 404);
    return json({ ok: true, plan: availablePlans(env)[plan.id] });
  }
  return json({ ok: false, error: "not_found" }, 404);
}
