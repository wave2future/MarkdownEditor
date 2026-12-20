// Browser integration test. Run against the local static site with Playwright.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');

async function verify(browser, width) {
  const page = await browser.newPage({viewport:{width, height:800}});
  const root = process.env.SITE_URL || 'http://127.0.0.1:8732';
  const problems = [];
  page.on('pageerror', e => problems.push(e.message));
  page.on('console', msg => { if (msg.type()==='error') problems.push(msg.text().slice(0,160)); });
  await page.route('**/*', async route => {
    const request = route.request();
    if (!request.url().startsWith(root+'/')) {
      problems.push(request.url().slice(0,100));
      return route.abort();
    }
    if (!process.env.SITE_URL && request.isNavigationRequest()) {
      const response = await route.fetch();
      const csp = fs.readFileSync('site/_headers','utf8').split('Content-Security-Policy: ')[1].split('\n')[0];
      return route.fulfill({response,headers:{...response.headers(),'content-security-policy':csp}});
    }
    return route.continue();
  });
  page.setDefaultTimeout(8000);
  await page.goto(root+(width < 760 ? '/zh/editor/' : '/editor/'));
  await page.click('#example');
  if (width < 760) await page.click('[data-mode=preview]');
  const preview = page.locator('.paper');
  const diagram = preview.locator('.diagram');
  try {
    await diagram.waitFor();
    for (const [selector,count] of Object.entries({
      'h1':1, 'blockquote':1, 'ol ul':1, 'input:checked':1, 'input:disabled':3,
      'del':1,'hr':1,'th[align=center]':1,'td[align=right]':2,
      '.katex':2,'.katex-display':1,'mfrac':1,'.hljs-keyword':2,
      'a[href^="https://assets.science.nasa.gov/"] img':1
    })) assert.equal(await preview.locator(selector).count(),count,selector);
    assert(await preview.locator('img').evaluateAll(images=>images.every(i=>i.naturalWidth>0)));
    const svg = decodeURIComponent(await diagram.getAttribute('src'));
    for (const label of ['Plan','Observe','Sketch','Review']) assert(svg.includes(label));
    assert(await preview.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    if (process.env.CAPTURE) {
      await diagram.screenshot({path:'/tmp/bo-flow-'+width+'.png'});
      await preview.locator('.katex-display').screenshot({path:'/tmp/bo-math-'+width+'.png'});
    }
    await page.click('[data-mode=edit]');
    await page.fill('textarea',[
      '`$literal$` and $x^2$', '','~~~mermaid','invalid','~~~','',
      '~~~mermaid','sequenceDiagram','Alice->>Bob: Hello','~~~',
      '![remote](https://example.org/no.png)','<img src="https://example.org/no.jpg">'
    ].join('\n'));
    await page.click('[data-mode=preview]');
    await diagram.waitFor();
    assert.equal(await preview.locator('.katex').count(),1);
    assert.equal(await preview.locator('code.language-mermaid').count(),1);
    assert.equal(await preview.locator('img').count(),1);
    assert.deepEqual(problems,[]);
    console.log('OK',width);
  } catch (e) {
    console.error(problems,await preview.innerText().then(s=>s.slice(-200)));
    throw e;
  } finally { await page.close(); }
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME});
  try { for (const width of [1300,375]) await verify(browser,width); }
  finally { await browser.close(); }
})();
