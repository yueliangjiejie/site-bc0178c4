import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {studio} from "../backend/studio.mjs";
import {sha256Hex} from "../backend/api.mjs";

const origin="https://indiewebdev.com";
const spec={theme:0,brand:"Leaf",tagline:"Plant a garden",services:[{name:"Gardens"}],
  booking:{email:"private@example.com"},contact:{phone:"Not public"}};
const publish={op:"publish",spec,confirm:true};
const contact=()=>new URLSearchParams({submission:crypto.randomUUID(),email:"guest@example.org",name:"Trial",message:"My garden",consent:"yes"});

async function setup(){
  const db=new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys=ON");
  for(const file of ["0001_init","0008_studio"])db.exec(readFileSync(new URL("../migrations/"+file+".sql",import.meta.url),"utf8"));
  const sent=[];
  const env={SHIPSITE_ENVIRONMENT:"production",INQUIRY_OWNER:"review@example.org",
    INQUIRY_MAIL:{send:async mail=>{sent.push(mail)}},
    DB:{prepare:sql=>({bind:(...args)=>{
      const q=db.prepare(sql);
      return {run:async()=>({meta:q.run(...args)}),first:async()=>q.get(...args),all:async()=>({results:q.all(...args)})};
    }})}};
  async function client(sub,endpoint=origin){
    const token=crypto.randomUUID();
    if(sub)db.prepare("INSERT INTO shipsite_sessions VALUES (?,?,?,?,?,?)").run(crypto.randomUUID(),await sha256Hex(token),sub,sub+"@example.org",new Date(Date.now()+3600000).toISOString(),new Date().toISOString());
    return async (data,path="/api/studio",source=endpoint)=>{
      const form=data instanceof URLSearchParams;
      const body=form?data.toString():JSON.stringify(data);
      const request=new Request(endpoint+path,{method:data?"POST":"GET",headers:{
        Cookie:"shipsite_session="+token,Origin:source,"Content-Length":String(body?.length||0),
        "Content-Type":form?"application/x-www-form-urlencoded":"application/json"},body});
      const tasks=[];
      const res=await studio(request,env,(s,id,plus)=>plus?"plus":"free",{waitUntil:p=>tasks.push(p)});
      await Promise.all(tasks);
      return {status:res.status,body:res.headers.get("Content-Type").includes("json")?await res.json():await res.text()};
    };
  }
  return {client,env,db,sent,a:await client("alice"),b:await client("bob"),admin:await client("review"),guest:await client()};
}

test("Google sessions own sites across devices, not guest cookies, posted owner IDs or stale sessions",async()=>{
  const {a,b,guest,client,db}=await setup();
  assert.equal((await guest(publish)).status,401);
  assert.equal((await a({...publish,confirm:false})).status,400);
  assert.equal((await a(publish,undefined,"https://other.test")).status,403);
  const {id}=(await a({...publish,owner:"bob"})).body;
  assert.equal((await (await client("alice"))()).body.sites[0].id,id);
  assert.deepEqual((await b()).body.sites,[]);
  for(const op of ["publish","inbox","unpublish","subscribe","removeSite","deleteLead"])assert.equal((await b({...publish,id,op})).status,404);
  db.exec("UPDATE shipsite_sessions SET expires_at='2000-01-01'");
  assert.equal((await a({op:"inbox",id})).status,401);
});

test("moderation requires the reviewer and exact revision, updates reset approval and revocation is immediate",async()=>{
  const {a,b,admin,guest}=await setup();
  const entry=(await a({...publish,share:true})).body;
  await guest(contact(),"/s/"+entry.id);
  const approve={...entry,op:"approve"};
  assert.equal((await a(approve)).status,403);
  assert.equal((await guest()).body.community.length,0);
  const review=(await admin()).body.review;
  assert.equal(review.length,1);
  assert.doesNotMatch(JSON.stringify(review),/Not public|private@example|alice@|guest@|My garden/);
  assert.equal((await admin(approve)).status,200);
  assert.equal((await b()).body.community.length,1);
  const next=(await a({...publish,...entry,share:true})).body;
  assert.equal((await guest()).body.community.length,0);
  assert.equal((await admin(approve)).status,409);
  assert.equal((await admin({...next,op:"approve"})).status,200);
  await admin({...next,op:"reject"});
  assert.equal((await b()).body.community.length,0);
  assert.equal((await a()).body.sites[0].review,"rejected");
  await a({op:"unpublish",id:entry.id});
  assert.equal((await guest(undefined,"/s/"+entry.id)).status,404);
  assert.equal((await guest(contact(),"/s/"+entry.id)).status,404);
});

