"""Regenerate the static English and Chinese HTML in site/ with Python 3."""
from pathlib import Path
from html import escape
import json

out = Path(__file__).resolve().parents[1] / 'site'
repo = 'https://github.com/wave2future/MarkdownEditor'
issues = repo+'/issues'
apk = repo+'/releases/download/android-v1.0.0/Bo.Markdown.1.0.0.Android.apk'
sha = 'b1060a0ab6ee8ffa24a147b7dc88e19de868c6f169b981315030040670990fb8'
origin = 'https://bomarkdown.com'
questions = json.loads(Path(__file__).with_name('faq.json').read_text(encoding='utf-8'))
sitemap = []
guide = ['# Bo Markdown', '', '> A free and open source Markdown editor with offline math and Mermaid previews. The browser demo is temporary.', '']
icons = {
'down':'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
'file':'M6 3h8l5 5v13H5V3h1m8 0v6h5M9 13h6m-6 4h6',
'panes':'M3 4h18v16H3zM12 4v16M6 8h3m-3 4h2m7-4h3m-3 4h3',
'graph':'M8 3h8v5H8zM3 16h7v5H3zM14 16h7v5h-7zM12 8v4m-6 4v-4h12v4',
'phone':'M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2M11 18h2',
'computer':'M3 4h18v12H3zM12 16v4m-5 0h10',
'reset':'M4 10a8 8 0 1 1 1 7M4 4v6h6',
'windows':'M3 5l18-3v20L3 19zM11 4v16M3 12h18',
'android':'M3 17a9 9 0 0 1 18 0zM5 5l3 4m11-4-3 4M8 13h.2m7.6 0h.2',
'arrow':'M5 19 19 5M6 5h13v13',
'globe':'M2 12h20M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20m0 0q-9 10 0 20 9-10 0-20'
}
def icon(name):
    return f'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="{icons[name]}"/></svg>'

