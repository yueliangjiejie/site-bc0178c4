import { zhipuReady } from "./zhipu.mjs";
import { WaffoPancake, verifyWebhook } from "@waffo/pancake-ts";

const plans = ["project", "pro", "pro-annual", "studio", "studio-annual"];
const storeId = "STO_0RzdNjcaLIJqoy9u2gAQAV";

function settings(env) {
  const test = env.SHIPSITE_ENVIRONMENT === "preview";
  const merchantId = test ? env.PAYMENT_TEST_MERCHANT_ID : env.PAYMENT_MERCHANT_ID;
  const privateKey = test ? env.PAYMENT_TEST_PRIVATE_KEY : env.PAYMENT_PRIVATE_KEY;
  const environment = test ? "test" : "prod";
  const prefix = test ? "WAFFO_TEST_" : "WAFFO_LIVE_";
  const products = Object.fromEntries(plans.map(id => [id, env[prefix + id.toUpperCase().replace("-", "_")]]));
  const coupon = env[prefix + "INTRO_COUPON"];
  const configured = !!(merchantId && privateKey && env.WAFFO_STORE_ID === storeId && env.PAYMENT_PROVIDER === "waffo");
  const catalog = configured && coupon && new Set(Object.values(products)).size === plans.length &&
    plans.every(id => /^PROD_[a-zA-Z0-9]+$/.test(products[id]));
  const enabled = !!(catalog && env.DB && (test || (env.SHIPSITE_ENVIRONMENT === "production" &&
    env.WAFFO_LIVE_ENABLED === "true" && env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && zhipuReady(env))));
  return { test, products, coupon, enabled, configured, credentials: { merchantId, privateKey, environment } };
}

export async function checkDocumentText(env, prompt) {
  const { credentials, configured } = settings(env);
  if (!configured || prompt.length > 10000) return { action: "review" };
  try {
    const client = new WaffoPancake({ ...credentials, fetch: (url, init) =>
      fetch(url, { ...init, redirect: "manual", signal: AbortSignal.timeout(25000) }) });
    const result = await client.contentSafety.scanPrompt({ prompt, locale: "zh" });
    if (result.action === "block") return { action: "block" };
    if (result.action === "allow" && typeof result.requestId === "string" && result.requestId.trim())
      return { action: "allow", id: result.requestId };
  } catch { /* Fail closed when the moderation service is unavailable. */ }
  return { action: "review" };
}

export function payStatus(env) {
  const { test, products, configured, enabled } = settings(env);
  return {
    keysBound: configured, mode: test ? "test" : "live", provider: env.PAYMENT_PROVIDER ?? null,
    project: env.SHIPSITE_PROJECT_ID ?? null, enabled, documentsReady: test ? !!(env.DOCUMENT_AI || env.LLM_API_KEY?.trim()) : zhipuReady(env),
    products: enabled ? plans.map(plan => ({ plan, productId: products[plan] })) : [],
  };
}

// Waffo can refund the latest payment without stopping the next renewal.
export async function needsPortal(db, sub) {
  return !!(await db.prepare("SELECT 1 FROM shipsite_orders WHERE user_sub=? AND tier!='project' AND status IN ('refunded','past_due') LIMIT 1")
    .bind(sub).first());
}

export async function firstPurchase(db, sub) {
  return !(await db.prepare("SELECT 1 FROM shipsite_orders WHERE user_sub=? AND tier!='project' AND order_id IS NOT NULL LIMIT 1").bind(sub).first());
}

function redirect(url) {
  const target = new URL(url);
  if (target.origin !== "https://pancake.waffo.ai" || target.username || target.password) throw new Error("Unexpected payment origin");
  return new Response(null, { status: 303, headers: {
    Location: target.href, "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer",
  } });
}

