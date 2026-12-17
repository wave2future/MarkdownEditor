// Inspect the PDF itself: Chinese can be visible on screen and absent in print.
const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

async function renderPDF(dir) {
  const { app, BrowserWindow } = require('electron');
  app.setPath('userData', dir);
  app.dock.hide();
  await app.whenReady();
  const win = new BrowserWindow({ show: false });
  await win.loadFile(path.join(dir, 'sample.html'));
  const pdf = await win.webContents.printToPDF({ pageSize: 'A4', printBackground: true });
  fs.writeFileSync(path.join(dir, 'sample.pdf'), pdf);
}

function checkPrint(dir) {
  const css = pathToFileURL(require.resolve('../renderer/export.css'));
  const katexCss = pathToFileURL(require.resolve('katex/dist/katex.min.css'));
  const formula = require('katex').renderToString('6\\div 2=3\\text{小时}');
  fs.writeFileSync(path.join(dir, 'sample.html'), `<!doctype html><meta charset="utf-8">
    <link rel="stylesheet" href="${katexCss}">
    <link rel="stylesheet" href="${css}">
    <body class="markdown-body">
      <h1>中文标题</h1><p>正文，<strong>粗体</strong> ✅ 123</p>
      <pre><code>中文注释</code></pre><p>${formula}</p>
    </body>`);

  execFileSync(require('electron'), [__filename, dir], { timeout: 30000 });
  const text = execFileSync('xcrun', ['swift', '-e', `
    import PDFKit
    let data = FileHandle.standardInput.readDataToEndOfFile()
    print(PDFDocument(data: data)?.string ?? "")
  `], { input: fs.readFileSync(path.join(dir, 'sample.pdf')), encoding: 'utf8' }).replace(/\s/g, '');
  for (const expected of ['中文标题', '正文，', '粗体', '123', '中文注释', '6÷2=3', '小时']) {
    assert.ok(text.includes(expected), `Missing "${expected}" in PDF text: ${text}`);
  }
}

if (process.versions.electron) {
  const { app } = require('electron');
  renderPDF(process.argv[2]).then(() => app.exit(0), error => {
    console.error(error);
    app.exit(1);
  });
} else {
  const test = require('node:test');
  test('macOS PDF retains Chinese in headings, prose, code and math', {
    skip: process.platform !== 'darwin'
  }, (t) => {
    if (spawnSync('xcode-select', ['-p']).status !== 0) return t.skip('Requires Swift and PDFKit');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'markdown-print-test-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    checkPrint(dir);
  });
}
