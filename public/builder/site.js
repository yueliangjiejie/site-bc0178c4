const palettes = ['#234d40','#154892','#493fa2','#913e22','#952a55','#23313c']
const examples = ['素野庭院，专注于私家庭院和城市露台的景观设计。','禾川制造，为海外采购商提供精密零件加工和小批量定制。','页笺，帮助设计团队整理灵感和协作评审的软件。']
const themes = [
  {title:'把四季，\n种进日常。',cta:'预约庭院咨询',heading:'我们的设计服务',note:'欢迎来信聊聊庭院的朝向、面积，和你最想在院子里做的事。',
   items:[['庭院规划','从家人常走的路线出发，安排树荫、餐桌和孩子玩耍的角落。'],['植物配置','根据日照与养护习惯，搭配常绿骨架和随季节变化的花境。'],['露台改造','在有限的尺度里，用花箱、座椅和柔和的灯光留出一处闲坐的地方。']]},
  {title:'从一张图纸，\n到一批成品。',cta:'发送询价邮件',heading:'采购与定制',note:'请附上规格、数量、交付地区与期望日期，方便我们核对报价。',
   items:[['规格确认','对照图纸核对尺寸、材料与表面处理要求。'],['样品打样','确认样品规格、打样费用和寄送安排。'],['批量交付','按确认样跟进生产，协商包装和运输方式。']]},
  {title:'让每一次评审，\n都有下文。',cta:'申请产品演示',heading:'核心功能',note:'告诉我们团队规模和目前的工作流程，一起看看哪些步骤可以简化。',
   items:[['收集灵感','将散落在聊天和浏览器里的资料整理到同一处。'],['一起评审','围绕具体版本收集意见，减少来回确认。'],['追踪进度','将评审结论整理成事项，跟进到完成。']]},
  {title:'',cta:'联系我们',heading:'合作流程',note:'欢迎来信介绍你的需求、预算与时间安排。',
   items:[['了解需求','一起梳理项目目标、使用场景和时间安排。'],['确认方案','逐项确认工作内容、报价与交付时间。'],['跟进交付','分阶段沟通进度，整理反馈并确认成果。']]}
]
function draft(idea){
  const i = /加工|外贸|工厂|采购|制造|批发|出口|供应商|b2b/i.test(idea)?1:
    /软件|应用|工具|saas|app|平台/i.test(idea)?2:/庭院|花园|景观|露台/.test(idea)?0:3
  const [first,...rest]=idea.split(/[,，。；;\n：:]/).filter(Boolean)
  const name=(idea.match(/[「“《"](.+?)[」”》"]/)?.[1] || first?.replace(/^(帮我|请)?(为|给|做一个|创建一个|我想做一个|我要做一个)/,'').split(/做一个|建一个|打造|提供|的官网|的网站/)[0] || '新网站').trim().slice(0,32)
  const theme=structuredClone(themes[i])
  const sample=examples.includes(idea)
  const intro=rest.join('，').trim()
  return {...theme,idea,name,title:sample?theme.title:name,
    intro:sample?intro+'。':intro||idea,layout:i===1?'reverse':i===2?'stack':'split',
    color:palettes[i],font:i===0?'serif':'sans',art:i,photo:'',alt:'',email:'',seo:'',description:''}
}