export async function startCheckout(request, env, session, plan, html) {
  const { enabled, credentials, products, coupon } = settings(env);
  const url = new URL(request.url);
  const back = url.searchParams.get("lang") === "zh" ? "/zh/pricing/" : "/pricing/";
  const fail = (status, title, body) => html({ title, body, back }, status);
  if (!plan || !plans.includes(plan.id)) return fail(404, "Unknown plan", "Choose a listed plan.");
  if (!enabled) return fail(503, "Sales are closed", "Free tools are still available.");
  if (request.method !== "POST" || request.headers.get("Origin") !== url.origin)
    return fail(403, "Choose your plan", "Start from the pricing page.");
  if (!session) return new Response(null, {status:303,headers:{Location:"/api/auth/google/start?next="+encodeURIComponent(back)}});
  const id = crypto.randomUUID();
  const productId = products[plan.id];
  const single = plan.id === "project";
  if (!single && new URLSearchParams(await request.text()).get("renew") !== plan.id)
    return fail(400,"Confirm renewal","Review the renewal amount and billing period before continuing.");
  const db = env.DB;
  if (await needsPortal(db,session.sub))
    return html({title:"Manage your subscription",body:"Check the existing renewal before starting another subscription.",back:"/api/pay/portal"},409);
  const intro = plan.id === "pro" && await firstPurchase(db, session.sub);
  const amount = intro ? plan.intro_price_usd : plan.price_usd;
  const now = new Date().toISOString();
  const reserved = await db.prepare(
    "INSERT INTO shipsite_orders (id,user_sub,tier,product_id,status,amount_usd,offer,created_at) " +
    "SELECT ?,?,?,?,'pending',?,?,? WHERE NOT EXISTS (SELECT 1 FROM shipsite_orders WHERE user_sub=? AND status='pending' AND created_at>?) " +
    "AND NOT EXISTS (SELECT 1 FROM shipsite_entitlements WHERE user_sub=? AND status='active' AND current_period_end>?)"
  ).bind(id,session.sub,plan.id,productId,amount,intro ? "intro" : null,now,
    session.sub,new Date(Date.now()-600000).toISOString(),session.sub,now).run();
  if (!reserved.meta.changes) return fail(409,"Subscription or checkout already exists","Manage your plan or finish the open checkout. An unused checkout expires after 10 minutes.");
  try {
    const client = new WaffoPancake(credentials);
    const { data, errors } = await client.graphql.query({
      query: single ? "query($id:String!){onetimeProducts(storeId:$id){id status prices{currency priceInfo{amount}}}}" : `query($id:String!){subscriptionProducts(storeId:$id){id status billingPeriod prices{currency priceInfo{amount}}}
        ${intro ? "coupons(storeId:$id){id status redeemable amountOff{currency amount} discountType duration productIds}" : ""}}`,
      variables: { id: storeId },
    });
    const product = (single ? data?.onetimeProducts : data?.subscriptionProducts)?.find(p => p.id === productId);
    if (errors?.length || product?.status !== "active" || (!single && product.billingPeriod !== plan.billing_period+"ly") ||
        Number(product.prices.find(p=>p.currency==="USD")?.priceInfo.amount) !== plan.price_usd)
      throw new Error("Catalog mismatch");
    if (intro) {
      const promo = data.coupons.find(c => c.id === coupon);
      // GraphQL Money uses minor units. The checkout and payment snapshot use USD.
      if (!promo?.redeemable || promo.status !== "active" || promo.duration !== "once" ||
          promo.discountType !== "fixed_amount" || promo.productIds.length !== 1 || promo.productIds[0] !== productId ||
          Number(promo.amountOff.find(a=>a.currency==="USD")?.amount) !== (plan.price_usd-amount)*100)
        throw new Error("Intro offer mismatch");
    }
    const result = await client.checkout.authenticated.create({
      productId, currency: "USD", buyerIdentity: session.sub, buyerEmail: session.email, lockBuyerEmail: true,
      orderMerchantExternalId: id, metadata: { tier: plan.id, ...(single ? {} : { renewalConsent: plan.id }) },
      ...(intro ? { couponId: coupon } : { allowPromotionCodes: false }), ...(single ? {} : {withTrial: false}), expiresInSeconds: 600,
      successUrl: url.origin + back + "?payment=return",
    }, { idempotencyKey: id });
    const response = redirect(result.checkoutUrl);
    await db.prepare("UPDATE shipsite_orders SET session_id=? WHERE id=?").bind(result.sessionId,id).run();
    return response;
  } catch (error) {
    console.warn("Waffo session unavailable", error.status ?? error.name);
    await db.prepare("UPDATE shipsite_orders SET status='failed' WHERE id=? AND status='pending'").bind(id).run();
    return fail(502,"Unable to open Waffo","Please try again later or contact support.");
  }
}

