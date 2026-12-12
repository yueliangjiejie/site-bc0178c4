const test=require('node:test')
const assert=require('node:assert/strict')
const {draft,renderSite}=require('../public/builder/site.js')

test('按需求分配栏目，草稿相互独立',()=>{
  const a=draft('青鸟，零件加工厂')
  const b=draft('青鸟，零件加工厂')
  assert.equal(a.name,'青鸟')
  assert.equal(a.heading,'采购与定制')
  a.items[0][0]='新内容'
  assert.notEqual(a.items[0][0],b.items[0][0])
  assert.equal(draft('轻舟，团队协作软件').heading,'核心功能')
  assert.equal(draft('素野庭院').heading,'我们的设计服务')
})
test('单文件导出，包含联系信息，图片内嵌，项目需求不泄漏',()=>{
  const site=draft('小满，陶艺体验课程')
  site.idea='内部需求不出现'
  site.email='studio@example.org'
  site.photo='data:image/png;base64,AA=='
  site.alt='小满照片'
  const html=renderSite(site)
  assert.match(html,/href="mailto:studio@example.org"/)
  assert.match(html,/<img src="data:image\/png;base64,AA==" alt="小满照片">/)
  assert.doesNotMatch(html,/内部需求不出现|<script|<link/)
})
test('危险输入不能生成可执行标记、外部主图或恶意邮件链接',()=>{
  const site=draft('小满')
  site.name=site.items[0][0]=site.seo='"><script>alert(1)</script>'
  site.email='hello@example.org?bcc=other@example.org'
  site.photo='https://example.org/untrusted.svg'
  site.color='red}</style><script>'
  const html=renderSite(site)
  assert.doesNotMatch(html,/<script|<img|mailto:/)
  assert.match(html,/&lt;script&gt;/)
})

test('构建结果同时保留测算器、三处建站入口和完整工作台',()=>{
  const {readFileSync}=require('node:fs')
  const {join}=require('node:path')
  const read=path=>readFileSync(join(__dirname,'..',path),'utf8')
  const home=read('dist/index.html')
  assert.match(home,/id="tool"/)
  assert.equal(home.match(/href="\/builder\/"/g)?.length,3)
  for(const file of ['index.html','studio.js','site.js','studio.css']){
    assert.equal(read('dist/builder/'+file),read('public/builder/'+file))
  }
  assert.match(read('dist/builder/index.html'),/href="\/">返回测算器/)
})
