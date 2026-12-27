import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { handleApi } from "../backend/api.mjs";

const origin = "https://indiewebdev.com";
const api = (path, env, init = {}) => handleApi(new Request(origin + "/api/" + path, init), env);
const account = { headers: { cookie: "shipsite_session=test", origin } };

function fixture() {
  const db = new DatabaseSync(":memory:");
  for (const name of readdirSync("migrations").filter(f => f.endsWith(".sql")).sort()) {
    db.exec(readFileSync("migrations/" + name, "utf8"));
  }
  const DB = {
    prepare(sql) {
      const stmt = db.prepare(sql);
      return { bind(...args) {
        return {
          first: () => stmt.get(...args), all: () => ({ results: stmt.all(...args) }),
          run: () => ({ meta: stmt.run(...args) }),
        };
      }};
    },
    batch(statements) {
      db.exec("BEGIN");
      try { const results = statements.map(s => s.run()); db.exec("COMMIT"); return results; }
      catch (error) { db.exec("ROLLBACK"); throw error; }
    },
  };
  db.prepare("INSERT INTO shipsite_sessions VALUES (?, ?, ?, ?, ?, ?)").run(
    "s",createHash("sha256").update("test").digest("hex"),"buyer","qa@example.com","2099-01-01","2026-01-01");
  return {db, DB};
}

test("the 9 USD offer is monthly only and checkout stays closed with credentials alone", async () => {
  const env = {SHIPSITE_ENVIRONMENT:"production", PAYMENT_MERCHANT_ID:"placeholder", PAYMENT_PRIVATE_KEY:"placeholder"};
  const {plans,offers} = await (await api("pay/plan",env)).json();
  assert.deepEqual(offers.intro_first_period.tier_ids,["pro"]);
  assert.equal(plans["pro-annual"].intro_price_usd,undefined);
  assert.deepEqual(Object.values(plans).map(p=>[p.price_usd,p.limits.cloud_proposals_per_month,p.checkout]),
    [[0,3,"disabled"],[9,undefined,"disabled"],[19,60,"disabled"],[190,60,"disabled"],[49,150,"disabled"],[490,150,"disabled"]]);
});

test("the account and generation endpoints expose the same metered quota", async () => {
  const env = fixture();
  const result = await api("expand/usage",env,account);
  assert.equal(result.status,200);
  assert.equal((await result.json()).limit,3);
  assert.equal((await api("expand",env,{...account,method:"POST",body:JSON.stringify({consent:true,summary:"An example of a cost report"})})).status,503);
});

import { generateKeyPairSync, sign } from "node:crypto";
const {publicKey,privateKey} = generateKeyPairSync("rsa",{modulusLength:2048});
const store = "STO_0RzdNjcaLIJqoy9u2gAQAV";
const sandbox = {
  WAFFO_TEST_PROJECT:"PROD_"+"8".repeat(22),
  WAFFO_STORE_ID:store, PAYMENT_PROVIDER:"waffo", SHIPSITE_ENVIRONMENT:"preview",
  PAYMENT_TEST_MERCHANT_ID:"MER_"+"1".repeat(22),
  PAYMENT_TEST_PRIVATE_KEY:privateKey.export({format:"pem",type:"pkcs8"}),
  WAFFO_TEST_INTRO_COUPON:"CPN_"+"1".repeat(22),
};
const catalog = ["pro","pro-annual","studio","studio-annual"].map((id,i)=>{
  const product = "PROD_"+String(i).repeat(22);
  sandbox["WAFFO_TEST_"+id.toUpperCase().replace("-","_")]=product;
  return {id:product,status:"active",billingPeriod:i%2?"yearly":"monthly",prices:[{currency:"USD",priceInfo:{amount:[19,190,49,490][i]}}]};
});