export async function portal(env, session, html) {
  const { configured, credentials } = settings(env);
  if (!session) return new Response(null, {status:302, headers:{Location:"/api/auth/google/start?next=%2Fpricing%2F"}});
  if (configured) {
    try {
      const client = new WaffoPancake(credentials);
      const { portalUrl } = await client.auth.createCustomerPortalLink({ storeId, buyerIdentity: session.sub });
      return redirect(portalUrl);
    } catch { /* Never include portal credentials in responses or logs. */ }
  }
  return html({title:"Subscription management unavailable",body:"Contact support to cancel or request a refund.",back:"/contact/"},503);
}

// The return page never grants access. Each verified notification reconciles
// the current provider order, even when notifications arrive out of sequence.
export async function webhook(request, env) {
  if (request.method !== "POST") return new Response(null, {status:405});
  const { credentials, configured } = settings(env);
  if (!configured || !env.DB) return new Response(null, {status:503});
  let event;
  try {
    event = verifyWebhook(await request.text(),request.headers.get("x-waffo-signature"),
      {environment:credentials.environment});
  } catch { return new Response(null, {status:401}); }
  if (!event?.eventId || event.storeId !== storeId || event.mode !== credentials.environment)
    return new Response(null, {status:403});
  const ok = new Response("OK");
  if (!event.eventType.startsWith("subscription.") && event.eventType !== "order.completed" && event.eventType !== "refund.succeeded") return ok;
  const eventKey = event.eventType + ":" + event.eventId;
  const db = env.DB;
  if (await db.prepare("SELECT 1 FROM shipsite_webhook_events WHERE id=?").bind(eventKey).first()) return ok;
  const { orderId, orderMerchantExternalId, merchantProvidedBuyerIdentity } = event.data;
  if (!orderId) return new Response(null,{status:400});
  const order = await db.prepare("SELECT * FROM shipsite_orders WHERE id=? OR order_id=? LIMIT 1")
    .bind(orderMerchantExternalId ?? "",orderId).first();
  if (!order) return new Response(null,{status:404});
  if ((order.order_id && order.order_id !== orderId) || (orderMerchantExternalId && order.id !== orderMerchantExternalId) ||
      (merchantProvidedBuyerIdentity && merchantProvidedBuyerIdentity !== order.user_sub))
    return new Response(null,{status:403});
  return reconcile(db, credentials, order, orderId, event);
}

// Recover a missed webhook using only the current account's stored order.
// No amount, provider order ID or entitlement is taken from the browser.
export async function refreshPayment(request, env, session) {
  if (request.method !== "POST" || request.headers.get("Origin") !== new URL(request.url).origin)
    return new Response(null,{status:403});
  if (!session) return new Response(null,{status:401});
  const {credentials,configured} = settings(env);
  if (!configured) return new Response(null,{status:503});
  const order = await env.DB.prepare("SELECT * FROM shipsite_orders WHERE user_sub=? AND status='pending' ORDER BY created_at DESC LIMIT 1")
    .bind(session.sub).first();
  if (!order) return new Response(null,{status:204});
  try {
    const client = new WaffoPancake(credentials);
    const { data, errors } = await client.graphql.query({
      query: `query($ref:String!){payments(filter:{orderMerchantExternalId:{eq:$ref}}){id orderId status orderMerchantExternalId}}`,
      variables:{ref:order.id},
    });
    if (errors?.length) return new Response(null,{status:503});
    const paid = data?.payments?.find(p => p.status==="succeeded" && p.orderMerchantExternalId===order.id);
    if (!paid) return new Response(null,{status:202});
    return reconcile(env.DB, credentials, order, paid.orderId, null);
  } catch { return new Response(null,{status:503}); }
}

