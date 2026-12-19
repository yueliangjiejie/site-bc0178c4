"use client";

// 筑页云端 AI 客户端（/api/builder-ai）。
//
// 设计约束（与 backend/builder-ai.mjs 对应）：
// - 请求方法可注入（离线测试传假 fetch，不打真实网络）；
// - 服务端 /api/builder-ai 当前硬关闭（enabled:false）：本模块只在调用方
//   已确认服务端 enabled 且用户明确选择时才会被调用，API 未开启时
//   BuilderPage 根本不会把草稿发出去；
// - patch 只允许白名单字段，落地前在客户端再做一次同样的校验
//   （纵深防御），contact/booking/HTML/URL/联系方式永不写入草稿。
//
// 过期答复：调用方用返回的 requestId 比对，只有最新一次请求的结果才落地。

import type { Faq, SiteSpec } from "./spec";
import { normalizeModules } from "./spec";

export type BuilderAIMode = "create" | "revise";

export type BuilderAIPatch = Partial<
  Pick<
    SiteSpec,
    | "brand"
    | "tagline"
    | "description"
    | "serviceArea"
    | "audience"
    | "seoTitle"
    | "seoDescription"
    | "services"
    | "faqs"
    | "colors"
  >
>;

export type BuilderAIResult =
  | { ok: true; patch: BuilderAIPatch; summary: string; requestId: number }
  | { ok: false; error: string; requestId: number };

export type BuilderAIDeps = {
  // Injectable for offline tests; production uses window.fetch.
  fetchImpl?: typeof fetch;
  url?: string;
};

// —— 与后端一致的白名单与限制 ——

const STRING_FIELDS: Record<string, number> = {
  brand: 60,
  tagline: 90,
  description: 300,
  serviceArea: 80,
  audience: 80,
  seoTitle: 65,
  seoDescription: 155,
};

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const FORBIDDEN_RE = /<\/?[a-z][^>]*>|<script|javascript:|https?:\/\/|[^\s@]+@[^\s@]+\.[^\s@]+|\+?\d[\d\s().-]{7,}\d/i;

function forbidden(value: string): boolean {
  return FORBIDDEN_RE.test(value);
}

function cleanString(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const s = value.trim();
  if (!s || s.length > max || forbidden(s)) return null;
  return s;
}

/**
 * 把模型返回的 patch 合并到 base，只接受白名单字段（与后端校验一致）。
 * 返回新对象；没有任何可接受字段时返回 null（调用方保留旧稿）。
 */
export function applyPatchToSpec(base: SiteSpec, patch: unknown): SiteSpec | null {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return null;
  const raw = patch as Record<string, unknown>;
  const next: SiteSpec = { ...base };
  let changed = false;

  for (const [key, max] of Object.entries(STRING_FIELDS)) {
    if (!(key in raw)) continue;
    const v = cleanString(raw[key], max);
    if (v === null || (next as unknown as Record<string, unknown>)[key] === v) continue;
    (next as unknown as Record<string, unknown>)[key] = v;
    changed = true;
  }

  if ("services" in raw) {
    const list = raw.services;
    if (Array.isArray(list) && list.length > 0 && list.length <= 8) {
      const cleaned: { name: string; body: string }[] = [];
      for (const item of list) {
        if (!item || typeof item !== "object") continue;
        const name = cleanString((item as Record<string, unknown>).name, 60);
        const body = cleanString((item as Record<string, unknown>).body, 200);
        if (name && body) cleaned.push({ name, body });
      }
      if (cleaned.length > 0) {
        next.services = cleaned;
        changed = true;
      }
    }
  }

  if ("faqs" in raw) {
    const list = raw.faqs;
    if (Array.isArray(list) && list.length <= 6) {
      const cleaned: Faq[] = [];
      for (const item of list) {
        if (!item || typeof item !== "object") continue;
        const q = cleanString((item as Record<string, unknown>).q, 120);
        const a = cleanString((item as Record<string, unknown>).a, 300);
        if (q && a) cleaned.push({ q, a });
      }
      next.faqs = cleaned;
      changed = true;
    }
  }

  if ("colors" in raw && raw.colors && typeof raw.colors === "object" && !Array.isArray(raw.colors)) {
    const colors = raw.colors as Record<string, unknown>;
    const cleaned: Partial<SiteSpec["colors"]> = {};
    for (const slot of ["background", "text", "accent"] as const) {
      const v = colors[slot];
      if (typeof v === "string" && HEX_COLOR.test(v.trim())) cleaned[slot] = v.trim();
    }
    if (Object.keys(cleaned).length > 0) {
      next.colors = { ...base.colors, ...cleaned };
      changed = true;
    }
  }

  return changed ? next : null;
}

/**
 * 只提取发给模型的可见文本字段（品牌/标语/描述/服务/区域/人群/FAQ/配色），
 * 不含 contact、booking、modules、heroArt 等本机结构，也不含任何 HTML。
 */
