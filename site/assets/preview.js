'use strict';

function createPreview(source, paper, {onlineImages=false, deferDiagrams=false} = {}) {
  // Marked produces a narrow set of HTML. Insert KaTeX's own layout and MathML
  // after sanitizing it, so Markdown cannot provide arbitrary styles or SVG.
  const nasaImage = 'https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09/1/150260main_image_feature_592_ys_full.jpg';
  const equations = [];
  const images = [];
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
      if (onlineImages && /^https:\/\//i.test(url)) {
        try {
          const remote = new URL(url);
          if (!remote.username && !remote.password) {
            const index = images.push(remote.href) - 1;
            return '<img class="remote-'+index+'" alt="'+alt+'">';
          }
        } catch { /* Leave malformed URLs as alternative text. */ }
      }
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
    equations.length = images.length = 0;
    try {
      paper.innerHTML = DOMPurify.sanitize(marked.parse(source.value), {
        ALLOWED_TAGS: ['h1','h2','h3','h4','h5','h6','p','strong','em','del','ul','li','ol','code','pre','hr','blockquote','br','table','thead','tbody','th','tr','td','input','a','span','img'],
        ALLOWED_ATTR: ['disabled','checked','type','href','class','src','alt','align','start','title'],
        ALLOW_DATA_ATTR: false
      });
      for (const img of paper.querySelectorAll('img[class^="remote-"]')) {
        img.referrerPolicy = 'no-referrer';
        img.loading = 'lazy';
        img.src = images[Number(img.className.slice(7))];
      }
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
      if (observer) {
        observer.disconnect();
        const first = paper.querySelector('code.language-mermaid');
        if (first) observer.observe(first);
      } else {
        drawDiagrams();
      }
    } catch {
      paper.textContent = source.value;
    }
  }

  // Defer the large Mermaid bundle until the homepage example is near the diagram.
  const observer = deferDiagrams && 'IntersectionObserver' in window
    ? new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting && entry.target.isConnected)) {
          observer.disconnect();
          drawDiagrams();
        }
      }, {root: paper, rootMargin:'400px'})
    : null;
  return render;
}
