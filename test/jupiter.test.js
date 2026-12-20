const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {Marked} = require('marked');
const katex = require('katex');

const script = fs.readFileSync(require.resolve('../renderer/markdown.js'), 'utf8');
const welcome = fs.readFileSync(require.resolve('../renderer/Welcome.md'), 'utf8');
const original = 'https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09/1/150260main_image_feature_592_ys_full.jpg';
const credit = 'https://science.nasa.gov/resource/family-portrait-of-the-jovian-system/';

for (const href of ['file:///app/renderer/index.html','file:///App/Preview/preview.html','file:///android_asset/preview.html']) {
  test('NASA image and credit stay distinct in '+href, () => {
    const marked = new Marked();
    const context = {marked,katex,URL,location:{href},window:{}};
    vm.runInNewContext(script,context);
    context.setDocBaseUrl(null);
    if (href.endsWith('index.html')) {
      context.window.api = {pathToFileUrl:path=>'file://'+path,highlight:code=>code};
      context.setDocBaseUrl('/Documents/download.md');
    }
    const copy = new URL('images/jupiter.jpg',href).href;
    const legacy = welcome.replace(original,'images/jupiter.jpg');
    assert.notEqual(legacy,welcome);
    for (const md of [welcome, legacy, legacy.replaceAll('\n', '\r\n'), context.welcomeMarkdown(legacy), context.welcomeMarkdown(
      legacy.replace('![Jupiter and its moons](images/jupiter.jpg)','```markdown\n$&\n```'))]) {
      const html = marked.parse(md);
      assert.ok(html.includes(`<a href="${original}"><img src="${copy}" alt="Jupiter and its moons"></a>`));
      assert.ok(html.includes(`<a href="${credit}">Image credit: NASA</a>`));
    }
    const linked = marked.parse(`[![Jupiter](${original})](${credit})`);
    assert.equal(linked.match(/<a /g).length,1);
    assert.ok(linked.includes(`<a href="${credit}"><img`));
    assert.ok(marked.parse('![A](https://example.org/pic.jpg)').includes('src="https://example.org/pic.jpg"'));
    if (href.endsWith('index.html')) {
      assert.ok(marked.parse('![Jupiter and its moons](images/jupiter.jpg)').includes('file:///Documents/images/jupiter.jpg'));
      assert.ok(marked.parse('![My photo](images/jupiter.jpg)').includes('file:///Documents/images/jupiter.jpg'));
    }
  });
}
