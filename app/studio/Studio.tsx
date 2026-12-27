"use client";
import {useEffect, useMemo, useState} from "react";
import {collection, starter, artFor, type StudioSpec} from "@/lib/builder/collection";
import {renderSite} from "@/lib/builder/render";
import {draftFrom, improve} from "@/lib/builder/journey";
import {auditPage} from "@/lib/geo-audit";
import {uiStringsFor} from "@/lib/ui-strings";
import type {SiteSpec} from "@/lib/builder/spec";

type Site={id:string;spec:StudioSpec;live:boolean;shared:boolean;plan:"free"|"plus";renew:boolean;until:number;count:number};
type Entry={id?:string;spec:StudioSpec};
type InboxItem={email:string;message:string;name:string;at:number};
type View="Templates"|"Community"|"My sites"|"Design"|"Publish"|"Inbox"|"Plans";
const labels=uiStringsFor("en");
const samples=collection.map((_,theme)=>({spec:starter(theme)}));
const previewKey="iwd.studio.draft";
const art=collection.map((_,i)=>"data:image/svg+xml;charset=utf-8,"+encodeURIComponent(artFor(i)));
const path=(id:string)=>"/s/"+id;
async function api(body?:object){
  const res=await fetch("/api/studio",body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{cache:"no-store"});
  const data=await res.json().catch(()=>null);
  if(!res.ok||!data) throw new Error(data?.error||"The preview is offline. Please try again.");
  return data;
}
function importDraft(spec:SiteSpec):StudioSpec {
  const t=spec.industry==="garden"?0:spec.industry==="trade"?3:/bread|bake/i.test(spec.brand+" "+spec.services[0]?.name)?2:spec.industry==="design"?1:4;
  return {...starter(t),...spec,theme:t,booking:undefined,publishedUrl:undefined,seoTitle:undefined,seoDescription:undefined,
    audience:"",action:spec.action||"Get in touch",contact:{phone:"",email:"",wechat:"",address:""},
    modules:{services:true,contact:false,inquiry:true},services:spec.services.length?spec.services:[{name:"Services",body:""}]};
}
function Cover({spec}:{spec:StudioSpec}){
  return <div className={"cover theme"+spec.theme} style={{background:spec.colors.background,color:spec.colors.text}}>
    <div className="miniNav"><b>✳　{spec.brand}</b><span>Services　　 Contact ↗</span></div>
    <div className="coverBody"><div><strong>{spec.tagline}</strong><span style={{background:spec.colors.accent}}>{spec.action} ↗</span></div>
      <img alt="" src={art[spec.theme]}/></div>
  </div>;
}
function download(name:string, content:string, type:string){
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([content],{type}));
  a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
