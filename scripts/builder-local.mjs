import {createServer} from 'node:http'
import {readFile,mkdtemp,writeFile,rm,readdir} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,extname} from 'node:path'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import siteTools from '../public/builder/site.js'

const host='127.0.0.1:4186'
const dist=new URL('../dist/',import.meta.url)
const files=new Set(await readdir(dist,{recursive:true}))
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.jpg':'image/jpeg','.webp':'image/webp','.avif':'image/avif'}
const model='glm-4.7-flash'
const worker='shipsite-site-prj-ac77d2f9-172-site-bc0178c4-preview'
const cli=process.env.ZHUYE_WRANGLER
async function generate({idea,copy}){
  if(typeof idea!=='string'||!idea.trim()||idea.length>600)throw Error('请填写建站需求')
  const response=await fetch('https://open.bigmodel.cn/api/paas/v4/chat/completions',{
    method:'POST',signal:AbortSignal.timeout(50000),
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+process.env.ZHIPU_API_KEY},
    body:JSON.stringify({model,thinking:{type:'disabled'},max_tokens:1300,response_format:{type:'json_object'},messages:[
      {role:'system',content:'你是网站内容设计师。按最新需求写网站首屏和栏目。保留真实品牌。只写已说明的服务范围，未知细节请写成咨询问题。禁止编造服务承诺、数字、资质、价格和联系方式。只输出 JSON 对象，字段名固定为 name(品牌), title(具体业务名称，必须直接使用用户提供的核心产品或服务词，禁止抽象标语), intro(简介), cta(联系按钮), heading(栏目标题), items(三组[名称,说明]的二维字符串数组), note(联系前需准备什么), seo(搜索标题), description(摘要)。字段均为字符串，items 除外。'},
      {role:'user',content:copy?
        '下方是旧网站，仅供参考。\n'+JSON.stringify(copy)+'\n\n新要求优先。首屏包括 title、intro、cta。若业务改变，必须改掉所有无关旧行业用语，标题和简介应明确点出新业务，不得保留旧标语。请逐个核对字段，仅输出完整 JSON。\n最新修改要求：'+idea
        :idea}
    ]})
  })
  if(!response.ok)throw Error('模型请求失败（'+response.status+'），仍可用本地模板。')
  const data=await response.json()
  const result=JSON.parse(data.choices[0].message.content)
  const output={}
  for(const [key,max] of Object.entries({name:60,title:140,intro:500,cta:28,heading:40,note:250,seo:120,description:250})){
    if(typeof result[key]!=='string'||!result[key].trim())throw Error('模型返回内容不完整，请重试')
    output[key]=result[key].slice(0,max)
  }
  output.items=result.items
  return output
}
async function preview(site){
  if(!siteTools.validEmail(site.email)||!Array.isArray(site.items)||site.items.length>6)throw Error('请核对联系方式和栏目')
  const dir=await mkdtemp(join(tmpdir(),'zhuye-'))
  try{
    const html=siteTools.renderSite(site)
    const code=`export default {fetch(){return new Response(${JSON.stringify(html)},{headers:{'content-type':'text/html;charset=utf-8','x-robots-tag':'noindex, nofollow','content-security-policy':"default-src 'none';style-src 'unsafe-inline';img-src data:;base-uri 'none';form-action 'none'"}})}}`
    await writeFile(join(dir,'index.mjs'),code)
    const {stdout}=await promisify(execFile)(cli,['versions','upload','index.mjs','--name',worker,'--compatibility-date','2026-07-01','--message','Zhuye standalone preview only'],{cwd:dir,timeout:90000,env:{...process.env,ZHIPU_API_KEY:''}})
    const url=stdout.match(new RegExp('https://[a-f0-9]{8}-'+worker+'[.]yueliangjiejie520[.]workers[.]dev'))?.[0]
    if(!url)throw Error('上传结果未包含预览地址，请检查版本列表')
    return {url}
  }finally{await rm(dir,{recursive:true,force:true})}
}
let busy=false
createServer(async(req,res)=>{
  const reply=(status,body)=>{res.writeHead(status,{'content-type':'application/json;charset=utf-8'});res.end(JSON.stringify(body))}
  res.setHeader('cache-control','no-store')
  res.setHeader('x-frame-options','DENY')
  if(req.headers.host!==host)return reply(403,{})
  let path=req.url.split('?')[0]
  if(path.endsWith('/'))path+='index.html'
  if(req.method==='GET'){
    if(path==='/builder/status')return reply(200,{ai:!!process.env.ZHIPU_API_KEY,preview:!!cli})
    const type=types[extname(path)]
    if(!type||!files.has(path.slice(1)))return reply(404,{})
    try{
      const data=await readFile(new URL('.'+path,dist))
      res.writeHead(200,{'content-type':type})
      return res.end(data)
    }catch{return reply(404,{})}
  }
  if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')return reply(403,{})
  if(busy)return reply(409,{error:'当前任务正在进行，请稍后重试'})
  busy=true
  try{
    const limit=path==='/builder/ai'?18000:1600000
    let size=0,chunks=[]
    for await (const chunk of req){size+=chunk.length;if(size>limit)return reply(413,{});chunks.push(chunk)}
    const body=JSON.parse(Buffer.concat(chunks))
    if(path==='/builder/ai'&&process.env.ZHIPU_API_KEY)return reply(200,await generate(body))
    if(path==='/builder/preview'&&cli)return reply(200,await preview(body))
    reply(404,{error:'未配置服务'})
  }catch(err){
    reply(502,{error:/^(模型|请|上传结果)/.test(err.message)?err.message:'无法完成请求，请检查模型或预览服务连接。原稿已保留。'})
  }finally{busy=false}
}).listen(4186,'127.0.0.1',()=>console.log('http://'+host+'/builder/'))
