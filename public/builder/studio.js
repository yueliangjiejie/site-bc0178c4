const $=selector=>document.querySelector(selector)
const all=selector=>Array.from(document.querySelectorAll(selector))
const frame=$('iframe'), dialog=$('dialog'), panel=$('#panel')
const storageKey='zhuye.sites.v1'
let sites=[], undo=[], timer, toastTimer, previous
try {sites=JSON.parse(localStorage.getItem(storageKey))||[]} catch {}
if(!sites.length) sites.push(draft(examples[0]))
let current=sites[0]

function toast(message){
  clearTimeout(toastTimer)
  $('#toast').textContent=message
  $('#toast').hidden=false
  toastTimer=setTimeout(()=>$('#toast').hidden=true,3300)
}
function save(){
  clearTimeout(timer)
  try{
    localStorage.setItem(storageKey,JSON.stringify(sites))
    $('#save').textContent='已存至本机'
    return true
  }catch{
    $('#save').textContent='未保存，请导出'
    return false
  }
}
function preview(reset=false){
  const scroll=reset?0:frame.contentWindow.scrollY
  frame.onload=()=>frame.contentWindow.scrollTo(0,scroll)
  frame.srcdoc=renderSite(current)
  $('#siteName').textContent=current.name||'未命名'
  $('#undo').disabled=!undo.length
}
function checkpoint(field){
  if(!field||field!==previous){
    undo.push(structuredClone(current))
    if(undo.length>25) undo.shift()
  }
  previous=field
}
function changed(){
  $('#save').textContent='正在保存'
  clearTimeout(timer)
  timer=setTimeout(()=>{preview();save()},130)
}
window.addEventListener('pagehide',save)
function fill(reset=false){
  previous=null
  all('[data-field]').forEach(el=>el.value=current[el.dataset.field])
  $('#items').innerHTML=current.items.map(([name,text],i)=>`<fieldset>
    <div class="row">条目 ${i+1}<button data-remove="${i}" ${current.items.length===1?'disabled':''}>移除</button></div>
    <label>名称<input data-item="${i}" data-col="0" maxlength="60" value="${escapeText(name)}"></label>
    <label>说明<textarea data-item="${i}" data-col="1" rows="3" maxlength="350">${escapeText(text)}</textarea></label></fieldset>`).join('')
  $('#add').disabled=current.items.length>=6
  all('[data-color]').forEach(el=>el.setAttribute('aria-pressed',el.dataset.color===current.color))
  $('#resetArt').disabled=!current.photo
  if(reset) $('#idea').value=current.idea
  preview(reset)
  save()
}
$('aside').oninput=({target:el})=>{
  const {field,item,col}=el.dataset
  if(!field && item===undefined)return
  checkpoint(el)
  if(field) current[field]=el.value
  else current.items[item][col]=el.value
  changed()
}
$('aside').onfocusout=()=>previous=null
$('#undo').onclick=()=>{
  if(!undo.length)return
  sites[0]=current=undo.pop()
  fill()
}
$('#items').onclick=({target})=>{
  if(target.dataset.remove===undefined)return
  checkpoint()
  current.items.splice(target.dataset.remove,1)
  fill()
}
$('#add').onclick=()=>{
  checkpoint()
  current.items.push(['',''])
  fill()
  all('[data-item]').at(-2).focus()
}
$('.swatches').innerHTML=palettes.map((color,i)=>`<button aria-label="${['松绿','海蓝','紫罗兰','赤陶','莓红','墨黑'][i]}" data-color="${color}" style="background:${color}"></button>`).join('')
all('[data-color]').forEach(el=>el.onclick=()=>{
  checkpoint()
  current.color=el.dataset.color
  fill()
})
$('#photo').onchange=async({target})=>{
  const file=target.files[0]
  if(!file)return
  target.value=''
  if(!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>1024*1024)return toast('请选择 1 MB 以内的 JPG、PNG 或 WebP')
  const owner=current,reader=new FileReader()
  reader.onload=async()=>{
    const img=new Image()
    img.src=reader.result
    try{await img.decode()}catch{return toast('图片无法读取，请换一张')}
    if(current!==owner)return
    checkpoint()
    current.photo=reader.result
    fill()
  }
  reader.readAsDataURL(file)
}
$('#resetArt').onclick=()=>{checkpoint();current.photo='';fill()}
all('[data-tab]').forEach(el=>el.onclick=()=>{
  all('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',b===el))
  all('section').forEach(s=>s.hidden=s.id!==el.dataset.tab)
  $('aside').scrollTop=0
  frame.contentDocument?.getElementById(el.dataset.tab==='contact'?'contact':'')?.scrollIntoView()
  if(el.dataset.tab!=='contact')frame.contentWindow.scrollTo(0,0)
})
all('[data-device]').forEach(el=>el.onclick=()=>{
  all('[data-device]').forEach(b=>b.setAttribute('aria-pressed',b===el))
  $('.canvas').classList.toggle('phone',el.dataset.device==='phone')
})
function view(show){
  document.body.classList.toggle('view',show)
  $('#toggle').textContent=show?'返回编辑':'看预览'
}
$('#toggle').onclick=()=>view(!document.body.classList.contains('view'))
$('#full').onclick=()=>{
  const full=document.body.classList.toggle('full')
  $('#full').textContent=full?'退出全屏':'全屏预览 ↗'
}
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&document.body.classList.contains('full'))$('#full').click()
})
function openPanel(title,html){
  $('h2').textContent=title
  panel.innerHTML=html
  if(!dialog.open)dialog.showModal()
}
$('#close').onclick=()=>dialog.close()
function activate(site){
  sites=[site,...sites.filter(s=>s!==site)]
  current=site
  undo=[]
  dialog.close()
  fill(true)
  $('[data-tab="copy"]').click()
  view(matchMedia('(max-width:780px)').matches)
}
all('[data-i]').forEach(el=>el.onclick=()=>activate(draft(examples[el.dataset.i])))
$('#create').onclick=()=>{
  const idea=$('#idea').value.trim()
  if(!idea){$('#idea').focus();return toast('先写下品牌或一句需求')}
  activate(draft(idea))
  toast('已用本地模板创建，原站保留在「我的网站」')
}
$('#library').onclick=()=>{
  openPanel('我的网站','<p>草稿只保存在此浏览器。清理浏览器数据前，请下载项目备份。</p>'+sites.map((site,i)=>`<div class="row"><button data-open="${i}">${i?'':'当前 · '}${escapeText(site.name||'未命名')}</button><button data-copy="${i}">复制</button><button data-delete="${i}" ${sites.length===1?'disabled':''}>删除</button></div>`).join('')+
  '<button id="backup">备份当前项目</button><label>恢复项目（保留原草稿）<input id="restore" type="file" accept=".json"></label>')
  all('[data-open]').forEach(el=>el.onclick=()=>activate(sites[el.dataset.open]))
  all('[data-copy]').forEach(el=>el.onclick=()=>{
    const copy=structuredClone(sites[el.dataset.copy])
    copy.name=copy.name.slice(0,55)+' 副本'
    activate(copy)
  })
  all('[data-delete]').forEach(el=>el.onclick=()=>{
    const site=sites[el.dataset.delete]
    if(!confirm(`删除「${site.name}」的本机草稿？此操作无法撤销。`))return
    sites.splice(el.dataset.delete,1)
    activate(sites[0])
  })
  $('#backup').onclick=()=>download(JSON.stringify(current),'zhuye.json','application/json')
  $('#restore').onchange=async({target})=>{
    const file=target.files[0]
    if(!file)return
    try{
      if(file.size>1600000)throw Error()
      const site=JSON.parse(await file.text())
      if(!validSite(site))throw Error()
      activate(site)
    }catch{openPanel('无法恢复','请选择由「备份当前项目」导出的 JSON 文件。')}
  }
}
function validSite(site){
  const schema=draft('示例')
  return site&&Object.keys(schema).every(k=>typeof site[k]===typeof schema[k])&&validItems(site.items)
}
function validItems(items){
  return Array.isArray(items)&&items.length>0&&items.length<=6&&items.every(pair=>Array.isArray(pair)&&pair.length===2&&pair.every(v=>typeof v==='string'&&v.length<=350))
}
function download(data,name,type){
  const url=URL.createObjectURL(new Blob([data],{type}))
  const link=document.createElement('a')
  link.download=name
  link.href=url
  link.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
$('#export').onclick=()=>{
  const checks=[
    [current.name.trim()&&current.title.trim()&&current.intro.trim(),'品牌、标题和简介'],
    [current.cta.trim()&&current.heading.trim()&&current.items.flat().every(s=>s.trim()),'按钮与栏目内容'],
    [validEmail(current.email),'有效的联系邮箱'],
    [!current.photo||current.alt.trim(),'主图说明或装饰插画']
  ]
  openPanel('导出与部署',`<p>已检查 ${checks.length} 项，${checks.filter(c=>c[0]).length} 项通过。下载前请核对示例内容。</p>
    <ul>${checks.map(([ok,name])=>`<li>${ok?'通过':'待补充'}　${name}</li>`).join('')}</ul>
    <button class="primary" id="html">下载网站源码 · index.html</button>
    <p>单文件包含样式与图片，可离线打开。联系按钮跳转到页面底部，填写正确邮箱后可唤起邮件应用。</p>
    <details><summary>部署到自己的 Cloudflare Pages</summary>
    <p>将下载的文件命名为 index.html，单独放入空文件夹。在 Cloudflare 的 Workers & Pages 新建项目，选择直接上传文件夹。核对内容后由你确认部署。</p>
    <a href="https://dash.cloudflare.com/?to=/:account/workers-and-pages" target="_blank" rel="noopener noreferrer">打开 Cloudflare 控制台 ↗</a></details>`)
  $('#html').onclick=()=>download(renderSite(current),'index.html','text/html;charset=utf-8')
}
fill(true)

const localOrigin='http://127.0.0.1:4186'
const local=location.origin===localOrigin
const review=/^https:\/\/(?:[a-f0-9]{8}-)?shipsite-site-prj-ac77d2f9-172-site-bc0178c4-preview\.yueliangjiejie520\.workers\.dev$/
function handoff(mode){
  const button=document.createElement('button')
  button.textContent='带当前草稿到本机'+(mode==='ai'?'使用 AI':'生成预览链接')
  button.onclick=()=>{
    const tab=window.open(localOrigin+'/builder/#receive','_blank')
    if(!tab){button.textContent='请允许打开新窗口后重试';return}
    const site=structuredClone(current)
    const idea=$('#idea').value
    function ready(event){
      if(event.origin!==localOrigin||event.source!==tab||event.data!=='zhuye-ready')return
      window.removeEventListener('message',ready)
      tab.postMessage({site,idea,mode},localOrigin)
    }
    window.addEventListener('message',ready)
    setTimeout(()=>window.removeEventListener('message',ready),15000)
  }
  panel.append(button)
}
const services=local?fetch('/builder/status').then(r=>r.json()).catch(()=>({})):Promise.resolve({})
async function request(action,data){
  const r=await fetch('/builder/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
  const result=await r.json()
  if(!r.ok)throw Error(result.error||'请求失败')
  return result
}
$('#ai').onclick=async()=>{
  if(!(await services).ai){
    openPanel('AI 助手',local?'<p>本机未配置服务端模型。可直接使用「生成新站」创建本地模板。</p>':
      '<p>为保护模型额度，AI 在站长电脑上运行。请先启动本机工作台。草稿复制到本机后，点击生成或改写才会调用模型。</p>')
    if(review.test(location.origin))handoff('ai')
    return
  }
  openPanel('AI 助手',`<p>用智谱 GLM-4.7-Flash 生成网站文案。新建只发送需求，改写还会发送当前品牌、首屏和栏目。请勿填写敏感信息。</p>
    <label>网站需求或修改意见<textarea id="instruction" maxlength="600" rows="4">${escapeText($('#idea').value)}</textarea></label>
    <button class="primary" id="generate">AI 生成新站</button><button id="revise">改写当前站点</button><p role="status" id="feedback"></p>`)
  const feedback=$('#feedback')
  const generate=$('#generate'),revise=$('#revise')
  async function run(rewrite){
    const idea=$('#instruction').value.trim()
    if(!idea){feedback.textContent='请填写具体需求';return}
    generate.disabled=revise.disabled=true
    feedback.textContent='正在生成，关闭此窗口将放弃结果…'
    try{
      const {name,title,intro,items}=current
      const result=await request('ai',{idea,copy:rewrite?{name,title,intro,items}:undefined})
      if(!validItems(result.items))throw Error('栏目格式不完整，请重试')
      if(!dialog.open||!feedback.isConnected)return
      if(rewrite){
        checkpoint()
        Object.assign(current,result)
        dialog.close()
        fill()
        view(matchMedia('(max-width:780px)').matches)
      }else activate({...draft(idea),...result})
      toast('已生成，请核实文案并补充联系方式')
    }catch(err){feedback.textContent=err.message;generate.disabled=revise.disabled=false}
  }
  generate.onclick=()=>run(false)
  revise.onclick=()=>run(true)
}
$('#export').addEventListener('click',async()=>{
  if(review.test(location.origin)){
    handoff('export')
    panel.insertAdjacentHTML('beforeend','<p>此选项需要站长电脑已启动本机服务。上传前会再次确认。</p>')
  }
  if(!(await services).preview||!$('#html'))return
  const btn=document.createElement('button')
  btn.textContent='生成 Cloudflare 预览链接'
  $('#html').after(btn)
  btn.onclick=async()=>{
    if(!validEmail(current.email)){btn.textContent='请先在「联系与 SEO」填写邮箱';return}
    if(!confirm('当前站点的正文、图片和联系邮箱将上传至本项目的 Cloudflare 预览 Worker，任何持链接的人都可查看。不会切换正式流量。继续吗？'))return
    btn.disabled=true
    btn.textContent='正在上传预览…'
    try{
      const {url}=await request('preview',current)
      const anchor=document.createElement('a')
      anchor.href=url
      anchor.target='_blank'
      anchor.rel='noopener noreferrer'
      anchor.textContent=url
      btn.replaceWith(anchor)
    }catch(err){btn.textContent=err.message+' 点击重试';btn.disabled=false}
  }
})
if(local&&location.hash==='#receive'&&window.opener){
  window.addEventListener('message',event=>{
    if(!review.test(event.origin)||event.source!==window.opener||!validSite(event.data?.site))return
    const {site,idea,mode}=event.data
    window.opener=null
    history.replaceState(null,'',location.pathname)
    activate(site)
    $('#idea').value=idea
    $(mode==='ai'?'#ai':'#export').click()
  })
  window.opener.postMessage('zhuye-ready','*')
}
