import {generateFromSentence, type SiteSpec} from './spec'
import {isDemoEmail} from './render'
import {computeCost, type Market, type BizType} from '../cost-model'

export const examples=[
  {name:'Harbor Studio',kind:'Landscape design',line:'A garden to slow down in.',brief:'Harbor Studio designs compact gardens in Seattle for busy families. Add a consultation button.',offer:'Garden design',area:'Seattle',color:'#255b43',bg:'#eef1dd'},
  {name:'Juniper Bakehouse',kind:'Local bakery',line:'Slow mornings, fresh loaves.',brief:'Juniper Bakehouse sells sourdough bread in Portland. Offer weekend pickup and a preorder button.',offer:'Sourdough bread',area:'Portland',color:'#963e21',bg:'#fbe1c5'},
  {name:'Atlas Valves',kind:'B2B supplier',line:'Flow control for industry.',brief:'Atlas Valves manufactures stainless steel valves for European distributors. Add a request for quote button.',offer:'Stainless steel valves',area:'Europe',color:'#214975',bg:'#e1ebf5'}
]
export const markets={'us-ca':'US & Canada',eu:'Europe',sea:'Southeast Asia'}
export const types={service:'Service business',b2c:'Online store',b2b:'B2B supplier',subscription:'Subscription'}
export const initialPlan={biz:'service' as BizType|'service',market:'us-ca' as Market,setup:600,hosting:20,domain:16,orders:150,aov:40,sku:6,self:false}
export type Plan=typeof initialPlan
export function estimate(plan:Plan){
  if(plan.biz==='service'){
    const recurring=12*plan.hosting+plan.domain
    return {first:plan.setup+recurring,three:plan.setup+3*recurring}
  }
  const result=computeCost({...plan,bizType:plan.biz})
  return {first:plan.self?result.selfFirst:result.saasFirst,three:plan.self?result.selfThree:result.saasThree,result}
}
export function channel(raw:string){
  const v=raw.trim()
  if(/^[a-z0-9._+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(v)&&!isDemoEmail(v))return {email:v}
  if(/^https:\/\/[^\s]+$/i.test(v)){
    try{
      const url=new URL(v)
      if(url.hostname.includes('.')&&!url.username&&!url.password&&!isDemoEmail('a@'+url.hostname))return {url:url.href}
    }catch{}
  }
  return undefined
}
export function draftFrom(brief:string,plan?:Plan):SiteSpec{
  const clean=brief.trim().replace(/^(please )?(build|make|create|design|i want|i need) (me )?(an? )?((\w+ ){0,3})(website|site|landing page) for /i,'')
  const example=examples.find(item=>item.brief===brief.trim())
  const base=generateFromSentence(clean)
  const sentence=clean.split(/[.!?\n]|,?\s+(?:with (?:an? )?(?:button|form|contact|quote)|and add|please add)\b/i)[0].trim()
  const parts=sentence.match(/^(.{2,45}?)\s+(?:is (?:an? )?|offers? |provides? |sells? |designs? |makes? |manufactures? |specializes? in |[–—-] |,\s*)(.+)$/i)
  const named=sentence.match(/(?:called|named)\s+([^,]+?)(?: in | for |$)/i)
  const topic=(parts?.[2]||sentence).split(/\s+(?:in|for|called|named|with|based in)\s+|,/i)[0].replace(/^(?:my|an?|our) /i,'').slice(0,68)
  const offer=example?.offer||topic.charAt(0).toUpperCase()+topic.slice(1)||'Services'
  const brand=example?.name||named?.[1]||parts?.[1]||offer.split(' ').slice(0,4).join(' ')
  const area=example?.area||sentence.match(/\bin ([^,]+?)(?: for | with | called |$)/i)?.[1]|| (plan?markets[plan.market]:'')
  const tagline=example?.line||offer+(area?' in '+area:'')
  const description=parts?sentence+'.':brand+' offers '+offer+(area?' in '+area:'')+'.'
  const action=/pre.?order/i.test(brief)?'Preorder now':/quote|rfq/i.test(brief)||plan?.biz==='b2b'?'Request a quote':/book|consult/i.test(brief)?'Book a consultation':plan?.biz==='b2c'?'Ask about an order':'Get in touch'
  const body=/weekend pickup/i.test(brief)?'Weekend pickup available. Contact us to arrange a time.':'Contact '+brand+' for details about '+offer.toLowerCase()+' and availability.'
  return {...base,brand,tagline,description,serviceArea:area,services:[{name:offer,body}],action,
    contact:{email:'',phone:'',wechat:'',address:''},booking:undefined,structured:false,faqs:[],audience:'',
    modules:{contact:false,inquiry:false,services:true},colors:{background:example?.bg||'#fffdf7',text:'#172b2b',accent:example?.color||base.colors.accent}}
}
export function improve(spec:SiteSpec,metadata:boolean,faq:boolean){
  const area=spec.serviceArea?.trim()
  const offer=spec.services[0].name
  return {...spec,structured:metadata,
    seoTitle:metadata?[spec.brand,offer,area].filter(Boolean).join(' | ').slice(0,65):undefined,
    seoDescription:metadata?spec.description.slice(0,155):undefined,
    faqs:faq?[{q:'What does '+spec.brand+' offer?',a:spec.description},
      ...(area?[{q:'Which areas does '+spec.brand+' serve?',a:'We offer '+offer.toLowerCase()+' in '+area+'.'}]:[])]:[]}
}
