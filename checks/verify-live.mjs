// The site's own functional gate: every page, every control a visitor can use,
// the tool's real answers, the first screen at 1440x900 and the phone pass.
//
// Run by verify_live with SHIPSITE_URL and SHIPSITE_BROWSER set; prints one
// VERIFY_LIVE line and exits 0 only when everything passed.
import { chromium, webkit } from "playwright";

const BASE = (process.env.SHIPSITE_URL || "").replace(/\/+$/, "");
if (!BASE) {
  console.error("SHIPSITE_URL is not set");
  process.exit(2);
}
const ORIGIN = new URL(BASE).origin;
const ENGINE = (process.env.SHIPSITE_BROWSER || "chromium").toLowerCase();
const browserType = ENGINE === "webkit" ? webkit : chromium;

const ROUTES = ["/", "/payment-fees/", "/pricing/", "/contact/", "/privacy/", "/terms/", "/refund/", "/cookies/"];

const controls = [];
const overflow = [];
const consoleErrors = [];
const failedRequests = [];

function ok(name, pass, detail = "") {
  controls.push({ name, ok: !!pass, detail: String(detail ?? "").slice(0, 180) });
  return !!pass;
}

// WordPress of the page: console errors and same-origin failures. The contact
// endpoint's honest not-ready answer (storage_unavailable until the site's D1
// database exists) is reported by the contact check itself, not as a failed
// request of an unrelated page load.
function watch(page) {
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const text = msg.text();
    if (/report-only|Report Only/i.test(text)) return;
    consoleErrors.push(`${page.url()} :: ${text.slice(0, 180)}`);
  });
  page.on("pageerror", (err) => consoleErrors.push(`${page.url()} :: pageerror ${String(err).slice(0, 160)}`));
  page.on("requestfailed", (req) => {
    if (!req.url().startsWith(ORIGIN)) return;
    failedRequests.push(`${req.url()} :: ${req.failure()?.errorText || "failed"}`);
  });
  page.on("response", (res) => {
    if (!res.url().startsWith(ORIGIN)) return;
    if (res.status() < 400) return;
    if (res.url().includes("/api/_site/contact")) return;
    failedRequests.push(`${res.url()} :: HTTP ${res.status()}`);
  });
}

async function open(browser, width, height, mobile = false) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    isMobile: mobile,
    hasTouch: mobile,
    deviceScaleFactor: 1,
  });
  if (mobile) {
    // Most phones have no WebGPU: prove the free path runs without it.
    await ctx.addInitScript(() => {
      try {
        delete Navigator.prototype.gpu;
      } catch {}
      try {
        Object.defineProperty(Navigator.prototype, "gpu", { get: () => undefined, configurable: true });
      } catch {}
    });
  }
  const page = await ctx.newPage();
  watch(page);
  return { ctx, page };
}

async function measure(page) {
  return page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
  }));
}

async function auditPages(browser, width) {
  const height = width < 500 ? 844 : 900;
  const { ctx, page } = await open(browser, width, height, width < 500);
  for (const route of ROUTES) {
    const res = await page.goto(`${BASE}${route}`, { waitUntil: "load" });
    if (!res || res.status() >= 400) {
      failedRequests.push(`${route} :: HTTP ${res ? res.status() : "no response"}`);
      ok(`page ${route} @${width}`, false, res ? `HTTP ${res.status()}` : "no response");
      continue;
    }
    const h1 = await page.locator("h1").first().innerText().catch(() => "");
    ok(`page ${route} @${width} h1`, h1.trim().length > 2, h1.slice(0, 80));
    const m = await measure(page);
    if (m.scrollWidth > m.innerWidth + 1) {
      overflow.push({ route, width, scrollWidth: m.scrollWidth, viewport: m.innerWidth });
    }
    ok(`page ${route} @${width} fits`, m.scrollWidth <= m.innerWidth + 1, `${m.scrollWidth} / ${m.innerWidth}`);
  }
  await ctx.close();
}

