"""Check all generated routes and their language alternatives before publishing."""
import json
from pathlib import Path
import re
from xml.etree import ElementTree

scripts = Path(__file__).resolve().parent
site = scripts.parent / 'site'
languages = json.loads((scripts / 'languages.json').read_text())
editor = json.loads((scripts / 'editor-copy.json').read_text())
assert languages.keys() == editor.keys()
domain = 'https://bomarkdown.com'
expected = set()
for section in ('', 'editor/', 'faq/', 'support/', 'terms/', 'privacy/'):
    links = {lang: domain + path + section for lang, (path, *_) in languages.items()}
    expected.update(links.values())
    links['x-default'] = links['en']
    for lang, (path, *_) in languages.items():
        page = site / path.strip('/') / section / 'index.html'
        html = page.read_text()
        assert f'<html lang="{lang}"' in html, page
        assert ('dir="rtl"' in html.split('<head>')[0]) == (lang in ('ar', 'he')), page
        assert f'<link rel="canonical" href="{links[lang]}">' in html, page
        assert dict(re.findall(r'<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"', html)) == links, page
        assert len(editor[lang]) == len(editor['en']) and all(editor[lang]), page
        if section == 'faq/':
            assert html.count('<details id=') == 13, page
        for block in re.findall(r'<script type="application/ld\+json">(.*?)</script>', html, re.S):
            json.loads(block)
        card = re.search(r'property="og:image" content="https://bomarkdown.com/([^"]+)"', html)
        assert card and (site / card[1]).is_file(), page
urls = ElementTree.parse(site / 'sitemap.xml').findall('.//{*}loc')
assert len(urls) == len(expected) and {url.text for url in urls} == expected
print(f'{len(languages)} languages, {len(expected)} pages verified')
