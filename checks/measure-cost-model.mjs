// Recompute the build-cost model independently and compare it with what the
// built page prints, for inputs the acceptance samples do not use.
// verify_live runs this with SHIPSITE_URL set.
//
// It always prints its reading, pass or fail: one MEASURE line per case with
// the fee rate, the orders, the per-order fee, the monthly and yearly card
// fee, both routes' first/three-year totals and the difference; and, when a
// number does not match, a MEASURE_FAIL line naming the assertion, what the
// model expects and what the page printed. A crash prints MEASURE_ERROR with
// the stack, so the next reader never gets an empty exit 1 again.
import { chromium } from "playwright";

const BASE = (process.env.SHIPSITE_URL || "").replace(/\/+$/, "");
if (!BASE) {
  console.error("SHIPSITE_URL is not set");
  process.exit(2);
}

const CNY_PER_USD = 7.1;
const FEE_RATE = 0.029;
const FEE_FIXED = 0.3;
const SAAS_MONTHLY = 29;
const round2 = (v) => Math.round((v + Number.EPSILON) * 100) / 100;
const usd = (v) => {
  const r = round2(v);
  const whole = Math.abs(r - Math.round(r)) < 0.005;
  return `US$${r.toLocaleString("en-US", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 })}`;
};
const num = (text) => {
  const m = String(text || "").replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : null;
};

function model(aov, orders) {
  const fee = round2(aov * FEE_RATE + FEE_FIXED);
  const monthly = round2(fee * orders);
  const annual = round2(round2(fee * orders) * 12);
  const saasFirst = round2(SAAS_MONTHLY * 12 + annual);
  const saasThree = round2((SAAS_MONTHLY * 12) * 3 + annual * 3);
  const build = round2(5800 / CNY_PER_USD);
  const maintenance = round2(15000 / CNY_PER_USD);
  const selfFirst = round2(build + annual + maintenance);
  const selfThree = round2(build + annual * 3 + maintenance * 3);
  return { fee, monthly, annual, saasFirst, saasThree, selfFirst, selfThree };
}

const cases = [
  { aov: 40, orders: 300 },
  { aov: 12.5, orders: 240 },
  { aov: 85, orders: 60 },
];

const failures = [];
const readings = [];
let printed = 0;

function check(tag, name, expected, actual) {
  const good = expected === actual;
  if (!good) failures.push({ tag, name, expected, actual });
  return good;
}

