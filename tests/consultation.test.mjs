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