function mockWaffo(t,env) {
  process.env.WAFFO_WEBHOOK_TEST_PUBLIC_KEY=publicKey.export({format:"pem",type:"spki"});
  t.after(()=>{delete process.env.WAFFO_WEBHOOK_TEST_PUBLIC_KEY;});
  const receipt={};
  t.mock.method(globalThis,"fetch",async(url,options)=>{
    assert.equal(new URL(url).origin,"https://api.waffo.ai");
    const input=JSON.parse(options.body);
    let data;
    if (input.query?.includes("payments(filter:")) data={payments:receipt.matches ?? []};
    else if (input.query?.includes("onetimeProducts")) data={onetimeProducts:[{id:env.WAFFO_TEST_PROJECT,status:"active",prices:[{currency:"USD",priceInfo:{amount:"9.00"}}]}]};
    else if (input.query?.includes("onetimeOrder")) data={onetimeOrder:receipt.single};
    else if (input.query?.includes("subscriptionProducts")) data={subscriptionProducts:catalog,coupons:[{
      id:env.WAFFO_TEST_INTRO_COUPON,redeemable:true,status:"active",duration:"once",discountType:"fixed_amount",
      amountOff:[{currency:"USD",amount:"1000"}],productIds:[catalog[0].id],
    }]};
    else if (input.query?.includes("subscriptionOrder")) data={subscriptionOrder:receipt.sub};
    else if (url.endsWith("issue-session-token")) data={token:"fake",portalUrl:"https://pancake.waffo.ai/consumer/portal"};
    else if (url.endsWith("create-session")){
      receipt.request=input;
      data={sessionId:"test-session",checkoutUrl:"https://pancake.waffo.ai/checkout"};
    } else throw new Error("Unexpected upstream request");
    return Response.json({data});
  });
  receipt.notify = (eventType,id,overrides={})=>{
    const body=JSON.stringify({eventId:id,eventType,storeId:store,mode:"test",timestamp:new Date(Date.now()+id*1000).toISOString(),
      data:{orderId:"order",orderMerchantExternalId:receipt.request.orderMerchantExternalId,merchantProvidedBuyerIdentity:"buyer"},...overrides});
    const stamp=Date.now();
    const signature=sign("sha256",Buffer.from(stamp+"."+body),privateKey).toString("base64");
    return api("pay/webhook",env,{method:"POST",body,headers:{"x-waffo-signature":"t="+stamp+",v1="+signature}});
  };
  return receipt;
}

for(const [index,tier] of ["pro","pro-annual","studio","studio-annual"].entries()){
  test(tier+" signed checkout, duplicate, renewal, canceling and refund",async t=>{
    const env={...fixture(),...sandbox};
    const mock=mockWaffo(t,env);
    const checkout=()=>api("pay/checkout?plan="+tier,env,{...account,method:"POST",body:"renew="+tier});
    assert.equal((await api("pay/checkout?plan="+tier,env,{...account,method:"POST"})).status,400);
    assert.equal((await api("pay/checkout?plan="+tier,env,{...account,method:"POST",body:"renew=other"})).status,400);
    const plan=async()=> (await api("pay/plan",env,account)).json();
    assert.equal((await checkout()).status,303);
    assert.equal((await checkout()).status,409);
    assert.equal(mock.request.productId,catalog[index].id);
    assert.equal(mock.request.couponId,index===0?sandbox.WAFFO_TEST_INTRO_COUPON:undefined);
    assert.equal((await plan()).paid,false);
    const payment={id:"first",status:"succeeded",isFullyRefunded:false,createdAt:"2026-01-01",
      snapshotAmountDetails:{currency:"USD",subtotal:[19,190,49,490][index],total:[9,190,49,490][index]}};
    mock.sub={id:"order",storeId:store,testMode:true,merchantProvidedBuyerIdentity:"buyer",orderMerchantExternalId:mock.request.orderMerchantExternalId,status:"active",
      currentPeriodEnd:"2098-01-01",billingPeriod:catalog[index].billingPeriod,subscriptionProduct:{id:mock.request.productId},payments:[payment]};
    assert.equal((await api("pay/webhook",env,{method:"POST",body:"{}"})).status,401);
    assert.equal((await mock.notify("subscription.activated",1,{mode:"prod"})).status,403);
    assert.equal((await mock.notify("subscription.activated",1,{storeId:"other"})).status,403);
    payment.snapshotAmountDetails.currency="EUR";
    assert.equal((await mock.notify("subscription.activated",1)).status,409);
    payment.snapshotAmountDetails.currency="USD";
    assert.equal((await mock.notify("subscription.activated",1)).status,200);
    assert.equal((await mock.notify("subscription.activated",1)).status,200);
    assert.equal(env.db.prepare("SELECT COUNT(*) n FROM shipsite_webhook_events").get().n,1);
    assert.equal((await plan()).plan,tier);
    assert.equal((await plan()).introEligible,false);
    assert.equal((await checkout()).status,409);
    assert.equal((await api("pay/portal",env,account)).status,303);
    const usage=await (await api("expand/usage",env,account)).json();
    assert.equal(usage.limit,index<2?60:150);
    mock.sub.currentPeriodEnd="2099-01-01";
    mock.sub.payments.push({...payment,id:"renewal",createdAt:"2026-02-01",snapshotAmountDetails:{currency:"USD",total:[19,190,49,490][index]}});
    assert.equal((await mock.notify("subscription.renewed",2)).status,200);
    assert.match(env.db.prepare("SELECT current_period_end FROM shipsite_entitlements").get().current_period_end,/2099/);
    mock.sub.status="canceling";
    assert.equal((await mock.notify("subscription.canceling",3)).status,200);
    assert.equal((await plan()).paid,true);
    mock.sub.status="active";
    mock.sub.payments[1].isFullyRefunded=true;
    assert.equal((await mock.notify("refund.succeeded",4)).status,200);
    assert.equal((await plan()).paid,false);
    assert.equal((await plan()).subscription,true);
    assert.equal((await checkout()).status,409);
    assert.equal((await api("pay/portal",env,account)).status,303);
    mock.sub.status="canceled";
    assert.equal((await mock.notify("subscription.canceled",5)).status,200);
    assert.equal((await plan()).paid,false);
    assert.equal((await checkout()).status,303);
    assert.equal(mock.request.couponId,undefined);
  });
}