scripts=Path(__file__).parent
languages=json.loads((scripts/'languages.json').read_text(encoding='utf-8'))
base_copy=json.loads((scripts/'site-copy.json').read_text(encoding='utf-8'))
editor_copy=json.loads((scripts/'editor-copy.json').read_text(encoding='utf-8'))
for lang,(home,native,locale) in languages.items():
    zh=lang=='zh-Hans'
    catalog=None if lang in ('en','zh-Hans') else json.loads(
        (scripts/'locales'/f'{lang}.json').read_text(encoding='utf-8'))
    def t(en,cn):
        if catalog:
            return catalog['ui'][en]
        return cn if zh else en
    guide.append('\n## '+native+'\n')
    tagline=t('Free and open source Markdown editor','免费开源的 Markdown 编辑器')
    download=t('Download','下载')
    support=t('Support','支持')
    terms=t('Terms of Service','服务条款')
    privacy=t('Privacy Policy','隐私政策')
    features=t('Features','产品功能')
    brand=f'<a class="brand" href="{home}"><img src="/assets/icon.png" width="44" height="44" alt="">Bo Markdown</a>'
    (online,new_file,open_file,save_file,start,draft,warning,replace,error,scope,*tools)=editor_copy[lang]
    faq=t('FAQ','常见问题')
    items = [(row[0], *(catalog['faq'][row[0]] if catalog else row[1+int(zh)])) for row in questions]

    def page(slug,title,desc,html):
        folder=out/home.strip('/')/slug
        folder.mkdir(parents=True,exist_ok=True)
        suffix=slug+'/' if slug else ''
        choices=''.join(f'<a lang="{code}" hreflang="{code}" href="{path}{suffix}"'+
                        (' aria-current="page"' if code==lang else '')+f'>{label}</a>'
                        for code,(path,label,_) in languages.items())
        picker=f'<details class="languages"><summary aria-label="{t("Language","语言")} · {native}">{icon("globe")}<span>{lang.upper()}</span></summary><div>{choices}</div></details>'
        locales=''.join(f'<meta property="og:locale:alternate" content="{region}">' for _,_,region in languages.values() if region!=locale)
        demo=''.join(f'<script defer src="/assets/{name}.js"></script>' for name in ('marked','purify','demo')) if not slug else ''
        if slug=='editor':
            demo='<link rel="stylesheet" href="/assets/editor.css">'+''.join(
                f'<script defer src="/assets/{name}.js"></script>' for name in ('marked','purify','editor'))
        if not slug:
            desc=tagline+('。' if lang in ('zh-Hans','zh-Hant','ja') else '. ')+desc
        url=origin+home+suffix
        variants={code:origin+value[0]+suffix for code,value in languages.items()}
        variants['x-default']=variants['en']
        alternates=''.join(f'<link rel="alternate" hreflang="{key}" href="{value}">' for key,value in variants.items())
        links=''.join(f'<xhtml:link rel="alternate" hreflang="{key}" href="{value}"/>' for key,value in variants.items())
        sitemap.append(f'<url><loc>{url}</loc>{links}</url>')
        guide.append(f'- [{title}]({url}): {desc}')
        heading=title+' · Bo Markdown' if slug else 'Bo Markdown — '+title
        image=origin+'/assets/'+('share' if home=='/' else 'share-'+home.strip('/'))+'.png'
        site_id=origin+'/#website'
        app_id=origin+'/#app'
        document={'@type':'FAQPage' if slug=='faq' else 'WebPage','@id':url+'#page',
                  'url':url,'name':heading,'description':desc,'inLanguage':lang,'isPartOf':{'@id':site_id}}
        graph=[{'@type':'WebSite','@id':site_id,'name':'Bo Markdown','url':origin+'/',
                'inLanguage':list(languages)},document]
        if not slug:
            document['mainEntity']={'@id':app_id}
            graph.append({'@type':'SoftwareApplication','@id':app_id,'name':'Bo Markdown',
                'url':origin+'/','applicationCategory':'ProductivityApplication','description':desc,
                'operatingSystem':['Windows','Android 8.0+','macOS','iOS','iPadOS'],
                'isAccessibleForFree':True,'license':'https://opensource.org/license/mit/',
                'image':image,'downloadUrl':url+'#download','sameAs':repo,
                'featureList':[row[1] for row in cards]})
        else:
            document['breadcrumb']={'@id':url+'#breadcrumbs'}
            graph.append({'@type':'BreadcrumbList','@id':url+'#breadcrumbs','itemListElement':[
                {'@type':'ListItem','position':1,'name':'Bo Markdown','item':origin+home},
                {'@type':'ListItem','position':2,'name':title,'item':url}]})
        if slug=='faq':
            document['mainEntity']=[{'@type':'Question','url':url+'#'+key,'name':q,
                'acceptedAnswer':{'@type':'Answer','text':a}} for key,q,a in items]
        schema=json.dumps({'@context':'https://schema.org','@graph':graph},ensure_ascii=False).replace('<',r'\u003c')
        desc=escape(desc)
        heading=escape(heading)
        (folder/'index.html').write_text(f'''<!doctype html>
<html lang="{lang}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{heading}</title><meta name="description" content="{desc}">
<link rel="canonical" href="{url}">{alternates}
<meta name="robots" content="index,follow,max-image-preview:large">
<meta property="og:type" content="website"><meta property="og:site_name" content="Bo Markdown">
<meta property="og:locale" content="{locale}">{locales}
<meta property="og:url" content="{url}"><meta property="og:title" content="{heading}"><meta property="og:description" content="{desc}">
<meta property="og:image" content="{image}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta property="og:image:alt" content="{t('Bo Markdown local Markdown editor','Bo Markdown 本地 Markdown 编辑器')}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="{heading}"><meta name="twitter:description" content="{desc}"><meta name="twitter:image" content="{image}">
<meta name="theme-color" content="#fafbff">
<script type="application/ld+json">{schema}</script>
<link rel="icon" href="/assets/icon.png"><link rel="stylesheet" href="/assets/style.css">{demo}<script defer src="/assets/faq.js"></script>
</head><body>
<header><nav>{brand}<a class="online" href="{home}editor/">{online}</a><a class="wide" href="{home}#features">{features}</a><a href="{home}faq/">{faq}</a><a href="{home}support/">{support}</a>{picker}<a class="btn" href="{home}#download">{download}</a></nav></header>
<main>{html}</main>
<footer><div>{brand}<a href="{home}faq/">{faq}</a><a href="{home}support/">{support}</a><a href="{home}terms/">{terms}</a><a href="{home}privacy/">{privacy}</a><a href="{repo}">GitHub {icon('arrow')}</a></div><small>© 2026 Bo Markdown</small></footer>
</body></html>''',encoding='utf-8')
    sample=t("""# Above the clouds

A field guide to **watching the stars** from the ridge.

## What to bring

- [x] A warm jacket
- [x] Binoculars
- [ ] A red flashlight

> Let your eyes adjust to the dark.""","""# 云端之上

一份在山脊上**观察星空**的旅行笔记。

## 出发前的清单

- [x] 保暖外套
- [x] 双筒望远镜
- [ ] 红光手电筒

> 给眼睛一点时间，慢慢适应黑暗。""")
    modes=''.join(f'<button data-mode="{mode}">{label}</button>' for mode,label in [('edit',t('Edit','编辑')),('split',t('Split','分栏')),('preview',t('Preview','预览'))])
    formats=''.join(f'<button data-format="{key}" title="{label}" aria-label="{label}">{symbol}</button>'
                    for key,label,symbol in zip(('heading','bold','italic','code','list','quote'),tools,
                    ('H1','<strong>B</strong>','<em>I</em>','&lt;/&gt;','☷','❞')))
    page('editor',online,scope,f'''<section id="workspace" data-view="split" data-confirm="{replace}" data-error="{error}">
<div class="files"><h1>{online}</h1><button id="new">{new_file}</button><button id="open">{open_file}</button>
<input type="file" hidden accept=".md,.markdown,.txt,.mdown"><button class="btn" id="save">{icon('down')}{save_file}</button></div>
<div class="sheet"><div class="bar"><section class="formats">{formats}</section><div>{modes}</div></div>
<div class="panes"><textarea aria-label="{t('Markdown source','Markdown 源码')}" placeholder="{start}" autocapitalize="off" spellcheck="false"></textarea>
<article class="paper" aria-label="{t('Preview','预览')}" data-empty="{t('Preview','预览')}"></article></div>
<div class="status"><output data-warning="{warning}">{draft}</output><span id="filename"></span><div><span id="count">0</span> {t('characters','字')}</div></div></div>
<a class="scope" href="{home}#download">{scope}</a></section>''')
    intro=t('Write in plain text, preview equations and diagrams, and keep your Markdown files on your device.','用纯文本写作，随时预览公式与图表。Markdown 文档保存在你的设备上。')
    hero=f'''<section class="hero">
<a class="open-source" href="{repo}" rel="noopener">{tagline} {icon('arrow')}</a>
<h1>{t("Write in Markdown.<br><em>See it take shape.</em>","用 Markdown 写作，<br><em>让想法成形。</em>")}</h1>
<p>{intro}</p><div class="actions"><a class="btn" href="#download">{icon("down")}{t("Get Bo Markdown","下载 Bo Markdown")}</a><a class="btn plain" href="{home}editor/">{online} ↗</a></div>
<div class="demo" id="demo" data-view="split">
<div class="bar"><i></i><b>{icon('file')}{t('Stargazing.md','观星笔记.md')}</b><div>{modes}</div></div>
<div class="panes"><textarea maxlength="10000" spellcheck="false" aria-label="{t('Markdown source','Markdown 源码')}">{escape(sample)}</textarea><article class="paper" aria-label="{t('Preview','预览')}"></article></div>
<div class="status"><button id="reset">{icon('reset')}{t('Reset example','恢复示例')}</button><span>{t('Interactive demo · Changes are temporary','在线体验 · 内容不保存')}</span><small><span id="count"></span> {t('characters','字')}</small></div></div></section>'''
    cards=[
        ('panes',t('Edit and preview','边写边看'),t('On desktop, put your source and formatted page side by side. On a phone, tap Preview to read without the markup.','桌面端并排查看源码和排版。手机上轻点「预览」，即可专注阅读。')),
        ('graph',t('Draw with text','用文字画图'),t('Turn a Mermaid block into a flowchart or typeset a formula with KaTeX. Both work offline in the current desktop and mobile builds.','用 Mermaid 绘制流程图，用 KaTeX 排版数学公式。最新的桌面和移动版本均支持离线预览。')),
        ('file',t('Keep the original','保留原始文档'),t('Keep your work in ordinary .md files. Export a PDF or HTML page on desktop, or share a Markdown copy from your phone.','用通用的 .md 文件保留原稿。电脑上可以导出 PDF 或 HTML，手机上可以分享 Markdown 副本。'))]
    body=f'''<section class="wrap" id="features"><span class="label">{features}</span><h2>{t('From rough notes to a finished page.','从随手记到正式文稿。')}</h2><div class="features">'''+''.join(f'<article>{icon(i)}<h3>{head}</h3><p>{copy}</p></article>' for i,head,copy in cards)+'</div></section>'
    platforms=[
        ('windows','Windows',t('v2.2.2 · Listed as Markdown Editor','v2.2.2 · 发布名称为 Markdown Editor'),repo+'/releases/tag/v2.2.2',t('GitHub Release','前往 GitHub 下载')),
        ('android','Android',t('v1.0.0 · Android 8.0 or later','v1.0.0 · Android 8.0 及以上'),apk,t('Download APK','下载 APK')),
        ('computer','macOS',t('Mac App Store submission pending','尚未提交至 Mac App Store'),None,t('Coming soon','待上架')),
        ('phone','iOS & iPadOS',t('App Store submission pending','尚未提交至 App Store'),None,t('Coming soon','待上架'))]
    body+=f'''<section id="download"><div class="wrap"><span class="label">{download}</span><h2>{t('Choose your device.','选择你的设备。')}</h2><div class="platforms">'''
    for i,name,copy,url,label in platforms:
        action=f'<a href="{url}">{label} {icon("down" if i=="android" else "arrow")}</a>' if url else f'<span>{label}</span>'
        body+=f'<article>{icon(i)}<div><h3>{name}</h3><p>{copy}</p></div>{action}</article>'
    body+=f'''</div><div class="verify"><a href="{repo}/releases/tag/android-v1.0.0">{t("Android release notes","Android 发布说明")} ↗</a><details><summary>{t("Verify the APK","校验 APK")}</summary><code>SHA-256 {sha}</code></details></div></div></section>
<section class="help"><h2>{t("Need a hand?","需要帮助？")}</h2><p>{t("Learn how to open files, save a copy and troubleshoot previews.","了解如何打开文档、导出副本和排查预览问题。")}</p><a href="{home}support/">{t("Visit support","前往支持中心")} →</a></section>'''
    def answers(rows):
        return ''.join(f'<details id="{key}"><summary>{escape(q)}</summary><p>{escape(a)}</p></details>'
                       for key,q,a in rows)
    faq_heading=t('Frequently asked questions','常见问题')
    body+=f'''<section class="wrap faq"><h2>{faq_heading}</h2>{answers(items[:4])}
<a href="{home}faq/">{t("See all questions","查看全部问题")} →</a></section>'''
    page('',t('Offline Markdown editor for notes, math and diagrams','本地 Markdown 编辑器，支持公式与流程图'),
         t('Write offline with KaTeX and Mermaid. Try Bo Markdown online or download it for Windows and Android.',
           'Bo Markdown 支持离线写作、KaTeX 数学公式和 Mermaid 流程图。在线体验或下载 Windows 安装包和 Android APK。'),hero+body)
    groups=[(0,4,t('Writing and exporting','写作与导出')),(4,8,t('Downloads and local files','下载与本地文件')),(8,12,t('Formatting and compatibility','排版与兼容性'))]
    content=f'<article class="doc faq"><a href="{home}">← Bo Markdown</a><h1>{faq_heading}</h1>'
    for start,end,group in groups:
        content+=f'<h2>{group}</h2>'+answers(items[start:end])
    content+=f'<a href="{home}#download">{t("Downloads","下载中心")} →</a> · <a href="{home}support/">{support} →</a></article>'
    page('faq',t('Markdown editor FAQ','Markdown 编辑器常见问题'),
         t('Answers about Bo Markdown downloads, offline editing, local storage, Android imports, PDF export, math, Mermaid and file compatibility.',
           '了解 Bo Markdown 的各平台下载方式、离线使用、文件保存位置、Android 导入、PDF 导出、数学公式、Mermaid 流程图和文件兼容性。'),content)
    for slug,title in [('terms',terms),('privacy',privacy),('support',support)]:
        data=catalog[slug] if catalog else base_copy[slug][int(zh)]
        content=f'<article class="doc"><a href="{home}">← Bo Markdown</a><h1>{title}</h1>'
        if slug!='support':content+=f'<small>{t("Updated December 19, 2026","更新于 2026 年 12 月 19 日")}</small>'
        for h,para in data:
            content+=f'<h2>{h}</h2><p>{para}</p>'
        content+=f'<a class="btn" href="{issues}">{t("Open GitHub Issues","打开 GitHub Issues")} {icon("arrow")}</a></article>'
        if slug=='support':
            content=content.replace('</h1>',f'</h1><a href="{home}faq/">{faq_heading} →</a>')
        page(slug,title,data[0][1],content)


