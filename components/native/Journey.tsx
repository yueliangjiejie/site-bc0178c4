"use client";
import {useEffect,useMemo,useRef,useState} from 'react'
import {landscape} from '@/lib/builder/landscape'
import {poster} from '@/lib/builder/poster'
import {estimate,examples,initialPlan,markets,types,channel,draftFrom,improve,type Plan} from '@/lib/builder/journey'
import {renderSite} from '@/lib/builder/render'
import type {SiteSpec} from '@/lib/builder/spec'
import {reviseDraft} from '@/lib/builder/revise'
import {auditPage,reportToMarkdown,type GeoReport} from '@/lib/geo-audit'
import {uiStringsFor} from '@/lib/ui-strings'
import {HOME_GEO_HANDOFF_KEY,pageUrlProblem} from '@/lib/home-handoff'
import {track,trackExport,trackTaskStart,trackTaskComplete} from '@/lib/site-events'
import {openStudio} from "@/lib/builder/open-studio"
import HelpButton from './HelpButton'
import './journey.css'

const labels=uiStringsFor('en')
const panorama='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(landscape())
const money=(x:number)=>x.toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2,minimumFractionDigits:0})
const icons={
  tool:'M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2M9 7h6M9 12h.2m5.6 0h.2M9 17h.2m5.6 0h.2',
  build:'M10 4q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9ZM19 2v6m-3-3h6',
  geo:'M20 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM18 16l5 6M8 12l3-3 2 2 3-4',
  arrow:'M4 12h16m-6-6 6 6-6 6',
  shuffle:'M3 6h3c6 0 6 12 12 12h3m-3-3 3 3-3 3M3 18h3q2 0 4-3m4-6q2-3 4-3h3m-3-3 3 3-3 3',
  folder:'M2 6q0-2 2-2h5l3 3h8q2 0 2 2v9q0 2-2 2H4q-2 0-2-2ZM2 10h20',
  lock:'M6 10h12v11H6zM8 10V7a4 4 0 0 1 8 0v3M12 14v3'
}
function Icon({name}:{name:keyof typeof icons}){
  return <svg width="19" height="19" viewBox="0 0 25 25" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={icons[name]}/></svg>
}
function download(name:string,text:string){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([text],{type:name.endsWith('html')?'text/html':'text/plain'}))
  a.download=name
  a.click()
  trackExport(name.endsWith('html')?'html':'md')
  setTimeout(()=>URL.revokeObjectURL(a.href),1500)
}
function Findings({report}:{report:GeoReport}){
  return <div className="findings">{report.groups.map(g=><details key={g.id}><summary>{g.label} · {g.score??'N/A'}</summary>{g.items.map(i=><p key={i.id}><b>{i.status.toUpperCase()} · {i.label}</b><br/>{i.evidence} {i.status!=='pass'&&i.fix}</p>)}</details>)}
  <button className="quietBtn" onClick={()=>download('geo-report.md',reportToMarkdown(report,labels,report.title||'Page'))}>Download report ↓</button></div>
}

const key='indieweb.journey.1'
const tabs={tool:'Estimate costs',build:'Build a site',geo:'GEO audit'}
type Tab=keyof typeof tabs
type Stage='home'|'edit'|'audit'|'leads'
type Project={plan?:Plan;brief:string;draft?:SiteSpec;baseline?:number;stage:Stage}
const blank:Project={brief:'',stage:'home'}

