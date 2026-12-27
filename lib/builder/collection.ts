import { landscape } from "./landscape";
import { poster } from "./poster";
import type { SiteSpec } from "./spec";

export type StudioSpec = SiteSpec & {theme:number};
export const collection = [
  ["Fern & Field","Landscape","Quiet spaces, wild gardens.","Landscape design","Planting plans","Seasonal care","We shape small urban gardens around the way you live outdoors.","Plan a garden","#eff3df","#203e31","#26533d"],
  ["Forma","Architecture","Rooms for light.","Architecture","Interior design","Site planning","Residential architecture shaped by light, local materials and a sense of place.","Discuss a project","#f4efe6","#352a22","#813820"],
  ["Juniper","Food","Slow mornings, fresh loaves.","Sourdough bread","Pastries","Weekend pickup","A neighborhood bakery making naturally leavened loaves in small batches.","Ask about pickup","#ffe4c8","#6b261c","#992f19"],
  ["Atlas Supply","Manufacturing","Built for flow.","Industrial valves","Custom fittings","Quote requests","Tell us your material, size and order quantity. We’ll help you find the right components.","Request a quote","#e2ebf4","#112e49","#144b8b"],
  ["Orbit Office","Design","Ideas in motion.","Brand strategy","Visual identity","Motion design","An independent design office working with founders on names, identities and launches.","Start a project","#232132","#faf6ed","#6753b8"],
  ["Tidewell","Wellness","Find your rhythm.","Private sessions","Group classes","Retreats","A coastal movement studio for small groups and personal practice.","Ask about classes","#e4f1ed","#193e4c","#205464"],
];
export function starter(theme:number):StudioSpec {
  const [brand,,tagline,first,second,third,description,action,background,text,accent]=collection[theme];
  return {theme,brand,tagline,description,action,colors:{background,text,accent},
    services:[first,second,third].map(name=>({name,body:""})),industry:"generic",heroArt:"studio",
    contact:{phone:"",email:"",wechat:"",address:""},modules:{services:true,inquiry:true,contact:false}};
}
export function artFor(theme:number){
  if(theme===0) return landscape();
  if(theme===2 || theme===3) return poster(theme===2?"bread":"valve");
  const repeat=(n:number,fn:(i:number)=>string)=>Array.from({length:n},(_,i)=>fn(i)).join("");
  const drawing=theme===1?`
    <rect width="800" height="600" fill="#b5d2d8"/><circle cx="580" cy="116" r="64" fill="#fff4da"/>
    <path d="M0 332L290 206l370 78 140-40v356H0" fill="#bd8163"/>
    <path d="M-5 407L800 320v280H0" fill="#e2b28c"/>
    <path d="M37 127L371 51v392L37 491" fill="#ffe6c6"/><path d="M371 51l310 159v231l-310 2" fill="#ad5939"/>
    <path d="M113 480V288C113 145 295 129 295 264V454" fill="#763626"/>
    <path d="M147 475V304C147 174 295 149 295 264V454" fill="#ce8360"/>
    <path d="M186 472V318C186 214 295 191 295 264V454" fill="#42362c"/>
    <path d="M15 495L372 440l333 3-154 28-327 49H15" fill="#f7cf9e"/>
    <path d="M400 254l253 69v106l-253-6" fill="#612e21"/>
    ${repeat(15,i=>`<path d="M${406+17*i} ${256+4.65*i}V422" stroke="#df9772" stroke-width="5"/>`)}
    ${repeat(6,i=>`<path d="M${182+i*32} ${482+i*20}l161 -25v10l-161 25Z" fill="#9b5338"/>`)}
    <path d="M0 498l164 24 171 78H0" fill="#743826"/>`:
    theme===4?`<circle cx="400" cy="300" r="255" fill="#252238"/>
    ${repeat(43,i=>`<ellipse cx="400" cy="300" rx="${122+2*i}" ry="273" transform="rotate(${i*4.1} 400 300)" fill="none" stroke="hsl(${245+i*1.7},92%,${65+i*.48}%)" stroke-width="6"/>`)}
    <circle cx="400" cy="300" r="58" fill="#e6fc80"/>`:
    `<rect width="800" height="600" fill="#f9d5b1"/><circle cx="503" cy="241" r="138" fill="#e78155"/>
    <path d="M0 294L180 196 405 325 800 254V600H0" fill="#729493"/>
    ${repeat(14,i=>`<path d="M0 ${273+i*21}Q215 ${367+i*28} 435 ${320+i*18}T820 ${296+i*21}V620H0" fill="hsl(${181+i},35%,${63-i*3}%)" stroke="#d7eee1" stroke-width="2"/>`)}
    <path d="M335 280l-72 93h72zm10 27v66h49zM254 383h145l-18 12H273" fill="#fff9da"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600"><defs><filter id="paper"><feTurbulence baseFrequency=".62" numOctaves="3"/></filter></defs>${drawing}<rect width="800" height="600" opacity=".12" filter="url(#paper)"/></svg>`;
}
export function studioCss(theme:number) {
  return `
  .top,section.block,.hero{max-width:1160px}
  .top{border-bottom:1px solid color-mix(in srgb,var(--fg) 16%,transparent);padding-block:24px}
  .top .brand,.top nav a{color:var(--fg)}
  .top .brand{font-size:1.35rem;letter-spacing:-.05em}
  .hero{padding-block:70px;gap:5%}
  .hero h1{font-size:clamp(2.75rem,6.6vw,5.75rem);line-height:1;letter-spacing:-.055em}
  .hero .art{border-radius:0}
  .hero .lead{font:400 1.08rem/1.5 system-ui;margin:24px 0 8px}
  .hero .btn,.inquiry button{border-radius:100px;font-size:.95rem}
  .card,.card:only-child{box-shadow:none;background:transparent;border-top:1px solid currentColor;padding:20px 0;border-radius:0}
  #services h2{font:600 .8rem system-ui;text-transform:uppercase;letter-spacing:.15em}
  #inquiry{border-top:1px solid color-mix(in srgb,var(--fg) 20%,transparent);margin-top:20px;padding-top:40px}
  .inquiry input,.inquiry textarea{color:#192b27}
  .inquiry button{cursor:pointer}.inquiry button:disabled{cursor:default}
  footer a{color:inherit}
  .menu-btn{display:none}
  @media(max-width:720px){.hero{padding:36px 22px;gap:32px;grid-template-columns:1fr}.top nav{display:flex;position:static;flex-direction:row;gap:14px;width:auto;box-shadow:none;padding:0}.top nav a{font-size:.8rem;border:none}.top{flex-wrap:wrap}}
  ${[
    ".hero{display:flex;flex-direction:column;text-align:center;gap:30px;padding-bottom:35px}.hero h1{font-style:italic}.hero .lead{margin:18px auto 0}.hero .art{width:100%;overflow:hidden;border-radius:260px 260px 0 0}.hero .art svg{min-height:220px}",
    ".hero .art{border-radius:48% 48% 0 0}.hero h1{font-weight:400}.hero .btn{border-radius:0}.top .brand{text-transform:uppercase;letter-spacing:.18em}",
    ".hero h1{font-weight:700;font-style:italic}.hero .art{order:-1}.top .brand{font:italic bold 1.8rem Georgia}.hero .art svg{max-height:470px}",
    ".hero h1,.top .brand{font-family:Arial,sans-serif;font-weight:900;text-transform:uppercase}.hero .art{background:repeating-linear-gradient(90deg,transparent 0 23px,#19395514 23px 24px)}.hero .btn{border-radius:4px}",
    ".hero h1{font-family:Arial,sans-serif;font-weight:800;letter-spacing:-.08em}.hero .btn,.inquiry button{background:#e6fc80;color:#231f35}",
    ".hero .art{border-radius:50% 50% 8px 8px}.hero .art svg{transform:scale(1.15)}.hero h1{font-style:italic}.top .brand{font:1.65rem Georgia}"
  ][theme]||""}`;
}
