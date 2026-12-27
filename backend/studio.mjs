// Review-only sites. Keep demo submissions completely separate from operator inquiries.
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

export async function studio(request,env,render) {
  if (env.SHIPSITE_ENVIRONMENT!=="preview" || env.STUDIO_REVIEW!=="1" || !env.MESSAGES) return error("Not available",404);
  const url=new URL(request.url);
  const {pathname}=url;
  const post=request.method==="POST";
  if (!post && request.method!=="GET") return error("Unsupported method",405);
  if (post && request.headers.get("Origin")!==url.origin) return error("Open the preview first.",403);
  if (post && Number(request.headers.get("Content-Length")||0)>32768) return error("Please shorten your text.",413);
  const store=env.MESSAGES;
  const prefix="studio-review/v1/";
  const read=async key=>(await store.get(prefix+key))?.json();
  const write=(key,data,opts)=>store.put(prefix+key,JSON.stringify(data),opts);
  const list=async (path,limit)=>(await store.list({prefix:prefix+path,limit})).objects;
  const records=async (path,limit)=>Promise.all((await list(path,limit)).map(async o=>(await store.get(o.key))?.json()));
  const siteKey=id=>"sites/"+id;
  const notFound=()=>error("This site is unavailable.",404);
  const now=Date.now();
  const publicPage=(body,status=200)=>new Response(body,{status,headers:{...headers,"Content-Type":"text/html; charset=utf-8",
    "Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"}});
  const reply=(title,text,status)=>publicPage(`<!DOCTYPE html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><main style="max-width:32rem;margin:15vh auto;padding:32px;font:18px/1.5 system-ui;color:#173e36"><h1>${title}</h1><p>${text}</p><a href="${pathname}">Back to the site</a></main></html>`,status);
  const id=pathname.split("/")[2];
  if (pathname.startsWith("/s/")) {
    if (!uuid.test(id)||pathname!=="/s/"+id) return notFound();
    const site=await read(siteKey(id));
    if (!site?.live) return notFound();
    if (!post) return publicPage(render(site.spec,id,site.plan==="plus" && site.until>now,site.shared,crypto.randomUUID()));
    if (!request.headers.get("Content-Type")?.startsWith("application/x-www-form-urlencoded")) return error("Unsupported form",415);
    const form=await request.formData();
    const email=cut(form.get("email"),200),name=cut(form.get("name"),80),message=cut(form.get("message"),1800);
    const token=cut(form.get("submission"));
    if (!uuid.test(token)||form.get("company_url")||!name||!message||!/^[^\s@]+@example\.(com|org|net)$/i.test(email)) {
      return reply("Check your details","For this demo, enter a name, an example.com email and a message.",400);
    }
    const inbox="inbox/"+id+"/";
    if ((await list(inbox,50)).length>=50) return reply("Demo inbox full","This preview has reached its test limit.",429);
    await write(inbox+token,{name,email,message,at:now},{onlyIf:{etagDoesNotMatch:"*"}});
    return reply("Message received","Saved to this demo site’s inbox. No email was sent.",200);
  }
  const owner=request.headers.get("Cookie")?.match(/(?:^|;\s*)iwd_review=([^;]+)/)?.[1];
  const valid=owner && uuid.test(owner) && await read("owners/"+owner);
  const data=post && request.headers.get("Content-Type")?.startsWith("application/json") ? await request.json().catch(()=>null) : null;
  if(post && !data) return error("Invalid request");
  if (pathname==="/api/studio" && data?.op==="open" && !valid) {
    const token=crypto.randomUUID();
    await write("owners/"+token,{created:now});
    return json({ok:true},200,{"Set-Cookie":"iwd_review="+token+"; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800"+(url.protocol==="https:"?"; Secure":"")});
  }
  if (!valid) return error("Reopen the studio to start a private preview.",401);
  if (data?.op==="open") return json({ok:true});
  const owned=async()=> (await records("mine/"+owner+"/",10)).filter(Boolean);
  if (!post) {
    const mine=await owned();
    const sites=await Promise.all(mine.map(async key=>{
      const site=await read(siteKey(key));
      if (!site || site.owner!==owner) return;
      const {owner:_,...visible}=site;
      if(visible.until<=now) {visible.plan="free";visible.renew=false;}
      return {...visible,count:(await list("inbox/"+key+"/",50)).length};
    }));
    const catalog=await records("shared/",48);
    const community=await Promise.all(catalog.filter(Boolean).map(async key=>{
      const s=await read(siteKey(key));
      if (s?.live && s.shared) return {id:key,spec:s.spec};
    }));
    return json({sites:sites.filter(Boolean),community:community.filter(Boolean)});
  }
  const existing=data.id;
  if(existing!==undefined&&(typeof existing!=="string"||!uuid.test(existing))) return notFound();
  const key=existing||crypto.randomUUID();
  let site=existing?await read(siteKey(key)):null;
  if(existing&&site?.owner!==owner) return notFound();
  if (!site && data.op!=="publish") return notFound();
  if (site && site.until<=now) {site.plan="free";site.renew=false;}
  if (data.op==="inbox") {
    const leads=await records("inbox/"+key+"/",50);
    return json({leads:leads.filter(Boolean).sort((a,b)=>b.at-a.at)});
  }
  if (data.op==="publish") {
    const spec=clean(data.spec);
    if(!spec||data.confirm!==true) return error("Review the public text before publishing.");
    if(!site) {
      if((await owned()).length>=8) return error("This preview holds up to eight sites.");
      if((await list("sites/",48)).length>=48) return error("The isolated review is full.",429);
      site={owner,id:key,plan:"free",renew:false,until:0};
    }
    site.spec=spec;
    site.live=true;
    site.shared=data.share===true;
  } else if (data.op==="unpublish") {
    site.live=false;
    site.shared=false;
    site.renew=false;
  } else if (data.op==="subscribe" && data.confirm===true && site.live && !site.renew) {
    site.plan="plus";
    site.until=site.until>now?site.until:now+30*86400000;
    site.renew=true;
  } else if(data.op==="cancel" && site.renew) {
    site.renew=false;
  } else if(data.op==="cycle" && site.plan==="plus") {
    if(site.renew) site.until=Math.max(site.until,now)+30*86400000;
    else {site.plan="free";site.until=0}
  } else return error("Check the selected site and plan.");
  site.updated=now;
  await write(siteKey(key),site);
  if(!existing) await write("mine/"+owner+"/"+key,key);
  if(site.shared) await write("shared/"+key,key);
  else if(existing) await store.delete(prefix+"shared/"+key);
  return json({id:key});
}