export default function Journey({embedded=false,transfer}:{embedded?:boolean;transfer?:Plan}){
  const [project,setProject]=useState<Project>(blank)
  const {plan,brief,draft,baseline,stage}=project
  const [inputs,setInputs]=useState(initialPlan)
  const [ready,setReady]=useState(false)
  const [saved,setSaved]=useState(true)
  const [tab,setTab]=useState<Tab>('build')
  const [sample,setSample]=useState(0)
  const [source,setSource]=useState('')
  const [pasted,setPasted]=useState<GeoReport>()
  const [rev,setRev]=useState('')
  const [note,setNote]=useState('')
  const [contact,setContact]=useState('')
  const [phone,setPhone]=useState(false)
  const [meta,setMeta]=useState(true)
  const [faq,setFaq]=useState(true)
  const [pending,setPending]=useState('')
  const [area,setArea]=useState('')
  function update(p:Partial<Project>){setProject(prev=>({...prev,...p}))}
  useEffect(()=>{
    try{
      const data=JSON.parse(localStorage.getItem(key)||'null') as Project|null
      if(data?.brief!==undefined){
        setProject({...data,stage:'home'})
        if(data.plan)setInputs(data.plan)
        setContact(data.draft?.booking?.email||data.draft?.booking?.url||'')
      }
    }catch{setSaved(false)}
    const jump=()=>{
      const dest=location.hash.slice(1)
      if(dest==='tool'||dest==='build'||dest==='geo'){
        setTab(dest)
        setProject(p=>({...p,stage:'home'}))
        requestAnimationFrame(()=>document.getElementById('tool')?.scrollIntoView())
      }
    }
    jump()
    setReady(true)
    window.addEventListener('hashchange',jump)
    return ()=>window.removeEventListener('hashchange',jump)
  },[])
  useEffect(()=>{
    if(!ready)return
    try{localStorage.setItem(key,JSON.stringify(project))}catch{setSaved(false)}
  },[project,ready])
  useEffect(()=>{
    if(!transfer)return
    track('estimate_transfer',{source:'full_cost'})
    setInputs(transfer)
    setTab('tool')
    setProject(prev=>({...prev,stage:'home'}))
    requestAnimationFrame(()=>document.getElementById('tool')?.scrollIntoView({block:'center'}))
  },[transfer])
  const cost=estimate(inputs)
  const html=useMemo(()=>draft?renderSite(draft,'en'):'',[draft])
  const previewRef=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const host=previewRef.current
    if(!host||!html)return
    const frame=document.createElement('iframe')
    frame.title='Site preview'
    frame.className=phone?'phone':''
    frame.setAttribute('sandbox','allow-scripts')
    // Only the local preview has inert outbound links. Export keeps the original HTML.
    frame.srcdoc=html
      .replace('<head>',`<head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">`)
      .replace(/href="(?:https:|mailto:)[^"]*"/gi,'aria-disabled="true"')
    host.replaceChildren(frame)
    return ()=>frame.remove()
  },[html,phone,stage])
  const report=useMemo(()=>html?auditPage({html},labels):null,[html])
  const linked=!!draft?.booking
  const edited=useRef(false)
  function show(next:Stage,place?:Tab){
    setNote('');setPending('')
    if(['#build','#tool','#geo'].includes(location.hash))history.replaceState(history.state,'',location.pathname+location.search)
    if(place)setTab(place)
    update({stage:next})
    requestAnimationFrame(()=>place?document.getElementById('tool')?.scrollIntoView({block:'center'}):window.scrollTo(0,0))
  }
  function create(text:string,confirm=false){
    if(text.trim().length<5){setNote('Describe your business and what you offer first.');return}
    if(draft&&!confirm){setPending(text);return}
    trackTaskStart(false,{source:'home_builder'})
    const created=draftFrom(text,plan)
    update({draft:created,brief:text,baseline:undefined})
    edited.current=false
    trackTaskComplete({source:'home_builder',with_plan:!!plan})
    setContact('');setRev('');show('edit')
  }
  function change(fields:Partial<SiteSpec>){
    if(!draft)return
    if(!edited.current){track('draft_edited');edited.current=true}
    if(fields.booking&&!draft.booking)track('contact_link_added')
    const next={...draft,...fields}
    update({draft:improve(next,!!next.structured,!!next.faqs?.length)})
    setNote('')
  }
  function audit(){
    if(!draft||!report)return
    if(!draft.brand.trim()||!draft.tagline.trim()||!draft.description.trim()||!draft.services[0]?.name.trim()){
      setNote('Fill in your name, headline, description and offer first.');return
    }
    if(baseline==null)update({baseline:report.total??undefined})
    setArea(draft.serviceArea||'')
    setFaq(draft.faqs?.length?true:baseline==null)
    setMeta(!!draft.structured||baseline==null)
    if(stage!=='audit')track('geo_audit',{source:'draft',repeat:baseline!=null})
    show('audit')
  }
  function revise(){
    if(!draft)return
    const result=reviseDraft(draft,rev)
    if(!result.ok){setNote('Try “Change the main color to #27518a” or edit the fields below.');return}
    const {brand,tagline,description,colors,serviceArea,audience,services,heroArt}=result.spec
    if(!services.length||result.changes.some(c=>/contact|email|booking|inquiry|form|module|phone/i.test(c.label))){
      setNote('Use the contact step for inquiries. Here you can change the name, headline or color.');return
    }
    change({brand,tagline,description,colors,serviceArea,audience,services,heroArt})
    setNote(result.changes.map(c=>c.label).join(', ')+' updated.'+(result.unmatched.length?' Some instructions were skipped.':''))
    setRev('')
  }
  function analyze(){
    if(!source.trim()){setNote('Paste page HTML or a public website address.');return}
    if(!source.trim().startsWith('<')){
      if(pageUrlProblem(source)){setNote('Enter a public URL or paste HTML.');return}
      if(!embedded||location.hostname==='127.0.0.1'||location.hostname==='localhost'){
        setNote('Local preview is offline. Paste the page HTML here to run the audit.');return
      }
      try{sessionStorage.setItem(HOME_GEO_HANDOFF_KEY,source.trim())}catch{}
      track('geo_handoff');location.assign('/geo-workbench/#tool');return
    }
    setPasted(auditPage({html:source},labels));track('geo_audit',{source:'html'});setNote('')
  }
  const summary=plan&&<button className="plan" onClick={()=>show('home','tool')}>{types[plan.biz]} · {markets[plan.market]} · {plan.biz!=='service'&&(plan.self?'Self-hosted · ':'SaaS · ')}{money(estimate(plan).first)} first year · Edit</button>
  const feedback=<>{note&&<p role="status" className="notice">{note}</p>}{!saved&&<small>Storage unavailable. Export before closing this tab.</small>}
    {pending&&<div className="notice">Replace your current draft? Export first to keep a copy. <button onClick={()=>create(pending,true)}>Replace draft</button> <button onClick={()=>setPending('')}>Cancel</button></div>}</>
  const fields=(inputs.biz==='service'?[['setup','Design & setup ($)'],['hosting','Hosting / mo ($)'],['domain','Domain / yr ($)']]:[['aov','Avg. order ($)'],['sku','Products'],['orders','Orders / mo']]) as [keyof Pick<Plan,'setup'|'hosting'|'domain'|'aov'|'sku'|'orders'>,string][]
  const home=stage==='home'||!draft
  const gallery=<section className="gallery" id="examples"><div className="line"><h2>Explore starter sites</h2><span>Choose a site to customize <span aria-hidden>↘</span></span></div>
    <div className="starterGrid">{examples.map((ex,i)=><button key={ex.name} className="starter" onClick={()=>{setTab('build');if(draft){setPending(ex.brief);document.getElementById('tool')?.scrollIntoView({block:'center'})}else create(ex.brief)}}>
      <span className="cover" style={{background:ex.bg,color:ex.color}}><span className="mast"><strong>{['✳','✿','◈'][i]} {ex.name}</strong><span>About　 Contact ↗</span></span>
      <span className="folio"><span>{ex.line}</span><img alt="" src={'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(poster(ex.offer))}/></span></span>
      <span className="info">{ex.kind}<span>↗</span></span></button>)}</div></section>
  return <div className="iw">
    <header className="iwHead"><div>
      <button className="wordmark" onClick={()=>show('home')}><svg width="37" height="37" viewBox="0 0 40 40" aria-hidden><circle cx="20" cy="20" r="19" fill="#125643"/><circle cx="25" cy="12" r="4.2" fill="#ffd38b"/><path d="M5 25 15 12l10 13M17 29l9-10 8 9" stroke="#fffbee" strokeWidth="3" fill="none"/></svg>Indie Web Dev</button>
      <nav>{(['tool','build','geo'] as Tab[]).map((t,i)=><button key={t} onClick={()=>show('home',t)}>{['Cost calculator','Website builder','GEO audit'][i]}</button>)}</nav>
      {process.env.NEXT_PUBLIC_STUDIO_REVIEW==="1"&&<a className="priceLink" href="/studio/">Templates</a>}
      <a className="priceLink" href="/pricing/">Pricing</a>
      <button className="outline" onClick={()=>draft?show('edit'):document.getElementById('examples')?.scrollIntoView()}>{draft?<><Icon name="folder"/> My draft</>:<>View examples <span>↗</span></>}</button>
    </div></header>
    {home?<><section className="panorama"><img className="scenery" src={panorama} alt=""/>
      <h1>Build a website<br/><em>people can find.</em></h1>
      <p className="deck">Estimate your costs, build a free draft and help customers find you in AI search.</p>
      <div className="console" id="tool">
        <div className="tabs">{(Object.keys(tabs) as Tab[]).map(t=><button key={t} aria-pressed={tab===t} onClick={()=>{setTab(t);setNote('');setPending('')
    if(['#build','#tool','#geo'].includes(location.hash))history.replaceState(history.state,'',location.pathname+location.search)}}><Icon name={t}/>{tabs[t]}</button>)}</div>
        <div className="inside">
        {tab==='tool'?<form onSubmit={e=>{e.preventDefault();track('estimate_used',{source:'home'});update({plan:inputs});show('home','build')}}>
          <div className="cols"><label>Business type<select value={inputs.biz} onChange={e=>setInputs({...inputs,biz:e.target.value as Plan['biz']})}>{Object.entries(types).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></label>
          <label>Target market<select value={inputs.market} onChange={e=>setInputs({...inputs,market:e.target.value as Plan['market']})}>{Object.entries(markets).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></label></div>
          <div className="cols">{fields.map(([k,name])=><label key={k}>{name}<input required type="number" min={inputs.biz==='service'?0:k==='aov'?.01:1} step={k==='sku'||k==='orders'?1:.01} max="10000000" value={Number.isNaN(inputs[k])?'':inputs[k]} onChange={e=>setInputs({...inputs,[k]:e.target.valueAsNumber})}/></label>)}</div>
          {cost.result&&<div className="cols">{[false,true].map(self=><button type="button" key={String(self)} className="choice" aria-pressed={inputs.self===self} onClick={()=>setInputs({...inputs,self})}>{self?'Self-hosted':'Hosted SaaS'} · {money(self?cost.result!.selfFirst:cost.result!.saasFirst)}</button>)}</div>}
          <div className="line"><div><small>Estimated first year</small><strong className="cash">{Number.isFinite(cost.first)?money(cost.first):'—'}</strong></div><div><small>Three years</small><strong className="cash">{Number.isFinite(cost.three)?money(cost.three):'—'}</strong></div>
          <button className="go">Build with this plan <Icon name="arrow"/></button></div>
          <small>{cost.result?'USD estimates include card fees.':'USD estimate based on your inputs only. Excludes labor beyond setup and transaction fees.'} {embedded&&<a href="#full-cost">Full store calculator ↓</a>}</small>
        </form>:tab==='build'?<>
          {summary}
          <textarea aria-label="Website brief" maxLength={850} value={brief} onChange={e=>{update({brief:e.target.value});setPending('');setNote('')}} placeholder="Describe your business, who you serve and what you’d like visitors to do…"/>
          <div className="line"><button className="light" onClick={()=>{update({brief:examples[sample].brief});setSample((sample+1)%examples.length);setPending('')}}><Icon name="shuffle"/> Try an example</button>
          <button className="go" onClick={()=>create(brief)}>Build my site <Icon name="arrow"/></button></div>
          {draft&&<button className="plan" onClick={()=>show('edit')}>Continue editing {draft.brand} →</button>}
        </>:<>
          <textarea placeholder="Paste your website URL or page HTML…" aria-label="Page HTML or URL" value={source} onChange={e=>{setSource(e.target.value);setPasted(undefined)}}/>
          <div className="line">{draft?<button onClick={audit}>Audit my draft</button>:<button onClick={()=>setTab('build')}>Create a draft first</button>}<button className="go" onClick={analyze}>Run audit <Icon name="arrow"/></button></div>
          {pasted&&<><h3>On-page score · {pasted.total??'N/A'} / 100</h3><HelpButton source="html_report" label="Get help fixing this page" issues={pasted.groups.flatMap(g=>g.items.filter(i=>i.status==='fail'||i.status==='warn').map(i=>i.label))}/><Findings report={pasted}/></>}
        </>}
        {feedback}</div>
        <div className="helpStrip"><span>{tab==='geo'?'Want a second opinion?':tab==='tool'?'Planning a launch?':'Prefer a hand with your site?'}</span>
          <HelpButton source={tab==='geo'?'home_geo':tab==='tool'?'home_cost':'home_builder'} launch={tab!=='geo'} label={tab==='geo'?'Request a site review':'Get expert help'} />
        </div>
      </div>
      {process.env.NEXT_PUBLIC_STUDIO_REVIEW==="1"&&<a className="studioLink" href="/studio/">Browse templates & publish a free test site ↗</a>}
      <span className="local"><Icon name="lock"/> Local tools · No sign-up or AI credits needed</span>
    </section>{gallery}</>:null}
    {!home&&draft&&report&&<section className="studio">
      <div className="line"><button onClick={()=>show('home','tool')}>← {plan?'Change budget':'Estimate costs'}</button><small>{saved?'Saved in this browser':'Session only'} · Local draft</small></div>
      <div className="desktop"><div className="controls">
        <div className="tabs">{(['edit','audit','leads'] as Stage[]).map((s,i)=><button key={s} aria-pressed={stage===s} onClick={()=>s==='audit'?audit():show(s)}>{['Build','GEO audit','Get leads'][i]}</button>)}</div>
        <div className="inside">
        {stage==='edit'?<>
          <h2>Edit your site</h2>{summary}
          <label>Describe a change<input placeholder="Change the main color to #27518a" value={rev} onChange={e=>setRev(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')revise()}}/></label>
          <button className="light" onClick={revise}><Icon name="build"/> Apply edit</button>
          <small>Local rules support simple changes to the brand, headline and color. Review the result.</small>
          {feedback}
          <div className="cols"><label>Business name<input value={draft.brand} onChange={e=>change({brand:e.target.value})}/></label><label>Accent color<input type="color" value={draft.colors.accent} onChange={e=>change({colors:{...draft.colors,accent:e.target.value}})}/></label></div>
          <label>Headline<input value={draft.tagline} onChange={e=>change({tagline:e.target.value})}/></label>
          <label>Business description<textarea value={draft.description} onChange={e=>change({description:e.target.value})}/></label>
          <label>Product or service<input value={draft.services[0].name} onChange={e=>change({services:[{...draft.services[0],name:e.target.value},...draft.services.slice(1)]})}/></label>
          <label>Offer details<textarea value={draft.services[0].body} onChange={e=>change({services:[{...draft.services[0],body:e.target.value},...draft.services.slice(1)]})}/></label>
          {process.env.NEXT_PUBLIC_STUDIO_REVIEW==="1"&&<button className="light" onClick={()=>openStudio(draft)}>Design & publish ↗</button>}
          <button className="go" onClick={audit}>Audit this draft <Icon name="arrow"/></button>
        </>:stage==='audit'?<>
          <h2>Improve visibility</h2>
          <div className="scores"><span>First audit <b>{baseline??'—'}</b></span>→<span>Current <b>{report.total??'—'}</b></span></div>
          <small>On-page checks out of 100. Live AI mentions, rankings and crawler access are untested.</small>
          <label>Confirm service area<input value={area} onChange={e=>setArea(e.target.value)} placeholder="City, region or country"/></label>
          <label className="check"><input type="checkbox" checked={meta} onChange={e=>setMeta(e.target.checked)}/>Confirm business details and add search metadata and organization schema</label>
          <label className="check"><input type="checkbox" checked={faq} onChange={e=>setFaq(e.target.checked)}/>Include an FAQ based on my offer and area</label>
          <button className="outline" onClick={()=>{const improved=improve({...draft,serviceArea:area.trim()},meta,faq);if(JSON.stringify(improved)!==JSON.stringify(draft))track('geo_fix_applied');update({draft:improved});track('geo_recheck',{source:'draft'});setNote('Rechecked the updated HTML. See the current score and findings.')}}>Apply & recheck</button>
          {feedback}
          <button className="go" onClick={()=>{
            if(area.trim()!==(draft.serviceArea||'')||meta!==!!draft.structured||faq!==!!draft.faqs?.length){
              setNote('Apply your selections and recheck first, or skip using Get leads above.');return
            }
            show('leads')
          }}>Set up inquiries <Icon name="arrow"/></button>
          <HelpButton source="draft_audit" label="Get help fixing my draft" launch />
          <Findings report={report}/>
        </>:<>
          <h2>Add your contact button</h2>
          <p>Give visitors a way to contact you. Choose an email address or a booking page you control.</p>
          <label>Button text<input value={draft.action} onChange={e=>change({action:e.target.value})} onBlur={()=>{if(!draft.action?.trim())change({action:'Get in touch'})}}/></label>
          <label>Business email or HTTPS link<input placeholder="Your email or booking link" value={contact} onChange={e=>{setContact(e.target.value);change({booking:channel(e.target.value)})}}/></label>
          <div className="notice">{linked?'Contact link added. Test it after export to verify delivery.':contact?'Use a valid, non-example address or HTTPS URL.':'No contact link yet. Your draft can still be exported.'}</div>
          <small>Emails open the visitor’s mail app. Booking links open the destination. We do not collect or send inquiries for you.</small>
          {process.env.NEXT_PUBLIC_STUDIO_REVIEW==="1"&&<button className="light" onClick={()=>openStudio(draft)}>Publish with a test inbox ↗</button>}
          <h3>Before you launch</h3>
          <p>{draft.structured?'✓ Business schema included':'○ Review your business details in GEO'}<br/>{draft.faqs?.length?'✓ FAQ included':'○ FAQ not included'}<br/>{linked?'✓ Contact button included':'○ Contact button missing'}<br/>○ Publish on your own host and test the link</p>
          <button className="go" onClick={()=>{download('index.html',html);setNote('HTML prepared. Check your browser downloads for index.html.')}}>Export website ↓</button>
          <HelpButton source="draft_export" launch label="Help me launch this draft" />
          <button className="quietBtn" onClick={audit}>← Recheck GEO</button>
          {feedback}
        </>}
        </div></div>
        <div className="preview"><div className="line"><b>Site preview</b><div><button aria-pressed={!phone} onClick={()=>setPhone(false)}>Desktop</button><button aria-pressed={phone} onClick={()=>setPhone(true)}>Mobile</button></div></div>
          <div ref={previewRef}/>
          <div className="line"><small>External actions are restricted in preview.</small><button onClick={()=>download('index.html',html)}>Download HTML ↓</button></div>
        </div>
      </div>
    </section>}
    {!embedded&&<footer className="iwFoot">Indie Web Dev · Offline preview · No publishing or live AI calls</footer>}
  </div>
}
