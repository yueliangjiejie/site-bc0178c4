import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { DatabaseSync } from 'node:sqlite';
import { handleApi } from '../backend/api.mjs';
const code=ts.transpileModule(fs.readFileSync(new URL('../lib/site-events.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function browser({search='',webdriver=false,production=true,version,storage=new Map(),privacy=false}={}){
 const beacons=[],vendor=[];const location={pathname:'/builder/',search};
 const navigator={webdriver,globalPrivacyControl:privacy,sendBeacon:(url,b)=>{beacons.push({url,b});return true}};
 const window={location,navigator,gtag:(...a)=>vendor.push(a),sessionStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}};
 const exports={};vm.runInNewContext(code,{exports,window,navigator,location,URLSearchParams,Blob,process:{env:{NEXT_PUBLIC_SHIPSITE_VERSION_ID:version,NEXT_PUBLIC_BUILD_ENV:production?'production':'preview'}},crypto:globalThis.crypto});
 return {track:exports.track,beacons,vendor,store:storage,window};
}
async function payload(b,i=0){return JSON.parse(await b.beacons[i].b.text())}
test('untagged production counts, no storage or identifiers',async()=>{const b=browser();b.track('page_view',{entrance:true});const p=await payload(b);assert.equal(p.environment,'production');assert.equal(p.props.probe,undefined);assert.equal(p.sid,'');assert.equal(b.vendor.length,1);assert.equal(b.store.size,0)});
test('explicit QA, webdriver, preview and test-run property are excluded',async()=>{for(const [opts,props] of [[{search:'?shipsite_test=1'},{}],[{webdriver:true},{}],[{production:false},{}],[{},{test_run_id:'fixture'}]]){const b=browser(opts);b.track('task_complete',props);const p=await payload(b);assert.equal(p.environment,'test');assert.equal(p.props.probe,1);assert.equal(p.props.test_mode,true);assert.equal(p.props.test_run_id,undefined);assert.equal(b.vendor.length,0)}});
test('manual QA stays tagged after navigation in same tab, privacy signal sends nothing',async()=>{const a=browser({search:'?shipsite_test=1'});a.track('page_view');const b=browser({storage:a.store});b.track('export');assert.equal((await payload(b)).props.probe,1);const c=browser({privacy:true});c.track('page_view');assert.equal(c.beacons.length,0);assert.equal(c.vendor.length,0)});
test('aggregate count excludes synthetic marked rows with a valid production counterpart',async()=>{const db=new DatabaseSync(':memory:');const prepare=sql=>{const bind=(...args)=>({run:async()=>db.prepare(sql).run(...args),first:async()=>db.prepare(sql).get(...args),all:async()=>({results:db.prepare(sql).all(...args)})});return {...bind(),bind};};const DB={prepare,batch:async xs=>Promise.all(xs.map(x=>x.run()))};const env={DB};const api=(route,body)=>handleApi(new Request('https://indiewebdev.test'+route,body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{}),env);for(const body of [{environment:'production',props:{}},{environment:'test',props:{probe:1,test_mode:true}},{environment:'production',props:{probe:true}},{environment:'production',props:{test_mode:true}},{environment:'preview',props:{}}]) assert.equal((await api('/api/_site/events',{name:'task_complete',path:'/builder/',...body})).status,204);const a=await api('/api/_site/results-week');assert.equal(a.status,200);const result=await a.json();assert.equal(result.count,1)});
test('consultations keep the build marker and test exclusion without a visitor ID',async()=>{
  for(const version of ['git-175e389','ver_example']){
    const b=browser({version,production:false});
    b.track('consult_open',{source:'pricing_geo'});
    const row=await payload(b);
    assert.equal(row.props[version.startsWith('git-')?'release':'site_version_id'],version);
    assert.equal(row.props.source,'pricing_geo');
    assert.equal(row.props.probe,1);
    assert.equal(row.sid,'');
    assert.equal(b.vendor.length,0);
  }
});
test('a refused beacon falls back once to the same origin, no double send on success',async()=>{
  const b=browser();
  const sent=[];
  b.window.fetch=async (url,opts)=>sent.push({url,opts});
  b.track('draft_edited');
  assert.equal(sent.length,0);
  b.window.navigator.sendBeacon=()=>false;
  b.track('consult_received',{source:'home_builder',service:'launch'});
  assert.equal(sent.length,1);
  assert.equal(sent[0].url,'/api/_site/events');
  assert.equal(JSON.parse(sent[0].opts.body).name,'consult_received');
  assert.equal(sent[0].opts.keepalive,true);
});
