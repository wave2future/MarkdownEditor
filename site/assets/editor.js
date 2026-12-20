'use strict';
const workspace = document.querySelector('#workspace');
const source = workspace.querySelector('textarea');
const paper = workspace.querySelector('.paper');
const statusText = workspace.querySelector('output');
const normalStatus = statusText.textContent;
const filePicker = workspace.querySelector('input');
const narrow = matchMedia('(max-width: 760px)');
const draftKey = 'bo.editor.tab.v1';
let originalName = '';
let timer;

function view(mode) {
  workspace.dataset.view = mode;
  for (const button of workspace.querySelectorAll('[data-mode]')) {
    button.setAttribute('aria-pressed', button.dataset.mode === mode);
  }
  for (const button of workspace.querySelectorAll('[data-format]')) {
    button.disabled = mode === 'preview';
  }
  if (mode !== 'edit') render();
}

// Marked produces a narrow set of HTML. Insert KaTeX's own layout and MathML
// after sanitizing it, so Markdown cannot provide arbitrary styles or SVG.
const nasaImage = 'https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09/1/150260main_image_feature_592_ys_full.jpg';
const equations = [];
configureMarkdown(marked, {
  renderToString(tex, options) {
    const html = katex.renderToString(tex, {...options, trust:false, maxSize:50});
    const index = equations.push(html) - 1;
    return '<span class="equation-' + index + '"></span>';
  }
});

