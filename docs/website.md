# Bo Markdown 官网

静态站点目录为 `site/`，英文首页在 `/`，简体中文在 `/zh/`。共 30 种语言，每种均有 editor、faq、support、privacy、terms 子目录。全部页面、图标、脚本和字体样式均可直接使用，没有后端、密钥或外部 CDN 依赖。首页演示和独立编辑器共用 renderer/Welcome.md、site/assets/preview.js 和 preview.css。首页支持 HTTPS 图片预览，浏览器会向图片网站请求资源，不发送来源页。示例中的木星图使用本站副本。首页刷新会重置内容，不会影响独立编辑器草稿。

## 在线编辑器

首页的体验区保持临时演示。导航和首屏按钮进入独立的 /editor/ 或对应语言路径。编辑器使用浏览器 sessionStorage 保存单份标签页草稿，切换语言或刷新可恢复。关闭标签页前请下载 .md。打开文件只读取本地副本，不覆盖磁盘文件。支持 UTF-8 的 .md、.markdown、.mdown 和 .txt 文件，导入上限 1 MB。在线编辑器支持 KaTeX、Mermaid、代码高亮、表格和任务列表。打开示例读取内置 Welcome 文档，木星图片使用 NASA 公开原图链接，预览加载站内副本。支持内嵌的 PNG、JPEG、GIF、WebP。其他远程图片和本地相对路径仅显示替代文本，HTML 按文本展示。

脚本和样式在 site/assets/editor.js 及 editor.css。文案在 scripts/editor-copy.json，列顺序对应 build-site.py 中的解构和工具栏按钮。验证时检查桌面分栏、手机切换、刷新与切换语言、取消替换、导入和下载，以及带原始 HTML 和外部图片的预览是否避免网络请求。

编辑器复用 renderer/markdown.js，运行生成器会同步到 site/assets/preview/markdown.js。更新依赖或示例图片后，先运行 `ESBUILD=dist/pages-tools/node_modules/.bin/esbuild node scripts/editor-vendor.cjs`（也可使用 PATH 中的 esbuild 0.28.2），再生成站点。Mermaid 仅在出现对应代码块时按需加载。浏览器测试需要 Playwright 和 Chromium，启动下方预览后执行 `SITE_URL=http://127.0.0.1:8716 node scripts/check-editor.cjs`，可用 CHROME 指定浏览器路径。

## 本地预览和 Cloudflare Pages

