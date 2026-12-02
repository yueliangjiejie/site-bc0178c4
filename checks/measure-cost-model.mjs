// Recompute the build-cost model independently and compare it with what the
// deployed page prints, for inputs the acceptance samples do not use.
// verify_live runs this with SHIPSITE_URL set; one MEASURE line per number.
import { chromium } from "playwright";

const BASE = (process.env.SHIPSITE_URL || "").replace(/\/+$/, "");
if (!BASE) {
  console.error("SHIPSITE_URL is not set");
  process.exit(2);
}

const CNY_PER_USD = 7.1;
const round2 = (v) => Math.round((v + Number.EPSILON) * 100) / 100;
const usd = (v) => {
  const r = round2(v);
  const whole = Math.abs(r - Math.round(r)) < 0.005;
  return `US$${r.toLocaleString("en-US", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 })}`;
};

function model(aov, orders) {
  const fee = round2(aov * 0.029 + 0.3);
  const annual = round2(round2(fee * orders) * 12);
  const saasFirst = round2(29 * 12 + annual);
  const saasThree = round2((29 * 12) * 3 + annual * 3);
  const build = round2(5800 / CNY_PER_USD);
  const maintenance = round2(15000 / CNY_PER_USD);
  const selfFirst = round2(build + annual + maintenance);
  const selfThree = round2(build + annual * 3 + maintenance * 3);
  return { fee, annual, saasFirst, saasThree, selfFirst, selfThree };
}

const cases = [
  { aov: 40, orders: 300 },
  { aov: 12.5, orders: 240 },
  { aov: 85, orders: 60 },
];

const results = [];
const check = (name, expected, actual, unit) => {
  results.push({ name, ok: expected === actual, value: actual, unit, detail: `expected ${expected}` });
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(`${BASE}/`, { waitUntil: "load" });
await page.locator('[data-capability="build-cost-calculator"]').waitFor({ state: "visible" });

for (const c of cases) {
  await page.locator('[data-tool-input="aov"]').fill(String(c.aov));
  await page.locator('[data-tool-input="orders"]').fill(String(c.orders));
  await page.locator('[data-jtbd-action="run"]').first().click();
  const out = page.locator("[data-tool-output]").first();
  await out.waitFor({ state: "visible" });
  const text = (await out.innerText()).replace(/\s+/g, " ");
  const m = model(c.aov, c.orders);
  const tag = `aov ${c.aov} / orders ${c.orders}`;
  check(`${tag} per-order fee`, usd(m.fee), text.includes(usd(m.fee)) ? usd(m.fee) : "missing", "USD");
  check(`${tag} annual card fee`, usd(m.annual), text.includes(usd(m.annual)) ? usd(m.annual) : "missing", "USD");
  check(`${tag} SaaS first year`, usd(m.saasFirst), text.includes(usd(m.saasFirst)) ? usd(m.saasFirst) : "missing", "USD");
  check(`${tag} SaaS three years`, usd(m.saasThree), text.includes(usd(m.saasThree)) ? usd(m.saasThree) : "missing", "USD");
  check(`${tag} self-built first year`, usd(m.selfFirst), text.includes(usd(m.selfFirst)) ? usd(m.selfFirst) : "missing", "USD");
  check(`${tag} self-built three years`, usd(m.selfThree), text.includes(usd(m.selfThree)) ? usd(m.selfThree) : "missing", "USD");
}

await browser.close();

for (const r of results) {
  console.log(`MEASURE ${JSON.stringify(r)}`);
}
process.exit(results.every((r) => r.ok) ? 0 : 1);
