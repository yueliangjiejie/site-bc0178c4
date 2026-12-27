import { readSession, sha256Hex } from "./api.mjs";
const headers = { "Cache-Control":"no-store", "X-Robots-Tag":"noindex, nofollow", "X-Content-Type-Options":"nosniff", "Referrer-Policy":"same-origin" };
const json = (data, status=200, extra={}) => Response.json(data,{status,headers:{...headers,...extra}});
const error = (message,status=400) => json({error:message},status);
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const cut = (s,n=120) => typeof s==="string" ? s.trim().slice(0,n) : "";
function clean(data) {
  if (!data || !Number.isInteger(data.theme) || data.theme<0 || data.theme>5) return;
  const {brand, tagline, description, action, serviceArea, services, colors, structured, faqs}=data;
  if (!cut(brand) || !cut(tagline) || !Array.isArray(services) || !cut(services[0]?.name)) return;
  const color=(c,fallback)=>/^#[0-9a-f]{6}$/i.test(cut(c)) ? cut(c) : fallback;
  return {
    theme:data.theme, brand:cut(brand,80), tagline:cut(tagline,160), description:cut(description,800),
    serviceArea:cut(serviceArea), action:cut(action,45)||"Get in touch",
    colors:{background:color(colors?.background,"#f8f6ee"),text:color(colors?.text,"#142f28"),accent:color(colors?.accent,"#265143")},
    services:services.slice(0,8).filter(s=>cut(s?.name)).map(s=>({name:cut(s.name),body:cut(s.body,600)})),
    seoTitle:cut(data.seoTitle,65),seoDescription:cut(data.seoDescription,155),
    structured:structured===true, faqs:Array.isArray(faqs)?faqs.slice(0,8).map(f=>({q:cut(f?.q,180),a:cut(f?.a,900)})):[],
    contact:{phone:"",email:"",address:"",wechat:""},modules:{services:true,contact:false,inquiry:true},
    industry:"generic",heroArt:"studio"
  };
}


const days90=90*86400000;
const emailPattern=/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const missing=()=>error("Site not found.",404);
const stale=()=>error("This version has changed. Refresh My sites and review it again.",409);
const changed=result=>result.meta.changes>0;

// The recipient is taken only from the site's verified Google account.
// Keep visitor details and user-generated content out of the mail.
async function notify(env,site,token,origin){
  let result="failed";
  try {
    await env.INQUIRY_MAIL.send({
      from:"hello@indiewebdev.com",to:site.notify_email,
      subject:"[Indie Web Dev] New site inquiry · "+token.slice(0,12),
      text:"A visitor sent a message through your website. Sign in to read it in your private inbox.\n\n"+origin+"/studio/#inbox="+site.id+"\n\nReference: "+token.slice(0,12)
    });
    result="sent";
  } catch { /* The inbox remains the durable record. */ }
  await env.DB.prepare("UPDATE studio_inquiries SET delivery=? WHERE site_id=? AND id=?")
    .bind(result,site.id,token).run();
}