test("failed generation costs zero, last monthly slot is atomic and past work survives cancellation",async t=>{
  const env={...fixture(),LLM_API_KEY:"fixture-only"};
  const month=new Date().toISOString().slice(0,7);
  const body=JSON.stringify({consent:true,calc:{biz:"independent studio",lines:["USD 12"]}});
  const expand=()=>api("expand",env,{...account,method:"POST",body});
  env.db.exec("INSERT INTO shipsite_entitlements VALUES('s','buyer','pro','active','2099-01-01','2026-01-01')");
  env.db.prepare("INSERT INTO usage_counters VALUES('','buyer',?,59,'2026-01-01')").run(month);
  let failure=true;
  t.mock.method(globalThis,"fetch",async()=>failure?new Response(null,{status:502}):
    Response.json({choices:[{message:{content:"Test document. ".repeat(20)},finish_reason:"stop"}]}));
  assert.equal((await expand()).status,502);
  failure=false;
  const results=await Promise.all([expand(),expand()]);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,429]);
  const {document_id}=await results.find(r=>r.ok).json();
  assert.equal((await (await api("pay/plan",env,account)).json()).used.cloud_proposals_per_month,60);
  assert.equal(env.db.prepare("SELECT COUNT(*) n FROM documents").get().n,1);
  env.db.exec("UPDATE shipsite_entitlements SET status='inactive'");
  assert.equal((await api("expand/"+document_id,env,account)).status,200);
  assert.equal((await api("expand/"+document_id,env)).status,401);
  assert.equal((await expand()).status,429);
});

test("no access across accounts and no checkout on origin mismatch or product price drift",async t=>{
  const env={...fixture(),...sandbox};
  const mock=mockWaffo(t,env);
  assert.equal((await api("pay/checkout?plan=pro",env,{method:"POST"})).status,403);
  const price=catalog[0].prices[0].priceInfo;
  price.amount=190;
  try {assert.equal((await api("pay/checkout?plan=pro",env,{...account,method:"POST",body:"renew=pro"})).status,502);}
  finally {price.amount=19;}
  assert.equal(mock.request,undefined);
  env.db.exec("INSERT INTO documents VALUES('other','another',NULL,'private','2026-01-01')");
  assert.equal((await api("expand/other",env,account)).status,403);
});