test("consented native submissions are saved once, email is private and routed only to the verified site owner",async()=>{
  const {a,guest,sent,db}=await setup();
  const {id}=(await a({...publish,notify_email:"other@example.org"})).body;
  const form=contact(),url="/s/"+id;
  form.delete("consent");
  assert.equal((await guest(form,url)).status,400);
  form.set("consent","yes");form.set("to","other@example.org");
  for(let i=0;i<2;i++)assert.equal((await guest(form,url)).status,200);
  assert.equal(sent.length,1);
  assert.equal(sent[0].to,"alice@example.org");
  assert.ok(sent[0].text.includes("/studio/#inbox="+id));
  assert.doesNotMatch(JSON.stringify(sent[0]),/guest@|My garden|Trial/);
  const leads=(await a({op:"inbox",id})).body.leads;
  assert.equal(leads.length,1);assert.equal(leads[0].delivery,"sent");
  assert.equal((await a({op:"deleteLead",id,lead:leads[0].id,confirm:true})).status,200);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM studio_inquiries").get().n,0);
});

test("mail outage retains inquiries, abuse limited, expired records removed and offline site removal cascades",async()=>{
  const {a,env,guest,db}=await setup();
  env.INQUIRY_MAIL.send=async()=>{throw Error("offline")};
  const {id}=(await a(publish)).body;
  for(let i=0;i<5;i++)assert.equal((await guest(contact(),"/s/"+id)).status,200);
  assert.equal((await guest(contact(),"/s/"+id)).status,429);
  assert.equal((await a({op:"inbox",id})).body.leads[0].delivery,"failed");
  db.exec("UPDATE studio_inquiries SET created=0");
  assert.equal((await a()).body.sites[0].count,0);
  await guest(contact(),"/s/"+id);
  await a({op:"unpublish",id});
  await a({op:"removeSite",id,confirm:true});
  assert.equal(db.prepare("SELECT COUNT(*) n FROM studio_inquiries").get().n,0);
});

test("preview is restricted to its exact host and operator, with example-only visitor details",async()=>{
  const {env,client,a}=await setup();
  env.SHIPSITE_ENVIRONMENT="preview";env.STUDIO_QA_HOST="qa.example.org";
  env.STUDIO_QA_REVIEWER=await sha256Hex("review@example.org");
  assert.equal((await a(publish)).status,404);
  assert.equal((await (await client("alice","https://qa.example.org"))(publish)).status,401);
  const reviewer=await client("review","https://qa.example.org");
  const {id}=(await reviewer(publish)).body;
  const form=contact();form.set("email","notallowed@different.test");
  assert.equal((await reviewer(form,"/s/"+id)).status,400);
  assert.equal((await reviewer(contact(),"/s/"+id)).status,200);
});

test("simulated per-site subscription consent, renewal and expiry stay separate from paid documents",async()=>{
  const {a,guest}=await setup();
  const {id}=(await a(publish)).body;
  const second=(await a(publish)).body.id;
  const account=async()=> (await a()).body.sites.find(s=>s.id===id);
  assert.equal((await a({op:"subscribe",id})).status,400);
  await a({op:"subscribe",id,confirm:true});
  const until=(await account()).until;
  assert.equal((await guest(undefined,"/s/"+id)).body,"plus");
  assert.equal((await guest(undefined,"/s/"+second)).body,"free");
  await a({op:"cycle",id});assert.equal((await account()).until,until+30*86400000);
  await a({op:"cancel",id});assert.equal((await account()).renew,false);
  await a({op:"cycle",id});assert.equal((await account()).plan,"free");
});