const escapeText = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
marked.use({renderer: {
  image(token) {
    // A web page has no permission to read siblings of an imported file.
    const alt = escapeText(token.text).replaceAll('"','&quot;');
    const url = token.href.replace(/^\.\//,'');
    if (['images/jupiter.jpg', nasaImage, new URL('/assets/preview/jupiter.jpg',location.href).href].includes(url)) {
      return '<a href="'+nasaImage+'"><img src="/assets/preview/jupiter.jpg" alt="'+alt+'"></a>';
    }
    if (/^data:image\/(png|jpeg|gif|webp);base64,[a-z0-9+/=]+$/i.test(url))
      return '<img src="'+url+'" alt="'+alt+'">';
    return alt;
  },
  code(token) {
    const lang = (token.lang || '').split(/\s/)[0].toLowerCase();
    if (lang === 'mermaid') return '<pre><code class="language-mermaid">'+escapeText(token.text)+'</code></pre>';
    const html = hljs.getLanguage(lang)
      ? hljs.highlight(token.text,{language:lang,ignoreIllegals:true}).value
      : escapeText(token.text);
    return '<pre><code class="hljs">'+html+'</code></pre>';
  }
}});

let mermaidReady;
let diagramId = 0;
function getMermaid() {
  if (!mermaidReady) {
    mermaidReady = new Promise((resolve,reject) => {
      const script = document.createElement('script');
      script.src = '/assets/preview/mermaid.js';
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    }).then(() => {
      mermaid.initialize({startOnLoad:false,securityLevel:'strict',htmlLabels:false,
        suppressErrorRendering:true,theme:'default'});
      return mermaid;
    }).catch(error => { mermaidReady = null; throw error; });
  }
  return mermaidReady;
}

async function drawDiagrams() {
  for (const block of paper.querySelectorAll('pre > code.language-mermaid')) {
    try {
      const engine = await getMermaid();
      if (!block.isConnected) return;
      const {svg} = await engine.render('bo-diagram-'+(++diagramId),block.textContent);
      if (!block.isConnected) return;
      // Keep SVG scripts and links out of the editor's DOM.
      const image = new Image();
      image.alt = 'Mermaid';
      image.className = 'diagram';
      image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      await image.decode();
      if (block.isConnected) block.parentElement.replaceWith(image);
    } catch {
      // Keep incomplete or unsupported diagrams readable as code.
    }
  }
}

function render() {
  clearTimeout(timer);
  equations.length = 0;
  try {
    paper.innerHTML = DOMPurify.sanitize(marked.parse(source.value), {
      ALLOWED_TAGS: ['h1','h2','h3','h4','h5','h6','p','strong','em','del','ul','li','ol','code','pre','hr','blockquote','br','table','thead','tbody','th','tr','td','input','a','span','img'],
      ALLOWED_ATTR: ['disabled','checked','type','href','class','src','alt','align','start','title'],
      ALLOW_DATA_ATTR: false
    });
    for (const slot of paper.querySelectorAll('span[class^="equation-"]')) {
      slot.outerHTML = equations[Number(slot.className.slice(9))];
    }
    for (const link of paper.querySelectorAll('a')) {
      if (!/^https?:\/\//i.test(link.getAttribute('href') || '')) link.removeAttribute('href');
      else {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      }
    }
    drawDiagrams();
  } catch {
    paper.textContent = source.value;
  }
}

function filename() {
  const title = source.value.split('\n',1)[0].replace(/^#+\s*/, '')
    .replace(/[\\/:*?"<>|\x00-\x1f]/g,'').trim().slice(0,60);
  return (originalName || title || 'Untitled') + '.md';
}

function update() {
  const text = source.value;
  document.querySelector('#filename').textContent = filename();
  document.querySelector('#count').textContent = Array.from(text).length.toLocaleString();
  try {
    sessionStorage.setItem(draftKey, JSON.stringify({text,originalName}));
    statusText.textContent = normalStatus;
  } catch {
    statusText.textContent = statusText.dataset.warning;
  }
  clearTimeout(timer);
  if (workspace.dataset.view !== 'edit') timer = setTimeout(render, 120);
}

function replace(text, name = '') {
  if (source.value && !confirm(workspace.dataset.confirm)) return;
  source.value = text;
  originalName = name;
  update();
  view(narrow.matches ? 'edit' : 'split');
  source.scrollTop = paper.scrollTop = 0;
  source.focus();
}

document.querySelector('#new').onclick = () => replace('');
document.querySelector('#example').onclick = () => replace(
  document.querySelector('#welcome').content.textContent.replace('images/jupiter.jpg',nasaImage), 'Welcome'
);
document.querySelector('#open').onclick = () => filePicker.click();
filePicker.onchange = async () => {
  const file = filePicker.files[0];
  filePicker.value = '';
  if (!file) return;
  try {
    if (file.size > 1000000 || !/\.(md|markdown|mdown|txt)$/i.test(file.name)) throw Error();
    const text = new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
    replace(text, file.name.replace(/\.[^.]+$/, ''));
  } catch {
    alert(workspace.dataset.error);
  }
};

function download() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([source.value], {type:'text/markdown;charset=utf-8'}));
  a.download = filename();
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

document.querySelector('#save').onclick = download;
const marks = {heading:'# ', bold:'**', italic:'*', code:'`', list:'- ', quote:'> '};
function format(key) {
  const mark = marks[key];
  const block = ['heading','list','quote'].includes(key);
  let start = source.selectionStart;
  const end = source.selectionEnd;
  if (block) start = source.value.slice(0,start).lastIndexOf('\n') + 1;
  const text = source.value.slice(start,end);
  const styled = block ? mark + text.replace(/\n(?!$)/g,'\n'+mark) : mark + text + mark;
  source.focus();
  source.setSelectionRange(start,end);
  // Use native text insertion where supported to retain the undo history.
  if (!document.execCommand('insertText',false,styled)) source.setRangeText(styled,start,end);
  source.setSelectionRange(start+mark.length, start+styled.length-(block ? 0 : mark.length));
  update();
}
workspace.querySelectorAll('[data-format]').forEach(b => b.onclick = () => format(b.dataset.format));
workspace.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => view(b.dataset.mode));
document.addEventListener('keydown', e => {
  if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey) return;
  const key = e.key.toLowerCase();
  if (key === 's') { e.preventDefault(); download(); }
  if (e.target === source && ['b','i'].includes(key)) {
    e.preventDefault();
    format(key === 'b' ? 'bold' : 'italic');
  }
});
try {
  const saved = JSON.parse(sessionStorage.getItem(draftKey));
  if (typeof saved?.text === 'string' && typeof saved.originalName === 'string') {
    source.value = saved.text;
    originalName = saved.originalName;
  }
} catch { /* Storage is optional. */ }
source.oninput = update;
narrow.onchange = () => view(narrow.matches ? 'edit' : 'split');
narrow.onchange();
update();
