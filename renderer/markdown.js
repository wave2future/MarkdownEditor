// ---- Markdown 渲染（代码块用 highlight.js 高亮，hljs 在 preload 中加载） ----

function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeAttr(s) {
  return escapeHtml(s).replace(/"/g, '&quot;');
}

// 当前文档所在位置的 file:// URL，用来把 Markdown 里的相对图片路径解析成绝对路径。
// 预览页面本身是 renderer/index.html，相对路径默认相对它解析，所以必须重写。
let docBaseUrl = null;

function setDocBaseUrl(filePath) {
  docBaseUrl = filePath ? window.api.pathToFileUrl(filePath) : null;
}

const jupiterOriginal = 'https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09/1/150260main_image_feature_592_ys_full.jpg';
const jupiterImages = new Set([
  jupiterOriginal,
  'https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09/g/Galilean_Moons-800.jpg',
  'https://bomarkdown.pages.dev/assets/preview/jupiter.jpg',
  'https://bomarkdown.com/assets/preview/jupiter.jpg'
]);

// Older edited welcome copies keep their source. Preview only the original example.
function welcomeMarkdown(source) {
  return source.replace('```markdown\n![Jupiter and its moons](images/jupiter.jpg)\n```',
    '![Jupiter and its moons](images/jupiter.jpg)')
    .replace('![Jupiter and its moons](images/jupiter.jpg)', `![Jupiter and its moons](${jupiterOriginal})`)
    .replace('On desktop, Bo Markdown turns', 'Bo Markdown turns');
}

function resolveSrc(src) {
  if (!src || !docBaseUrl) return src;
  // 已是绝对 URL（http(s):、file:、data: 等）或协议相对路径时不处理
  if (/^[a-z][a-z0-9+.-]*:/i.test(src) || src.startsWith('//')) return src;
  try {
    return new URL(src, docBaseUrl).href;
  } catch {
    return src;
  }
}

function safeUrl(raw, kind) {
  if (!raw) return null;
  if (kind === 'image' && /^data:image\/(?:png|gif|jpe?g|webp|svg\+xml);/i.test(raw)) return raw;
  try {
    const resolved = new URL(raw, docBaseUrl || location.href);
    const allowed = kind === 'image'
      ? ['file:', 'http:', 'https:']
      : ['file:', 'http:', 'https:', 'mailto:'];
    return allowed.includes(resolved.protocol) ? resolved.href : null;
  } catch {
    return null;
  }
}

// ---- 数学公式（KaTeX，katex 全局变量由 index.html 的 script 标签提供） ----

function renderMath(tex, displayMode) {
  try {
    // throwOnError:false 时 KaTeX 会把出错的公式渲染成红色提示，而不是抛异常
    return katex.renderToString(tex, { displayMode, throwOnError: false });
  } catch {
    return `<code class="math-error">${escapeHtml(tex)}</code>`;
  }
}

// 在 Markdown 处理反斜杠转义和强调语法之前识别公式。
const blockMath = {
  name: 'blockMath',
  level: 'block',
  start(src) {
    const i = src.search(/\n(?= {0,3}(?:\$\$(?:[^\n]*\$\$)?[ \t]*(?:\n|$)|\\\[))/);
    if (i >= 0) return i + 1;
  },
  tokenizer(src) {
    const m = /^ {0,3}\$\$((?:\\[\s\S]|[^\\$]|\$(?!\$))+)\$\$[ \t]*(?:\n+|$)/.exec(src)
      ?? /^ {0,3}\\\[((?:\\(?![\[\]])[\s\S]|[^\\])+)\\\][ \t]*(?:\n+|$)/.exec(src);
    if (m) return { type: 'blockMath', raw: m[0], text: m[1].trim() };
  },
  renderer(token) { return renderMath(token.text, true); }
};

const inlineMath = {
  name: 'inlineMath',
  level: 'inline',
  start(src) { const i = src.search(/\$|\\\(/); return i < 0 ? undefined : i; },
  tokenizer(src) {
    // 正文中的双美元符号使用行内排版。价格中的美元符号不能作为闭合标记。
    const m = /^\$\$((?:\\[^\n]|[^\\$]|\$(?!\$))+)\$\$/.exec(src)
      ?? /^\$(?!\$)((?:\\[^\n]|[^\\$])+)\$(?![\d$])/.exec(src)
      ?? /^\\\(((?:\\(?![()])[^\n]|[^\\\n])+)\\\)/.exec(src);
    if (!m) return;
    const text = m[1].trim();
    if (!text) return;
    // 防止 “$5，公式 $x$” 和 “$5 and $ 10” 中的价格吞掉后续内容。
    if (/^\$(?!\$)/.test(src) && /^\d[\d,.]*(?:\s+[a-zA-Z]{2,}|\s*[，。；：、\u4e00-\u9fff])/.test(text)) return;
    return { type: 'inlineMath', raw: m[0], text };
  },
  renderer(token) { return renderMath(token.text, false); }
};

// KaTeX 也能排版普通英文，先检查独立行是否有明确的数学特征。
const mathCommand = /\\(?:boxed|[dt]?frac|sqrt|sum|prod|i{1,3}nt|oint|lim|sin|cos|tan|cot|sec|csc|arcsin|arccos|arctan|log|ln|exp|infty|pi|alpha|beta|gamma|theta|Delta|sigma|vec|overline|binom|times|div|cdot|pm|approx|leq|geq)(?![a-zA-Z])/;
const mathEnvironment = /^ {0,3}\\begin\{(matrix|[pbBvV]matrix|cases|aligned|gathered|array)\}/;

// 单位可以写在答案框内，也可以跟在一行算式的末尾。
const mathUnit = /(\\boxed\s*\{[^{}\n]*?|[\d)}] *)(（[\p{Script=Han}]{1,12}）)(?=[ \t]*(?:\}|$))/gmu;

function isMathLine(line) {
  if (!/^ {0,3}\S/.test(line) || /^ {0,3}(?:[-+*] |[|<]|\d+[.)] )/.test(line)) return false;
  if (!mathCommand.test(line) && !/(?:^|[^a-zA-Z])[a-zA-Z0-9][_^](?:\{|\d|[a-zA-Z](?![a-zA-Z]))/.test(line)) return false;
  // 制表符分隔的多列数据交给行内解析，避免把题号或答案并入算式。
  if (line.trimEnd().includes('\t') || /\||\.[a-zA-Z]{1,5}\s*$|^[A-Za-z]:\\/.test(line)) return false;
  const plain = line.replace(mathUnit, '$1')
    .replace(/\\(?:[a-zA-Z]+|[,;!% ])/g, ' ');
  return /^[\da-zA-Z\s{}()[\]+*/.=^_<>!,:-]*$/.test(plain) && !/[a-zA-Z]{3}|[a-zA-Z]{2}_/.test(plain);
}

function bareFormula(src) {
  const env = mathEnvironment.exec(src);
  if (env) {
    const end = '\\end{' + env[1] + '}';
    const i = src.indexOf(end);
    if (i < 0) return;
    const raw = src.slice(0, i + end.length);
    if (/\n\s*\n|`/.test(raw) || !/^[ \t]*(?:\n|$)/.test(src.slice(raw.length))) return;
    return raw;
  }

  const first = /^[^\n]+/.exec(src)?.[0];
  if (!first || !isMathLine(first)) return;
  let length = first.length;
  const continuation = /\n {0,3}(?:[=+\-]|\\(?:times|div|cdot|approx)(?![a-zA-Z]))[^\n]+/y;
  continuation.lastIndex = length;
  let next;
  while ((next = continuation.exec(src))) {
    const line = next[0].slice(1);
    if (!isMathLine(line) && !/^ *(?:= *|[+\-](?! ))(?:[a-zA-Z]|[\d.()+*/ -]+)$/.test(line)) break;
    length = continuation.lastIndex;
  }
  return src.slice(0, length);
}

const bareMath = {
  name: 'bareMath',
  level: 'block',
  start(src) {
    // 仅在新行打断正文，避免把行内的 LaTeX 示例拆成独立公式。
    const boundary = src.indexOf('\n\n');
    const paragraph = boundary < 0 ? src : src.slice(0, boundary);
    for (const m of paragraph.matchAll(/\n([^\n]+)/g)) {
      if (!mathEnvironment.test(m[1]) && !isMathLine(m[1])) continue;
      // 多行行内公式的结束标记留给 inlineMath 处理。
      const rest = paragraph.slice(m.index + m[0].length);
      if (/^[^$]*\${1,2}(?![\w\\$])/.test(rest)) continue;
      return m.index + 1;
    }
  },
  tokenizer(src) {
    const raw = bareFormula(src);
    if (!raw) return;
    try {
      let tex = raw.trim().replace(mathUnit, '$1\\text{$2}');
      // 长推导按原文分行，在窄屏上也能看到最后一行。
      const lines = tex.split('\n');
      if (lines.length >= 3 && lines.slice(1).every(line => line.trimStart().startsWith('='))) {
        tex = '\\begin{aligned}&' + lines.join(' \\\\ &') + '\\end{aligned}';
      }
      const html = katex.renderToString(tex, { displayMode: true });
      return { type: 'bareMath', raw, html };
    } catch {
      // 未写完或无效的算式仍按普通 Markdown 显示。
    }
  },
  renderer(token) { return token.html; }
};

// 正文和表格中只识别含 LaTeX 分数或乘除号的数字算式。空格可以出现在
// 运算符两侧，但不跨制表符、换行或相邻的两个数字（例如算式与答案）。
const arithmeticCommand = /\\(?:[dt]?frac|times|div|cdot)(?![a-zA-Z])/;
const arithmeticOperand = /[+-]?(?:\d+(?:\.\d+)?|\\[dt]?frac *(?:\d|\{\d+\}) *(?:\d|\{\d+\})(?!\d))(?:\\%)?/y;
const arithmeticOperator = /(?:[=+\-]|\\(?:times|div|cdot)(?![a-zA-Z]))/y;

function inlineCalculation(src, start) {
  let pos = start, depth = 0, end = start;
  let needsOperand = true;
  while (pos < src.length) {
    if (needsOperand && src[pos] === '(') {
      depth++;
      pos++;
    } else if (!needsOperand && depth && src[pos] === ')') {
      depth--;
      pos++;
    } else {
      const part = needsOperand ? arithmeticOperand : arithmeticOperator;
      part.lastIndex = pos;
      if (!part.test(src)) break;
      pos = part.lastIndex;
      needsOperand = !needsOperand;
    }
    // 只接受括号配对、末尾有操作数的部分，后面的标点或未写完的片段留给 Markdown。
    if (!depth && !needsOperand) end = pos;
    while (src[pos] === ' ') pos++;
  }
  const raw = src.slice(start, end);
  const valid = arithmeticCommand.test(raw) && !/^\.\w/.test(src.slice(end));
  return { raw: valid ? raw : null, next: pos };
}

const inlineArithmetic = {
  name: 'inlineArithmetic',
  level: 'inline',
  start(src) {
    if (!arithmeticCommand.test(src)) return;
    // 从左操作数开始截取。跳过已经检查过的数字串，避免逐个数字重复扫描。
    const candidate = /[\d(]|[+-](?=\d)|\\[dt]?frac/g;
    let match;
    while ((match = candidate.exec(src))) {
      const { raw, next } = inlineCalculation(src, match.index);
      if (raw) return match.index;
      candidate.lastIndex = Math.max(candidate.lastIndex, next);
    }
  },
  tokenizer(src, tokens) {
    const { raw } = inlineCalculation(src, 0);
    if (!raw) return;
    // 路径和标识符内的数字不作为左操作数，也不要从下一个数字重新尝试。
    const previous = tokens.at(-1);
    if (raw[0] !== '\\' && previous?.type === 'text' && /[\w.\\/]$/.test(previous.raw)) {
      return { type: 'text', raw, text: raw };
    }
    return { type: 'inlineArithmetic', raw };
  },
  renderer(token) { return renderMath(token.raw, false); }
};

// Never nest the original-image link inside an author-supplied Markdown link.
let renderingLink = false;
marked.use({
  hooks: {
    preprocess(source) {
      // Old exported examples only contained the Markdown, not the images folder.
      // Match the sample itself, never an arbitrary file named jupiter.jpg.
      if (/^\uFEFF?# Welcome to Bo Markdown[ \t]*\r?\n/.test(source) &&
          source.includes('![Jupiter and its moons](images/jupiter.jpg)') &&
          source.includes('[Image credit: NASA](https://science.nasa.gov/resource/family-portrait-of-the-jovian-system/)')) {
        return welcomeMarkdown(source);
      }
      return source;
    }
  },
  breaks: true,
  gfm: true,
  extensions: [blockMath, inlineMath, bareMath, inlineArithmetic],
  renderer: {
    // 不可信 Markdown 中的原始 HTML 仅作为文本显示，阻止事件属性和脚本进入预览区。
    html(token) {
      return escapeHtml(token.text || token.raw || '');
    },
    code(token) {
      const langName = (token.lang || '').match(/^\S*/)[0];
      if (langName.toLowerCase() === 'mermaid') {
        return `<pre><code class="hljs language-mermaid">${escapeHtml(token.text)}</code></pre>\n`;
      }
      const highlighted = window.api?.highlight(token.text, langName) ?? escapeHtml(token.text);
      return `<pre><code class="hljs">${highlighted}</code></pre>\n`;
    },
    image(token) {
      const bundled = jupiterImages.has(token.href);
      const path = bundled ? new URL('images/jupiter.jpg', location.href).href : resolveSrc(token.href || '');
      const safeSrc = safeUrl(path, 'image');
      const alt = escapeAttr(token.text || '');
      if (!safeSrc) return alt;
      const src = escapeAttr(safeSrc);
      const title = token.title ? ` title="${escapeAttr(token.title)}"` : '';
      const image = `<img src="${src}" alt="${alt}"${title}>`;
      return bundled && !renderingLink ? `<a href="${jupiterOriginal}">${image}</a>` : image;
    },
    link(token) {
      const href = safeUrl(token.href || '', 'link');
      let text;
      renderingLink = true;
      try {
        text = this.parser.parseInline(token.tokens || []);
      } finally {
        renderingLink = false;
      }
      if (!href) return text;
      const title = token.title ? ` title="${escapeAttr(token.title)}"` : '';
      return `<a href="${escapeAttr(href)}"${title}>${text}</a>`;
    }
  }
});
