const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { Marked } = require('marked');
const katex = require('katex');

// Load the preview's Markdown configuration without starting Electron.
const source = fs.readFileSync(require.resolve('../renderer/markdown.js'), 'utf8');
const marked = new Marked();
vm.runInNewContext(source, {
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

test('code and incomplete fractions stay literal', () => {
  for (const input of ['```\n' + equation + '\n```', '`\\frac14`', '    \\frac14', '\\frac1{']) {
    const html = marked.parse(input);
    assert.doesNotMatch(html, /katex/);
    assert.ok(html.includes('\\frac'));
  }
});

const formulas = [
  String.raw`\frac14+\frac34=1`, String.raw`\frac{x+1}{2}`,
  String.raw`\frac{1}{\sqrt{2}}`, String.raw`\dfrac12`, String.raw`1+\frac12`,
  String.raw`\sqrt{9}=3`, 'x^2+y^2=z^2', 'a_{n+1}=a_n+1',
  String.raw`\sum_{i=1}^n i`, String.raw`\int_0^1 x\,dx`,
  String.raw`\sin^2 x+\cos^2 x=1`, String.raw`\lim_{x\to0}\frac{\sin x}{x}=1`,
  String.raw`\begin{pmatrix}1&2\\3&4\end{pmatrix}`,
  String.raw`\begin{bmatrix}
1 & 2 \\
3 & 4
\end{bmatrix}`,
  String.raw`\frac12
+\frac12=1`,
  String.raw`\frac12
=0.5`
];

test('standalone formulas work with and without display delimiters', () => {
  for (const tex of formulas) {
    const expected = katex.renderToString(tex, { displayMode: true });
    for (const input of [tex, '  $$\n' + tex + '\n$$  ']) {
      const html = marked.parse('计算\n' + input + '\n结果');
      assert.ok(html.includes(expected), input);
      assert.match(html, /<p>结果<\/p>/);
    }
  }
});

test('inline math allows padding, line breaks and double dollars inside prose', () => {
  assert.ok(marked.parse('$\nx^2\n$').includes(katex.renderToString('x^2')));
  for (const delim of ['$', '$$']) {
    for (const tex of ['x^2', '2x', '2xy+3', 'x\n+\\frac12\n=y', equation, 'x^2\n+y^2=z^2', '\\sqrt{2}\n+\\sqrt{3}']) {
      const html = marked.parse('答案 ' + delim + ' ' + tex + ' ' + delim + ' 如上');
      assert.ok(html.includes(katex.renderToString(tex)), delim + tex);
    }
  }
});

test('prices, identifiers, lists, prose and escaped dollars are preserved', () => {
  for (const input of ['花了 $5 和 $10', '$5 and $10', '$ 5 到 $ 10', 'cost $5.00, then $12',
    'a_b.md', 'a_b.txt', 'user_id=42', 'v1_2', 'example: x^2', '普通文字 x^2', '\\$x^2\\$',
    '    x^2', '`x^2`', '~~~tex\nx^2\n~~~', 'C:\\sqrt\\file', '## x^2']) {
    assert.doesNotMatch(marked.parse(input), /katex/, input);
  }
  const html = marked.parse('价格 $5，公式 $x^2$。');
  assert.ok(html.includes('价格 $5，公式 '));
  assert.ok(html.includes(katex.renderToString('x^2')));
  assert.match(marked.parse('- x^2'), /<ul>/);
});

test('adjacent displays stay separate and sample document still renders', () => {
  const html = marked.parse('$$x^2$$  \n$$y^2$$\n');
  assert.equal(html.match(/katex-display/g)?.length, 2);
  const sample = marked.parse(fs.readFileSync(require.resolve('../sample.md'), 'utf8'));
  assert.equal(sample.match(/katex-display/g)?.length, 3);
  assert.doesNotMatch(sample, /katex-error/);
});

test('numbered answers render ten inline fractions without consuming units or feedback', () => {
  const answers = String.raw`（1）	\frac1{20}、\frac1{12}、\frac1{15}	✅
（2）	5天	✅
（3）	\frac52 天	✅ 答语不完整
（4）	\frac35	✅
（5）	\frac{15}4 天	✅
（6）	12天	✅
（7）	\frac{44}9 天	✅
（8）	\frac{17}4 天	✅
（9）	\frac{46}5 天	✅
（10）	\frac32 天	❌ 正确答案为5天`;
  const html = marked.parse(answers);
  assert.equal(html.match(/<mfrac>/g)?.length, 10);
  assert.doesNotMatch(html, /katex-display|katex-error/);
  const restored = answers.replace(/\\frac(?:\d|\{\d+\})(?:\d|\{\d+\})/g, tex => katex.renderToString(tex));
  assert.equal(html, '<p>' + restored.replaceAll('\n', '<br>') + '</p>\n');
});

test('inline fractions work in tables and respect escapes, code and incomplete input', () => {
  const html = marked.parse('|答案|备注|\n|---|---|\n|\\frac{15}{4}天|✅|');
  assert.ok(html.includes('<td>' + katex.renderToString('\\frac{15}{4}') + '天</td>'));
  for (const text of ['输入 \\\\frac12', '输入 `\\frac12`', '输入 \\frac1{', '输入 \\frac1', 'C:\\frac12.txt']) {
    assert.doesNotMatch(marked.parse(text), /katex/, text);
  }
});

test('boxed answers with Chinese units stay in the same derivation', () => {
  const calculation = String.raw`\frac23\div\left(\frac1{20}+\frac1{12}\right)
=\frac23\div\frac2{15}
=\frac23\times\frac{15}2
=\boxed{5（天）}`;
  for (const input of [calculation, '=\\boxed{5（天）}', '\\boxed{5}']) {
    const html = marked.parse('计算过程\n' + input + '\n答：5天。');
    assert.equal(html.match(/katex-display/g)?.length, 1);
    assert.match(html, /<menclose notation="box">/);
    assert.doesNotMatch(html, /katex-error/);
    if (input === calculation) assert.equal(html.match(/<mtr>/g)?.length, 4);
    if (input.includes('天')) assert.match(html, /<mtext>（天）<\/mtext>/);
    assert.ok(html.endsWith('<p>答：5天。</p>\n'));
  }
});

test('LaTeX parentheses and brackets survive Markdown escaping', () => {
  const tex = String.raw`\frac{a_1}{b_2}`;
  const inline = marked.parse('答案 \\(' + tex + '\\) 如上');
  assert.equal(inline, '<p>答案 ' + katex.renderToString(tex) + ' 如上</p>\n');
  const block = marked.parse('计算\n\\[\n' + tex + '\n\\]  \n结果');
  assert.ok(block.includes(katex.renderToString(tex, { displayMode: true })));
  assert.doesNotMatch(marked.parse('`\\(x\\)`'), /katex/);
});
