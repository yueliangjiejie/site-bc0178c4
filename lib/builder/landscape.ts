// Original, deterministic ink landscape. No network assets in the exported page.
export function landscape() {
  let seed=46
  const rand=()=> (seed=seed*16807%2147483647)/2147483647
  let ink=''
  const path=(fill:string,d:string,extra='')=>{ink+='<path fill="'+fill+'" d="'+d+'" '+extra+'/>'}
  function tree(x:number,y:number,h:number,c:string){
    ink+='<use href="#pine" transform="translate('+Math.round(x)+' '+Math.round(y)+') scale('+(h/100).toFixed(2)+')" fill="'+c+'"/>'
  }
  function hill(fill:string,f:(x:number)=>number,h=0){
    let d='M-10 690'
    for(let x=-10;x<1620;x+=5){
      const y=f(x)+rand()*2
      d+='L'+x+' '+Math.round(y)
      if(h)tree(x,y+2,h*(.12+rand()*.9),fill)
    }
    path(fill,d+'L1620 690Z')
  }
  function house(x:number,y:number,s:number){
    ink+='<g transform="translate('+x+' '+y+') scale('+s+')"><path fill="#efe0ae" d="M0 0v-32l19-20 20 20V0Z"/><path fill="#cdb986" d="M39 0v-33h50V0Z"/><path fill="#b65b36" d="M-5-30l23-26h56l21 26H38L18-50-1-30Z"/><path fill="#874933" d="M59-50v-14h7v18Z"/><path fill="#344e40" d="M14 0v-21h10V0Zm34-21h7v10h-7Zm22 0h7v10h-7Z"/></g>'
  }
  ink+='<circle cx="1302" cy="242" r="58" fill="#edaa66"/>'
  for(const [x,y,s] of [[60,144,1.7],[1280,239,1.3],[1440,145,1.3],[267,222,.77]]){
    path('#fffbee','M0 23Q30 18 44 18Q66-6 84 11Q119-14 145 11Q178 6 185 19L244 23Z','transform="translate('+x+' '+y+') scale('+s+')" opacity=".82"')
  }
  for (const [x,y,s] of [[328,175,1],[374,165,.64],[354,198,.57],[1200,159,.6],[1224,146,.5]]){
    path('none','M0 1q8-1 14 6Q19-2 29-4','transform="translate('+x+' '+y+') scale('+s+')" stroke="#325550" stroke-width="2.5" stroke-linecap="round"')
  }
  hill('#bbcebf',x=>380-Math.abs(x-800)*.156+21*Math.sin(x*.017)+9*Math.sin(x*.053)+3*Math.sin(x*.144))
  hill('#86afa0',x=>417-Math.abs(x-800)*.136+12*Math.sin(x*.008)+17*Math.sin(.025*x),9)
  hill('#639887',x=>470-Math.abs(x-800)*.16+26*Math.cos(x*.013),18)
  hill('#397b6b',x=>512-Math.abs(x-800)*.157+40*Math.sin(x*.012),31)
  path('#aec685','M-10 395Q182 412 453 532T918 555Q1254 391 1610 440V690H-10Z')
  path('#e2cf88','M950 559Q1285 416 1610 469V575Z')
  path('#8cac69','M-10 426Q252 462 582 610L-10 670ZM830 600Q1240 443 1610 508V660Z')
  for(let j=0;j<13;j++)path('none','M'+(1210-j*28)+' 606Q1340 '+(486+j*6)+' 1600 '+(468+j*4),'stroke="#688f59" stroke-width="2" opacity=".52"')
  for(let j=0;j<6;j++)path('none','M0 '+(431+j*10)+'Q208 '+(445+j*9)+' 504 583','stroke="#d2d189" stroke-width="4"')
  for(let j=0;j<6;j++)tree(1315+j*13,474,52+rand()*55,'#285e4e')
  house(1368,473,.61); house(1427,479,.43); house(229,465,.57)
  path('#efe3b6','M1415 477Q1230 486 1322 501T1202 548Q1190 566 1300 574L1160 600Q1106 558 1262 526T1299 502Q1230 487 1415 477')
  hill('#558361',x=>590+34*Math.sin(x*.012)-Math.abs(x-800)*.072,9)
  hill('#285d4f',x=>690-Math.abs(x-800)*.25+20*Math.sin(x*.018),38)
  for(let j=0;j<200;j++){
    const dx=rand()*456
    tree(j%2?dx:1600-dx,562+dx*.32+rand()*48,38+rand()*112,'#214f43')
  }
  for(const [x,y,h] of [[22,539,317],[87,532,236],[166,575,183],[115,552,121],[1536,582,306],[1584,573,370],[1480,571,209],[1451,606,172],[269,609,120],[226,620,180]])tree(x,y,h,'#123e36')
  hill('#123e36',x=>730-Math.abs(x-800)*.245+19*Math.sin(x*.021),44)
  for(let j=0;j<310;j++){
    const dx=rand()*400, y=556+rand()*106+dx*.24
    ink+='<circle cx="'+Math.round(j%2?dx:1600-dx)+'" cy="'+Math.round(y)+'" r="'+(rand()*2.8+.4).toFixed(1)+'" fill="'+(j%3?'#e8bb70':'#93ae73')+'"/>'
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 650" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#f6f6eb"/><stop offset=".51" stop-color="#fbedd1"/><stop offset="1" stop-color="#f5d99b"/></linearGradient><path id="pine" d="M-1 1V-14L-20-10L-12-17L-22-15L-11-28L-18-26L-10-37L-17-35L-9-46L-14-43L-6-59L-11-56L-6-67L-9-65L-4-78L-6-76L0-100L7-73L4-75L10-61L6-64L13-50L8-53L17-37L10-42L18-29L10-32L22-17L14-19L20-10L1-14V1Z"/><filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".59" numOctaves="3" stitchTiles="stitch"/></filter></defs><path fill="url(#sky)" d="M0 0h1600v650H0Z"/>'+ink+'<path d="M0 0h1600v650H0Z" filter="url(#grain)" opacity=".125" style="mix-blend-mode:multiply"/></svg>'
}