export async function studio(request,env,render,ctx){
  const url=new URL(request.url);
  const {pathname,origin}=url;
  const preview=env.SHIPSITE_ENVIRONMENT==="preview";
  if(!env.DB||url.protocol!=="https:"||(preview
    ? !env.STUDIO_QA_HOST || url.hostname!==env.STUDIO_QA_HOST
    : env.SHIPSITE_ENVIRONMENT!=="production" || url.hostname!=="indiewebdev.com"))return missing();
  const post=request.method==="POST";
  if(!post&&request.method!=="GET")return error("Unsupported method",405);
  if(post&&request.headers.get("Origin")!==origin)return error("Return to this site before submitting.",403);
  const length=Number(request.headers.get("Content-Length"));
  if(post&&(!length||length>32768))return error("Please check your submission size.",413);
  const now=Date.now(),cutoff=now-days90;
  const sql=(query,...args)=>env.DB.prepare(query).bind(...args);
  const rows=async(...args)=>(await sql(...args).all()).results;
  const id=pathname.split("/")[2];
  const publicPage=(body,status=200)=>new Response(body,{status,headers:{...headers,"Content-Type":"text/html; charset=utf-8",
    "Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"}});
  const reply=(title,text,status)=>publicPage(`<!DOCTYPE html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><main style="max-width:32rem;margin:15vh auto;padding:32px;font:18px/1.5 system-ui;color:#173e36"><h1>${title}</h1><p>${text}</p><a href="${pathname}">Back to the site</a></main></html>`,status);
  if(pathname.startsWith("/s/")){
    if(!uuid.test(id)||pathname!=="/s/"+id)return missing();
    const site=await sql("SELECT * FROM studio_sites WHERE id=? AND live=1",id).first();
    if(!site)return missing();
    if(!post)return publicPage(render(JSON.parse(site.spec),id,site.until_ms>now,site.review==="approved",crypto.randomUUID(),preview));
    if(!request.headers.get("Content-Type")?.startsWith("application/x-www-form-urlencoded"))return error("Unsupported form",415);
    const form=await request.formData();
    const token=cut(form.get("submission")), email=cut(form.get("email"),200), name=cut(form.get("name"),80), message=cut(form.get("message"),1800);
    if(!uuid.test(token)||form.get("company_url")||form.get("consent")!=="yes"||!emailPattern.test(email)||!name||!message||
      (preview&&!/@example\.(com|net|org)$/i.test(email)))return reply("Check your details","Enter a name, valid email and message, then confirm permission to share them."+ (preview?" Use an example.com email for testing.":""),400);
    const source=await sha256Hex(Math.floor(now/86400000)+"|"+(request.headers.get("CF-Connecting-IP")||"local"));
    const saved=await sql(`INSERT OR IGNORE INTO studio_inquiries(site_id,id,name,email,message,created,source_hash)
      SELECT ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM studio_sites WHERE id=? AND live=1 AND revision=?)
      AND (SELECT COUNT(*) FROM studio_inquiries WHERE source_hash=? AND created>?)<5
      AND (SELECT COUNT(*) FROM studio_inquiries WHERE site_id=? AND created>?)<40`,
      id,token,name,email,message,now,source,id,site.revision,source,now-600000,id,now-3600000).run();
    if(changed(saved)){
      ctx.waitUntil(notify(env,site,token,origin));
      ctx.waitUntil(sql("DELETE FROM studio_inquiries WHERE created<?",cutoff).run());
    }else if(!await sql("SELECT 1 FROM studio_inquiries WHERE site_id=? AND id=?",id,token).first()){
      return reply("Message not saved","Please refresh the page and try again later.",429);
    }
    return reply("Message received","Your inquiry was saved in this website owner’s inbox.",200);
  }
  const session=await readSession(request,env);
  const email=session?.email?.trim().toLowerCase();
  const owner=session?.sub&&emailPattern.test(email||"")&&!session.sub.startsWith("qa-")?session.sub:null;
  const reviewer=!!owner&&(preview ? await sha256Hex(email)===env.STUDIO_QA_REVIEWER : email===env.INQUIRY_OWNER?.trim().toLowerCase());
  const allowed=!!owner&&(!preview||reviewer);
  if(!post){
    const templates=await rows("SELECT id,spec FROM studio_sites WHERE live=1 AND review='approved' ORDER BY updated DESC LIMIT ?",100);
    const community=templates.map(s=>({id:s.id,spec:JSON.parse(s.spec)}));
    if(!allowed)return json({community,sites:[],signedIn:false,blocked:!!owner});
    await sql("DELETE FROM studio_inquiries WHERE created<?",cutoff).run();
    const mine=await rows(`SELECT id,spec,revision,live,review,renew,until_ms,
      (SELECT COUNT(*) FROM studio_inquiries WHERE site_id=s.id AND created>=?) AS count
      FROM studio_sites s WHERE owner=? ORDER BY updated DESC`,cutoff,owner);
    const sites=mine.map(s=>({id:s.id,spec:JSON.parse(s.spec),revision:s.revision,live:!!s.live,shared:s.review==="approved",
      review:s.review,plan:s.until_ms>now?"plus":"free",until:s.until_ms,renew:!!s.renew&&s.until_ms>now,count:s.count}));
    const review=reviewer?await rows("SELECT id,spec,revision,review FROM studio_sites WHERE live=1 AND review IN ('pending','approved') ORDER BY review DESC, updated ASC LIMIT ?",100):[];
    return json({signedIn:true,email,sites,community,reviewer,review:review.map(s=>({...s,spec:JSON.parse(s.spec)}))});
  }
  if(!allowed)return error("Sign in with Google to manage your sites.",401);
  const data=request.headers.get("Content-Type")?.startsWith("application/json")?await request.json().catch(()=>null):null;
  if(!data)return error("Invalid request");
  const key=data.id??crypto.randomUUID();
  if(typeof key!=="string"||!uuid.test(key))return missing();
  const {op}=data;
  if(op==="approve"||op==="reject"){
    if(!reviewer)return error("Reviewer access required.",403);
    if(typeof data.revision!=="string"||!uuid.test(data.revision))return stale();
    const result=await sql(`UPDATE studio_sites SET review=?,reviewed_at=? WHERE id=? AND revision=? AND live=1
      AND (review='pending' OR (review='approved' AND ?='reject'))`,op==="approve"?"approved":"rejected",now,key,data.revision,op).run();
    return changed(result)?json({ok:true}):stale();
  }
  const site=data.id?await sql("SELECT * FROM studio_sites WHERE id=? AND owner=?",key,owner).first():null;
  if(!site&&(data.id||op!=="publish"))return missing();
  if(op==="inbox"){
    const leads=await rows("SELECT id,name,email,message,created AS at,delivery FROM studio_inquiries WHERE site_id=? AND created>=? ORDER BY created DESC",key,cutoff);
    return json({leads});
  }
  if(op==="deleteLead"){
    if(data.confirm!==true||typeof data.lead!=="string"||!uuid.test(data.lead))return error("Confirm removal.");
    await sql("DELETE FROM studio_inquiries WHERE site_id=? AND id=?",key,data.lead).run();
    return json({ok:true});
  }
  if(op==="publish"){
    const spec=clean(data.spec);
    if(!spec||data.confirm!==true)return error("Review public content before publishing.");
    const revision=crypto.randomUUID(),review=data.share===true?"pending":"private";
    if(site){
      if(data.revision!==site.revision)return stale();
      const result=await sql(`UPDATE studio_sites SET spec=?,revision=?,notify_email=?,live=1,review=?,reviewed_at=NULL,updated=?
        WHERE id=? AND owner=? AND revision=?`,JSON.stringify(spec),revision,email,review,now,key,owner,data.revision).run();
      if(!changed(result))return stale();
    }else{
      const result=await sql(`INSERT INTO studio_sites(id,owner,notify_email,spec,revision,live,review,updated)
        SELECT ?,?,?,?,?,1,?,? WHERE (SELECT COUNT(*) FROM studio_sites WHERE owner=?)<8`,
        key,owner,email,JSON.stringify(spec),revision,review,now,owner).run();
      if(!changed(result))return error("This workspace holds up to eight sites.");
    }
    return json({id:key,revision});
  }
  if(op==="unpublish"){
    await sql("UPDATE studio_sites SET live=0,review='private',renew=0,revision=?,updated=? WHERE owner=? AND id=?",crypto.randomUUID(),now,owner,key).run();
    return json({ok:true});
  }
  if(op==="removeSite"&&data.confirm===true&&!site.live){
    const removed=await sql("DELETE FROM studio_sites WHERE id=? AND owner=? AND live=0",key,owner).run();
    return changed(removed)?json({ok:true}):stale();
  }
  // Simulation only. No order, entitlement or payment provider is touched.
  const period=30*86400000;
  let until=site.until_ms, renew=!!site.renew&&until>now;
  if(op==="subscribe"&&data.confirm===true&&site.live&&!renew){
    renew=true;if(until<=now)until=now+period;
  }else if(op==="cancel"&&renew)renew=false;
  else if(op==="cycle"&&until>now)until=renew?until+period:0;
  else return error("Check the selected site and plan.");
  const saved=await sql("UPDATE studio_sites SET until_ms=?,renew=? WHERE owner=? AND id=? AND live=1 AND until_ms=? AND renew=?",
    until,Number(renew),owner,key,site.until_ms,site.renew).run();
  return changed(saved)?json({id:key}):stale();
}
