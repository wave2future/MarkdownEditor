# Bo Markdown 官网

静态站点目录为 `site/`，英文首页在 `/`，简体中文在 `/zh/`。两种语言均有 support、privacy、terms 子目录。全部页面、图标、脚本和字体样式均可直接使用，没有后端、密钥或外部 CDN 依赖。浏览器演示只处理基础 Markdown，刷新会重置内容。

## 本地预览和 Cloudflare Pages

在仓库根目录执行 `python3 -m http.server 8716 --bind 127.0.0.1 --directory site`，打开 [英文首页](http://127.0.0.1:8716/) 或 [中文首页](http://127.0.0.1:8716/zh/)。站内链接从域名根目录开始，需通过 HTTP 预览。

- Git 集成选择 main 分支，根目录为仓库根目录，框架预设 None，构建命令留空，输出目录为 `site`。HTML 已提交，不需要安装 Electron 或 Android SDK。
- 直接上传时使用 `dist/Bo-Markdown-Pages.zip` 或 site 文件夹。重建 ZIP 可在 site 目录执行 `zip -X -r ../dist/Bo-Markdown-Pages.zip . -x '*.DS_Store'`。ZIP 根目录应含 index.html、404.html、_headers 和 assets。
- 部署后检查 /、/zh/、两种语言下的支持和政策页、404、浏览器控制台及 Android 下载。参考 [Pages 构建配置](https://developers.cloudflare.com/pages/configuration/build-configuration/) 和 [直接上传](https://developers.cloudflare.com/pages/get-started/direct-upload/)。

## 后续维护

修改 `scripts/build-site.py` 的下载区、首页和导航，政策与支持正文在 `scripts/site-copy.json`。用 Python 3.9+ 运行 `python3 scripts/build-site.py` 后将脚本和 site 一起提交。样式、在线演示和 404 页面直接维护。更新 Marked 或 DOMPurify 时同步 assets 中的浏览器脚本和 licenses.txt。

- Windows 固定到包含 Windows 安装包的 v2.2.2，更新时换成验证过的发行页。Android 目前为 android-v1.0.0，更新时同步下载链接、版本、发布说明和 APK 的 SHA-256，签名恢复见 [Android 签名](android-signing.md)。
- Apple 平台通过审核后，将 platforms 中对应的 None 改为商店 URL，更新按钮与说明。GitHub Issues 是公开渠道，若增加私人邮箱需同步两种语言的支持及隐私页面。
- 上线前确认条款日期和文案符合实际运营方式。当前不启用统计、表单、自动语言跳转或 Cookie 跟踪。域名确定后可加入绝对 canonical、社交预览图地址与站点地图。