async function reconcile(db, credentials, order, orderId, event) {
  try {
    const client = new WaffoPancake(credentials);
    const single = order.tier === "project";
    const { data, errors } = await client.graphql.query({
      query: single ? `query($id:String!){onetimeOrder(id:$id){
        id status storeId testMode merchantProvidedBuyerIdentity orderMerchantExternalId onetimeProduct{id}
        payments{id status isFullyRefunded snapshotAmountDetails{currency subtotal total taxAmount}}
      }}` : `query($id:String!){subscriptionOrder(id:$id){
        id status storeId testMode merchantProvidedBuyerIdentity orderMerchantExternalId currentPeriodEnd billingPeriod subscriptionProduct{id}
        payments{id status isFullyRefunded createdAt snapshotAmountDetails{currency subtotal total taxAmount}}
      }}`, variables: {id:orderId},
    });
    const sub = single ? data?.onetimeOrder : data?.subscriptionOrder;
    if (errors?.length || !sub) return new Response(null,{status:503});
    if (sub.storeId !== storeId || sub.testMode !== (credentials.environment === "test") ||
        sub.merchantProvidedBuyerIdentity !== order.user_sub) return new Response(null,{status:403});
    const state = single ? projectState(order,sub,orderId) : subscriptionState(order,sub,orderId);
    if (!state) return new Response(null,{status:409});
    const stamp = new Date(event?.timestamp ?? Date.now()).toISOString();
    await db.batch([
      ...(event ? [db.prepare("INSERT OR IGNORE INTO shipsite_webhook_events (id,event_type,received_at) VALUES (?,?,?)")
        .bind(event.eventType + ":" + event.eventId,event.eventType,new Date().toISOString())] : []),
      db.prepare("UPDATE shipsite_orders SET order_id=?,status=?,updated_at=? WHERE id=? AND (updated_at IS NULL OR updated_at<=?) AND (tier!='project' OR status!='refunded')")
        .bind(orderId,state.status,stamp,order.id,stamp),
      ...(single ? [] : [db.prepare("INSERT INTO shipsite_entitlements (id,user_sub,plan,status,current_period_end,updated_at) VALUES (?,?,?,?,?,?) " +
        "ON CONFLICT(id) DO UPDATE SET status=excluded.status,current_period_end=excluded.current_period_end,updated_at=excluded.updated_at " +
        "WHERE excluded.updated_at>=shipsite_entitlements.updated_at")
        .bind(orderId,order.user_sub,order.tier,state.access ? "active" : "inactive",state.end,stamp)]),
    ]);
    return new Response("OK");
  } catch { return new Response(null,{status:503}); }
}

export function subscriptionState(order, sub, orderId) {
  if (sub.id !== orderId || sub.orderMerchantExternalId !== order.id ||
      sub.subscriptionProduct?.id !== order.product_id ||
      sub.billingPeriod !== (order.tier.endsWith("-annual") ? "yearly" : "monthly")) return null;
  const payments = sub.payments.filter(p=>p.status==="succeeded").sort((a,b)=>Date.parse(a.createdAt)-Date.parse(b.createdAt));
  const last = payments.at(-1);
  const end = sub.currentPeriodEnd ? new Date(sub.currentPeriodEnd).toISOString() : null;
  if (!["active","canceling"].includes(sub.status)) return {status:sub.status,access:false,end};
  if (!end || !last) return null;
  const expected = payments.length > 1 && order.offer === "intro" ? 19 : order.amount_usd;
  if (!validAmount(order,last,expected)) return null;
  const refunded = last.isFullyRefunded;
  return {status:refunded && sub.status === "active" ? "refunded" : sub.status,access:!refunded && Date.parse(end)>Date.now(),end};
}

function projectState(order,remote,orderId) {
  if (remote.id !== orderId || remote.orderMerchantExternalId !== order.id ||
      remote.onetimeProduct?.id !== order.product_id || order.amount_usd !== 9) return null;
  const payment = remote.payments.find(p=>p.status==="succeeded");
  if (!payment || !validAmount(order,payment,9)) return null;
  if (payment.isFullyRefunded) return {status:"refunded"};
  return remote.status==="completed" ? {status:"paid"} : null;
}

function validAmount(order,last,expected) {
  const amount = last.snapshotAmountDetails;
  // Waffo reports the pre-discount subtotal (19) and the payable total (9).
  if (amount?.currency !== "USD") return false;
  const cents = value => /^\d+(?:\.\d{1,2})?$/.test(String(value)) ? Math.round(Number(value)*100) : NaN;
  const total = cents(amount.total);
  const tax = cents(amount.taxAmount ?? 0);
  if (!Number.isSafeInteger(tax) || !Number.isSafeInteger(total)) return false;
  const listPrice = order.offer === "intro" ? 19 : order.amount_usd;
  if (total !== expected * 100 && !(tax > 0 && total - tax === expected * 100 &&
      cents(amount.subtotal) === listPrice * 100)) return false;
  return true;
}
