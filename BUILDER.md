# 筑页与 Shipsite 协作

项目为 `prj_ac77d2f9-172`，仓库为 `yueliangjiejie/site-bc0178c4`。筑页由 Codex 在 `codex/zhuye-builder` 分支维护。本次交付仅推送分支，保留原站、线上预览、Shipsite 自动化及现有工作流。

## 合并前

1. 对比最新的 `origin/main` 和 Shipsite 当前预览。原始基线为 `e6bf10f`。本次检查时预览 `ver_dd539d0b-23d` 与线上 `ver_f66a0162-c78` 的差异在 `content/payment-fees.json` 和 `lib/site-config.json`，本分支未取代这些文件。
2. 保留 `public/builder/`、`components/native/HomePage.tsx` 和 `components/site/SiteChrome.tsx` 里的建站逻辑。Shipsite 生成的改动先审阅再合并。同一次发布只从一个已验证的提交构建。当前 Shipsite Check 由平台手动触发，校验平台的版本包，不会自动部署此分支。
3. 在仓库根目录执行 `npm ci`、`npm run build` 和 `node --test checks/builder.test.cjs`，然后运行 `./node_modules/.bin/wrangler dev --local --env preview --ip 127.0.0.1 --port 4197`。检查首页测算、桌面和手机入口、`/builder/`、草稿恢复、离线下载和返回首页。
4. 将来获准切换原预览时，先协调停止对同一预览的并发写入，确认部署来自已验证的同一提交，并按上一步在原地址复测。正式发布须由站长另行确认。在确认平台能保留仓库改动之前，不要用平台重新生成的版本覆盖整站。

## 本机助手

构建后可单独启动 `node scripts/builder-local.mjs`，访问 `http://127.0.0.1:4186/builder/`。如原本机工作台仍占用 4186，需先结束旧进程。本机助手只提供构建后的静态资源和建站接口。原站后端使用上面的 Worker 环境验证。

AI 读取服务端环境变量 `ZHIPU_API_KEY`。需要为用户制作的单页生成预览时，才配置 `ZHUYE_WRANGLER` 为已登录的 Wrangler 可执行文件绝对路径。确认上传只创建项目预览 Worker 的版本链接。不要把该单页版本部署为整站。密钥、草稿和本机配置不提交。
