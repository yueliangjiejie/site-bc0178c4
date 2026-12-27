import test from "node:test";
import assert from "node:assert/strict";
import {studio} from "../backend/studio.mjs";

const origin="https://iwd.test";
const spec={theme:0,brand:"Leaf",tagline:"Plant a garden",services:[{name:"Gardens"}],
  booking:{email:"private@example.com"},contact:{phone:"Not public"}};

function setup(){
  const db=new Map();
  const env={SHIPSITE_ENVIRONMENT:"preview",STUDIO_REVIEW:"1",MESSAGES:{
    put:async(k,v,opts)=>{if(opts?.onlyIf && db.has(k))return null;db.set(k,v);return {}},
    get:async k=>db.has(k)?{json:()=>JSON.parse(db.get(k))}:null,
    list:async({prefix,limit})=>({objects:[...db.keys()].filter(k=>k.startsWith(prefix)).slice(0,limit).map(key=>({key}))}),
    delete:async k=>db.delete(k)
  }};
  function client(){
    let cookie="";
    return async (data,path="/api/studio",source=origin)=>{
      const form=data instanceof URLSearchParams;
      const request=new Request(origin+path,{method:data?"POST":"GET",
        headers:{cookie,origin:source,"Content-Type":form?"application/x-www-form-urlencoded":"application/json"},
        body:form?data:data?JSON.stringify(data):undefined});
      const res=await studio(request,env,(s,id,plus)=>plus?"paid":"free");
      if(res.headers.has("Set-Cookie"))cookie=res.headers.get("Set-Cookie").split(";")[0];
      return {status:res.status,body:res.headers.get("Content-Type").includes("json")?await res.json():await res.text()};
    };
  }
  return {env,client};
}
const publish={op:"publish",spec,confirm:true};
const contact=()=>new URLSearchParams({submission:crypto.randomUUID(),email:"guest@example.com",name:"Trial",message:"Example"});
test("studio is isolated from production and requires a browser workspace and explicit publishing consent",async()=>{
  const {env,client}=setup(), run=client();
  assert.equal((await run(publish)).status,401);
  await run({op:"open"});
  assert.equal((await run({...publish,confirm:false})).status,400);
  assert.equal((await run(publish,undefined,"https://other.test")).status,403);
  env.SHIPSITE_ENVIRONMENT="production";
  assert.equal((await run(publish)).status,404);
});
test("only opted-in pages can be remixed and no private fields or form messages enter the template",async()=>{
  const {client}=setup(),a=client(),b=client();
  await a({op:"open"});await b({op:"open"});
  const {id}=(await a(publish)).body;
  assert.equal((await b()).body.community.length,0);
  await a({...publish,id,share:true});
  await b(contact(),"/s/"+id);
  const other=(await b()).body;
  assert.equal(other.sites.length,0);
  assert.equal(other.community.length,1);
  assert.doesNotMatch(JSON.stringify(other),/Not public|private@example|guest@example|owner/);
  for(const op of ["inbox","unpublish","publish","subscribe"])assert.equal((await b({...publish,id,op})).status,404);
  await a({op:"unpublish",id});
  assert.equal((await b()).body.community.length,0);
  assert.equal((await b(undefined,"/s/"+id)).status,404);
  assert.equal((await b(contact(),"/s/"+id)).status,404);
  assert.equal((await a({op:"inbox",id})).body.leads.length,1);
});
test("native form limits data to samples, deduplicates retries and routes to the right site",async()=>{
  const run=setup().client();
  await run({op:"open"});
  const {id}=(await run(publish)).body;
  const second=(await run(publish)).body.id;
  const form=contact();
  for(let i=0;i<2;i++)assert.equal((await run(form,"/s/"+id)).status,200);
  form.set("email","trial@other.test");
  assert.equal((await run(form,"/s/"+id)).status,400);
  assert.equal((await run({op:"inbox",id})).body.leads.length,1);
  assert.equal((await run({op:"inbox",id:second})).body.leads.length,0);
});
test("simulated per-site plan requires consent, renews and cancels independently",async()=>{
  const run=setup().client();
  await run({op:"open"});
  const {id}=(await run(publish)).body;
  const second=(await run(publish)).body.id;
  const account=async()=> (await run()).body.sites.find(s=>s.id===id);
  assert.equal((await run({op:"subscribe",id})).status,400);
  await run({op:"subscribe",id,confirm:true});
  const until=(await account()).until;
  assert.equal((await run(undefined,"/s/"+id)).body,"paid");
  assert.equal((await run(undefined,"/s/"+second)).body,"free");
  await run({op:"cycle",id});
  assert.equal((await account()).until,until+30*86400000);
  await run({op:"cancel",id});
  assert.equal((await account()).renew,false);
  assert.equal((await account()).plan,"plus");
  await run({op:"cycle",id});
  assert.equal((await account()).plan,"free");
});