function escapeText(value){
  return String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
}
function validEmail(value){
  return /^[a-z0-9._+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(value)
}
function artwork(i){
  const tree=(x,y,s)=>`<g transform="translate(${x} ${y}) scale(${s})"><path fill="#203f34" d="M-4 0V-38Q-41-50 0-207Q42-47 5-38V0Z"/><path fill="#40634b" d="M0-207Q-40-65-1-39Z"/></g>`
  const landscape=`<rect width="600" height="560" fill="#efe6ce"/>
  <circle cx="403" cy="137" r="78" fill="#ed9563"/>
  <path d="M0 203Q128 122 298 210T600 144V560H0" fill="#c0c9ac"/>
  <path d="M0 295Q206 273 385 210T600 233V560H0" fill="#7e9980"/>
  <path d="M0 196Q166 220 318 322L600 257V560H0" fill="#4f715b"/>
  <path d="M0 362Q243 329 600 272V560H0" fill="#b8b96d"/>
  ${tree(474,320,.8)}${tree(521,317,1.12)}${tree(551,316,.67)}
  <path fill="#faf1cd" d="M240 351V268L283 223L330 268V351Z"/><path fill="#cda872" d="M330 268H445V351H330Z"/>
  <path fill="#9c4e34" d="M227 269L282 211H399L462 269H326L283 224L241 269Z"/>
  <path fill="#423e32" d="M271 351V311a12 12 0 0 1 24 0V351M263 273h10v13h-10zM349 287h14v25h-14zM387 287h14v25h-14z"/>
  <path fill="#ddd08d" d="M0 427Q314 350 600 321V560H0"/>
  <path fill="#f6e2b6" d="M288 350C128 400 534 430 357 560H119C521 408 60 408 269 350Z"/>
  <path fill="#789348" d="M0 318Q141 323 266 421L0 537Z"/>
  ${tree(68,408,1.42)}${tree(138,418,1)}${tree(187,420,.65)}
  <path fill="#315d47" d="M600 350Q410 410 326 560H600"/>
  <path fill="#163e34" d="M0 382Q163 409 240 560H0M600 392Q462 477 435 560H600"/>
  ${Array.from({length:42},(_,j)=>`<circle cx="${j%2?518+j*19%87:j*41%148}" cy="${483+j*17%73}" r="${2+j%5}" fill="${['#e6c067','#e28a57','#efdcbd'][j%3]}"/>`).join('')}
  <filter id="paper"><feTurbulence baseFrequency=".5" numOctaves="3" stitchTiles="stitch"/></filter>
  <rect width="100%" height="100%" opacity=".18" filter="url(#paper)"/>`
  const geometry=`<rect width="600" height="560" fill="currentColor"/>
  ${Array.from({length:16},(_,j)=>`<rect x="${80+j*6}" y="${60+j*6}" width="${440-j*12}" height="${440-j*12}" rx="${i===1?5:90}" fill="none" stroke="#fdfbf3" stroke-width="3" transform="rotate(${j*(i+1)} 300 280)" opacity="${.36+j*.04}"/>`).join('')}`
  return `<svg viewBox="0 0 600 560" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">${i===0?landscape:geometry}</svg>`
}

function renderSite(site) {
  const e=escapeText
  const color=palettes.includes(site.color)?site.color:palettes[0]
  const layout=['reverse','stack'].includes(site.layout)?site.layout:'split'
  const photo=/^data:image\/(png|jpeg|webp);base64,[\w+/=]+$/.test(site.photo)
  const art=photo?`<img src="${site.photo}" alt="${e(site.alt)}">`:artwork([0,1,2].includes(site.art)?site.art:3)
  const mail=validEmail(site.email)?`<a href="mailto:${e(site.email)}">${e(site.email)} ↗</a>`:''
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(site.seo||site.name+' · '+site.title)}</title>
<meta name="description" content="${e(site.description||site.intro)}">
<style>
*{box-sizing:border-box}
body{margin:auto;color:${color};background:${site.art===0?'#faf8ef':'#f7f8fd'};font:16px/1.65 -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;overflow-wrap:anywhere}
header,main,section,footer{padding:0 6%;max-width:1500px;margin:auto}
header,main{display:flex;align-items:center;gap:5%}
header{padding-block:23px;border-bottom:1px solid #394a361f;font-size:14px}
header b{font-size:21px;margin-right:auto;letter-spacing:.04em}
header a{max-width:28%;flex:none}
a{color:inherit;text-decoration:none}
a:hover{text-decoration:underline}
main{padding-block:6%;flex-direction:${layout==='reverse'?'row-reverse':layout==='stack'?'column':'row'}}
main div{flex:1;min-width:0}
h1,h2,h3,header b{font-family:${site.font==='serif'?'"Songti SC",SimSun,serif':'inherit'}}
h1{font-size:clamp(34px,5.5vw,84px);line-height:1.23;margin:0;letter-spacing:-.04em;white-space:pre-line;text-wrap:balance}
p{white-space:pre-line;color:#48504c;max-width:55ch;line-height:1.9}
main p{margin:24px 0 32px}
main a{background:${color};color:#fdfdfb;border-radius:30px;padding:13px 23px;display:inline-block;font-size:15px}
svg,img{display:block;width:50%;aspect-ratio:600/560;object-fit:cover;border-radius:${site.art===0?'48% 48% 3px 3px':'22px'}}
section{padding-block:5%;border-top:1px solid #394a3629}
h2{font-size:clamp(25px,3.3vw,42px);margin:0 0 25px}
ul{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:26px}
li{border-top:1px solid #394a3655;padding-top:18px}
small{font:italic 18px Georgia}
h3{font-size:21px;margin:10px 0}
li p{font-size:15px;margin:0}
footer{background:${color};color:#fafafa;padding-block:6%}
footer p{color:inherit}footer a{text-decoration:underline}
${layout==='stack'?'main{text-align:center}main p{margin-inline:auto}img,svg{width:min(100%,660px);margin-top:32px}':''}
@media(max-width:650px){header{font-size:13px}header b{font-size:18px}main{flex-direction:column;align-items:stretch;padding-block:40px}h1{font-size:clamp(34px,10vw,54px)}svg,img{width:100%;margin-top:32px}section,footer{padding-block:36px}ul{grid-template-columns:1fr}}
</style></head>
<body>
<header><b>${e(site.name)}</b><a href="#services">${e(site.heading)}</a><a href="#contact">联系我们</a></header>
<main><div><h1>${e(site.title)}</h1><p>${e(site.intro)}</p><a href="#contact">${e(site.cta)}　↗</a></div>${art}</main>
<section id="services"><h2>${e(site.heading)}</h2><ul>${site.items.map(([title,body],i)=>`<li><small>0${i+1}</small><h3>${e(title)}</h3><p>${e(body)}</p></li>`).join('')}</ul></section>
<footer id="contact"><h2>${e(site.name)}</h2><p>${e(site.note)}</p>${mail}</footer>
</body></html>`
}

if(typeof module!=='undefined')module.exports={renderSite,draft,validEmail}