function exportLeads(rows:InboxItem[]){
  const encode=(v:string)=>'"'+(/^\s*[=+\-@]/.test(v)?"'":"")+v.replaceAll('"','""')+'"';
  const csv=["Date,Name,Email,Message",...rows.map(r=>[new Date(r.at).toISOString(),r.name,r.email,r.message].map(encode).join(","))].join("\r\n");
  download("test-inquiries.csv",csv,"text/csv;charset=utf-8");
}
export default function Studio(){
  const [view,setView]=useState<View>("Templates");
  const [sites,setSites]=useState<Site[]>([]);
  const [community,setCommunity]=useState<Entry[]>([]);
  const [draft,setDraft]=useState<Entry>();
  const [selected,setSelected]=useState("");
  const [leads,setLeads]=useState<InboxItem[]>([]);
  const [filter,setFilter]=useState("All");
  const [search,setSearch]=useState("");
  const [brief,setBrief]=useState("");
  const [notice,setNotice]=useState("");
  const [ready,setReady]=useState(false);
  const [busy,setBusy]=useState(false);
  const [confirm,setConfirm]=useState(false);
  const [share,setShare]=useState(false);
  const [mobile,setMobile]=useState(false);
  const [geo,setGeo]=useState(false);
  const [goal,setGoal]=useState("inbox");
  const site=sites.find(s=>s.id===selected);
  const spec=draft?.spec;
  const preview=useMemo(()=>spec?renderSite(spec,"en",{theme:spec.theme}):"",[spec]);
  const report=useMemo(()=>geo&&preview?auditPage({html:preview},labels):null,[preview,geo]);
  function show(next:View,msg=""){
    setView(next);setNotice(msg);setConfirm(false);setSearch("");setFilter("All");
    window.scrollTo(0,0);
  }
  function edit(entry:Entry,shared=false){
    setDraft({id:entry.id,spec:entry.spec});setShare(shared);setGeo(false);show("Design");
  }
  function customize(entry:Entry){
    if(draft&&!window.confirm("Replace your local working copy? Published versions won’t change.")) return;
    edit({spec:entry.spec});
  }
  function update(patch:Partial<StudioSpec>){
    if(!draft)return;
    const next={...draft.spec,...patch};
    setDraft({...draft,spec:next.structured && (patch.brand!==undefined || patch.description!==undefined || patch.serviceArea!==undefined || patch.services)
      ? {...improve(next,true,true),theme:next.theme} : next});
  }
  async function sync(){
    const result=await api();
    setSites(result.sites);setCommunity(result.community);
    return result.community as Entry[];
  }
  async function run(action:()=>Promise<void>){
    setBusy(true);setNotice("");
    try{await action()}catch(err){setNotice(err instanceof Error?err.message:"Could not complete this action.")}finally{setBusy(false)}
  }
  useEffect(()=>{
    void run(async()=>{
      const from=location.hash;
      let saved:Entry|undefined;
      try {
        saved=JSON.parse(localStorage.getItem(previewKey)||"null");
        if(saved?.spec)setDraft(saved);
        if(from==="#import"){
          const incoming=JSON.parse(sessionStorage.getItem("iwd.studio.import")||"null");
          if(incoming) {
            if(saved?.spec)localStorage.setItem(previewKey+".previous",JSON.stringify(saved));
            edit({spec:importDraft(incoming)});
            setNotice("Draft imported. Contact details stay in your original editor. Hosted sites use their own test inbox.");
            sessionStorage.removeItem("iwd.studio.import");
            history.replaceState(null,"","/studio/");
          }
        }
      } catch {setNotice("Local storage unavailable. Keep this tab open.")}
      await api({op:"open"});
      const entries=await sync();
      setReady(true);
      if(from.startsWith("#remix=")){
        const remix=entries.find(e=>e.id===from.slice(7));
        if(remix && (!saved?.spec||window.confirm("Load this public template in place of the local copy?")))edit({spec:remix.spec});
        else show("Community",remix?"Local draft kept.":"This template is no longer shared.");
        history.replaceState(null,"","/studio/");
      }
    });
  },[]);
  useEffect(()=>{
    if(draft)try{localStorage.setItem(previewKey,JSON.stringify(draft))}catch{setNotice("Draft could not be saved on this device.")}
  },[draft]);
  function openSite(s:Site,section:"Plans"|"Inbox"){
    setSelected(s.id);setLeads([]);show(section);
    if(section==="Inbox") void run(async()=>{setLeads((await api({op:"inbox",id:s.id})).leads);await sync()});
  }
  function publish(){
    if(!draft||!confirm)return;
    void run(async()=>{
      const result=await api({op:"publish",...draft,share,confirm});
      setDraft({...draft,id:result.id});setSelected(result.id);
      await sync();show("My sites","Published. Open the site and submit a test inquiry, then check its inbox.");
    });
  }
  function manage(s:Site,op:string){
    if(op==="unpublish"&&!window.confirm("Remove this public page and template? The inbox stays private. Simulated renewal stops."))return;
    void run(async()=>{
      await api({op,id:s.id,confirm});
      await sync();setConfirm(false);
      setNotice(op==="unpublish"?"Site taken offline.":op==="cancel"?"Renewal off. Plus stays active until the simulated period ends.":op==="cycle"?"Simulated billing date advanced. No charge.":"Site Plus simulated. No payment taken.");
    });
  }
  async function copy(link:string){
    try{await navigator.clipboard.writeText(location.origin+link);setNotice("Link copied.")}
    catch{window.prompt("Copy this link",location.origin+link)}
  }
  const gallery=view==="Templates"||view==="Community";
  const matches:Entry[]=(view==="Templates"?samples:community).filter(({spec:s})=>
    (filter==="All"||filter===collection[s.theme][1])&&[s.brand,collection[s.theme][1],s.tagline,...s.services.map(v=>v.name)].join(" ").toLowerCase().includes(search.toLowerCase().trim()));
  return <div className="market">
    <header className="bar"><a href="/" className="logo"><svg width="32" height="32" viewBox="0 0 40 40" aria-hidden><circle cx="20" cy="20" r="19" fill="#125643"/><circle cx="25" cy="12" r="4.2" fill="#ffd38b"/><path d="M5 25 15 12l10 13M17 29l9-10 8 9" stroke="#fffbee" strokeWidth="3" fill="none"/></svg>Indie Web Dev</a>
      <nav>{(["Templates","Community","My sites"] as const).map(v=><button key={v} aria-current={v===view?"page":undefined} onClick={()=>{show(v);if(ready)void run(syncOnly)}}>{v}{v==="My sites"&&sites.length>0?" ("+sites.length+")":""}</button>)}</nav>
      <div className="actions"><span className="badge">Preview</span>{draft?<button className="primary" onClick={()=>edit(draft,!!sites.find(s=>s.id===draft.id)?.shared)}>My draft ↗</button>:<a className="primary" href="/#build">Website builder ↗</a>}</div>
    </header>
    <main>
      {notice&&<div className="feedback" role="status">{notice}</div>}
      {gallery&&<>
        <section className="intro">
          <p className="eyebrow">{view==="Templates"?"Website templates":"Community templates"}</p>
          <h1>{view==="Templates"?<>Start with <i>your industry.</i></>:<>Made by <i>the community.</i></>}</h1>
          <p>{view==="Templates"?"Pick a design, make it yours and publish a free test site with its own inbox.":"Remix sites shared by their creators. Inquiries and plan settings always stay private."}</p>
          {view==="Templates"&&<form className="generate" onSubmit={e=>{e.preventDefault();if(brief.trim().length>=5)customize({spec:importDraft(draftFrom(brief))});else setNotice("Tell us what your business does.")}}>
            <input aria-label="Business description" required minLength={5} maxLength={350} value={brief} placeholder="Fern Studio designs gardens in Portland…" onChange={e=>setBrief(e.target.value)}/>
            <button className="primary">Generate draft ↗</button>
          </form>}
        </section>
        <div className="filters"><div>{["All",...collection.map(t=>t[1])].map(f=><button key={f} aria-pressed={filter===f} onClick={()=>setFilter(f)}>{f}</button>)}</div>
          <label><svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="2" aria-hidden><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg><input type="search" placeholder="Search templates" aria-label="Search templates" value={search} onChange={e=>setSearch(e.target.value)}/></label>
        </div>
        <section className="tiles">{matches.map(entry=><article key={entry.id||entry.spec.theme}>
          <button className="tile" onClick={()=>customize(entry)} aria-label={"Use "+entry.spec.brand}><Cover spec={entry.spec}/><span className="use">Use template ↗</span></button>
          <div className="caption"><div><h2>{entry.spec.brand}</h2><small>{collection[entry.spec.theme][1]} · Free</small></div>
          {entry.id?<a href={path(entry.id)} target="_blank" rel="noopener noreferrer">View site ↗</a>:<button onClick={()=>customize(entry)}>Customize →</button>}</div>
        </article>)}</section>
        {!matches.length&&<section className="empty"><h2>{view==="Community"&&!community.length?"No templates shared yet":"No matching templates"}</h2><p>{view==="Community"&&!community.length?"Choose “Share as a template” when you publish to make your design available here.":"Try another keyword or category."}</p><button className="secondary" onClick={()=>show("Templates")}>Browse all designs</button></section>}
      </>}
      {view==="Design"&&spec&&draft&&<>
        <div className="row heading"><button onClick={()=>show("Templates")}>← Templates</button><h2>{spec.brand || "Untitled draft"}</h2>
          <button className="primary" disabled={!ready||busy||!spec.brand.trim()||!spec.tagline.trim()||!spec.services[0]?.name.trim()} onClick={()=>show("Publish")}>{draft.id?"Review changes":"Publish free"} ↗</button></div>
        <div className="editor">
          <section className="fields">
            <div className="row"><h2>Design</h2><small>Local draft</small></div>
            <div className="styles">{collection.map((t,i)=><button aria-pressed={i===spec.theme} aria-label={t[1]+" style"} title={t[1]} key={i} onClick={()=>update({theme:i,colors:starter(i).colors})}><img src={art[i]} alt=""/></button>)}</div>
            <label>Business name<input maxLength={80} value={spec.brand} onChange={e=>update({brand:e.target.value})}/></label>
            <label>Headline<input maxLength={160} value={spec.tagline} onChange={e=>update({tagline:e.target.value})}/></label>
            <label>About<textarea maxLength={800} rows={3} value={spec.description} onChange={e=>update({description:e.target.value})}/></label>
            <label>Service area<input maxLength={120} value={spec.serviceArea||""} onChange={e=>update({serviceArea:e.target.value})}/></label>
            <label>Inquiry button<input maxLength={45} value={spec.action||""} onChange={e=>update({action:e.target.value})}/></label>
            <details><summary>Services & colors</summary>{spec.services.map((s,i)=><div key={i}><label>Service {i+1}<input value={s.name} maxLength={120} onChange={e=>update({services:spec.services.map((v,n)=>n===i?{...v,name:e.target.value}:v)})}/></label>
              <label>Details<textarea rows={2} value={s.body} maxLength={600} onChange={e=>update({services:spec.services.map((v,n)=>n===i?{...v,body:e.target.value}:v)})}/></label>
              {i>0&&<button onClick={()=>update({services:spec.services.filter((_,n)=>i!==n)})}>Remove service</button>}</div>)}
              {spec.services.length<8&&<button onClick={()=>update({services:[...spec.services,{name:"New service",body:""}]})}>+ Add a service</button>}
              <label>Accent<input type="color" value={spec.colors.accent} onChange={e=>update({colors:{...spec.colors,accent:e.target.value}})}/></label></details>
            <button className="secondary" onClick={()=>setGeo(!geo)}>{geo?"Close audit":"Check GEO readiness"}</button>
            {report&&<div className="audit"><b>On-page score · {report.total??"—"} / 100</b><p>Local checks only. AI search visibility is not measured.</p>
              {report.groups.map(group=><details key={group.id}><summary>{group.label} · {group.score??"—"}</summary>{group.items.map(i=><p key={i.id}>{i.label} · {i.status}<br/>{i.fix}</p>)}</details>)}
              <button className="secondary" onClick={()=>update(improve(spec,true,true))}>Generate FAQ & schema</button></div>}
            <button className="secondary" onClick={()=>download("index.html",preview,"text/html;charset=utf-8")}>Export HTML ↓</button>
            <small>Static exports have no live inbox. Publish a test site to try its form. Use sample content only.</small>
          </section>
          <section className="device"><div className="switch">{["Desktop","Mobile"].map((v,i)=><button key={v} aria-pressed={mobile===!!i} onClick={()=>setMobile(!!i)}>{v}</button>)}</div>
            <iframe title="Site preview" sandbox="" srcDoc={preview} className={mobile?"phone":""}/></section>
        </div>
      </>}
      {view==="Publish"&&spec&&<section className="panel"><button onClick={()=>show("Design")}>← Back to design</button><h1>Publish <i>{spec.brand}</i></h1>
        <p>Anyone with the test link can see this page. Only this browser can manage it and read its inbox. Keep your cookies. Access lasts up to seven days. This review is for fictional data only.</p>
        <details><summary>Review public content</summary><p>{spec.tagline}</p><p>{spec.description}</p><p>{spec.serviceArea}</p>{spec.services.map((s,i)=><p key={i}>{s.name} · {s.body}</p>)}{spec.faqs?.map((f,i)=><p key={i}>{f.q} {f.a}</p>)}</details>
        <label className="check"><input type="checkbox" checked={share} onChange={e=>setShare(e.target.checked)}/> Share as a template. Others may copy this public text and design.</label>
        <label className="check"><input type="checkbox" checked={confirm} onChange={e=>setConfirm(e.target.checked)}/> I have permission to publish this test content. It contains no private information.</label>
        <button className="primary" disabled={busy||!confirm} onClick={publish}>{draft?.id?"Publish changes":"Publish test site"} ↗</button>
      </section>}
      {view==="My sites"&&<><div className="heading row"><h1>My <i>sites</i></h1><button className="primary" onClick={()=>show("Templates")}>+ New site</button></div>
        <p>This browser only · Up to 8 demo sites · 50 test inquiries per site. Use fictional details only.</p>
        {!sites.length&&<section className="empty"><h2>{busy?"Loading…":"Your first site starts here."}</h2><button className="secondary" onClick={()=>show("Templates")}>Explore templates</button></section>}
        {sites.map(s=><article className={"siteRow"+(s.id===selected?" selected":"")} key={s.id}><Cover spec={s.spec}/><div><small>{s.live?"Published":"Offline"} · {s.plan==="free"?"Free":"Site Plus (test)"}{s.shared?" · Shared template":""}</small><h2>{s.spec.brand}</h2>
          <div className="links">{s.live&&<><a target="_blank" rel="noopener noreferrer" href={path(s.id)}>Open site ↗</a><button onClick={()=>copy(path(s.id))}>Copy link</button></>}
          {s.shared&&<button onClick={()=>copy("/studio/#remix="+s.id)}>Copy remix link</button>}</div>
          <div className="links"><button className="secondary" onClick={()=>openSite(s,"Inbox")}>Inbox ({s.count})</button>
          <button onClick={()=>{if(!draft||window.confirm("Load the published copy over your local draft?"))edit(s,s.shared)}}>Edit site</button><button onClick={()=>openSite(s,"Plans")}>Site plan</button>
          {s.live&&<button onClick={()=>manage(s,"unpublish")} disabled={busy}>Unpublish</button>}</div></div></article>)}
      </>}
      {view==="Inbox"&&site&&<section className="panel wide"><button onClick={()=>show("My sites")}>← My sites</button><h1>{site.spec.brand} <i>inbox</i></h1>
        <div className="links"><button className="secondary" disabled={busy} onClick={()=>openSite(site,"Inbox")}>Refresh</button>{site.live&&<a target="_blank" rel="noopener noreferrer" href={path(site.id)+"#inquiry"}>Send a test ↗</a>}
        {site.plan==="plus"?<button disabled={!leads.length} onClick={()=>exportLeads(leads)}>Download CSV ↓</button>:<button onClick={()=>openSite(site,"Plans")}>Compare site plans →</button>}</div>
        <p>Test submissions only. No email is sent. Use an address like visitor@example.com.</p>
        {!busy&&!leads.length&&<h2>No test inquiries yet.</h2>}{leads.map((l,i)=><article className="message" key={i}><small>{new Date(l.at).toLocaleString()}</small><h2>{l.name} · {l.email}</h2><p>{l.message}</p></article>)}
      </section>}
      {view==="Plans"&&site&&<section className="panel wide"><button onClick={()=>show("My sites")}>← My sites</button><h1>Plan for <i>{site.spec.brand}</i></h1>
        <p>Site subscription simulation · No payment or automatic charge. Your document plan stays unchanged.</p>
        <label className="goal">What does this site need?
          <select value={goal} onChange={e=>setGoal(e.target.value)}><option value="inbox">Publish and collect inquiries</option><option value="csv">Export inquiries or remove the platform credit</option></select></label>
        <div className="plans">{["Free","Site Plus"].map((p,i)=><article key={p} className={i===Number(goal==="csv")?"recommended":""}>
          <small>{i===Number(goal==="csv")?"Recommended for you":"Alternative"}</small><h2>{p}</h2><b>{i?"$19 / site / 30 days · simulated":"$0"}</b>
          <p>{i?"All free tools, CSV downloads and no platform credit on this site.":"Hosted test link, native contact form and private browser inbox."}</p></article>)}</div>
        {site.plan==="plus"&&<p>Site Plus · {site.renew?"Renewal on":"Renewal off"} · Simulated period ends {new Date(site.until).toLocaleDateString()}</p>}
        {!site.live?<p>Publish this site before testing a subscription.</p>:site.renew?<button className="secondary" disabled={busy} onClick={()=>manage(site,"cancel")}>Cancel renewal</button>:<>
          <label className="check"><input type="checkbox" checked={confirm} onChange={e=>setConfirm(e.target.checked)}/> Simulate renewal at $19 every 30 days for this site only. No money will be taken.</label>
          <button className="primary" disabled={!confirm||busy} onClick={()=>manage(site,"subscribe")}>Simulate Site Plus</button></>}
        {site.plan==="plus"&&<button className="secondary" disabled={busy} onClick={()=>manage(site,"cycle")}>Simulate next billing date</button>}
      </section>}
    </main>
    <footer><a href="/#tool">Cost calculator</a><a href="/builder/">Full editor</a><a href="/geo-workbench/">GEO workbench</a><a href="/pricing/">Document plans</a></footer>
  </div>;
  async function syncOnly(){await sync()}
}