在仓库根目录执行 `python3 -m http.server 8716 --bind 127.0.0.1 --directory site`，打开 [英文首页](http://127.0.0.1:8716/) 或 [中文首页](http://127.0.0.1:8716/zh/)。站内链接从域名根目录开始，需通过 HTTP 预览。

- Git 集成选择 main 分支，根目录为仓库根目录，框架预设 None，构建命令留空，输出目录为 `site`。HTML 已提交，不需要安装 Electron 或 Android SDK。
- 直接上传时使用 `dist/Bo-Markdown-Pages.zip` 或 site 文件夹。重建 ZIP 可在 site 目录执行 `zip -X -r ../dist/Bo-Markdown-Pages.zip . -x '*.DS_Store'`。ZIP 根目录应含 index.html、404.html、_headers 和 assets。
- 部署后检查 /、/zh/、各语言下的支持和政策页、404、浏览器控制台及 Android 下载。参考 [Pages 构建配置](https://developers.cloudflare.com/pages/configuration/build-configuration/) 和 [直接上传](https://developers.cloudflare.com/pages/get-started/direct-upload/)。

## 语言版本

语言菜单、静态路径和分享区域代码由 `scripts/languages.json` 定义。英文 /、简体中文 /zh/、繁体中文 /zh-tw/、日本語 /ja/、한국어 /ko/、Français /fr/、Deutsch /de/、Español /es/、Português (Brasil) /pt-br/、Italiano /it/、Русский /ru/。切换语言会保留页面及链接中的 FAQ 问题 ID，演示内容不会跨页面保存。

英文、简体中文沿用基础文案。其余语言在 `scripts/locales/<语言代码>.json`，ui 以英文原文为键，faq 以固定 ID 为键。修改英文键或新增 FAQ 时同步更新各语言文件，再运行生成器。支持和政策页按语言独立组织，正式上线前应复核政策译文。每种语言有 6 个页面，共 180 个网址。分享图使用各语言 ui.card 文案。

## 后续维护

修改 `scripts/build-site.py` 的下载区、首页和导航，政策与支持正文在 `scripts/site-copy.json`。用 Python 3.9+ 运行 `python3 scripts/build-site.py` 后将脚本和 site 一起提交。样式、在线演示和 404 页面直接维护。更新 Marked 或 DOMPurify 时同步 assets 中的浏览器脚本和 licenses.txt。

- Windows 固定到包含 Windows 安装包的 v2.2.2，更新时换成验证过的发行页。Android 目前为 android-v1.0.0，更新时同步下载链接、版本、发布说明和 APK 的 SHA-256，签名恢复见 [Android 签名](android-signing.md)。
- Apple 平台通过审核后，将 platforms 中对应的 None 改为商店 URL，更新按钮与说明。GitHub Issues 是公开渠道，若增加私人邮箱需同步各语言的支持及隐私页面。
- 上线前确认条款日期和文案符合实际运营方式。当前不启用统计、表单、自动语言跳转或 Cookie 跟踪。

## 搜索与问答内容

官网使用 https://bomarkdown.com ，默认英文，简体中文路径为 /zh/。生产环境以该域名为准，其他域名可按路径永久重定向至主域。保留末尾斜杠。所有正式页面均生成绝对 canonical、30 个 hreflang 和 x-default 互链。404 页面不加入索引。站点地图在 /sitemap.xml，爬虫配置在 /robots.txt，/llms.txt 额外提供供机器读取的产品与来源索引。

编辑 scripts/faq.json 后运行 python3 scripts/build-site.py。每条记录的第一项是固定片段 ID，随后是英中问答。前五条同时出现在首页，独立 FAQ 页按主题分组。引用中文问题可使用 https://bomarkdown.com/zh/faq/#mermaid 。生成器同时更新 JSON-LD、站点地图及 llms.txt，平台发布状态变化后请同步更新下载区、FAQ、支持说明和机器索引。更新品牌分享图时从仓库根目录执行 node_modules/.bin/electron scripts/site-cards.cjs。

发布后检查正式域名的 robots.txt、sitemap.xml 和各语言的分享图片可访问。在 Google Search Console 和 Bing Webmaster Tools 验证域名后提交 https://bomarkdown.com/sitemap.xml 。检查 Cloudflare 访问策略是否符合对搜索及 AI 抓取的预期。可在站长工具中检查索引和查询表现，结构化数据及机器索引不保证排名或被引用。

## 当前 Cloudflare Pages 生产发布

项目名称为 bomarkdown，生产分支为 main，使用 Direct Upload。当前公开地址为 https://bomarkdown.pages.dev/ 。提交代码后需要单独上传。执行 `python3 scripts/build-site.py` 和 `python3 scripts/pages-preview.py` 后，使用 `wrangler pages deploy dist/pages-dev --project-name bomarkdown --branch main`。该副本使用 pages.dev 的规范链接、分享图和站点地图。只上传生成目录。

确认 bomarkdown.com 已绑定且 HTTPS 生效后，用 `wrangler pages deploy site --project-name bomarkdown --branch main` 切换到正式域名版本。dist/Bo-Markdown-Pages.zip 同样使用正式域名。届时更新主域跳转及搜索平台的站点地图。

新增语言时同步更新 scripts/languages.json 和 scripts/editor-copy.json。阿拉伯语和希伯来语使用从右到左的界面。运行 python3 scripts/build-site.py，再运行 node_modules/.bin/electron scripts/site-cards.cjs --missing 补齐分享图，最后运行 python3 scripts/check-site.py 检查所有页面和站点地图。
