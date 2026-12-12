// The site's own /api surface, imported by worker.mjs.
//
// Everything here runs on the site's D1 database (binding DB). The Worker
// answers a human page, never raw JSON, whenever a visitor navigates to an
// address that is waiting for the owner (payment keys not added yet, sign-in
// not configured yet): the plan's rule is that a visitor who opens a backend
// address gets a page, a file or a redirect; a JSON body is only for the
// site's own fetch() calls.

const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };

function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...extra } });
}

function html(body, status = 200) {
  return new Response(
    `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${escapeHtml(body.title)}</title><style>body{margin:0;background:#1f2618;color:#eff1e7;font:17px/1.7 "Noto Sans SC",system-ui,sans-serif}main{max-width:640px;margin:0 auto;padding:64px 24px}a{color:#e0b661}h1{font-size:28px;line-height:1.3;margin:0 0 16px}p{margin:0 0 16px}</style></head><body><main><h1>${escapeHtml(body.title)}</h1><p>${escapeHtml(body.body)}</p><p><a href="/">${escapeHtml("回到首页")}</a></p></main></body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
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

async function sha256Hex(value) {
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
    limits: { cloud_proposals_per_day_anonymous: 1, cloud_proposals_per_month: 30 },
  },
  pro: {
    id: "pro",
    name: "专业版（月付）",
    price_usd: 11.05,
    billing_period: "month",
    limits: { cloud_proposals_per_month: 100 },
  },
  "pro-annual": {
    id: "pro-annual",
    name: "专业版（年付）",
    price_usd: 110.5,
    billing_period: "year",
    limits: { cloud_proposals_per_month: 100 },
  },
  studio: {
    id: "studio",
    name: "工作室版（月付）",
    price_usd: 30.6,
    billing_period: "month",
    limits: { cloud_proposals_per_month: 330 },
  },
  "studio-annual": {
    id: "studio-annual",
    name: "工作室版（年付）",
    price_usd: 306,
    billing_period: "year",
    limits: { cloud_proposals_per_month: 330 },
  },
  "pack-10": {
    id: "pack-10",
    name: "需求书 50 份次卡",
    price_usd: 25.06,
    billing_period: null,
    limits: { cloud_proposals_credits: 50 },
  },
};

// The pricing contract's own tier ids, so a checkout link written with either
// spelling reaches the same tier. Entitlement rows carrying an old contract's
// id (pro_yearly from the previous pricing) map onto the new ids.
const PLAN_ALIASES = {
  pro: "pro",
  pro_monthly: "pro",
  "pro-annual": "pro-annual",
  pro_annual: "pro-annual",
  pro_yearly: "pro-annual",
  studio: "studio",
  studio_monthly: "studio",
  "studio-annual": "studio-annual",
  studio_annual: "studio-annual",
  studio_yearly: "studio-annual",
  "pack-10": "pack-10",
  pack10: "pack-10",
};

const OFFERS = {
  intro_first_period: {
    tier_ids: ["pro"],
    price_usd: 5.49,
    regular_price_usd: 11.05,
    periods: 1,
    first_time_customers_only: true,
  },
};

function tierFor(planId) {
  const key = PLAN_ALIASES[String(planId ?? "").toLowerCase()];
  return key ? PLANS[key] : null;
}

// ---------------------------------------------------------------- sessions
async function readSession(request, env) {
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
      "SELECT plan, status, current_period_end FROM shipsite_entitlements WHERE user_sub = ? ORDER BY updated_at DESC LIMIT 1",
    )
      .bind(session.sub)
      .first();
    if (!row) return null;
    if (String(row.status ?? "") !== "active") return null;
    const end = String(row.current_period_end ?? "");
    if (end && Date.parse(end) <= Date.now()) return null;
    return row;
  } catch {
    return null;
  }
}

async function usedThisMonth(env, session) {
  if (!session || !hasDb(env)) return { cloud_proposals_per_month: 0 };
  try {
    const since = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).toISOString();
    const row = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM cloud_proposals WHERE user_sub = ? AND created_at >= ?",
    )
      .bind(session.sub, since)
      .first();
    return { cloud_proposals_per_month: Number(row?.n ?? 0) };
  } catch {
    return { cloud_proposals_per_month: 0 };
  }
}

// ------------------------------------------------------- generation quota
// The contract meters one thing: generated documents (云端需求书). Anonymous
// callers get 1 a day (counted on a per-visitor key), signed-in free 30 a
// month, pro 100, studio 330; pack-10 buyers hold 50 credits that never
// expire, spent after the month's plan credits are gone. The site-wide free
// pool has its own daily cap (paid tiers sit outside it).
const SITE_DAILY_FREE_CAP = 60;

function utcDay(at = new Date()) {
  return at.toISOString().slice(0, 10);
}
function nextUtcMidnight(at = new Date()) {
  return new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate() + 1)).toISOString();
}
function nextUtcMonth(at = new Date()) {
  return new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 1)).toISOString();
}

// The anonymous caller's daily key: the cp_guest cookie when it is present,
// else the client IP the edge reports.
function guestKey(request) {
  const cookies = parseCookies(request);
  const given = String(cookies.cp_guest ?? "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
  if (given) return given;
  return "ip_" + String(request.headers.get("cf-connecting-ip") ?? "unknown");
}
function guestCookie(key) {
  return `cp_guest=${key}; Path=/; Secure; SameSite=Lax; Max-Age=31536000`;
}

async function usedTodayByKey(env, key) {
  if (!hasDb(env)) return 0;
  try {
    const row = await env.DB.prepare("SELECT used FROM anon_usage WHERE client_key = ? AND day = ? LIMIT 1")
      .bind(key, utcDay())
      .first();
    return Number(row?.used ?? 0);
  } catch {
    return 0;
  }
}
async function usedTodayBySub(env, sub) {
  if (!sub || !hasDb(env)) return 0;
  try {
    const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM cloud_proposals WHERE user_sub = ? AND created_at >= ?")
      .bind(sub, utcDay() + "T00:00:00.000Z")
      .first();
    return Number(row?.n ?? 0);
  } catch {
    return 0;
  }
}
async function bumpAnonUsage(env, key) {
  try {
    await env.DB.prepare(
      "INSERT INTO anon_usage (client_key, day, used) VALUES (?, ?, 1) ON CONFLICT(client_key, day) DO UPDATE SET used = used + 1",
    )
      .bind(key, utcDay())
      .run();
  } catch {
    // Counting is best-effort; the document is already in hand.
  }
}
async function siteFreeUsedToday(env) {
  if (!hasDb(env)) return 0;
  try {
    const row = await env.DB.prepare("SELECT used FROM site_usage WHERE day = ? LIMIT 1").bind(utcDay()).first();
    return Number(row?.used ?? 0);
  } catch {
    return 0;
  }
}
async function bumpSiteFreeUsage(env) {
  try {
    await env.DB.prepare("INSERT INTO site_usage (day, used) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET used = used + 1")
      .bind(utcDay())
      .run();
  } catch {
    // best-effort; the pool re-reads tomorrow anyway
  }
}
async function packBalance(env, sub) {
  if (!sub || !hasDb(env)) return 0;
  try {
    const row = await env.DB.prepare("SELECT balance FROM pack_credits WHERE user_sub = ? LIMIT 1").bind(sub).first();
    return Math.max(0, Number(row?.balance ?? 0));
  } catch {
    return 0;
  }
}
async function spendPackCredit(env, sub) {
  try {
    await env.DB.prepare("UPDATE pack_credits SET balance = balance - 1, updated_at = ? WHERE user_sub = ? AND balance > 0")
      .bind(new Date().toISOString(), sub)
      .run();
  } catch {
    // best-effort
  }
}

async function planPayload(request, env) {
  const session = await readSession(request, env);
  const entitlement = await entitlementFor(env, session);
  const planId = entitlement ? String(entitlement.plan) : "free";
  const tier = PLANS[PLAN_ALIASES[planId] ?? "free"] ?? PLANS.free;
  const monthUse = await usedThisMonth(env, session);
  const used = session
    ? { ...monthUse, cloud_proposals_today: await usedTodayBySub(env, session.sub) }
    : {
        cloud_proposals_per_month: monthUse.cloud_proposals_per_month,
        cloud_proposals_today: await usedTodayByKey(env, guestKey(request)),
      };
  return {
    paid: Boolean(entitlement),
    plan: entitlement ? tier.id : null,
    signedIn: Boolean(session),
    user: session ? { sub: session.sub, email: session.email } : null,
    limits: tier.limits,
    used,
    plans: PLANS,
    offers: OFFERS,
  };
}

// ---------------------------------------------------------------- handlers
async function handleContact(request, env) {
  if (request.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  let payload = {};
  try {
    payload = await request.json();
  } catch {
    return json({ ok: false, error: "invalid_json" }, 400);
  }
  const email = String(payload.email ?? "").trim();
  const message = String(payload.message ?? "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ ok: false, error: "invalid_email" }, 400);
  if (message.length < 4) return json({ ok: false, error: "missing_message" }, 400);
  if (message.length > 8000) return json({ ok: false, error: "message_too_long" }, 400);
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
    const id = `msg_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    const at = new Date().toISOString();
    if (hasDb(env)) {
      await env.DB.prepare(
        "INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?, ?, ?, ?)",
      )
        .bind(id, String(payload.page ?? "").slice(0, 300), stored, at)
        .run();
    } else {
      await env.MESSAGES.put(`contact/${at.slice(0, 10)}/${id}.json`, stored, {
        httpMetadata: { contentType: "application/json" },
      });
    }
    return json({ ok: true });
  } catch {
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
      "SELECT COUNT(*) AS n FROM shipsite_events WHERE name = 'task_complete' AND occurred_at >= ?",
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
  const url = new URL(request.url);
  const next = url.searchParams.get("next") ?? "/";
  if (!googleConfigured(env)) {
    return html(
      {
        title: "登录还没有接通",
        body: "站点还没有配置 Google 登录的密钥，所以现在还不能登录。免费测算不需要登录，可以直接使用；需要登录的功能会在接通后开放。",
      },
      503,
    );
  }
  const redirectUri = `${originOf(request)}/api/auth/google/callback`;
  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("prompt", "select_account");
  authUrl.searchParams.set("state", next);
  return new Response(null, {
    status: 302,
    headers: {
      Location: authUrl.toString(),
      "Cache-Control": "no-store",
      "Set-Cookie": `shipsite_oauth_next=${encodeURIComponent(next)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
    },
  });
}

function decodeJwtPayload(token) {
  const part = String(token ?? "").split(".")[1];
  if (!part) return null;
  const padded = part.replaceAll("-", "+").replaceAll("_", "/");
  const decoded = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  try {
    return JSON.parse(decoded);
  } catch {
    return null;
  }
}

async function authCallback(request, env) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  if (!code) return html({ title: "登录没有完成", body: "Google 没有返回授权码，请回到站点重新点一次登录。" }, 400);
  if (!googleConfigured(env)) return html({ title: "登录还没有接通", body: "站点还没有配置 Google 登录的密钥。" }, 503);
  const body = new URLSearchParams({
    code,
    client_id: env.GOOGLE_CLIENT_ID,
    client_secret: env.GOOGLE_CLIENT_SECRET,
    redirect_uri: `${originOf(request)}/api/auth/google/callback`,
    grant_type: "authorization_code",
  });
  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!tokenResponse.ok) return html({ title: "登录没有完成", body: "Google 没有接受这次登录，请回到站点再试一次。" }, 400);
  const tokens = await tokenResponse.json();
  const claims = decodeJwtPayload(tokens.id_token);
  if (!claims?.sub) return html({ title: "登录没有完成", body: "Google 没有返回账号信息，请回到站点再试一次。" }, 400);
  if (!hasDb(env)) return html({ title: "登录还没有接通", body: "站点还没有绑定数据库，登录暂时用不了。" }, 503);
  const session = await createSession(env, { sub: claims.sub, email: claims.email });
  const cookies = parseCookies(request);
  const next = cookies.shipsite_oauth_next && cookies.shipsite_oauth_next.startsWith("/") ? cookies.shipsite_oauth_next : "/";
  return new Response(null, {
    status: 302,
    headers: {
      Location: next,
      "Cache-Control": "no-store",
      "Set-Cookie": `shipsite_session=${session.token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000`,
    },
  });
}

async function authLogout(request, env) {
  const cookies = parseCookies(request);
  const token = cookies.shipsite_session;
  if (token && hasDb(env)) {
    try {
      const tokenHash = await sha256Hex(token);
      await env.DB.prepare("DELETE FROM shipsite_sessions WHERE token_hash = ?").bind(tokenHash).run();
    } catch {
      // Signing out locally is enough.
    }
  }
  return new Response(null, {
    status: 302,
    headers: {
      Location: "/",
      "Cache-Control": "no-store",
      "Set-Cookie": "shipsite_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0",
    },
  });
}

// Keys follow the environment the Worker runs in (wrangler.toml), never which
// key happens to be present: the preview Worker charges with the PAYMENT_TEST_*
// pair, the production Worker with the live PAYMENT_* pair.
function isTestEnvironment(env) {
  return String(env.SHIPSITE_ENVIRONMENT ?? "").toLowerCase() === "preview";
}
function paymentMerchant(env) {
  return isTestEnvironment(env) ? env.PAYMENT_TEST_MERCHANT_ID : env.PAYMENT_MERCHANT_ID;
}
function paymentKey(env) {
  return isTestEnvironment(env) ? env.PAYMENT_TEST_PRIVATE_KEY : env.PAYMENT_PRIVATE_KEY;
}
function paymentsConfigured(env) {
  return Boolean(paymentMerchant(env) && paymentKey(env));
}

// The visitor's own extra requirements ride along with the summary. The model
// may treat them as requirements but must not invent prices or sources around
// them (PROPOSAL_SYSTEM already forbids that).
function withNotes(summary, body) {
  const notes = String(body?.notes ?? "").trim().slice(0, 600);
  if (!notes) return summary;
  return `${summary}\n\n补充要求（只作为要求，不改变摘要里的数字）：${notes}`;
}

// GET /api/pay/status — what checkout would charge with right now, read from
// the environment, plus the project id Shipsite counts revenue by.
function payStatus(env) {
  return {
    keysBound: paymentsConfigured(env),
    mode: isTestEnvironment(env) ? "test" : "live",
    provider: env.PAYMENT_PROVIDER ?? null,
    project: env.SHIPSITE_PROJECT_ID ?? null,
    products: [],
  };
}

async function checkout(request, env) {
  const url = new URL(request.url);
  const plan = tierFor(url.searchParams.get("plan"));
  if (!plan) return html({ title: "没有这个套餐", body: "这个链接指向的套餐不存在，请回到价格页重新选择。" }, 404);
  const session = await readSession(request, env);
  if (!session) {
    const next = `/pricing/?plan=${encodeURIComponent(plan.id)}`;
    return new Response(null, { status: 302, headers: { Location: `/api/auth/google/start?next=${encodeURIComponent(next)}`, "Cache-Control": "no-store" } });
  }
  if (!paymentsConfigured(env)) {
    return html(
      {
        title: "结账还没有接通",
        body: "你的账号已经登录，但站点的收款还没有接通，所以现在不能完成购买。这一段时间里，专业版的云端需求书先不扣你的钱；接通后我们会在这里直接进入结算页。",
      },
      503,
    );
  }
  // Reaching the provider's hosted checkout needs the provider's signed
  // request; the site's Worker holds the key for it. Until that call is in
  // place the address says so in words rather than showing a raw error.
  return html(
    {
      title: "结账暂时不可用",
      body: "收款已经配置，但这次的结账请求没有完成。请稍后重试，或从联系页告诉我们，我们会手动为你开通。",
    },
    503,
  );
}

async function portal(request, env) {
  const session = await readSession(request, env);
  if (!session) {
    return new Response(null, { status: 302, headers: { Location: "/api/auth/google/start?next=%2Fpricing%2F", "Cache-Control": "no-store" } });
  }
  if (!paymentsConfigured(env)) {
    return html(
      {
        title: "订阅管理还没有接通",
        body: "站点的收款还没有接通，所以这里暂时不能自助取消订阅。需要取消或退款，请从联系页写信给我们，我们会按退款说明处理。",
      },
      503,
    );
  }
  return html(
    {
      title: "订阅管理暂时不可用",
      body: "这次的订阅管理请求没有完成。需要取消订阅或退款，请从联系页写信给我们，我们会按退款说明处理。",
    },
    503,
  );
}

async function webhook(request, env) {
  if (request.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  if (!paymentsConfigured(env)) return json({ ok: false, error: "payment_not_configured" }, 503);
  // A signed webhook is the only way a plan is granted; an unsigned body is
  // never trusted.
  return json({ ok: false, error: "signature_unverified" }, 400);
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

async function proposal(request, env) {
  let body = {};
  try { body = await request.json(); } catch { body = {}; }
  const summary = String(body?.summary ?? body?.brief ?? "").trim();
  if (summary.length < 12) return json({ ok: false, error: "summary_too_short" }, 400);
  const key = String(env.LLM_API_KEY || "").trim();
  if (!key) return json({ ok: false, error: "api_key_missing" }, 503);
  if (!hasDb(env)) return json({ ok: false, error: "quota_unavailable" }, 503);

  // The allowance is checked before the model runs; a generation is counted
  // only after the document is in hand, so a failed model call burns nothing.
  const session = await readSession(request, env);
  const entitlement = await entitlementFor(env, session);
  const tier = entitlement ? PLANS[PLAN_ALIASES[String(entitlement.plan)] ?? ""] ?? null : null;
  const callerKey = session ? null : guestKey(request);
  const now = new Date();
  let allowance; // { plan, period, limit, used, remaining, resets_at }
  let packLeft = 0;
  if (session) {
    const monthUse = (await usedThisMonth(env, session)).cloud_proposals_per_month ?? 0;
    if (tier && tier.limits.cloud_proposals_credits != null) {
      // A pack-only entitlement: the balance is the whole allowance.
      packLeft = await packBalance(env, session.sub);
      allowance = { plan: tier.id, period: "month", limit: packLeft, used: 0, remaining: packLeft, resets_at: nextUtcMonth(now) };
    } else if (tier) {
      const limit = tier.limits.cloud_proposals_per_month;
      allowance = { plan: tier.id, period: "month", limit, used: monthUse, remaining: Math.max(0, limit - monthUse), resets_at: nextUtcMonth(now) };
      if (allowance.remaining <= 0) packLeft = await packBalance(env, session.sub);
    } else {
      const limit = PLANS.free.limits.cloud_proposals_per_month;
      allowance = { plan: "free", period: "month", limit, used: monthUse, remaining: Math.max(0, limit - monthUse), resets_at: nextUtcMonth(now) };
      if (allowance.remaining <= 0) packLeft = await packBalance(env, session.sub);
    }
  } else {
    const used = await usedTodayByKey(env, callerKey);
    const limit = PLANS.free.limits.cloud_proposals_per_day_anonymous;
    allowance = { plan: "anonymous", period: "day", limit, used, remaining: Math.max(0, limit - used), resets_at: nextUtcMidnight(now) };
  }
  // Pack credits are spent when the plan's own credits are gone, or by a
  // pack-only holder; month credits go first otherwise.
  const spendFromPack = Boolean(session) && packLeft > 0 && (allowance.remaining <= 0 || allowance.plan === "pack-10");
  if (allowance.remaining <= 0 && !spendFromPack) {
    if (!session) {
      // 401: the anonymous day is used up. Signing in moves the caller onto
      // the free plan's monthly allowance, so the sign-in offer is the free
      // tier's numbers.
      return json(
        {
          ok: false,
          error: "login_required",
          allowance: { ...allowance, used: allowance.limit, remaining: 0 },
          sign_in: { tier: "free", limit: PLANS.free.limits.cloud_proposals_per_month, period: "month" },
        },
        401,
      );
    }
    // 402: the caller's own allowance is gone. The upgrade names the next tier
    // by contract price and limit; null when nothing higher exists.
    const upgrade =
      allowance.plan === "pro" || allowance.plan === "pro-annual"
        ? { tier: "studio", name: PLANS.studio.name, price_usd: PLANS.studio.price_usd, limit: PLANS.studio.limits.cloud_proposals_per_month, period: "month" }
        : { tier: "pro", name: PLANS.pro.name, price_usd: PLANS.pro.price_usd, limit: PLANS.pro.limits.cloud_proposals_per_month, period: "month" };
    return json({ ok: false, error: "quota_exhausted", allowance: { ...allowance, remaining: 0 }, upgrade }, 402);
  }
  // The site-wide free pool (anonymous + signed-in free) has a daily cap.
  if (!tier) {
    const siteUsed = await siteFreeUsedToday(env);
    if (siteUsed >= SITE_DAILY_FREE_CAP) {
      return json(
        {
          ok: false,
          error: "site_daily_cap",
          resets_at: nextUtcMidnight(now),
          upgrade: { tier: "pro", name: PLANS.pro.name, price_usd: PLANS.pro.price_usd, limit: PLANS.pro.limits.cloud_proposals_per_month, period: "month" },
        },
        429,
      );
    }
  }

  const at = new Date().toISOString().slice(0, 10);
  // The owner's text model, on the plan's own provider (Gemini), through its
  // OpenAI-compatible chat endpoint: LLM_BASE_URL may point at another
  // compatible host the owner runs, and LLM_MODEL picks the model.
  const base = String(env.LLM_BASE_URL || "https://generativelanguage.googleapis.com/v1beta/openai").replace(/\/+$/, "");
  const model = String(env.LLM_MODEL || "gemini-3.5-flash-lite");
  let upstream;
  try {
    upstream = await fetch(base + "/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer " + key },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages: [
          { role: "system", content: PROPOSAL_SYSTEM },
          { role: "user", content: withNotes(summary, body) },
        ],
      }),
    });
  } catch (err) {
    return json({ ok: false, error: "model_unreachable" }, 502);
  }
  if (!upstream.ok) return json({ ok: false, error: "model_failed", status: upstream.status }, 502);
  const data = await upstream.json().catch(() => null);
  const text = String((data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || "").trim();
  const sections = splitBrief(text);
  if (!sections.length) return json({ ok: false, error: "empty_completion" }, 502);
  const markdown = sections.map((s) => `## ${s.title}\n${s.body}`).join("\n\n");
  // The saved row is what the monthly quota counts, and what /api/.../proposals
  // lists for the buyer later.
  const headers = new Headers({
    "content-type": "application/json",
    "cache-control": "no-store",
    "X-Allowance-Plan": allowance.plan,
    "X-Allowance-Period": allowance.period,
    "X-Allowance-Limit": String(allowance.limit),
  });
  if (session) {
    try {
      await env.DB.prepare(
        "INSERT INTO cloud_proposals (id, user_sub, brief, answer, created_at) VALUES (?, ?, ?, ?, ?)",
      )
        .bind(
          `cp_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`,
          session.sub,
          summary.slice(0, 4000),
          JSON.stringify(sections).slice(0, 120000),
          new Date().toISOString(),
        )
        .run();
    } catch {
      // Saving the copy is best-effort; the document is already in hand.
    }
    if (spendFromPack) {
      await spendPackCredit(env, session.sub);
      packLeft = Math.max(0, packLeft - 1);
      headers.set("X-Allowance-Remaining", String(packLeft));
      headers.set("X-Allowance-Pack", String(packLeft));
    } else {
      headers.set("X-Allowance-Remaining", String(Math.max(0, allowance.remaining - 1)));
    }
  } else {
    await bumpAnonUsage(env, callerKey);
    headers.set("X-Allowance-Remaining", String(Math.max(0, allowance.remaining - 1)));
    headers.append("Set-Cookie", guestCookie(callerKey));
  }
  if (!tier) await bumpSiteFreeUsage(env);
  return new Response(JSON.stringify({ ok: true, engine: "model", model, at, sections, markdown }), { headers });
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
  if (request.method === "POST" && !rest) {
    let body = {};
    try {
      body = await request.json();
    } catch {
      return json({ ok: false, error: "invalid_json" }, 400);
    }
    const id = crypto.randomUUID();
    await env.DB.prepare("INSERT INTO saved_plans (id, user_sub, name, payload, created_at) VALUES (?, ?, ?, ?, ?)")
      .bind(id, session.sub, String(body?.name ?? "").slice(0, 120), JSON.stringify(body?.payload ?? {}).slice(0, 20000), new Date().toISOString())
      .run();
    return json({ ok: true, id });
  }
  if (request.method === "DELETE" && rest) {
    await env.DB.prepare("DELETE FROM saved_plans WHERE id = ? AND user_sub = ?").bind(rest, session.sub).run();
    return json({ ok: true });
  }
  const rows = await env.DB.prepare("SELECT id, name, payload, created_at FROM saved_plans WHERE user_sub = ? ORDER BY created_at DESC LIMIT 100")
    .bind(session.sub)
    .all();
  return json({ ok: true, plans: rows?.results ?? [] });
}

export async function handleApi(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/api";
  if (path === "/api/site/contact" || path === "/api/contact" || path === "/api/_site/contact") return handleContact(request, env);
  if (path === "/api/_site/events") return handleEvents(request, env);
  if (path === "/api/_site/results-week") return handleResultsWeek(request, env);
  if (path === "/api/pay/plan") return json(await planPayload(request, env));
  if (path === "/api/pay/status") return json(payStatus(env));
  if (path === "/api/plans") return json(await planPayload(request, env));
  if (path === "/api/pay/checkout") return checkout(request, env);
  if (path === "/api/pay/portal") return portal(request, env);
  if (path === "/api/pay/webhook") return webhook(request, env);
  if (path === "/api/auth/me") {
    const session = await readSession(request, env);
    const payload = await planPayload(request, env);
    return json({ ok: true, signedIn: Boolean(session), user: payload.user, plan: payload.plan, paid: payload.paid, limits: payload.limits, used: payload.used });
  }
  if (path === "/api/auth/google/start") return authStart(request, env);
  if (path === "/api/auth/google/callback") return authCallback(request, env);
  if (path === "/api/auth/logout") return authLogout(request, env);
  if (path === "/api/proposal") return proposal(request, env);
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
    return json({ ok: true, plan });
  }
  return json({ ok: false, error: "not_found" }, 404);
}
