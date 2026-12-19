// Builder AI (isolated, hard-off in production).
//
// This module implements the end-to-end builder AI capability behind an
// injectable-dependency boundary: `proposeSite` only ever reaches the network
// through the `fetchImpl` and `apiKey` that the CALLER passes in. It never
// reads process.env, never reads Cloudflare bindings, and never falls back to
// a default key. The production route in backend/api.mjs calls
// `handleBuilderAI(request)` WITHOUT deps, so every deployment answers
// GET { enabled: false } and POST 503 ai_disabled until the owner explicitly
// turns the capability on in code. Nothing in the request (header, path,
// query, body) can enable it.
//
// Privacy contract (mirrors the workbench's local-mode promises):
// - Only the instruction and the draft's visible marketing text travel out:
//   brand, tagline, description, services, service area, audience, FAQ,
//   colors. Never contact/booking fields, never the rendered HTML, never
//   identity, phone, email or any other private data.
// - Phone numbers, emails and URLs are redacted from the instruction and the
//   visible fields before anything is sent; the patch back is REJECTED (not
//   redacted) if it carries code/HTML, a URL or contact details.
// - The model is told never to invent prices, reviews, testimonials or
//   contact details, and the patch validator refuses anything that looks like
//   one.
// - Failures never return upstream raw text or credentials; the caller keeps
//   the previous draft untouched on any { ok: false } result.

// The site's approved text-generation provider is OpenRouter (the plan's
// backend contract), called with the owner's own key, exactly like the
// existing document-generation route. Both are overridable per call via deps
// ({ url, model }), so a future enablement can pass env.LLM_BASE_URL and let
// the owner point the same OpenAI-compatible request shape at another
// compatible service themselves. The route stays hard-off either way.
export const BUILDER_AI_URL = "https://openrouter.ai/api/v1/chat/completions";
export const BUILDER_AI_MODEL = "deepseek/deepseek-chat";

const TIMEOUT_MS = 30000;
const MAX_MESSAGE_CHARS = 500;
const MAX_TOKENS = 1600;
const MAX_SUMMARY_CHARS = 300;

// Whitelisted SiteSpec fields the model may touch, with per-field limits.
const STRING_LIMITS = {
  brand: 60,
  tagline: 90,
  description: 300,
  serviceArea: 80,
  audience: 80,
  seoTitle: 65,
  seoDescription: 155,
};
const LIST_LIMITS = { services: 8, faqs: 6 };
const COLOR_KEYS = ["background", "text", "accent"];
const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;