(out/'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n'
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n'
    +'\n'.join(sitemap)+'\n</urlset>\n',encoding='utf-8')
(out/'robots.txt').write_text(f'User-agent: *\nAllow: /\n\nSitemap: {origin}/sitemap.xml\n')
guide+=['','## Official releases','',f'- [Windows 2.2.2, listed as Markdown Editor]({repo}/releases/tag/v2.2.2)',
        f'- [Android 1.0.0 for Android 8.0+]({repo}/releases/tag/android-v1.0.0)',
        f'- [Source and release history]({repo})','', 'The Mac App Store and iOS App Store versions are pending submission.']
(out/'llms.txt').write_text('\n'.join(guide)+'\n',encoding='utf-8')

not_found=out/'404.html'
content='<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">\n<meta name="robots" content="noindex"><title>Page not found · Bo Markdown</title><link rel="stylesheet" href="/assets/style.css"><link rel="icon" href="/assets/icon.png"></head>\n<body>'
choices=' '.join(f'<a href="{route}" lang="{code}">{name}</a>' for code,(route,name,_) in languages.items())
not_found.write_text(content+f'''<main class="doc"><img width="80" height="80" alt="Bo Markdown" src="/assets/icon.png">
<h1>404 · Page not found</h1><p>The page may have moved. Choose a homepage to continue.</p>
<div class="home-links">{choices}</div></main></body></html>
''',encoding='utf-8')
