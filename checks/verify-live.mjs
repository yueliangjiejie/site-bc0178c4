import { chromium, webkit } from "playwright";

const URL = process.env.SHIPSITE_URL;
if (!URL) throw new Error("SHIPSITE_URL missing");
const BROWSER = process.env.SHIPSITE_BROWSER || "chromium";

const results = { controls: [], downloads: [], share: null, overflow: [], consoleErrors: [], failedRequests: [] };
function ok(name, cond, detail) { results.controls.push({ name, ok: !!cond, detail }); return !!cond; }

async function newPage(context) {
  const page = await context.newPage();
  page.on("console", (m) => { if (m.type() === "error" && !/Report Only|report-only/.test(m.text())) results.consoleErrors.push(m.text().slice(0, 200)); });
  page.on("requestfailed", (r) => { if (r.url().startsWith(URL)) results.failedRequests.push(r.url().slice(0, 200)); });
  page.on("response", (r) => { if (r.url().startsWith(URL) && r.status() >= 400) results.failedRequests.push(`${r.status()} ${r.url().slice(0, 180)}`); });
  return page;
}

const browser = await (BROWSER === "webkit" ? webkit : chromium).launch();

// ---------- desktop ----------
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await newPage(ctx);
  await page.goto(URL + "/", { waitUntil: "networkidle" });

  // tool visible in first screen
  const tool = page.locator('[data-tool="cost-roadmap"]');
  await tool.scrollIntoViewIfNeeded();
  const tb = await tool.boundingBox();
  ok("tool-visible", tb && tb.height > 100, "cost-roadmap present");

  // cost tool: change inputs, compute, check result
  await page.selectOption('[data-tool-input="businesstype"]', "b2b");
  await page.selectOption('[data-tool-input="market"]', "eu");
  for (const [k, v] of [["aov", "60"], ["sku", "12"], ["orders", "200"]]) {
    const f = page.locator(`[data-tool-input="${k}"]`);
    await f.fill("");
    await f.type(v);
  }
  const btn = page.locator('[data-tool="cost-roadmap"] button').first();
  await btn.click();
  await page.waitForSelector('[data-tool="cost-roadmap"] [data-tool-output]', { timeout: 15000 });
  const resultText = await page.locator('[data-tool="cost-roadmap"] [data-tool-output]').innerText();
  ok("cost-computes", /US\$/.test(resultText) && /首年/.test(resultText), "result shows USD figures");

  // cloud proposal: free visitor -> paywall, never a template document
  const prop = page.locator('.proposal button').filter({ hasText: /需求书/ }).first();
  if (await prop.count()) {
    await prop.click();
    await page.waitForTimeout(2500);
    const body = await page.locator('.proposal').innerText();
    const paywall = await page.locator('[data-shipsite-paywall]').count();
    ok("proposal-free-stops", paywall > 0 || /暂未接通|专业版/.test(body), `paywall=${paywall}`);
    ok("proposal-no-template", !/上线步骤\s*第[一二三四五]步/.test(body), "no fake template doc");
  } else {
    ok("proposal-button", false, "generate button not found");
  }

  // contact form
  await page.goto(URL + "/contact/", { waitUntil: "networkidle" });
  const form = page.locator("form[data-shipsite-contact]");
  ok("contact-form", (await form.count()) > 0, "contact form present");
  if (await form.count()) {
    await page.fill('input[name="email"]', "test@example.com");
    await page.fill('textarea[name="message"]', "verify-live 测试消息");
    await form.locator('button[type="submit"]').click();
    await page.waitForSelector('[data-shipsite-status]:not(:empty)', { timeout: 20000 });
    const status = await page.locator('[data-shipsite-status]').innerText();
    ok("contact-stored", /已|存|收到/.test(status), `status: ${status.slice(0, 60)}`);
  }

  // all routes answer
  for (const r of ["/pricing/", "/payment-fees/", "/privacy/", "/terms/", "/refund/", "/cookies/"]) {
    const resp = await page.goto(URL + r, { waitUntil: "load" });
    ok("route " + r, resp.status() === 200, `status ${resp.status()}`);
  }

  // payment-fees card fee tool
  await page.goto(URL + "/payment-fees/", { waitUntil: "networkidle" });
  const fee = page.locator('[data-tool="card-fee"]');
  await fee.scrollIntoViewIfNeeded();
  await page.fill('[data-tool-input="fee-aov"]', "80");
  await page.fill('[data-tool-input="fee-orders"]', "300");
  await page.fill('[data-tool-input="fee-rate"]', "2.9");
  await page.fill('[data-tool-input="fee-fixed"]', "0.3");
  const feeBtn = fee.locator("button").first();
  if (await feeBtn.count()) await feeBtn.click();
  await page.waitForTimeout(800);
  const feeOut = await fee.locator("[data-tool-output]").innerText().catch(() => "");
  ok("fee-computes", /\$|US\$/.test(feeOut) && /\d/.test(feeOut), `output: ${feeOut.slice(0, 60).replace(/\n/g, " ")}`);

  // first-screen check at 1440: tool within viewport
  await page.goto(URL + "/", { waitUntil: "networkidle" });
  const inView = await page.evaluate(() => {
    const t = document.querySelector('[data-tool="cost-roadmap"]');
    if (!t) return false;
    const r = t.getBoundingClientRect();
    return r.top >= 0 && r.top < window.innerHeight;
  });
  ok("first-screen", inView, "tool top within first viewport");

  // phone width
  const mob = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const mp = await newPage(mob);
  await mp.goto(URL + "/", { waitUntil: "networkidle" });
  const overflow = await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (overflow > 2) results.overflow.push(`home +${overflow}px`);
  ok("phone-tool-visible", await mp.evaluate(() => { const t = document.querySelector('[data-tool="cost-roadmap"]'); if (!t) return false; const r = t.getBoundingClientRect(); return r.top < window.innerHeight; }), "tool visible on phone");
  await mp.fill('[data-tool-input="aov"]', "50");
  await mp.fill('[data-tool-input="sku"]', "8");
  await mp.fill('[data-tool-input="orders"]', "120");
  await mp.locator('[data-tool="cost-roadmap"] button').first().click();
  await mp.waitForSelector('[data-tool="cost-roadmap"] [data-tool-output]', { timeout: 15000 });
  ok("phone-computes", true, "phone run returns result");
  await mob.close();
  await ctx.close();
}

await browser.close();

const allOk =
  results.controls.every((c) => c.ok) &&
  results.overflow.length === 0 &&
  results.consoleErrors.length === 0 &&
  results.failedRequests.length === 0;

console.log("VERIFY_LIVE " + JSON.stringify({
  controls: results.controls,
  downloads: results.downloads,
  share: results.share,
  overflow: results.overflow,
  consoleErrors: results.consoleErrors.slice(0, 10),
  failedRequests: results.failedRequests.slice(0, 10),
}));
process.exit(allOk ? 0 : 1);
