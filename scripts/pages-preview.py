"""Prepare the public pages.dev build while the custom domain is not active."""
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZIP_DEFLATED
import shutil

root = Path(__file__).resolve().parents[1]
site = root / 'site'
dist = root / 'dist'
dist.mkdir(exist_ok=True)
with TemporaryDirectory(dir=dist) as tmp:
    stage = Path(tmp)
    with ZipFile(dist/'Bo-Markdown-Pages.zip', 'w', ZIP_DEFLATED) as archive:
        for src in sorted(site.rglob('*')):
            if not src.is_file() or src.name.startswith('.'):
                continue
            rel = src.relative_to(site)
            archive.write(src, rel)
            target = stage/rel
            target.parent.mkdir(exist_ok=True, parents=True)
            data = src.read_bytes()
            if src.suffix in ('.html', '.xml', '.txt'):
                data = data.replace(b'https://bomarkdown.com', b'https://bomarkdown.pages.dev')
            target.write_bytes(data)
    output = dist/'pages-dev'
    if output.exists():
        shutil.rmtree(output)
    stage.rename(output)
