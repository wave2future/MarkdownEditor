const input = document.querySelector('textarea');
const preview = document.querySelector('.paper');
const demo = document.querySelector('.demo');
const original = input.value;
const modes = document.querySelectorAll('[data-mode]');
function show(mode) {
  demo.dataset.view = mode;
  modes.forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === mode));
}
function render() {
  try {
    const html = marked.parse(input.value);
    preview.innerHTML = DOMPurify.sanitize(html, {
      ALLOWED_TAGS: ['h1','h2','h3','h4','h5','h6','p','b','strong','em','i','del','ul','li','ol','code','pre','hr','blockquote','br','table','thead','tbody','th','tr','td','input'],
      ALLOWED_ATTR: ['disabled','checked','type']
    });
    preview.querySelectorAll('input').forEach(box => { box.type = 'checkbox'; box.disabled = true; });
  } catch { preview.textContent = input.value; }
  document.querySelector('#count').textContent = Array.from(input.value).length;
}
modes.forEach(b => b.onclick = () => show(b.dataset.mode));
input.oninput = render;
document.querySelector('#reset').onclick = () => { input.value = original; render(); input.scrollTop = preview.scrollTop = 0; };
const narrow = matchMedia('(max-width: 760px)');
const layout = () => show(narrow.matches ? 'preview' : 'split');
narrow.onchange = layout;
layout();
render();