test("bilingual price cards include one project and four subscriptions",()=>{
  for (const lang of ["","zh-"]){
    const pricing=JSON.parse(readFileSync("content/"+lang+"pricing.json","utf8"));
    const items=pricing.sections.find(s=>s.id==="plans").items;
    assert.deepEqual(items.map(p=>p.checkout),[undefined,"project","pro","pro-annual","studio","studio-annual"]);
    for(const [i,amount] of [0,9,19,190,49,490].entries())assert.ok(items[i].body.includes("US$"+amount));
  }
});

test("Studio labels are owner-only. Cancellation preserves history without new edits.", async()=>{
  const env=fixture();
  env.db.exec("INSERT INTO documents VALUES ('a','buyer',NULL,'own','2026-01-01'),('b','other',NULL,'private','2026-01-02')");
  const save=id=>api("expand/history",env,{...account,method:"POST",body:JSON.stringify({id,client:"Studio A"})});
  assert.equal((await save("a")).status,403);
  env.db.exec("INSERT INTO shipsite_entitlements VALUES('s','buyer','studio-annual','active','2099-01-01','2026-01-01')");
  assert.equal((await save("b")).status,404);
  assert.equal((await save("a")).status,200);
  env.db.exec("UPDATE shipsite_entitlements SET status='inactive'");
  assert.equal((await save("a")).status,403);
  const history=await (await api("expand/history",env,account)).json();
  assert.equal(history.studio,false);
  assert.equal(history.documents.length,1);
  assert.equal(history.documents[0].client,"Studio A");
});

test("return-page recovery requires a matched successful Waffo payment and subscriber",async t=>{
  const env={...fixture(),...sandbox};
  const mock=mockWaffo(t,env);
  const refresh=()=>api("pay/refresh",env,{...account,method:"POST",body:JSON.stringify({paid:true,plan:"studio"})});
  assert.equal((await refresh()).status,204);
  await api("pay/checkout?plan=pro",env,{...account,method:"POST",body:"renew=pro"});
  assert.equal((await refresh()).status,202);
  const ref=mock.request.orderMerchantExternalId;
  mock.matches=[{orderId:"order",status:"succeeded",orderMerchantExternalId:ref}];
  mock.sub={id:"order",status:"active",orderMerchantExternalId:ref,storeId:store,testMode:true,
    merchantProvidedBuyerIdentity:"other",subscriptionProduct:{id:catalog[0].id},billingPeriod:"monthly",
    currentPeriodEnd:"2099-01-01",payments:[{status:"succeeded",isFullyRefunded:false,snapshotAmountDetails:{currency:"USD",subtotal:"19.00",total:"9.00"}}]};
  assert.equal((await refresh()).status,403);
  mock.sub.merchantProvidedBuyerIdentity="buyer";
  assert.equal((await refresh()).status,200);
  assert.equal((await refresh()).status,204);
  assert.equal((await (await api("pay/plan",env,account)).json()).plan,"pro");
  assert.equal(env.db.prepare("SELECT COUNT(*) n FROM shipsite_webhook_events").get().n,0);
});

test("Free, Pro and Studio enforce their saved plan caps",async()=>{
  const env=fixture();
  const save=()=>api("saved-plans",env,{...account,method:"POST",body:"{}"});
  assert.equal((await save()).status,403);
  env.db.exec("INSERT INTO shipsite_entitlements VALUES('s','buyer','pro','active','2099-01-01','2026-01-01')");
  for(let i=0;i<100;i++)assert.equal((await save()).status,200);
  assert.equal((await save()).status,403);
  env.db.exec("UPDATE shipsite_entitlements SET plan='studio'");
  assert.equal((await save()).status,200);
  assert.equal((await (await api("saved-plans",env,account)).json()).plans.length,101);
  env.db.exec("UPDATE shipsite_entitlements SET current_period_end='2020-01-01'");
  assert.equal((await save()).status,403);
});

