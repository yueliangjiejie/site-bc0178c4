import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { handleApi } from '../backend/api.mjs';

function database() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8'));
  return {
    db, DB: { prepare(sql) {
      return { bind(...args) { return { run: () => db.prepare(sql).run(...args) }; } };
    } }
  };
}
const sample = { email:'trial@example.com', message:'Please help me launch my site', market:'Seattle',
  page:'/pricing/', service:'launch', source:'pricing_launch', submissionId:crypto.randomUUID() };
function post(env, form) {
  return handleApi(new Request('https://indiewebdev.test/api/contact',
    {method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify(form)}), env);
}
test('launch accepts no domain, stores the source and ignores a duplicate retry', async () => {
  const env = database();
  for (let n=0; n<2; n++) assert.equal((await (await post(env,sample)).json()).ok, true);
  const rows = env.db.prepare('SELECT path,payload FROM shipsite_contact_messages').all();
  assert.equal(rows.length,1);
  assert.equal(rows[0].path,'/pricing/');
  assert.equal(JSON.parse(rows[0].payload).source,'pricing_launch');
});
test('review requires a valid public web URL and market, preserves a valid request', async () => {
  const env = database();
  const review = {...sample,service:'geo',source:'geo_report',website:'https://example.com/services'};
  for (const change of [{website:''},{website:'mailto:example@example.com'},{market:' '},{email:'oops'},{submissionId:''}]) {
    assert.equal((await post(env,{...review,...change})).status,400);
  }
  assert.equal((await post(env,review)).status,200);
  const rows = env.db.prepare('SELECT payload FROM shipsite_contact_messages').all();
  assert.equal(rows.length,1);
  assert.equal(JSON.parse(rows[0].payload).website,review.website);
});
test('no false receipt on storage failure; retry and legacy contact still work', async () => {
  const response = await post({},sample);
  assert.equal(response.status,503);
  assert.equal((await response.json()).ok,false);
  const env=database();
  assert.equal((await post(env,sample)).status,200);
  assert.equal((await post(env,{email:sample.email,message:'General question'})).status,200);
  assert.equal(env.db.prepare('SELECT COUNT(*) n FROM shipsite_contact_messages').get().n,2);
});
test('bucket-only fallback uses a stable retry key',async()=>{
  const bucket=new Map();
  const env={MESSAGES:{put:(key,value)=>bucket.set(key,value)}};
  for(let n=0;n<2;n++) assert.equal((await post(env,sample)).status,200);
  assert.equal(bucket.size,1);
});
test('weekly action counts omit probes and keep stored inquiries separate', async () => {
  const {db,DB}=database();
  const insert=db.prepare("INSERT INTO shipsite_events(id,name,path,props,occurred_at,sid) VALUES (?, 'consult_open','/pricing/',?,?,'')");
  for (const props of [{},{probe:1},{environment:'test'},{test_mode:true}]) {
    insert.run(crypto.randomUUID(),JSON.stringify({environment:'production',source:'pricing_launch',...props}),new Date().toISOString());
  }
  await post({DB},sample);
  const [events,leads]=readFileSync(new URL('../scripts/conversion-week.sql',import.meta.url),'utf8').split(';');
  assert.equal(db.prepare(events).get().actions,1);
  assert.equal(db.prepare(leads).get().stored,1);
});

function inbox() {
  const sent = [], pending = [];
  const env = { ...database(), SHIPSITE_ENVIRONMENT:'production', INQUIRY_OWNER:'owner@example.com',
    INQUIRY_MAIL:{ async send(mail) { sent.push(mail); } } };
  const submit = form => handleApi(new Request('https://indiewebdev.com/api/contact',
    {method:'POST',body:JSON.stringify(form)}), env, {waitUntil(task){pending.push(task)}});
  return {env, sent, pending, submit};
}
test('notify only the owner once per saved launch or GEO request, even on retry',async()=>{
  const {sent,pending,submit}=inbox();
  for (const service of ['launch','geo']) {
    const form={...sample, service, submissionId:crypto.randomUUID(), website:'https://example.com',
      to:'visitor@example.com',subject:'untrusted',extra:'omit this'};
    for(let n=0;n<2;n++) assert.equal((await submit(form)).status,200);
  }
  await Promise.all(pending);
  assert.equal(sent.length,2);
  assert.match(sent[0].subject,/Launch/);
  assert.match(sent[1].subject,/GEO/);
  for(const mail of sent) {
    assert.equal(mail.to,'owner@example.com');
    assert.equal(mail.from,'hello@indiewebdev.com');
    assert.ok(mail.text.includes(sample.email) && mail.text.includes(sample.message));
    assert.doesNotMatch(JSON.stringify(mail),/untrusted|omit this|visitor@example/);
  }
});
test('no notification on invalid input, storage failure, or preview',async()=>{
  const {env,sent,pending,submit}=inbox();
  assert.equal((await submit({...sample,email:'invalid'})).status,400);
  env.SHIPSITE_ENVIRONMENT='preview';
  assert.equal((await submit(sample)).status,200);
  env.SHIPSITE_ENVIRONMENT='production';
  delete env.DB;
  assert.equal((await submit(sample)).status,503);
  await Promise.all(pending);
  assert.equal(sent.length,0);
});
test('mail failure cannot lose or reject a saved contact',async()=>{
  const {env,pending,submit}=inbox();
  env.INQUIRY_MAIL.send=async()=>{throw new Error('simulated delivery failure')};
  assert.equal((await submit({email:sample.email,message:'Please contact me'})).status,200);
  assert.equal(pending.length,1);
  await Promise.all(pending);
  assert.equal(env.db.prepare('SELECT COUNT(*) n FROM shipsite_contact_messages').get().n,1);
});
test('notify once on successful bucket fallback, skip duplicate conditional writes',async()=>{
  const {env,pending,sent,submit}=inbox();
  delete env.DB;
  let stored=false;
  env.MESSAGES={put:async (key,value,options)=>{
    assert.equal(options.onlyIf.etagDoesNotMatch,'*');
    if(stored) return null;
    stored=true;
    return {key};
  }};
  for(let n=0;n<2;n++) assert.equal((await submit(sample)).status,200);
  await Promise.all(pending);
  assert.equal(sent.length,1);
});

test('only production binds the inquiry sender and the destination stays out of source',()=>{
  const config=readFileSync(new URL('../wrangler.toml',import.meta.url),'utf8');
  assert.deepEqual(config.match(/^\[\[.*send_email\]\]$/gm),['[[env.production.send_email]]']);
  assert.match(config,/\[\[env\.production\.send_email\]\]\s+name = "INQUIRY_MAIL"\s+allowed_sender_addresses = \["hello@indiewebdev\.com"\]/);
  assert.doesNotMatch(config,/^INQUIRY_OWNER\s*=/m);
});