const EMAIL_RE = /[^\s@]+@[^\s@]+\.[^\s@]+/g;
// A phone-like run: starts and ends with a digit, at least 9 chars of digits
// and common separators in between. Over-matching (a date) is the safe
// direction: redaction only removes text from the outgoing prompt.
const PHONE_RE = /(?:\+?\d[\d\s().-]{7,}\d)/g;
const URL_RE = /\b(?:https?:\/\/|www\.)\S+/gi;
// Anything that reads like markup, code or a scheme handler is refused in
// patch values — the workbench renders values as visible text only.
const UNSAFE_VALUE_RE = /<\/?[a-z][^>]*>|<script|on\w+\s*=|javascript:|data:text\/html|\{\{|<%/i;

function redact(text) {
  return String(text ?? "")
    .replace(URL_RE, "[link removed]")
    .replace(EMAIL_RE, "[contact removed]")
    .replace(PHONE_RE, "[number removed]");
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

/**
 * The visible-text view of a draft: exactly what may travel to the model.
 * Excludes contact, booking, modules, heroArt, structured flags and HTML —
 * and redacts emails/phones/URLs from what remains.
 */
export function visibleSpecView(spec) {
  const src = spec && typeof spec === "object" ? spec : {};
  const text = (v, max) => redact(String(v ?? "").trim()).slice(0, max);
  const view = {
    brand: text(src.brand, STRING_LIMITS.brand),
    tagline: text(src.tagline, STRING_LIMITS.tagline),
    description: text(src.description, STRING_LIMITS.description),
    serviceArea: text(src.serviceArea, STRING_LIMITS.serviceArea),
    audience: text(src.audience, STRING_LIMITS.audience),
  };
  if (Array.isArray(src.services)) {
    view.services = src.services.slice(0, LIST_LIMITS.services).map((s) => ({
      name: text(s?.name, 60),
      body: text(s?.body, 200),
    }));
  }
  if (Array.isArray(src.faqs)) {
    view.faqs = src.faqs.slice(0, LIST_LIMITS.faqs).map((f) => ({
      q: text(f?.q, 120),
      a: text(f?.a, 300),
    }));
  }
  if (src.colors && typeof src.colors === "object") {
    const colors = {};
    for (const k of COLOR_KEYS) {
      const v = String(src.colors[k] ?? "").trim();
      if (HEX_COLOR_RE.test(v)) colors[k] = v.toLowerCase();
    }
    if (Object.keys(colors).length) view.colors = colors;
  }
  return view;
}

/** A single patch value must be clean visible text: no markup, no URL, no contact detail. */
function valueIsSafe(s) {
  return !UNSAFE_VALUE_RE.test(s) && !URL_RE.test(s) && !EMAIL_RE.test(s) && !PHONE_RE.test(s);
}

function cleanString(value, max) {
  if (typeof value !== "string") return null;
  const s = value.trim();
  if (!s || s.length > max || !valueIsSafe(s)) return null;
  return s;
}

/**
 * Whitelist validator: keeps only known SiteSpec fields, enforces types,
 * lengths and counts, refuses color values that are not #rrggbb, and rejects
 * the whole patch on any unknown key or unsafe value (fail closed: the caller
 * keeps the old draft).
 */
export function validatePatch(patch) {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) {
    return { ok: false, error: "invalid_patch", detail: "patch must be a JSON object" };
  }
  const out = {};
  for (const [key, value] of Object.entries(patch)) {
    if (key in STRING_LIMITS) {
      const s = cleanString(value, STRING_LIMITS[key]);
      if (s === null) return { ok: false, error: "invalid_patch", detail: `field rejected: ${key}` };
      out[key] = s;
    } else if (key === "services" || key === "faqs") {
      if (!Array.isArray(value) || value.length === 0 || value.length > LIST_LIMITS[key]) {
        return { ok: false, error: "invalid_patch", detail: `field rejected: ${key}` };
      }
      const items = [];
      for (const item of value) {
        if (!item || typeof item !== "object" || Array.isArray(item)) {
          return { ok: false, error: "invalid_patch", detail: `field rejected: ${key}` };
        }
        const keys = key === "services" ? ["name", "body"] : ["q", "a"];
        if (Object.keys(item).some((k) => !keys.includes(k))) {
          return { ok: false, error: "invalid_patch", detail: `field rejected: ${key}` };
        }
        const maxima = key === "services" ? { name: 60, body: 200 } : { q: 120, a: 300 };
        const clean = {};
        for (const k of keys) {
          const s = cleanString(item[k], maxima[k]);
          if (s === null) return { ok: false, error: "invalid_patch", detail: `field rejected: ${key}.${k}` };
          clean[k] = s;
        }
        items.push(clean);
      }
      out[key] = items;
    } else if (key === "colors") {
      if (!value || typeof value !== "object" || Array.isArray(value)) {
        return { ok: false, error: "invalid_patch", detail: "field rejected: colors" };
      }
      const colors = {};
      for (const [ck, cv] of Object.entries(value)) {
        if (!COLOR_KEYS.includes(ck)) return { ok: false, error: "invalid_patch", detail: "field rejected: colors" };
        if (typeof cv !== "string" || !HEX_COLOR_RE.test(cv.trim())) {
          return { ok: false, error: "invalid_patch", detail: "field rejected: colors" };
        }
        colors[ck] = cv.trim().toLowerCase();
      }
      if (!Object.keys(colors).length) return { ok: false, error: "invalid_patch", detail: "field rejected: colors" };
      out.colors = colors;
    } else {
      return { ok: false, error: "invalid_patch", detail: `unknown field: ${key}` };
    }
  }
  if (!Object.keys(out).length) return { ok: false, error: "invalid_patch", detail: "patch is empty" };
  return { ok: true, patch: out };
}

const SYSTEM_PROMPT = [
  "You are a website planning assistant for a small-business site builder.",
  "You answer ONLY with a single JSON object of the form",
  '{"patch": {…}, "summary": "one short English sentence describing the change"}.',
  'Allowed patch fields: ' +
    Object.keys(STRING_LIMITS).join(", ") +
    ', services (list of {name, body}, max ' + LIST_LIMITS.services + '), ' +
    'faqs (list of {q, a}, max ' + LIST_LIMITS.faqs + '), colors ({background|text|accent: "#rrggbb"}).',
  "In create mode return a patch for a complete first draft; in revise mode return ONLY the fields the instruction changes.",
  "Every value must be plain visible text in the draft's language: no code, no HTML, no URLs, no email addresses, no phone numbers.",
  "Never invent prices, discounts, reviews, testimonials, ratings, statistics or contact details.",
  "If the instruction asks for anything outside the allowed fields, return an empty patch and explain it in summary.",
].join("\n");

function buildMessages(mode, instruction, specView) {
  return [
    { role: "system", content: SYSTEM_PROMPT },
    {
      role: "user",
      content: JSON.stringify({
        mode,
        instruction,
        currentDraft: specView,
      }),
    },
  ];
}

/**
 * Ask the model for a SiteSpec patch.
 *
 * @param {{mode: "create"|"revise", message: string, spec?: object}} input
 * @param {{fetchImpl: Function, apiKey: string}} deps - injected only; no env reads.
 * @returns {Promise<{ok: true, patch: object, summary: string} | {ok: false, error: string, detail?: string}>}
 *   On any { ok: false } result the caller keeps the previous draft.
 */
export async function proposeSite(input, deps) {
  const mode = String(input?.mode ?? "");
  if (mode !== "create" && mode !== "revise") return { ok: false, error: "invalid_mode" };

  if (!deps || typeof deps.fetchImpl !== "function" || !String(deps.apiKey ?? "").trim()) {
    return { ok: false, error: "ai_disabled" };
  }

  const instruction = redact(String(input?.message ?? "").trim());
  if (!instruction) return { ok: false, error: "missing_message" };
  if (instruction.length > MAX_MESSAGE_CHARS) return { ok: false, error: "message_too_long" };

  const specView = visibleSpecView(input?.spec);

  let upstream;
  try {
    upstream = await deps.fetchImpl(String(deps.url || BUILDER_AI_URL), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${deps.apiKey}`,
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      body: JSON.stringify({
        model: String(deps.model || BUILDER_AI_MODEL),
        max_tokens: MAX_TOKENS,
        stream: false,
        thinking: { type: "disabled" },
        response_format: { type: "json_object" },
        messages: buildMessages(mode, instruction, specView),
      }),
    });
  } catch {
    return { ok: false, error: "ai_unreachable" };
  }

  if (!upstream || typeof upstream.ok !== "boolean") return { ok: false, error: "ai_unreachable" };
  if (!upstream.ok) return { ok: false, error: "upstream_error", status: upstream.status };

  let data;
  try {
    data = await upstream.json();
  } catch {
    return { ok: false, error: "upstream_invalid_response" };
  }
  const choice = Array.isArray(data?.choices) ? data.choices[0] : null;
  const finish = String(choice?.finish_reason ?? "");
  if (finish === "length") return { ok: false, error: "response_truncated" };
  if (finish && finish !== "stop") return { ok: false, error: "upstream_invalid_response" };
  const content = String(choice?.message?.content ?? "").trim();
  if (!content) return { ok: false, error: "empty_response" };

  let parsed;
  try {
    parsed = JSON.parse(content);
  } catch {
    return { ok: false, error: "invalid_json" };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, error: "invalid_json" };
  }

  const checked = validatePatch(parsed.patch);
  if (!checked.ok) return checked;

  const summary = redact(String(parsed.summary ?? "")).trim().slice(0, MAX_SUMMARY_CHARS);
  return { ok: true, patch: checked.patch, summary };
}

/**
 * Route handler for /api/builder-ai. Production calls it WITHOUT deps, so it
 * stays hard-off; only an in-process unit test passes {fetchImpl, apiKey}.
 * Nothing a visitor sends (header, path, query, body) can enable the route.
 */
export async function handleBuilderAI(request, deps) {
  const method = request.method;
  if (method === "GET") {
    return json({ ok: true, enabled: Boolean(deps && typeof deps.fetchImpl === "function" && String(deps.apiKey ?? "").trim()) });
  }
  if (method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);

  const wired = Boolean(deps && typeof deps.fetchImpl === "function" && String(deps.apiKey ?? "").trim());
  if (!wired) return json({ ok: false, error: "ai_disabled" }, 503);

  // Same-origin only, like every other tool route: the workbench page calls
  // this with fetch from its own deployment.
  const requestUrl = new URL(request.url);
  const originHeader = String(request.headers.get("origin") ?? "");
  let sameOrigin = false;
  try {
    if (originHeader) sameOrigin = new URL(originHeader).host === requestUrl.host;
    else if (request.headers.get("referer")) sameOrigin = new URL(request.headers.get("referer")).host === requestUrl.host;
  } catch {
    sameOrigin = false;
  }
  if (!sameOrigin) return json({ ok: false, error: "cross_origin_forbidden" }, 403);

  let payload;
  try {
    payload = await request.json();
  } catch {
    return json({ ok: false, error: "invalid_json" }, 400);
  }

  const result = await proposeSite(
    { mode: payload?.mode, message: payload?.message, spec: payload?.spec },
    deps,
  );
  if (result.ok) return json({ ok: true, patch: result.patch, summary: result.summary });
  const status =
    result.error === "invalid_mode" || result.error === "missing_message" || result.error === "message_too_long"
      ? 400
      : result.error === "ai_disabled"
        ? 503
        : 502;
  return json({ ok: false, error: result.error, ...(result.detail ? { detail: result.detail } : {}) }, status);
}