test("preview uses the document binding, preserves budget rows and meters only delivered documents",async()=>{
  const line="Domain US$12, source: https://example.com/domain, retrieved 2026-12-01";
  const body=JSON.stringify({consent:true,calc:{biz:"小型工作室",lines:[line]},extra:"销售阳台园艺套装"});
  let calls=0;
  const env={...fixture(),...sandbox,DOCUMENT_AI:{async run(model,input){
    calls++;
    assert.match(model,/^@cf\//);
    assert.ok(input.max_tokens<=2000);
    assert.equal(input.response_format.type,"json_schema");
    if(calls===1) return {response:{scope:"缺少小节".repeat(80)}};
    return {response:{scope:": 独立站".repeat(70),features:"：\n展示产品",technical:"支持移动设备",budget:"错误报价",launch:"核实价格后发布。"}};
  }}};
  const expand=()=>api("expand",env,{...account,method:"POST",body});
  assert.equal((await (await api("pay/status",env)).json()).documentsReady,true);
  assert.equal((await expand()).status,502);
  assert.equal((await (await api("expand/usage",env,account)).json()).used,0);
  const result=await (await expand()).json();
  assert.equal(result.engine,"workers-ai");
  assert.equal(result.used,1);
  assert.ok(result.text.includes("销售阳台园艺套装"));
  assert.ok(result.text.includes("功能清单\n展示产品"));
  assert.ok(result.text.includes(line) && !result.text.includes("错误报价"));
  assert.equal((await (await api("expand/"+result.document_id,env,account)).json()).text,result.text);
  env.db.exec("INSERT INTO shipsite_entitlements VALUES('s','buyer','pro','active','2099-01-01','2026-01-01')");
  for(let i=0;i<4;i++) assert.equal((await expand()).status,200);
  assert.equal((await expand()).status,503);
  assert.equal(calls,6);
  env.SHIPSITE_ENVIRONMENT="production";
  assert.equal((await (await api("pay/status",env)).json()).documentsReady,false);
  assert.equal((await expand()).status,503);
  assert.equal(calls,6);
});

test("Google callback requires matching state and a verified account, then restores checkout",async t=>{
  const env={...fixture(),...sandbox,DOCUMENT_AI:{},GOOGLE_CLIENT_ID:"test-id",GOOGLE_CLIENT_SECRET:"test-only"};
  const next="/zh/pricing/#pro";
  const start=await api("auth/google/start?next="+encodeURIComponent(next),env);
  const location=new URL(start.headers.get("location"));
  assert.equal(location.host,"accounts.google.com");
  assert.equal(location.searchParams.get("redirect_uri"),origin+"/api/auth/google/callback");
  const cookie=start.headers.getSetCookie().map(c=>c.split(";")[0]).join("; ");
  const callback=state=>api("auth/google/callback?code=sample&state="+state,env,{headers:{cookie}});
  assert.equal((await callback("expired")).status,400);
  let verified=false;
  t.mock.method(globalThis,"fetch",async (url,opts)=>{
    if(url==="https://oauth2.googleapis.com/token"){
      assert.equal(opts.body.get("redirect_uri"),location.searchParams.get("redirect_uri"));
      return Response.json({access_token:"fixture"});
    }
    assert.equal(url,"https://openidconnect.googleapis.com/v1/userinfo");
    return Response.json({sub:"sample-google-user",email:"buyer@example.com",email_verified:verified});
  });
  assert.equal((await callback(location.searchParams.get("state"))).status,403);
  verified=true;
  const success=await callback(location.searchParams.get("state"));
  assert.equal(success.headers.get("location"),next);
  const session=success.headers.getSetCookie().find(c=>c.startsWith("shipsite_session="));
  assert.match(session,/HttpOnly; Secure; SameSite=Lax/);
  const plan=await (await api("pay/plan",env,{headers:{cookie:session.split(";")[0]}})).json();
  assert.ok(plan.signedIn && !plan.paid);
  assert.match(plan.user.email,/^qa-[a-f0-9]{32}@example.com$/);
  assert.equal(plan.limits.cloud_proposals_per_month,3);
});

const safetyEnv={SHIPSITE_ENVIRONMENT:"production",DOCUMENT_MODEL:"glm-4.7-flash",ZHIPU_API_KEY:"fixture",
  PAYMENT_MERCHANT_ID:sandbox.PAYMENT_TEST_MERCHANT_ID,PAYMENT_PRIVATE_KEY:sandbox.PAYMENT_TEST_PRIVATE_KEY,
  PAYMENT_PROVIDER:"waffo",WAFFO_STORE_ID:store};
test("production uses only the dedicated free GLM endpoint and charges once for a complete document",async t=>{
  const env={...fixture(),...safetyEnv,OPENROUTER_API_KEY:"never-use"};
  const row="平台 US$348 https://www.shopify.com/pricing 2026-12-19";
  const body=JSON.stringify({consent:true,calc:{biz:"零售",lines:[row]},extra:"门店自提"});
  const generate=()=>api("expand",env,{...account,method:"POST",body});
  let calls=0;
  t.mock.method(globalThis,"fetch",async(url,options)=>{
    if(url.endsWith("/scan-prompt"))return Response.json({data:{action:"allow",requestId:"REQ_OK"}});
    calls++;
    assert.equal(url,"https://open.bigmodel.cn/api/paas/v4/chat/completions");
    assert.equal(options.redirect,"manual");
    assert.equal(options.headers.authorization,"Bearer fixture");
    const input=JSON.parse(options.body);
    assert.equal(input.model,"glm-4.7-flash");
    assert.equal(input.thinking.type,"disabled");
    assert.equal(input.response_format.type,"json_object");
    assert.ok(!options.body.includes("qa@example.com"));
    const content=JSON.stringify({scope:"北美".repeat(105),features:"自提",technical:"手机端",launch:"上线测试"});
    return Response.json({choices:[{finish_reason:calls===1?"length":"stop",message:{content}}]});
  });
  assert.equal((await generate()).status,502);
  assert.equal((await (await api("expand/usage",env,account)).json()).used,0);
  const result=await (await generate()).json();
  assert.equal(result.engine,"zhipu");
  assert.equal(result.used,1);
  assert.ok(result.text.includes(row)&&result.text.includes("门店自提"));
  env.DOCUMENT_MODEL="other";
  assert.equal((await generate()).status,503);
  env.DOCUMENT_MODEL="glm-4.7-flash";
  delete env.ZHIPU_API_KEY;
  assert.equal((await generate()).status,503);
  assert.equal(calls,2);
});

test("live catalog stays closed without explicit approval, model, Google and live coupon",async()=>{
  const env={...fixture(),SHIPSITE_ENVIRONMENT:"production",WAFFO_STORE_ID:store,PAYMENT_PROVIDER:"waffo",
    PAYMENT_MERCHANT_ID:"fixture",PAYMENT_PRIVATE_KEY:"fixture",ZHIPU_API_KEY:"fixture",DOCUMENT_MODEL:"glm-4.7-flash",
    GOOGLE_CLIENT_ID:"fixture",GOOGLE_CLIENT_SECRET:"fixture",WAFFO_LIVE_INTRO_COUPON:"CPN_"+"7".repeat(22)};
  for(const [k,v] of Object.entries(sandbox))if(k.startsWith("WAFFO_TEST_")&&!k.endsWith("COUPON"))env[k.replace("_TEST_","_LIVE_")]=v;
  const state=async()=> (await api("pay/status",env)).json();
  assert.equal((await state()).enabled,false);
  assert.equal((await api("pay/checkout?plan=pro",env,{...account,method:"POST",body:"renew=pro"})).status,503);
  env.WAFFO_LIVE_ENABLED="true";
  assert.equal((await state()).products.length,5);
  for(const k of ["ZHIPU_API_KEY","GOOGLE_CLIENT_SECRET","WAFFO_LIVE_INTRO_COUPON","WAFFO_LIVE_STUDIO"]){
    const v=env[k];delete env[k];assert.equal((await state()).enabled,false);env[k]=v;
  }
});

test("Waffo separately added tax must reconcile exactly with the plan and discount",async()=>{
  const {subscriptionState}=await import("../backend/waffo.mjs");
  const order={id:"a",product_id:"p",tier:"pro",offer:"intro",amount_usd:9};
  const amount={currency:"USD",subtotal:"19.00",total:"9.90",taxAmount:"0.90"};
  const sub={id:"b",orderMerchantExternalId:"a",subscriptionProduct:{id:"p"},status:"active",billingPeriod:"monthly",currentPeriodEnd:"2099-01-01",
    payments:[{status:"succeeded",snapshotAmountDetails:amount}]};
  assert.equal(subscriptionState(order,sub,"b")?.access,true);
  amount.total="9.89";
  assert.equal(subscriptionState(order,sub,"b"),null);
  amount.taxAmount="-0.11";
  assert.equal(subscriptionState(order,sub,"b"),null);
});

test("temporary free GLM throttling retries once without switching model or charging quota",async t=>{
  const env={...fixture(),...safetyEnv};
  let calls=0;
  t.mock.method(globalThis,"fetch",async(url,options)=>{
    if(url.endsWith("/scan-prompt"))return Response.json({data:{action:"allow",requestId:"REQ_OK"}});
    assert.equal(JSON.parse(options.body).model,"glm-4.7-flash");
    calls++;
    return new Response(null,{status:429,headers:{"retry-after":"1"}});
  });
  const result=await api("expand",env,{...account,method:"POST",body:JSON.stringify({consent:true,calc:{biz:"零售"}})});
  assert.equal(calls,2);
  assert.equal(result.status,503);
  assert.equal((await result.json()).error,"model_busy");
  assert.equal((await (await api("expand/usage",env,account)).json()).used,0);
});

test("Waffo safety checks gate production input and output before saving or metering",async t=>{
  const env={...fixture(),...safetyEnv};
  const body=JSON.stringify({consent:true,calc:{biz:"阳台花园"},extra:"手机端库存"});
  const generate=()=>api("expand",env,{...account,method:"POST",body});
  const actions=["review","block","allow","allow"];
  let modelCalls=0,checks=0;
  t.mock.method(globalThis,"fetch",async(url,opts)=>{
    if(url==="https://api.waffo.ai/v1/actions/verification/scan-prompt"){
      const prompt=JSON.parse(opts.body).prompt;
      assert.ok(prompt.includes("手机端库存")&&!prompt.includes("qa@example.com"));
      return Response.json({data:{action:actions.shift(),requestId:"REQ_"+(++checks)}});
    }
    assert.equal(url,"https://open.bigmodel.cn/api/paas/v4/chat/completions");
    modelCalls++;
    return Response.json({choices:[{finish_reason:"stop",message:{content:JSON.stringify({
      scope:(modelCalls===1?"深度伪造":"移动端").repeat(75),features:"手机端库存",technical:"响应式",budget:"待定",launch:"上线测试"})}}]});
  });
  assert.equal((await generate()).status,503);
  assert.equal((await generate()).status,422);
  assert.equal(modelCalls,0);
  assert.equal((await generate()).status,422);
  assert.equal(modelCalls,1);
  assert.equal((await (await api("expand/usage",env,account)).json()).used,0);
  assert.equal(env.db.prepare("SELECT count(*) n FROM documents").get().n,0);
  const success=await (await generate()).json();
  assert.equal(success.used,1);
  const log=env.db.prepare("SELECT * FROM document_checks WHERE document_id=?").get(success.document_id);
  assert.equal(log.input_id,"REQ_4");
  assert.equal(log.output_id,"local-v1-allow");
});

test("anonymous clients cannot obtain extra documents and consent is mandatory before screening",async t=>{
  const env={...fixture(),...safetyEnv};
  const post={method:"POST",body:JSON.stringify({calc:{biz:"Retail"}})};
  const send=t.mock.method(globalThis,"fetch",()=>{throw Error("No transmission expected")});
  for (const path of ["expand","proposal"]) assert.equal((await api(path,env,post)).status,401);
  assert.equal((await api("expand/usage",env)).status,200);
  assert.equal((await (await api("expand/usage",env)).json()).limit,0);
  assert.equal((await api("expand",env,{...account,...post})).status,403);
  assert.equal(send.mock.callCount(),0);
});

test("project pack, verified charge, concurrent redemption, re-download and refund without subscription", async t=>{
  const env={...fixture(),...sandbox,DOCUMENT_AI:{async run(){return {response:{scope:"产品".repeat(110),features:"库存同步\n门店自提",technical:"移动端",budget:"待定",launch:"测试"}}}}};
  const mock=mockWaffo(t,env);
  const generate=()=>api("expand",env,{...account,method:"POST",body:JSON.stringify({consent:true,useProject:true,calc:{biz:"花园"}})});
  assert.equal((await generate()).status,409);
  assert.equal((await api("pay/checkout?plan=project",env,{...account,method:"POST"})).status,303);
  assert.equal(mock.request.couponId,undefined);
  assert.equal(mock.request.productId,env.WAFFO_TEST_PROJECT);
  const payment={status:"succeeded",isFullyRefunded:false,snapshotAmountDetails:{currency:"USD",subtotal:"9",total:"8"}};
  mock.single={id:"order",status:"completed",storeId:store,testMode:true,merchantProvidedBuyerIdentity:"buyer",
    orderMerchantExternalId:mock.request.orderMerchantExternalId,onetimeProduct:{id:env.WAFFO_TEST_PROJECT},payments:[payment]};
  const paid=()=>mock.notify("order.completed",1);
  assert.equal((await paid()).status,409);
  payment.snapshotAmountDetails.total="9.00";
  assert.equal((await paid()).status,200);
  assert.equal((await paid()).status,200);
  const plan=async()=> (await api("pay/plan",env,account)).json();
  assert.equal((await plan()).packs,1);
  assert.equal((await plan()).subscription,false);
  assert.equal((await plan()).introEligible,true);
  const result=await Promise.all([generate(),generate()]);
  assert.deepEqual(result.map(r=>r.status).sort(),[200,409]);
  const doc=await result.find(r=>r.ok).json();
  assert.match(doc.pack.csv,/门店自提/);
  assert.match(doc.pack.extra,/验收记录/);
  assert.equal((await plan()).packs,0);
  assert.equal((await plan()).used.cloud_proposals_per_month,0);
  const read=async()=> (await api("expand/"+doc.document_id,env,account)).json();
  assert.deepEqual((await read()).pack,doc.pack);
  payment.isFullyRefunded=true;
  assert.equal((await mock.notify("refund.succeeded",2)).status,200);
  assert.equal((await read()).pack,null);
  assert.equal((await plan()).subscription,false);
});

test("free account gets three successful basic briefs without paid downloads",async t=>{
  const env={...fixture(),LLM_API_KEY:"fixture-only"};
  t.mock.method(globalThis,"fetch",async()=>Response.json({choices:[{message:{content:"Test document. ".repeat(20)},finish_reason:"stop"}]}));
  const generate=()=>api("expand",env,{...account,method:"POST",body:JSON.stringify({consent:true,calc:{biz:"test"}})});
  for(let i=1;i<=3;i++) {
    const d=await (await generate()).json();
    assert.equal(d.used,i);assert.equal(d.pack,null);
  }
  assert.equal((await generate()).status,429);
});

test("only a verified matching Google principal can activate a non-renewable 14-day Studio review",async t=>{
  const env={...fixture(),SHIPSITE_ENVIRONMENT:"production",GOOGLE_CLIENT_ID:"test-id",GOOGLE_CLIENT_SECRET:"test-only"};
  env.db.exec("INSERT INTO reviewer_access(email,activate_by) VALUES('review@example.com','2099-01-01')");
  let email="other@example.com", verified=true;
  t.mock.method(globalThis,"fetch",async url=>Response.json(url.includes("oauth2.")?{access_token:"fixture"}:
    {sub:"sample-reviewer",email,email_verified:verified}));
  const login=async()=>{
    const start=await api("auth/google/start",env);
    const cookie=start.headers.getSetCookie().map(c=>c.split(";")[0]).join("; ");
    const state=new URL(start.headers.get("location")).searchParams.get("state");
    const success=await api("auth/google/callback?code=test&state="+state,env,{headers:{cookie}});
    if(!success.headers.has("location"))return success.status;
    const key=success.headers.getSetCookie().find(c=>c.startsWith("shipsite_session="));
    return (await api("pay/plan",env,{headers:{cookie:key.split(";")[0]}})).json();
  };
  assert.equal((await login()).paid,false);
  email="review@example.com";verified=false;
  assert.equal(await login(),403);
  verified=true;
  const plan=await login();
  assert.equal(plan.plan,"studio");assert.equal(plan.limits.cloud_proposals_per_month,150);
  assert.ok(Math.abs(Date.parse(plan.trialUntil)-Date.now()-14*86400000)<3000);
  assert.equal((await login()).trialUntil,plan.trialUntil);
  env.db.exec("UPDATE reviewer_access SET expires_at='2026-01-01'");
  assert.equal((await login()).paid,false);
  assert.equal(env.db.prepare("SELECT COUNT(*) n FROM shipsite_orders").get().n,0);
});