function printMeasure(tag, c, m, rendered, note) {
  const gap = round2(Math.abs(m.selfThree - m.saasThree));
  const line = {
    case: tag,
    aov_usd: c.aov,
    orders_per_month: c.orders,
    fee_rate: `${(FEE_RATE * 100).toFixed(1)}% + ${usd(FEE_FIXED)}`,
    fee_per_order_usd: m.fee,
    monthly_card_fee_usd: m.monthly,
    yearly_card_fee_usd: m.annual,
    saas_first_year_usd: m.saasFirst,
    saas_three_year_usd: m.saasThree,
    self_first_year_usd: m.selfFirst,
    self_three_year_usd: m.selfThree,
    difference_usd: gap,
    page_saas_first: rendered.saasFirst,
    page_saas_three: rendered.saasThree,
    page_self_first: rendered.selfFirst,
    page_self_three: rendered.selfThree,
    page_difference: rendered.difference,
  };
  if (note) line.note = note;
  console.log(`MEASURE ${JSON.stringify(line)}`);
  printed += 1;
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

try {
  await page.goto(`${BASE}/`, { waitUntil: "load" });
  const tool = page.locator('[data-capability="build-cost-calculator"]').first();
  await tool.waitFor({ state: "visible" });

  // The one-click real example: one press fills a real scenario and makes a bill.
  const example = tool.locator("[data-shipsite-example]").first();
  check("example", "a real example control", "1", String(await example.count()));
  if (await example.count()) {
    await example.click();
    await tool.locator("[data-tool-output]").first().waitFor({ state: "visible", timeout: 15000 });
    const exText = await tool.locator("[data-tool-output]").first().innerText();
    check("example", "it produces a bill", "首年总成本", exText.includes("首年总成本") ? "首年总成本" : exText.slice(0, 80));
    const exFields = [];
    for (const id of ["aov", "skus", "orders"]) {
      exFields.push((await tool.locator(`[data-tool-input="${id}"]`).first().inputValue()).trim());
    }
    const exFilled = exFields.every((v) => Number(v) > 0) ? "all filled" : `empty: ${exFields.join("/")}`;
    check("example", "it fills the fields", "all filled", exFilled);
    const credit = tool.locator("[data-shipsite-example-credit]").first();
    const creditText = (await credit.count()) ? (await credit.innerText()).trim() : "";
    // A credit names where the example's own figures come from: a real sentence
    // with the source date, not filler text or a placeholder.
    const credited = creditText.length >= 20 && /2026-11-30/.test(creditText);
    check("example", "it is credited", "credited with its source date", credited ? "credited with its source date" : `missing: ${creditText.slice(0, 80)}`);
  }

  for (const c of cases) {
    const tag = `aov ${c.aov} / orders ${c.orders}`;
    await tool.locator('[data-tool-input="aov"]').fill(String(c.aov));
    await tool.locator('[data-tool-input="orders"]').fill(String(c.orders));
    await tool.locator('[data-jtbd-action="run"]').first().click();
    const out = tool.locator("[data-tool-output]").first();
    await out.waitFor({ state: "visible", timeout: 10000 });

    const dom = await out.evaluate((root) => {
      const lanes = [...root.querySelectorAll(".ct-lane")].map((lane) => ({
        id: lane.className.includes("ct-lane-saas") ? "saas" : "self",
        first: lane.querySelector(".ct-lane-figure strong")?.textContent?.trim() || "",
        three: lane.querySelector(".ct-lane-three")?.textContent?.trim() || "",
        lines: [...lane.querySelectorAll(".ct-line")].map((row) => ({
          label: row.querySelector(".ct-line-label")?.textContent?.trim() || "",
          amount: row.querySelector(".ct-line-amount")?.textContent?.trim() || "",
          cadence: row.getAttribute("data-cadence") || "",
          source: row.querySelector(".ct-line-src")?.getAttribute("href") || "",
        })),
      }));
      return {
        lanes,
        stamp: root.querySelector(".ct-stamp")?.textContent?.trim() || "",
        text: root.innerText,
      };
    });

    const m = model(c.aov, c.orders);
    const saas = dom.lanes.find((l) => l.id === "saas");
    const self = dom.lanes.find((l) => l.id === "self");
    const rendered = {
      saasFirst: saas?.first || "",
      saasThree: num(saas?.three) === null ? "" : usd(num(saas.three)),
      selfFirst: self?.first || "",
      selfThree: num(self?.three) === null ? "" : usd(num(self.three)),
      difference: dom.stamp,
    };

    check(tag, "per-order fee", usd(m.fee), dom.text.includes(usd(m.fee)) ? usd(m.fee) : "missing");
    check(tag, "yearly card fee", usd(m.annual), dom.text.includes(usd(m.annual)) ? usd(m.annual) : "missing");
    check(tag, "SaaS first year", usd(m.saasFirst), rendered.saasFirst);
    check(tag, "SaaS three years", usd(m.saasThree), rendered.saasThree);
    check(tag, "self-built first year", usd(m.selfFirst), rendered.selfFirst);
    check(tag, "self-built three years", usd(m.selfThree), rendered.selfThree);
    check(tag, "difference in the stamp", "found", dom.stamp.includes(usd(Math.abs(m.selfThree - m.saasThree))) ? "found" : `missing (stamp: ${dom.stamp.slice(0, 80)})`);

    // Each lane's lines must add up to its own totals: one-off rows once,
    // yearly rows three times over three years.
    for (const lane of [saas, self]) {
      if (!lane) {
        failures.push({ tag, name: "lane present", expected: "a lane", actual: "missing" });
        continue;
      }
      const rows = lane.lines.filter((row) => num(row.amount) !== null);
      const ones = rows.filter((row) => row.cadence === "once");
      const years = rows.filter((row) => row.cadence !== "once");
      const sumFirst = round2([...ones, ...years].reduce((s, row) => s + num(row.amount), 0));
      const sumThree = round2(ones.reduce((s, row) => s + num(row.amount), 0) + years.reduce((s, row) => s + num(row.amount) * 3, 0));
      check(tag, `${lane.id} lines add up to the first year`, usd(sumFirst), usd(num(lane.first) ?? 0));
      check(tag, `${lane.id} lines add up to three years`, usd(sumThree), usd(num(lane.three) ?? 0));
      const noSource = rows.filter((row) => !/^https?:\/\//.test(row.source));
      check(tag, `${lane.id} every line carries a source url`, "0 lines without a source", noSource.length ? `${noSource.length} lines without a source` : "0 lines without a source");
    }

    printMeasure(tag, c, m, rendered, null);
    readings.push({ tag, m, rendered });
  }
} catch (err) {
  console.log(`MEASURE_ERROR ${JSON.stringify({ base: BASE, cases: cases.length, printed, error: String(err && err.message ? err.message : err), stack: String(err && err.stack ? err.stack : "").split("\n").slice(0, 6).join(" | ") })}`);
  try {
    const shot = await page.locator('[data-capability="build-cost-calculator"]').first().innerText();
    console.log(`MEASURE_STATE ${JSON.stringify({ tool: shot.slice(0, 600) })}`);
  } catch {
    console.log(`MEASURE_STATE ${JSON.stringify({ tool: "not on the page" })}`);
  }
  await browser.close();
  process.exitCode = 1;
}

if (!process.exitCode) {
  if (failures.length) {
    for (const f of failures) {
      console.log(`MEASURE_FAIL ${JSON.stringify(f)}`);
    }
    console.log(`MEASURE_SUMMARY ${JSON.stringify({ cases: cases.length, assertions: failures.length ? undefined : "all passed", failed: failures.length })}`);
    process.exitCode = 1;
  } else {
    console.log(`MEASURE_SUMMARY ${JSON.stringify({ cases: cases.length, failed: 0 })}`);
  }
  await browser.close();
}
