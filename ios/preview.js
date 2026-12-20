let diagramId = 0;
let loading;

function loadMermaid() {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'mermaid.min.js';
    script.onload = () => resolve(window.mermaid);
    script.onerror = reject;
    document.head.append(script);
  });
  return loading;
}

async function renderPreview(source, welcome, lang = 'en') {
  const root = document.documentElement;
  root.lang = welcome ? 'en' : lang;
  root.dir = !welcome && /^(ar|he)(-|$)/i.test(lang) ? 'rtl' : 'ltr';
  document.body.innerHTML = marked.parse(welcome ? welcomeMarkdown(source) : source);
  // Markdown may mix languages independently of the app's interface.
  for (const node of document.body.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,blockquote,td,th')) {
    node.dir = 'auto';
  }
  const blocks = document.querySelectorAll('pre > code.language-mermaid');
  if (!blocks.length) return;
  const engine = await loadMermaid().catch(() => null);
  if (!engine) return;
  engine.initialize({
    startOnLoad: false, securityLevel: 'strict', htmlLabels: false,
    suppressErrorRendering: true,
    theme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'default'
  });
  for (const block of blocks) {
    if (!block.isConnected) return;
    try {
      const { svg } = await engine.render('diagram-' + ++diagramId, block.textContent);
      const image = new Image();
      image.alt = 'Mermaid diagram';
      image.className = 'mermaid-diagram';
      image.src = 'data:image/svg+xml,' + encodeURIComponent(svg);
      await image.decode();
      if (block.isConnected) block.parentElement.replaceWith(image);
    } catch {
      // Keep incomplete diagrams readable as source.
    }
  }
}