export function publicSpecOf(spec: SiteSpec): Record<string, unknown> {
  const out: Record<string, unknown> = {
    brand: spec.brand,
    tagline: spec.tagline,
    description: spec.description,
    services: spec.services.map((s) => ({ name: s.name, body: s.body })),
    colors: spec.colors,
    modulesOn: normalizeModules(spec).services,
  };
  if (spec.serviceArea) out.serviceArea = spec.serviceArea;
  if (spec.audience) out.audience = spec.audience;
  if (spec.faqs && spec.faqs.length > 0) out.faqs = spec.faqs.map((f) => ({ q: f.q, a: f.a }));
  if (spec.seoTitle) out.seoTitle = spec.seoTitle;
  if (spec.seoDescription) out.seoDescription = spec.seoDescription;
  return out;
}

/**
 * 调用 /api/builder-ai。deps.fetchImpl 可注入（离线测试用假 fetch，
 * 不打真实网络）；默认 window.fetch。requestId 由调用方持有用于丢弃过期答复。
 */
export async function requestBuilderAI(
  input: { mode: BuilderAIMode; message: string; spec?: SiteSpec },
  deps: BuilderAIDeps = {},
  requestId = 0,
): Promise<BuilderAIResult> {
  const fail = (error: string): BuilderAIResult => ({ ok: false, error, requestId });
  if (input.mode !== "create" && input.mode !== "revise") return fail("invalid_mode");
  const message = input.message.trim();
  if (!message) return fail("missing_message");
  if (message.length > 500) return fail("message_too_long");

  const body: Record<string, unknown> = { mode: input.mode, message };
  if (input.spec) body.spec = publicSpecOf(input.spec);

  const doFetch = deps.fetchImpl ?? (typeof window !== "undefined" ? window.fetch.bind(window) : undefined);
  if (!doFetch) return fail("ai_unreachable");

  let res: Response;
  try {
    res = await doFetch(deps.url ?? "/api/builder-ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    return fail("ai_unreachable");
  }
  if (!res.ok) {
    try {
      const data = (await res.json()) as { error?: string };
      return fail(typeof data?.error === "string" ? data.error : `ai_status_${res.status}`);
    } catch {
      return fail(`ai_status_${res.status}`);
    }
  }
  let data: { ok?: boolean; patch?: unknown; summary?: unknown; error?: unknown };
  try {
    data = (await res.json()) as typeof data;
  } catch {
    return fail("invalid_response");
  }
  if (!data || data.ok !== true) return fail(typeof data.error === "string" ? data.error : "invalid_response");
  const summary = typeof data.summary === "string" ? data.summary.trim().slice(0, 300) : "";
  const patch = data.patch as BuilderAIPatch | undefined;
  return { ok: true, patch: patch ?? {}, summary, requestId };
}

/**
 * 由合并后的 spec 变化生成 ReviseChange 列表（复用本机 ReviseProposal 的
 * 确认/取消/撤销 UI）。
 */
export function describeSpecChanges(base: SiteSpec, next: SiteSpec): { label: string; before: string; after: string }[] {
  const changes: { label: string; before: string; after: string }[] = [];
  const str = (label: string, key: keyof SiteSpec) => {
    const b = base[key];
    const n = next[key];
    if (typeof b === "string" && typeof n === "string" && b !== n) changes.push({ label, before: b, after: n });
  };
  str("Brand name", "brand");
  str("Tagline", "tagline");
  str("Description", "description");
  str("Service area", "serviceArea");
  str("Audience", "audience");
  str("SEO title", "seoTitle");
  str("SEO description", "seoDescription");
  if (JSON.stringify(base.services) !== JSON.stringify(next.services)) {
    changes.push({
      label: "Services",
      before: base.services.map((s) => s.name).join(", "),
      after: next.services.map((s) => s.name).join(", "),
    });
  }
  if (JSON.stringify(base.faqs ?? []) !== JSON.stringify(next.faqs ?? [])) {
    changes.push({
      label: "FAQ",
      before: (base.faqs ?? []).map((f) => f.q).join(" | "),
      after: (next.faqs ?? []).map((f) => f.q).join(" | "),
    });
  }
  if (JSON.stringify(base.colors) !== JSON.stringify(next.colors)) {
    changes.push({
      label: "Colors",
      before: JSON.stringify(base.colors),
      after: JSON.stringify(next.colors),
    });
  }
  return changes;
}

/**
 * 询问服务端云端 AI 是否开启（GET /api/builder-ai）。只发 GET，不带任何草稿。
 * 服务端硬关闭时返回 false：调用方保持 Local mode，从不发送用户草稿。
 */
export async function checkBuilderAIEnabled(deps: BuilderAIDeps = {}): Promise<boolean> {
  const doFetch = deps.fetchImpl ?? (typeof window !== "undefined" ? window.fetch.bind(window) : undefined);
  if (!doFetch) return false;
  try {
    const res = await doFetch(deps.url ?? "/api/builder-ai", { method: "GET" });
    if (!res.ok) return false;
    const data = (await res.json()) as { enabled?: boolean };
    return data?.enabled === true;
  } catch {
    return false;
  }
}