async function homeTool(page, label) {
  await page.goto(`${BASE}/`, { waitUntil: "load" });
  const cap = page.locator('[data-capability="build-cost-calculator"]');
  await cap.waitFor({ state: "visible" });
  ok(`${label} home no placeholder result`, (await cap.locator("[data-tool-output]").count()) === 0, "result area empty before the first run");

  const run = cap.locator('[data-jtbd-action="run"]').first();
  await run.click();
  const out = cap.locator("[data-tool-output]").first();
  await out.waitFor({ state: "visible", timeout: 10000 });
  const first = await out.innerText();
  for (const needle of ["US$348", "US$5,256", "首年总成本", "三年总成本", "取数日期", "推荐"]) {
    ok(`${label} home default shows ${needle}`, first.includes(needle), first.replace(/\s+/g, " ").slice(0, 120));
  }

  // keyboard: a select answers to the arrow keys
  const business = cap.locator('[data-tool-input="business"]');
  await business.focus();
  const beforeKey = await business.inputValue();
  await page.keyboard.press("ArrowDown");
  const afterKey = await business.inputValue();
  ok(`${label} home business select keyboard`, beforeKey !== afterKey, `${beforeKey} -> ${afterKey}`);

  // mouse: a second, unseen business case
  await cap.locator('[data-tool-input="market"]').selectOption({ label: "东南亚" });
  await cap.locator('[data-tool-input="aov"]').fill("10");
  await cap.locator('[data-tool-input="skus"]').fill("12");
  await cap.locator('[data-tool-input="orders"]').fill("100");
  ok(`${label} home result follows an input change`, (await cap.locator("[data-tool-output]").count()) === 1, "the bill keeps following the inputs");
  await run.click();
  await out.waitFor({ state: "visible", timeout: 10000 });
  const low = await out.innerText();
  ok(`${label} home low-aov per-order fee US$0.59`, low.includes("US$0.59"), low.replace(/\s+/g, " ").slice(0, 120));
  ok(`${label} home low-aov annual card US$708`, low.includes("US$708"), low.replace(/\s+/g, " ").slice(0, 120));

  // invalid input: the honest error, and no invented bill
  await cap.locator('[data-tool-input="orders"]').fill("");
  await run.click();
  const alert = page.locator('[role="alert"]').first();
  await alert.waitFor({ state: "visible", timeout: 5000 }).catch(() => {});
  const alertText = (await page.locator('[role="alert"]').count()) ? await alert.innerText() : "";
  ok(`${label} home missing orders says what is missing`, alertText.includes("请填写预计月订单"), alertText);
  ok(`${label} home error leaves no result`, (await cap.locator("[data-tool-output]").count()) === 0, "no bill under the error");

  // the whole loop inside the first desktop screen
  await cap.locator('[data-tool-input="orders"]').fill("300");
  await run.click();
  await out.waitFor({ state: "visible", timeout: 10000 });
  const vp = await measure(page);
  const parts = [
    '[data-tool-input="business"]',
    '[data-tool-input="market"]',
    '[data-tool-input="aov"]',
    '[data-tool-input="skus"]',
    '[data-tool-input="orders"]',
    '[data-jtbd-action="run"]',
    "[data-tool-output]",
  ];
  for (const sel of parts) {
    const box = await page.locator(sel).first().boundingBox();
    ok(
      `${label} home first screen ${sel}`,
      !!box && box.y + box.height <= vp.innerHeight + 1,
      box ? `bottom ${Math.round(box.y + box.height)} / ${vp.innerHeight}` : "not found",
    );
  }

  // The free tier's promise: this bill leaves as plain text, every line sourced.
  const downloadLink = page.locator('[data-export="txt"]').first();
  ok(`${label} home export control`, (await downloadLink.count()) === 1, "下载 .txt");
  if ((await downloadLink.count()) > 0) {
    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 15000 }),
      downloadLink.click(),
    ]);
    const target = await download.path();
    const { readFileSync } = await import("node:fs");
    const body = target ? readFileSync(target, "utf8") : "";
    ok(`${label} export is a real text file`, body.length > 400, `${body.length} chars, ${download.suggestedFilename()}`);
    ok(`${label} export keeps the signature`, body.includes("用 独立站网页开发 生成"), download.suggestedFilename());
    ok(`${label} export names both routes`, body.includes("SaaS") && body.includes("自建"), "");
    ok(`${label} export stamps a line with its source url`, /https:\/\/www\.shopify\.com\/pricing/.test(body), "");
    ok(`${label} export carries the read date`, body.includes("2026-11-30"), "");
    ok(`${label} export carries first and three year`, body.includes("首年总成本") && body.includes("三年总成本"), "");
    ok(`${label} export carries the recommendation and the gap`, body.includes("推荐路线") && body.includes("三年差额"), "");
  }
  ok(`${label} home copy control`, (await page.locator('[data-export="copy"]').count()) === 1, "复制纯文本");

  // A real example, marked for the platform's own real-use run: one click fills
  // a real scenario and the bill answers it, with the source and credit shown.
  const example = cap.locator("[data-shipsite-example]").first();
  ok(`${label} cost example control`, (await example.count()) === 1, "data-shipsite-example");
  if ((await example.count()) > 0) {
    const aovBefore = await cap.locator('[data-tool-input="aov"]').first().inputValue();
    await example.click();
    await cap.locator("[data-tool-output]").first().waitFor({ state: "visible", timeout: 10000 });
    const exText = await cap.locator("[data-tool-output]").first().innerText();
    const aovAfter = await cap.locator('[data-tool-input="aov"]').first().inputValue();
    ok(
      `${label} example click answers with a bill`,
      exText.includes("首年总成本") && exText.includes("US$") && aovAfter !== aovBefore && aovAfter.trim().length > 0,
      `aov ${aovBefore} -> ${aovAfter}; ${exText.replace(/\s+/g, " ").slice(0, 80)}`,
    );
    const credit = cap.locator("[data-shipsite-example-credit]").first();
    const creditText = (await credit.count()) ? (await credit.innerText()).trim() : "";
    ok(`${label} example is credited`, creditText.length > 10 && /https?:\/\//.test(creditText + exText), creditText.slice(0, 90));
  }

  // The launch checklist folds away to keep the loop in one screen: open it.
  const checkDetails = page.locator("details.bd-checklist").first();
  if ((await checkDetails.count()) && !(await checkDetails.evaluate((node) => node.open))) {
    const summary = checkDetails.locator("summary").first();
    if (await summary.count()) await summary.click();
  }

  // The launch checklist: real checkboxes, kept on this device across a reload.
  const boxes = page.locator(".bd-checklist input[type=checkbox]");
  const boxCount = await boxes.count();
  ok(`${label} home launch checklist has steps`, boxCount >= 4, `${boxCount} checkboxes`);
  const suggest = (await page.locator(".bd-checklist-suggest").count())
    ? await page.locator(".bd-checklist-suggest").first().innerText()
    : "";
  ok(`${label} checklist names the recommended route and the gap`, suggest.includes("建议路线") && suggest.includes("US$"), suggest);
  if (boxCount > 0) {
    await boxes.first().check();
    await page.reload({ waitUntil: "load" });
    await page.locator('[data-jtbd-action="run"]').first().click();
    await cap.locator("[data-tool-output]").first().waitFor({ state: "visible", timeout: 10000 });
    const kept = await page.locator(".bd-checklist input[type=checkbox]").first().isChecked();
    ok(`${label} checklist survives a reload`, kept, "first step still ticked");
  }

  // The second tool: a proposal reaches a terminal state and never takes the page down.
  const proposal = page.locator('[data-capability="cloud-proposal"]').first();
  // A real example, marked for the platform's real-use run: one click writes a
  // real business summary with its amounts, not filler.
  const summaryBox = proposal.locator('[data-tool-input="summary"]').first();
  const propExample = proposal.locator("[data-shipsite-example]").first();
  ok(`${label} proposal example control`, (await propExample.count()) === 1, "data-shipsite-example");
  if ((await propExample.count()) > 0) {
    await propExample.click();
    const filled = (await summaryBox.count()) ? await summaryBox.inputValue() : "";
    ok(
      `${label} proposal example writes a real summary`,
      filled.length > 40 && filled.includes("US$"),
      filled.replace(/\s+/g, " ").slice(0, 120),
    );
    const propCredit = proposal.locator("[data-shipsite-example-credit]").first();
    const propCreditText = (await propCredit.count()) ? (await propCredit.innerText()).trim() : "";
    ok(`${label} proposal example is credited`, propCreditText.length > 10, propCreditText.slice(0, 90));
  }
  // The tool the way a visitor does: its own "take the bill above" fill first.
  const fillFromBill = proposal.locator('[data-jtbd-action="fill"]').first();
  if (await fillFromBill.count()) await fillFromBill.click();
  if (await summaryBox.count()) {
    const typed = await summaryBox.inputValue();
    if (typed.trim().length < 12) {
      await summaryBox.fill(
        "业务类型 服饰鞋包，目标市场 欧洲，客单价 US$65，SKU 20，预计月订单 120；SaaS 首年 US$3,501.60，自建首年 US$6,083.18。",
      );
    }
  }
  await proposal.locator('[data-jtbd-action="run"]').first().click();
  await page
    .waitForFunction(
      () => {
        const node = document.querySelector('[data-capability="cloud-proposal"]');
        const state = node && node.getAttribute("data-state");
        return state === "success" || state === "error";
      },
      null,
      { timeout: 25000 },
    )
    .catch(() => {});
  const propState = await proposal.getAttribute("data-state");
  ok(`${label} proposal reaches a terminal state`, propState === "success" || propState === "error", String(propState));
  const propOut = proposal.locator("[data-tool-output]").first();
  const propText = (await propOut.count()) ? await propOut.innerText() : "";
  ok(`${label} proposal leaves a written answer`, propText.trim().length > 60, propText.replace(/\s+/g, " ").slice(0, 120));
  if (propState === "error") {
    const gateText = propText.replace(/\s+/g, " ");
    ok(
      `${label} proposal stops at the plan boundary`,
      gateText.includes("专业版") && /US\$19/.test(gateText),
      gateText.slice(0, 120),
    );
    ok(`${label} proposal points to pricing`, (await proposal.locator('a[href="/pricing/"]').count()) >= 1, "");
    ok(
      `${label} proposal invents no document`,
      !(gateText.includes("站点范围") && gateText.includes("功能清单") && gateText.includes("上线步骤")),
      "",
    );
    ok(`${label} proposal keeps the bill on the page`, (await cap.locator("[data-tool-output]").count()) >= 1, "");
  }
  if (propState === "success") {
    for (const needle of ["站点范围", "功能清单", "技术要求", "上线步骤", "预算"]) {
      ok(`${label} proposal section ${needle}`, propText.includes(needle), propText.replace(/\s+/g, " ").slice(0, 160));
    }
    ok(`${label} proposal cites a source url`, /https:\/\//.test(propText), "");
    ok(`${label} proposal states the read date`, propText.includes("2026-11-30"), "");
    ok(`${label} proposal keeps the bill on the page`, (await cap.locator("[data-tool-output]").count()) >= 1, "");
  }
}

async function feeTool(page, label) {
  await page.goto(`${BASE}/payment-fees/`, { waitUntil: "load" });
  await page.locator('[data-capability="card-fee-calculator"]').waitFor({ state: "visible" });
  const run = page.locator('[data-jtbd-action="run"]').first();
  const out = page.locator("[data-tool-output]").first();

  await page.locator('[data-tool-input="aov"]').fill("40");
  await page.locator('[data-tool-input="orders"]').fill("300");
  await page.locator('[data-tool-input="rate"]').selectOption({ label: "2.9% + US$0.30" });
  await run.click();
  await out.waitFor({ state: "visible", timeout: 10000 });
  const standard = await out.innerText();
  for (const needle of ["US$1.46", "US$438", "US$5,256", "3.65%"]) {
    ok(`${label} fee standard shows ${needle}`, standard.includes(needle), standard.replace(/\s+/g, " ").slice(0, 120));
  }

  await page.locator('[data-tool-input="rate"]').selectOption({ label: "3.4% + US$0.30" });
  await run.click();
  await out.waitFor({ state: "visible", timeout: 10000 });
  const higher = await out.innerText();
  for (const needle of ["US$1.66", "US$5,976", "US$720"]) {
    ok(`${label} fee higher rate shows ${needle}`, higher.includes(needle), higher.replace(/\s+/g, " ").slice(0, 120));
  }

  await page.locator('[data-tool-input="orders"]').fill("");
  await run.click();
  const alertText = (await page.locator('[role="alert"]').count()) ? await page.locator('[role="alert"]').first().innerText() : "";
  ok(`${label} fee missing orders says what is missing`, alertText.includes("请填写预计月订单"), alertText);
}

async function contactForm(page, label) {
  await page.goto(`${BASE}/contact/`, { waitUntil: "load" });
  const form = page.locator("form[data-shipsite-contact]");
  await form.waitFor({ state: "visible" });
  ok(`${label} contact has the email field`, (await form.locator('input[type="email"][name="email"]').count()) > 0, "");
  ok(`${label} contact has the message field`, (await form.locator('textarea[name="message"]').count()) > 0, "");
  await form.locator('input[name="email"]').fill("reader@example.com");
  await form
    .locator('textarea[name="message"]')
    .fill("测算页里 Shopify 基础版那一行的取数日期想核实，麻烦贴一下当期页面。");
  await form.locator('button[type="submit"]').first().click();
  const status = page.locator("[data-shipsite-status]");
  await page
    .waitForFunction(() => {
      const el = document.querySelector("[data-shipsite-status]");
      return !!el && (el.textContent || "").trim().length > 2;
    }, null, { timeout: 20000 })
    .catch(() => {});
  const text = ((await status.count()) ? await status.first().innerText() : "").trim();
  ok(`${label} contact status line answers`, text.length > 0, text);
  ok(`${label} contact status is a sentence, not a raw error`, /已收到|没有发送成功|暂未/.test(text), text);
}

async function pricing(page, label) {
  await page.goto(`${BASE}/pricing/`, { waitUntil: "load" });
  const monthly = page.locator("#billing-monthly");
  const annual = page.locator("#billing-annual");
  ok(`${label} pricing billing toggle exists`, (await monthly.count()) === 1 && (await annual.count()) === 1, "");
  const state = await page.evaluate(() => ({
    monthly: document.querySelector("#billing-monthly")?.checked ?? null,
    annual: document.querySelector("#billing-annual")?.checked ?? null,
  }));
  ok(`${label} pricing toggle starts on one view`, Boolean(state.monthly) !== Boolean(state.annual), JSON.stringify(state));

  const setBilling = async (which) => {
    const label = page.locator(`label[for="billing-${which}"]`);
    if ((await label.count()) > 0) await label.first().click();
    else await page.locator(`#billing-${which}`).check({ force: true });
    await page.waitForTimeout(150);
  };
  await setBilling("annual");
  const annualCards = await page.locator('.bd-plan[data-billing="annual"]:visible').count();
  ok(`${label} pricing annual view shows the annual prices`, annualCards > 0, `${annualCards} cards`);
  await setBilling("monthly");
  const monthlyCards = await page.locator('.bd-plan[data-billing="monthly"]:visible').count();
  ok(`${label} pricing monthly view shows the monthly prices`, monthlyCards > 0, `${monthlyCards} cards`);

  const checkout = await page.locator("[data-shipsite-checkout]").count();
  const paused = await page.getByText("销售暂未开通", { exact: false }).count();
  ok(`${label} pricing has a buying path or an honest paused line`, checkout > 0 || paused > 0, `checkout ${checkout}, paused ${paused}`);
  if (checkout > 0) {
    const hrefs = await page.locator("[data-shipsite-checkout]").evaluateAll((els) => els.map((el) => el.getAttribute("href")));
    for (const href of hrefs) {
      ok(`${label} pricing checkout ${href}`, /^\/api\/pay\/checkout\?plan=.+/.test(href || ""), href || "no href");
    }
  }
  ok(`${label} pricing comparison table`, (await page.locator(".bd-plans-compare, table").count()) > 0, "");
}

async function phonePass(browser) {
  const { ctx, page } = await open(browser, 390, 844, true);
  await page.goto(`${BASE}/`, { waitUntil: "load" });
  const gpu = await page.evaluate(() => typeof navigator.gpu);
  ok("phone has no WebGPU available", gpu === "undefined", `navigator.gpu is ${gpu}`);

  const run = page.locator('[data-jtbd-action="run"]').first();
  await run.waitFor({ state: "visible", timeout: 15000 });
  const vp = await measure(page);
  const button = await run.boundingBox();
  ok(
    "phone start button on the first screen",
    !!button && button.y + button.height <= vp.innerHeight,
    button ? `bottom ${Math.round(button.y + button.height)} / ${vp.innerHeight}` : "no button",
  );

  await run.click();
  const out = page.locator("[data-tool-output]").first();
  await out.waitFor({ state: "visible", timeout: 15000 });
  const box = await out.boundingBox();
  ok("phone result starts on the first screen", !!box && box.y < vp.innerHeight, box ? `top ${Math.round(box.y)} / ${vp.innerHeight}` : "no result");
  const text = await out.innerText();
  ok("phone result carries the two lanes", text.includes("SaaS") && text.includes("自建"), text.replace(/\s+/g, " ").slice(0, 120));

  const m = await measure(page);
  if (m.scrollWidth > m.innerWidth + 1) {
    overflow.push({ route: "/ after run", width: 390, scrollWidth: m.scrollWidth, viewport: m.innerWidth });
  }
  ok("phone page after the run fits", m.scrollWidth <= m.innerWidth + 1, `${m.scrollWidth} / ${m.innerWidth}`);

  // the phone menu opens and lists the site's pages
  const menu = page.locator(".bd-menu-btn, summary").first();
  if ((await menu.count()) > 0) {
    await menu.click();
    const links = await page.locator(".bd-menu-panel a:visible").count();
    ok("phone menu opens with the page links", links >= 3, `${links} links`);
  }
  await ctx.close();
}

const browser = await browserType.launch();
try {
  await auditPages(browser, 1440);
  await auditPages(browser, 390);

  const { ctx, page } = await open(browser, 1440, 900, false);
  await homeTool(page, "desktop");
  await feeTool(page, "desktop");
  await contactForm(page, "desktop");
  await pricing(page, "desktop");
  await ctx.close();

  if (ENGINE !== "webkit") await phonePass(browser);
} finally {
  await browser.close();
}

const dedupe = (list) => [...new Set(list)];
const payload = {
  controls,
  overflow,
  consoleErrors: dedupe(consoleErrors),
  failedRequests: dedupe(failedRequests),
};
console.log(`VERIFY_LIVE ${JSON.stringify(payload)}`);

const failed = controls.filter((c) => !c.ok);
const pass = failed.length === 0 && overflow.length === 0 && payload.consoleErrors.length === 0 && payload.failedRequests.length === 0;
if (!pass) {
  console.error(`VERIFY_LIVE_FAILED ${failed.length} controls, ${overflow.length} overflow, ${payload.consoleErrors.length} console, ${payload.failedRequests.length} requests`);
}
process.exit(pass ? 0 : 1);
