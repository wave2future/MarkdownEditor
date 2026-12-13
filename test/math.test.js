const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { Marked } = require('marked');
const katex = require('katex');

// Load the preview's Markdown configuration without starting Electron.
const source = fs.readFileSync(require.resolve('../renderer/app.js'), 'utf8');
const marked = new Marked();
vm.runInNewContext(source.slice(source.indexOf('function renderMath('), source.indexOf('function renderMarkdown(')), {
  marked, katex, window: { api: { highlight: text => text } }
});

const equation = String.raw`\frac1{12}\times1+\frac1{20}\times5
=\frac1{12}+\frac14=\frac13`;

test('a pasted equation renders all five fractions in one display', () => {
  const html = marked.parse('计算过程\n' + equation + '\n结果如下');
  assert.equal(html.match(/class="katex-display"/g)?.length, 1);
  assert.equal(html.match(/<mfrac>/g)?.length, 5);
  assert.ok(html.includes(katex.renderToString(equation, { displayMode: true })));
  assert.match(html, /<p>计算过程<\/p>/);
  assert.match(html, /<p>结果如下<\/p>/);
});

test('explicit math keeps its display or inline formatting', () => {
  assert.ok(marked.parse('$$\n' + equation + '\n$$').includes(katex.renderToString(equation, { displayMode: true })));
  assert.ok(marked.parse('$\\frac14$').includes(katex.renderToString('\\frac14')));
});

test('code, prose and incomplete fractions stay literal', () => {
  for (const input of ['```\n' + equation + '\n```', '`\\frac14`', '    \\frac14', '\\frac14 是四分之一', '\\frac1{']) {
    const html = marked.parse(input);
    assert.doesNotMatch(html, /katex/);
    assert.ok(html.includes('\\frac'));
  }
});
