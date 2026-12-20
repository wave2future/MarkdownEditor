// Browser integration test. Run against the local static site with Playwright.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');

async function verify(browser, width) {
  const page = await browser.newPage({viewport:{width, height:800}});
  const root = process.env.SITE_URL || 'http://127.0.0.1:8732';
  const problems = [];
  let remoteLoads = 0;
  page.on('pageerror', e => problems.push(e.message));
  page.on('console', msg => { if (msg.type()==='error') problems.push(msg.text().slice(0,160)); });
  await page.route('**/*', async route => {
    const request = route.request();
    if (request.url()==='https://example.org/test.jpg' && request.resourceType()==='image') {
      remoteLoads++;
      if (request.headers().referer) problems.push('Unexpected referrer');
      return route.fulfill({path:'renderer/images/jupiter.jpg',contentType:'image/jpeg'});
    }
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
  const home = root+(width < 760 ? '/zh/' : '/');
  await page.goto(home);
  const original = await page.inputValue('#demo textarea');
  const jump = label => page.locator('.chapters').getByTitle(label,{exact:true}).click();
  const demo = page.locator('#demo');
  await jump('A little math');
  await demo.locator('.katex-display').waitFor();
  assert.equal(await demo.locator('.katex').count(),2);
  assert.equal(await demo.locator('mfrac').count(),1);
  assert.equal(await demo.locator('.hljs-keyword').count(),2);
  await jump('Images');
  await demo.locator('img[alt^=Jupiter]').evaluate(img=>img.decode());
  await jump('Diagrams');
  await demo.locator('.diagram').waitFor({timeout:20000});
  assert(await demo.locator('.diagram').evaluate(img=>{
    const box=img.getBoundingClientRect(),pane=img.closest('.paper').getBoundingClientRect();
    return box.top >= pane.top-1 && box.bottom <= pane.bottom+1;
  }), 'entire flowchart visible');
  if (process.env.CAPTURE) await demo.screenshot({path:'/tmp/bo-home-'+width+'.png'});
  await demo.locator('[data-mode=edit]').click();
  await demo.locator('textarea').fill('![Test](https://example.org/test.jpg)\n<img src="https://example.org/no.jpg">');
  await demo.locator('[data-mode=preview]').click();
  await demo.locator('img[alt=Test]').evaluate(img=>img.decode());
  assert.equal(remoteLoads,1);
  await demo.locator('#reset').click();
  assert.equal(await demo.locator('textarea').inputValue(),original);
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('bo.editor.tab.v1')),null);
  await page.goto(home+'editor/');
  await page.click('#example');
  assert.equal(await page.inputValue('textarea'),original);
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
