'use strict';
const demo = document.querySelector('#demo');
const input = demo.querySelector('textarea');
const preview = demo.querySelector('.paper');
const original = input.value;
const modes = demo.querySelectorAll('[data-mode]');
const chapters = demo.querySelector('.chapters');
const shortcuts = new Map(['A little math','Code','Images','Diagrams'].map(
  (key,i) => [key,chapters.dataset.labels.split('|')[i]]
));
const render = createPreview(input, preview, {onlineImages:true, deferDiagrams:true});
let timer;

function update() {
  clearTimeout(timer);
  if (demo.dataset.view === 'edit') return;
  render();
  const headings = preview.querySelectorAll('h1,h2');
  chapters.replaceChildren();
  if (headings.length < 2) return;
  for (const heading of headings) {
    const label = heading.textContent;
    if (input.value === original && heading.tagName !== 'H1' && !shortcuts.has(label)) continue;
    const button = document.createElement('button');
    button.textContent = heading.tagName === 'H1' ? '↑' : (input.value === original ? shortcuts.get(label) : label);
    button.title = label;
    if (heading.tagName === 'H1') button.setAttribute('aria-label',label);
    button.onclick = () => {
      for (const b of chapters.children) b.removeAttribute('aria-current');
      button.setAttribute('aria-current','location');
      const media = heading.nextElementSibling?.nextElementSibling;
      const target = media?.matches('pre:has(code.language-mermaid)') ? media : media?.querySelector('img');
      const top = heading.getBoundingClientRect().top - preview.getBoundingClientRect().top;
      preview.scrollTop += top - 18;
      if (target && target.getBoundingClientRect().bottom > preview.getBoundingClientRect().bottom) {
        preview.scrollTop += target.getBoundingClientRect().top - preview.getBoundingClientRect().top - 18;
      }
      const index = input.value.indexOf('#'.repeat(Number(heading.tagName[1]))+' '+label);
      if (index >= 0 && input.clientWidth) {
        // Measure the wrapped lines without moving the caret or changing the text.
        const mirror = input.cloneNode(false);
        mirror.value = input.value.slice(0,index);
        input.after(mirror);
        mirror.className = 'measure';
        mirror.style.width = input.clientWidth+'px';
        input.scrollTop = index ? mirror.scrollHeight - parseFloat(getComputedStyle(input).paddingBottom) -
          parseFloat(getComputedStyle(input).lineHeight) - 18 : 0;
        mirror.remove();
      }
    };
    chapters.append(button);
  }
}

function show(mode) {
  demo.dataset.view = mode;
  modes.forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === mode));
  update();
}
function count() {
  demo.querySelector('#count').textContent = Array.from(input.value).length;
}
modes.forEach(b => b.onclick = () => show(b.dataset.mode));
input.oninput = () => {
  count();
  clearTimeout(timer);
  timer = setTimeout(update,150);
};
demo.querySelector('#reset').onclick = () => {
  input.value = original;
  count();
  update();
  input.scrollTop = preview.scrollTop = chapters.scrollLeft = 0;
};
const narrow = matchMedia('(max-width: 760px)');
const layout = () => show(narrow.matches ? 'preview' : 'split');
narrow.onchange = layout;
count();
layout();
