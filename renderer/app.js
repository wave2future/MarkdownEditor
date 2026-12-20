const preview = document.getElementById('preview');
const main = document.getElementById('main');
const tabbar = document.getElementById('tabbar');
const statusPath = document.getElementById('status-path');
const statusMsg = document.getElementById('status-msg');
const statusCount = document.getElementById('status-count');
const themeSelect = document.getElementById('theme-select');
const langSelect = document.getElementById('lang-select');
const findBar = document.getElementById('find-bar');
const outline = document.getElementById('outline');
const findInput = document.getElementById('find-input');
const findCount = document.getElementById('find-count');
const findPrev = document.getElementById('find-prev');
const findNext = document.getElementById('find-next');
const findClose = document.getElementById('find-close');
const findCase = document.getElementById('find-case');
const findWord = document.getElementById('find-word');
const findRegex = document.getElementById('find-regex');
const replaceRow = document.getElementById('replace-row');
const replaceInput = document.getElementById('replace-input');
const replaceOne = document.getElementById('replace-one');
const replaceAll = document.getElementById('replace-all');
const autoSaveToggle = document.getElementById('autosave-toggle');
const historyModal = document.getElementById('history-modal');
const historyTitle = document.getElementById('history-title');
const historyList = document.getElementById('history-list');
const historyClose = document.getElementById('history-close');
const diffModal = document.getElementById('diff-modal');
const diffTitle = document.getElementById('diff-title');
const diffPath = document.getElementById('diff-path');
const diffContent = document.getElementById('diff-content');
const diffCurrentLabel = document.getElementById('diff-current-label');
const diffDiskLabel = document.getElementById('diff-disk-label');
const diffKeep = document.getElementById('diff-keep');
const diffLoad = document.getElementById('diff-load');
const settingsModal = document.getElementById('settings-modal');
const settingsTitle = document.getElementById('settings-title');
const settingsClose = document.getElementById('settings-close');
const settingsCancel = document.getElementById('settings-cancel');
const settingsSave = document.getElementById('settings-save');
const settingLineNumbers = document.getElementById('setting-line-numbers');
const settingLineWrapping = document.getElementById('setting-line-wrapping');
const settingAutoSave = document.getElementById('setting-auto-save');
const settingTabSize = document.getElementById('setting-tab-size');
const settingFontSize = document.getElementById('setting-font-size');
const settingDefaultView = document.getElementById('setting-default-view');
const gotoModal = document.getElementById('goto-modal');
const gotoTitle = document.getElementById('goto-title');
const gotoInput = document.getElementById('goto-input');
const gotoClose = document.getElementById('goto-close');
const gotoCancel = document.getElementById('goto-cancel');
const gotoSubmit = document.getElementById('goto-submit');

const savedLanguage = localStorage.getItem('lang');
const languagePreference = Object.hasOwn(LOCALES, savedLanguage) ? savedLanguage : 'system';
const systemLanguage = window.api.systemLanguage || 'en';
let lang = languagePreference === 'system' ? systemLanguage : languagePreference;
let themeSetting = localStorage.getItem('theme') || 'system';
const DEFAULT_EDITOR_SETTINGS = Object.freeze({
  lineNumbers: false,
  lineWrapping: true,
  autoSave: localStorage.getItem('autoSave') === 'true',
  tabSize: 2,
  fontSize: 14,
  defaultView: 'preview'
});

function loadEditorSettings() {
  let stored = {};
  try { stored = JSON.parse(localStorage.getItem('editorSettings') || '{}'); } catch { /* Ignore invalid settings. */ }
  return {
    lineNumbers: typeof stored.lineNumbers === 'boolean' ? stored.lineNumbers : DEFAULT_EDITOR_SETTINGS.lineNumbers,
    lineWrapping: typeof stored.lineWrapping === 'boolean' ? stored.lineWrapping : DEFAULT_EDITOR_SETTINGS.lineWrapping,
    autoSave: typeof stored.autoSave === 'boolean' ? stored.autoSave : DEFAULT_EDITOR_SETTINGS.autoSave,
    tabSize: [2, 4, 8].includes(Number(stored.tabSize)) ? Number(stored.tabSize) : 2,
    fontSize: Math.min(28, Math.max(11, Number(stored.fontSize) || 14)),
    defaultView: ['edit', 'split', 'preview'].includes(stored.defaultView) ? stored.defaultView : DEFAULT_EDITOR_SETTINGS.defaultView
  };
}

let editorSettings = loadEditorSettings();

const L = () => LOCALES[lang] || LOCALES.en;
const DEFAULT_DOCUMENT_FORMAT = Object.freeze({ encoding: 'utf8', bom: false, eol: '\n' });

function documentFormat(value) {
  return {
    encoding: ['utf8', 'utf16le', 'utf16be'].includes(value?.encoding) ? value.encoding : 'utf8',
    bom: !!value?.bom,
    eol: ['\n', '\r\n', '\r'].includes(value?.eol) ? value.eol : '\n'
  };
}

// ---- 多文档（Tab）模型 ----
// 单个 CodeMirror 实例 + 每个 Tab 一份 CodeMirror.Doc，用 cm.swapDoc() 切换。
// 每个 Doc 自带独立的撤销历史，切换 Tab 时历史互不干扰。
let tabs = [];
let activeIndex = -1;
let tabSeq = 0;
let restoringSession = false;
let sessionSaveTimer = null;
let autoSaveEnabled = editorSettings.autoSave;
const autoSaveTimers = new Map();

function activeTab() {
  return tabs[activeIndex] || null;
}

function sessionSnapshot() {
  return {
    version: 1,
    activeIndex,
    tabs: tabs.map((tab) => ({
      autoName: tab.autoName,
      filePath: tab.filePath,
      content: tab.doc.getValue(),
      savedContent: tab.savedContent,
      format: tab.format,
      dirty: tab.dirty
    }))
  };
}

function scheduleSessionSave() {
  if (restoringSession || tabs.length === 0) return;
  clearTimeout(sessionSaveTimer);
  sessionSaveTimer = setTimeout(() => {
    sessionSaveTimer = null;
    window.api.saveSession(sessionSnapshot()).catch(() => {});
  }, 150);
}

function scheduleAutoSave(tab) {
  if (!autoSaveEnabled || !tab?.filePath || !tab.dirty) return;
  clearTimeout(autoSaveTimers.get(tab.id));
  autoSaveTimers.set(tab.id, setTimeout(async () => {
    const content = tab.doc.getValue();
    try {
      const result = await window.api.saveFile(tab.filePath, content, tab.format, true);
      if (!result?.ok) {
        flashStatus(L().ui.autoSaveFailed.replace('{error}', result?.error || L().ui.unknownError));
        return;
      }
      tab.format = documentFormat(result.format);
      tab.savedContent = content;
      await followTitle(tab);
      setTabDirty(tab, tab.doc.getValue() !== content);
    } catch {
      // 常规保存错误由下一次手动保存或自动保存重试处理。
    }
    autoSaveTimers.delete(tab.id);
  }, 1500));
}

async function persistSessionNow() {
  clearTimeout(sessionSaveTimer);
  sessionSaveTimer = null;
  if (tabs.length > 0) await window.api.saveSession(sessionSnapshot());
}

// ---- CodeMirror 编辑器 ----

const cm = CodeMirror(document.getElementById('editor-host'), {
  mode: 'markdown',
  lineWrapping: true,
  autofocus: true,
  styleSelectedText: true,
  lineWiseCopyCut: false,
  extraKeys: {
    'Enter': 'newlineAndIndentContinueMarkdownList',
    'Cmd-F': () => openFind(),
    'Ctrl-F': () => openFind(),
    'Ctrl-H': () => openReplace(),
    'Cmd-Alt-F': () => openReplace(),
    'Cmd-B': () => wrapSelection('**', '**', 'bold'),
    'Ctrl-B': () => wrapSelection('**', '**', 'bold'),
    'Cmd-I': () => wrapSelection('*', '*', 'italic'),
    'Ctrl-I': () => wrapSelection('*', '*', 'italic'),
    'Cmd-G': () => navigateSearch(1),
    'Ctrl-G': () => navigateSearch(1),
    'Shift-Cmd-G': () => navigateSearch(-1),
    'Shift-Ctrl-G': () => navigateSearch(-1),
    'Tab': (cm) => {
      if (cm.somethingSelected()) cm.indentSelection('add');
      else cm.replaceSelection('  ');
    },
    'Shift-Tab': (cm) => cm.indentSelection('subtract')
  }
});

let searchMarkers = [];
let searchMatches = [];
let searchIndex = -1;
let searchRefreshTimer = null;
let searchInvalid = false;

function searchOption(button) {
  return button.getAttribute('aria-pressed') === 'true';
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function searchPattern() {
  const source = searchOption(findRegex) ? findInput.value : escapeRegExp(findInput.value);
  const wrapped = searchOption(findWord) ? `\\b(?:${source})\\b` : source;
  return new RegExp(wrapped, searchOption(findCase) ? 'g' : 'gi');
}

function clearSearchMarkers() {
  searchMarkers.forEach((marker) => marker.clear());
  searchMarkers = [];
}

function updateSearchCount() {
  if (!findInput.value) findCount.textContent = '';
  else if (searchInvalid) findCount.textContent = L().ui.invalidRegex;
  else if (searchMatches.length === 0) findCount.textContent = L().ui.noResults;
  else findCount.textContent = L().ui.matchCount
    .replace('{current}', searchIndex + 1)
    .replace('{total}', searchMatches.length);
}

function refreshSearch(selectMatch = true) {
  clearSearchMarkers();
  searchMatches = [];
  searchIndex = -1;
  searchInvalid = false;
  const query = findInput.value;
  if (!query) {
    updateSearchCount();
    return;
  }

  let pattern;
  try {
    pattern = searchPattern();
  } catch {
    searchInvalid = true;
    updateSearchCount();
    return;
  }
  const cursor = cm.getSearchCursor(pattern, CodeMirror.Pos(0, 0));
  while (cursor.findNext()) {
    if (CodeMirror.cmpPos(cursor.from(), cursor.to()) !== 0) {
      searchMatches.push({ from: cursor.from(), to: cursor.to() });
    }
  }

  if (searchMatches.length > 0) {
    const position = cm.getCursor('from');
    searchIndex = searchMatches.findIndex((match) => CodeMirror.cmpPos(match.from, position) >= 0);
    if (searchIndex < 0) searchIndex = 0;
  }
  paintSearchMatches();
  if (selectMatch && searchIndex >= 0) selectSearchMatch();
  updateSearchCount();
}

function paintSearchMatches() {
  clearSearchMarkers();
  searchMarkers = searchMatches.map((match, index) => cm.markText(match.from, match.to, {
    className: index === searchIndex ? 'cm-searching cm-searching-current' : 'cm-searching'
  }));
}

function selectSearchMatch() {
  const match = searchMatches[searchIndex];
  if (!match) return;
  cm.setSelection(match.from, match.to);
  cm.scrollIntoView({ from: match.from, to: match.to }, 80);
}

function navigateSearch(direction) {
  if (findBar.hidden) {
    openFind();
    return;
  }
  if (searchMatches.length === 0) refreshSearch(false);
  if (searchMatches.length === 0) return;
  searchIndex = (searchIndex + direction + searchMatches.length) % searchMatches.length;
  paintSearchMatches();
  selectSearchMatch();
  updateSearchCount();
  findInput.focus();
}

function openFind() {
  openSearch(false);
}

function openReplace() {
  openSearch(true);
}

function openSearch(showReplace) {
  if (main.classList.contains('mode-preview')) setView('edit');
  const selected = cm.getSelection();
  if (findBar.hidden && selected && !selected.includes('\n') && selected.length <= 200) {
    findInput.value = selected;
  }
  findBar.hidden = false;
  if (showReplace) replaceRow.hidden = false;
  refreshSearch(true);
  // 菜单快捷键触发后 Electron 会尝试恢复原焦点，延后一帧可确保光标留在搜索框。
  requestAnimationFrame(() => {
    findInput.focus();
    findInput.select();
  });
}

function replaceCurrent() {
  if (searchIndex < 0 || !searchMatches[searchIndex]) return;
  const match = searchMatches[searchIndex];
  cm.replaceRange(replacementForMatch(match), match.from, match.to, '+replace');
  refreshSearch(true);
  replaceInput.focus();
}

function replacementForMatch(match) {
  if (!searchOption(findRegex)) return replaceInput.value;
  const text = cm.getRange(match.from, match.to);
  const pattern = searchPattern();
  pattern.lastIndex = 0;
  return text.replace(new RegExp(pattern.source, pattern.flags.replace('g', '')), replaceInput.value);
}

function replaceEveryMatch() {
  refreshSearch(false);
  if (searchMatches.length === 0) return;
  cm.operation(() => {
    for (let i = searchMatches.length - 1; i >= 0; i--) {
      cm.replaceRange(replacementForMatch(searchMatches[i]), searchMatches[i].from, searchMatches[i].to, '+replace');
    }
  });
  refreshSearch(false);
  replaceInput.focus();
}

function closeFind() {
  findBar.hidden = true;
  replaceRow.hidden = true;
  clearSearchMarkers();
  searchMatches = [];
  searchIndex = -1;
  clearTimeout(searchRefreshTimer);
  cm.focus();
}

findInput.addEventListener('input', () => refreshSearch(true));
findInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    navigateSearch(e.shiftKey ? -1 : 1);
  } else if (e.key === 'Escape') {
    e.preventDefault();
    closeFind();
  }
});
findPrev.addEventListener('click', () => navigateSearch(-1));
findNext.addEventListener('click', () => navigateSearch(1));
findClose.addEventListener('click', closeFind);
replaceOne.addEventListener('click', replaceCurrent);
replaceAll.addEventListener('click', replaceEveryMatch);
replaceInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    replaceCurrent();
  } else if (e.key === 'Escape') {
    e.preventDefault();
    closeFind();
  }
});
[findCase, findWord, findRegex].forEach((button) => {
  button.addEventListener('click', () => {
    button.setAttribute('aria-pressed', String(!searchOption(button)));
    refreshSearch(true);
  });
});

window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'f') {
    e.preventDefault();
    openFind();
  } else if (e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'h') {
    e.preventDefault();
    openReplace();
  } else if (e.metaKey && e.altKey && e.key.toLowerCase() === 'f') {
    e.preventDefault();
    openReplace();
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l') {
    e.preventDefault();
    openGoToLine();
  } else if (e.key === 'Escape' && !findBar.hidden) {
    e.preventDefault();
    closeFind();
  } else if (e.key === 'Escape' && !historyModal.hidden) {
    e.preventDefault();
    closeHistory();
  } else if (e.key === 'Escape' && !diffModal.hidden) {
    e.preventDefault();
    resolveExternalDiff(false);
  } else if (e.key === 'Escape' && !settingsModal.hidden) {
    e.preventDefault();
    closeSettings();
  } else if (e.key === 'Escape' && !gotoModal.hidden) {
    e.preventDefault();
    closeGoToLine();
  }
}, true);

function copySelection() {
  if (!cm.somethingSelected()) return;
  window.api.writeClipboardText(cm.getSelections().join('\n'));
  cm.focus();
}

function cutSelection() {
  if (!cm.somethingSelected()) return;
  window.api.writeClipboardText(cm.getSelections().join('\n'));
  cm.operation(() => {
    cm.replaceSelections(cm.getSelections().map(() => ''), 'around', '+cut');
  });
  cm.focus();
}

async function pasteClipboard() {
  const text = await window.api.readClipboardText();
  if (!text) {
    const bytes = await window.api.readClipboardImage();
    if (bytes) {
      const documentPath = await ensureDocumentPath();
      if (documentPath) insertImageMarkdown(await window.api.saveImageData(bytes, 'image/png', documentPath));
      return;
    }
  }
  cm.operation(() => {
    cm.replaceSelections(cm.listSelections().map(() => text), 'end', '+paste');
  });
  cm.focus();
}

function wrapSelection(before, after, placeholder) {
  cm.operation(() => {
    const selections = cm.getSelections();
    cm.replaceSelections(selections.map((text) => `${before}${text || placeholder}${after}`), 'around', '+format');
  });
  cm.focus();
}

function insertMarkdownLink() {
  const placeholder = 'link text';
  const url = 'https://';
  cm.operation(() => {
    const selections = cm.getSelections();
    cm.replaceSelections(selections.map(text => `[${text || placeholder}](${url})`), 'around', '+format');
    cm.setSelections(cm.listSelections().map((range, index) => {
      if (selections[index]) {
        const end = range.to();
        return { anchor: CodeMirror.Pos(end.line, end.ch - url.length - 1), head: CodeMirror.Pos(end.line, end.ch - 1) };
      }
      const start = range.from();
      return { anchor: CodeMirror.Pos(start.line, start.ch + 1), head: CodeMirror.Pos(start.line, start.ch + 1 + placeholder.length) };
    }));
  });
  cm.focus();
}

function prefixSelectedLines(prefix) {
  const from = cm.getCursor('from').line;
  const end = cm.getCursor('to');
  const to = end.ch === 0 && end.line > from ? end.line - 1 : end.line;
  const lines = [];
  for (let line = from; line <= to; line++) lines.push(cm.getLine(line));
  const remove = lines.filter((line) => line.trim()).every((line) => line.startsWith(prefix));
  cm.operation(() => {
    for (let line = to; line >= from; line--) {
      if (remove) cm.replaceRange('', { line, ch: 0 }, { line, ch: prefix.length }, '+format');
      else cm.replaceRange(prefix, { line, ch: 0 }, null, '+format');
    }
  });
  cm.focus();
}

function applyFormat(format) {
  ({
    bold: () => wrapSelection('**', '**', 'bold'),
    italic: () => wrapSelection('*', '*', 'italic'),
    strike: () => wrapSelection('~~', '~~', 'text'),
    heading: () => prefixSelectedLines('## '),
    quote: () => prefixSelectedLines('> '),
    bullet: () => prefixSelectedLines('- '),
    numbered: () => prefixSelectedLines('1. '),
    task: () => prefixSelectedLines('- [ ] '),
    link: insertMarkdownLink,
    image: chooseAndInsertImage,
    code: () => {
      const selected = cm.getSelection();
      if (selected.includes('\n')) wrapSelection('```\n', '\n```', 'code');
      else wrapSelection('`', '`', 'code');
    }
  })[format]?.();
}

async function chooseAndInsertImage() {
  const documentPath = await ensureDocumentPath();
  if (!documentPath) return;
  insertImageMarkdown(await window.api.chooseImage(documentPath));
}

// 右键点在现有选区内时保留选区；点在选区外时，把光标移到点击位置。
cm.getWrapperElement().addEventListener('contextmenu', (e) => {
  e.preventDefault();
  const pos = cm.coordsChar({ left: e.clientX, top: e.clientY }, 'window');
  const inSelection = cm.listSelections().some((range) => {
    const from = range.from();
    const to = range.to();
    return CodeMirror.cmpPos(from, pos) <= 0 && CodeMirror.cmpPos(pos, to) <= 0 &&
      CodeMirror.cmpPos(from, to) !== 0;
  });
  if (!inSelection) cm.setCursor(pos);
  cm.focus();

  const history = cm.historySize();
  window.api.showEditorContextMenu({
    filePath: activeTab()?.filePath,
    hasSelection: cm.somethingSelected(),
    canUndo: history.undo > 0,
    canRedo: history.redo > 0
  });
}, true);

preview.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  const selection = window.getSelection();
  const selectedText = selection && selection.rangeCount > 0 &&
    preview.contains(selection.getRangeAt(0).commonAncestorContainer)
    ? selection.toString()
    : '';
  window.api.showPreviewContextMenu(selectedText);
});

function renderMarkdown() {
  const text = cm.getValue();
  return marked.parse(activeTab()?.filePath === welcomePath ? welcomeMarkdown(text) : text);
}

let mermaidRenderQueue = Promise.resolve();
let mermaidDiagramId = 0;
let mermaidLoading;

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

function parseMermaidSvg(svg) {
  const markup = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const root = markup.documentElement;
  if (root.namespaceURI === SVG_NAMESPACE && !root.querySelector('parsererror')) return root;

  // Mermaid can emit HTML entities and unqualified XLink attributes in its SVG markup.
  const template = document.createElement('template');
  template.innerHTML = svg;
  const svgElement = template.content.firstElementChild;
  if (svgElement?.namespaceURI !== SVG_NAMESPACE || svgElement.localName !== 'svg') {
    throw new Error('Invalid Mermaid SVG');
  }
  return svgElement;
}

async function addMindmapIcons(mermaid, svg, source) {
  if (svg.getAttribute('aria-roledescription') !== 'mindmap' || !source.includes('::icon(')) return;

  // The mindmap parser records icon decorations, but its SVG node shapes only draw labels.
  const { db } = await mermaid.mermaidAPI.getDiagramFromText(source);
  const rootLabelColor = mermaid.mermaidAPI.getConfig().themeVariables?.gitBranchLabel0;
  for (const node of db.getData().nodes) {
    const name = /^(?:fa|fas|far|fab|fa-solid|fa-regular|fa-brands)[\s:]+(?:fa-)?([\w-]+)$/i.exec(node.icon?.trim())?.[1]?.toLowerCase();
    const graphic = name && window.api.mindmapIcon(name);
    if (!graphic) continue;

    const label = svg.querySelector(`#${CSS.escape(`${svg.id}-${node.domId}`)} > .label`);
    const bounds = label?.querySelector('rect.background, foreignObject');
    if (!bounds) continue;

    const { body, width, height } = graphic;
    const size = 13;
    const spacing = (size + 3) / 2;
    const position = label.getAttribute('transform') || '';
    const icon = svg.ownerDocument.createElementNS(SVG_NAMESPACE, 'svg');
    icon.setAttribute('class', `mindmap-preview-icon node-icon-${node.section ?? -1}`);
    icon.setAttribute('aria-hidden', 'true');
    icon.setAttribute('transform', position);
    icon.setAttribute('x', Number(bounds.getAttribute('x')) - spacing);
    icon.setAttribute('y', Number(bounds.getAttribute('y')) + (Number(bounds.getAttribute('height')) - size) / 2);
    icon.setAttribute('width', size);
    icon.setAttribute('height', size);
    icon.setAttribute('viewBox', `0 0 ${width} ${height}`);
    if (label.parentElement.classList.contains('section-root') && rootLabelColor) icon.style.color = rootLabelColor;
    icon.innerHTML = body;
    for (const path of icon.querySelectorAll('[fill="currentColor"]')) {
      path.setAttribute('style', 'fill: currentColor; stroke: none');
    }
    label.setAttribute('transform', `${position} translate(${spacing}, 0)`);
    label.before(icon);
  }
}

function loadMermaid() {
  mermaidLoading ??= Promise.all([
    import('../node_modules/mermaid/dist/mermaid.esm.min.mjs'),
    import('../node_modules/@mermaid-js/layout-tidy-tree/dist/mermaid-layout-tidy-tree.esm.min.mjs')
  ]).then(([mermaid, tidyTree]) => {
    mermaid.default.registerLayoutLoaders(tidyTree.default);
    return mermaid.default;
  });
  return mermaidLoading;
}

function renderMermaidPreview() {
  const blocks = preview.querySelectorAll('pre > code.language-mermaid');
  if (!blocks.length || main.classList.contains('mode-edit')) return;
  const theme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'default';

  // Mermaid uses shared configuration, so finish each batch before changing its theme.
  mermaidRenderQueue = mermaidRenderQueue.then(async () => {
    if (!blocks[0].isConnected) return;
    const mermaid = await loadMermaid();
    if (!blocks[0].isConnected) return;
    mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', suppressErrorRendering: true, htmlLabels: false, theme });

    for (const block of blocks) {
      if (!block.isConnected || main.classList.contains('mode-edit')) break;
      try {
        const source = block.textContent;
        const { svg } = await mermaid.render(`mermaid-preview-${++mermaidDiagramId}`, source);
        if (!block.isConnected) break;

        const markup = parseMermaidSvg(svg);
        await addMindmapIcons(mermaid, markup, source).catch(() => {
          // Optional decorations should not hide the diagram.
        });
        const viewBox = markup.getAttribute('viewBox');
        const width = Number(viewBox?.trim().split(/\s+/)[2]);
        const image = new Image();
        image.className = 'mermaid-diagram';
        image.alt = markup.querySelector('title')?.textContent || 'Mermaid';
        if (width > 0) image.width = Math.ceil(width);
        image.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(markup))}`;
        await image.decode();
        if (block.isConnected) block.parentElement.replaceWith(image);
      } catch {
        // Keep the source visible while a diagram is incomplete or invalid.
      }
    }
  }).catch(() => {
    // The source remains readable if the renderer could not load.
  });
}

function render() {
  preview.innerHTML = renderMarkdown();
  // A document can mix scripts independently of the interface language.
  for (const block of preview.querySelectorAll('p,h1,h2,h3,h4,h5,h6,li,th,td')) {
    if (!block.hasAttribute('dir')) block.dir = 'auto';
  }
  renderMermaidPreview();
  renderOutline();
}

function documentHeadings() {
  const headings = [];
  let fenced = false;
  cm.eachLine((handle) => {
    const line = handle.text;
    if (/^\s*(```|~~~)/.test(line)) {
      fenced = !fenced;
      return;
    }
    if (fenced) return;
    const match = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (match) headings.push({ level: match[1].length, text: match[2], line: cm.getLineNumber(handle) });
  });
  return headings;
}

function renderOutline() {
  if (outline.hidden) return;
  outline.innerHTML = '';
  const headings = documentHeadings();
  if (headings.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'outline-empty';
    empty.textContent = L().ui.noHeadings;
    outline.appendChild(empty);
    return;
  }
  headings.forEach((heading) => {
    const button = document.createElement('button');
    button.className = 'outline-item';
    button.style.paddingInlineStart = `${6 + (heading.level - 1) * 12}px`;
    button.textContent = heading.text;
    button.title = heading.text;
    button.addEventListener('click', () => {
      if (main.classList.contains('mode-preview')) setView('edit');
      cm.setCursor({ line: heading.line, ch: 0 });
      cm.scrollIntoView({ line: heading.line, ch: 0 }, 100);
      cm.focus();
    });
    outline.appendChild(button);
  });
}

function toggleOutline() {
  outline.hidden = !outline.hidden;
  document.getElementById('btn-outline').classList.toggle('active', !outline.hidden);
  localStorage.setItem('outlineVisible', String(!outline.hidden));
  if (!outline.hidden) renderOutline();
  cm.refresh();
}

preview.addEventListener('click', (e) => {
  const link = e.target.closest('a[href]');
  if (!link || !preview.contains(link)) return;
  e.preventDefault();
  const href = link.href;
  if (/^(https?:|mailto:)/i.test(href)) window.api.openExternal(href);
});

// ---- 国际化 ----

function firstLineName(tab) {
  const line = tab.doc.getLine(0).replace(/!?(?:\[([^\]]*)\])\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, '').replace(/[^\p{L}\p{M}\p{N}\s]/gu, '').trim().replace(/\s+/g, ' ');
  let name = '';
  let bytes = 0;
  const encoder = new TextEncoder();
  for (const ch of line) {
    bytes += encoder.encode(ch).length;
    if (bytes > 220) break;
    name += ch;
  }
  return name.trim();
}

const defaultDocumentNames = new Set(
  Object.values(LOCALES).map(locale => locale.ui.untitled.toLowerCase())
);

function hasDefaultName(filename) {
  const match = /^(.+?)(?:\s*\(\d+\)|\s+\d+)?\.(?:md|markdown)$/i.exec(filename);
  return !!match && defaultDocumentNames.has(match[1].toLowerCase());
}

async function followTitle(tab) {
  if (!tab.filePath || tab.filePath === welcomePath || !tabs.includes(tab)) return;
  // Older sessions recorded autoName=false even for untouched default names.
  if (!tab.autoName && !hasDefaultName(docName(tab))) return;
  if (tab.doc.getValue() !== tab.savedContent) return;
  const name = firstLineName(tab);
  if (!name || docName(tab).replace(/\.(md|markdown)$/i, '') === name) return;
  const source = tab.filePath;
  const target = await window.api.renameFile(source, name, true);
  if (target && tab.filePath === source) {
    tab.autoName = true;
    tab.filePath = target;
    if (tab === activeTab()) setDocBaseUrl(target);
    await persistSessionNow();
  }
}

function docName(tab) {
  const t = tab || activeTab();
  if (!t || !t.filePath) return (t && firstLineName(t)) || L().ui.untitled;
  return t.filePath.split(/[\\/]/).pop();
}

function updateStatus() {
  const ui = L().ui;
  const tab = activeTab();
  const dirty = !!(tab && tab.dirty);
  statusPath.textContent = (tab && tab.filePath ? tab.filePath : ui.untitled) + (dirty ? ' •' : '');
  const content = tab ? tab.doc.getValue() : '';
  const cursor = cm.getCursor();
  const selected = cm.getSelections().reduce((total, text) => total + text.length, 0);
  const cjk = (content.match(/[\u3400-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/g) || []).length;
  const nonCjk = content.replace(/[\u3400-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/g, ' ');
  const words = cjk + (nonCjk.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || []).length;
  statusCount.textContent = ui.stats
    .replace('{words}', words)
    .replace('{chars}', content.length)
    .replace('{lines}', tab ? tab.doc.lineCount() : 1)
    .replace('{line}', cursor.line + 1)
    .replace('{column}', cursor.ch + 1) +
    (selected ? ui.selectedStats.replace('{selected}', selected) : '');
  document.title = `${dirty ? '• ' : ''}${docName()} - Bo Markdown`;
}

function applyLang() {
  const ui = L().ui;
  document.documentElement.lang = { zh: 'zh-Hans', 'zh-TW': 'zh-Hant' }[lang] || lang;
  document.documentElement.dir = lang === 'ar' || lang === 'he' ? 'rtl' : 'ltr';
  langSelect.options[0].text = ui.themeSystem + ' · ' + LOCALES[systemLanguage].name;
  langSelect.setAttribute('aria-label', ui.language);
  themeSelect.setAttribute('aria-label', ui.theme);
  const tips = {
    'btn-new': `${ui.new} (Ctrl+N)`,
    'btn-open': `${ui.open} (Ctrl+O)`,
    'btn-save': `${ui.save} (Ctrl+S)`,
    'btn-save-as': `${ui.saveAs} (Ctrl+Shift+S)`,
    'btn-export-html': `${ui.exportHtml} (Ctrl+E)`,
    'btn-export-pdf': `${ui.exportPdf} (Ctrl+Shift+E)`,
    'btn-print': `${ui.print} (Ctrl+P)`,
    'btn-outline': ui.outline,
    'btn-settings': ui.settings,
    'btn-view-edit': `${ui.edit} (Ctrl+1)`,
    'btn-view-split': `${ui.split} (Ctrl+2)`,
    'btn-view-preview': `${ui.preview} (Ctrl+3)`
  };
  for (const [id, tip] of Object.entries(tips)) {
    document.getElementById(id).title = tip;
  }
  themeSelect.title = ui.theme;
  langSelect.title = ui.language;
  const themeLabels = [ui.themeSystem, ui.themeLight, ui.themeDark];
  Array.from(themeSelect.options).forEach((opt, i) => { opt.textContent = themeLabels[i]; });
  cm.setOption('placeholder', ui.placeholder);
  findInput.placeholder = ui.findPlaceholder;
  findInput.setAttribute('aria-label', ui.find);
  findPrev.title = ui.findPrevious;
  findPrev.setAttribute('aria-label', ui.findPrevious);
  findNext.title = ui.findNext;
  findNext.setAttribute('aria-label', ui.findNext);
  findClose.title = ui.close;
  findClose.setAttribute('aria-label', ui.close);
  replaceInput.placeholder = ui.replacePlaceholder;
  replaceInput.setAttribute('aria-label', ui.replacePlaceholder);
  replaceOne.textContent = ui.replace;
  replaceAll.textContent = ui.replaceAll;
  findCase.title = ui.matchCase;
  findCase.setAttribute('aria-label', ui.matchCase);
  findWord.title = ui.wholeWord;
  findWord.setAttribute('aria-label', ui.wholeWord);
  findRegex.title = ui.useRegex;
  findRegex.setAttribute('aria-label', ui.useRegex);
  autoSaveToggle.textContent = ui.autoSave;
  autoSaveToggle.title = ui.autoSave;
  autoSaveToggle.setAttribute('aria-label', ui.autoSave);
  autoSaveToggle.setAttribute('aria-pressed', String(autoSaveEnabled));
  historyTitle.textContent = ui.history;
  diffTitle.textContent = ui.diffTitle;
  diffCurrentLabel.textContent = ui.currentVersion;
  diffDiskLabel.textContent = ui.diskVersion;
  diffKeep.textContent = ui.keepCurrent;
  diffLoad.textContent = ui.loadLatest;
  settingsTitle.textContent = ui.settings;
  document.getElementById('label-line-numbers').textContent = ui.lineNumbers;
  document.getElementById('label-line-wrapping').textContent = ui.lineWrapping;
  document.getElementById('label-auto-save').textContent = ui.autoSave;
  document.getElementById('label-tab-size').textContent = ui.tabSize;
  document.getElementById('label-font-size').textContent = ui.fontSize;
  document.getElementById('label-default-view').textContent = ui.defaultView;
  settingsCancel.textContent = ui.close;
  settingsSave.textContent = ui.save;
  const viewLabels = [ui.edit, ui.split, ui.preview];
  Array.from(settingDefaultView.options).forEach((option, index) => { option.textContent = viewLabels[index]; });
  gotoTitle.textContent = ui.goToLine;
  gotoInput.placeholder = ui.lineNumber;
  gotoInput.setAttribute('aria-label', ui.lineNumber);
  gotoCancel.textContent = ui.close;
  gotoSubmit.textContent = ui.go;
  const formatLabels = {
    bold: ui.bold, italic: ui.italic, strike: ui.strike, heading: ui.heading, quote: ui.quote,
    code: ui.code, link: ui.link, image: ui.image, bullet: ui.bulletList, numbered: ui.numberedList, task: ui.taskList
  };
  document.querySelectorAll('.format-btn').forEach((button) => {
    const label = formatLabels[button.dataset.format];
    button.title = label;
    button.setAttribute('aria-label', label);
  });
  updateSearchCount();
  renderTabs();
  updateStatus();
  window.api.setLang(lang); // 通知主进程重建菜单
}

// 语言下拉框：各语言显示自己的本名
langSelect.add(new Option('', 'system'));
for (const [code, dict] of Object.entries(LOCALES)) {
  const opt = document.createElement('option');
  opt.dir = 'auto';
  opt.value = code;
  opt.textContent = dict.name;
  langSelect.appendChild(opt);
}
langSelect.value = languagePreference;
langSelect.addEventListener('change', () => {
  lang = langSelect.value === 'system' ? systemLanguage : langSelect.value;
  localStorage.setItem('lang', langSelect.value);
  applyLang();
  cm.refresh();
});

// ---- 主题 ----

const darkMedia = matchMedia('(prefers-color-scheme: dark)');

function applyTheme() {
  const dark = themeSetting === 'dark' || (themeSetting === 'system' && darkMedia.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  cm.setOption('theme', dark ? 'material-darker' : 'default');
  document.getElementById('hljs-light').disabled = dark;
  document.getElementById('hljs-dark').disabled = !dark;
  if (preview.querySelector('.mermaid-diagram, .language-mermaid')) render();
}

themeSelect.value = themeSetting;
themeSelect.addEventListener('change', () => {
  themeSetting = themeSelect.value;
  localStorage.setItem('theme', themeSetting);
  applyTheme();
});
darkMedia.addEventListener('change', () => {
  if (themeSetting === 'system') applyTheme();
});

// ---- 编辑器设置 ----

function persistEditorSettings() {
  editorSettings.autoSave = autoSaveEnabled;
  localStorage.setItem('editorSettings', JSON.stringify(editorSettings));
  localStorage.setItem('autoSave', String(autoSaveEnabled));
}

function applyEditorSettings() {
  cm.setOption('lineNumbers', editorSettings.lineNumbers);
  cm.setOption('lineWrapping', editorSettings.lineWrapping);
  cm.setOption('tabSize', editorSettings.tabSize);
  cm.setOption('indentUnit', editorSettings.tabSize);
  cm.getWrapperElement().style.fontSize = `${editorSettings.fontSize}px`;
  cm.refresh();
}

function openSettings() {
  layoutSelect.value = fileLayout;
  settingLineNumbers.checked = editorSettings.lineNumbers;
  settingLineWrapping.checked = editorSettings.lineWrapping;
  settingAutoSave.checked = autoSaveEnabled;
  settingTabSize.value = String(editorSettings.tabSize);
  settingFontSize.value = String(editorSettings.fontSize);
  settingDefaultView.value = editorSettings.defaultView;
  settingsModal.hidden = false;
  settingLineNumbers.focus();
}

function closeSettings() {
  settingsModal.hidden = true;
  cm.focus();
}

function saveSettings() {
  if (fileLayout !== layoutSelect.value) {
    fileLayout = layoutSelect.value;
    localStorage.setItem('fileLayout', fileLayout);
    localStorage.removeItem('filesHidden');
    applyFileLayout();
    renderTabs();
  }
  editorSettings = {
    lineNumbers: settingLineNumbers.checked,
    lineWrapping: settingLineWrapping.checked,
    autoSave: settingAutoSave.checked,
    tabSize: Number(settingTabSize.value),
    fontSize: Math.min(28, Math.max(11, Number(settingFontSize.value) || 14)),
    defaultView: settingDefaultView.value
  };
  autoSaveEnabled = editorSettings.autoSave;
  autoSaveToggle.setAttribute('aria-pressed', String(autoSaveEnabled));
  if (!autoSaveEnabled) {
    autoSaveTimers.forEach((timer) => clearTimeout(timer));
    autoSaveTimers.clear();
  } else {
    scheduleAutoSave(activeTab());
  }
  persistEditorSettings();
  applyEditorSettings();
  closeSettings();
}

function openGoToLine() {
  gotoInput.max = String(cm.lineCount());
  gotoInput.value = String(cm.getCursor().line + 1);
  gotoModal.hidden = false;
  requestAnimationFrame(() => { gotoInput.focus(); gotoInput.select(); });
}

function closeGoToLine() {
  gotoModal.hidden = true;
  cm.focus();
}

function goToLine() {
  const line = Math.min(cm.lineCount(), Math.max(1, Number.parseInt(gotoInput.value, 10) || 1));
  closeGoToLine();
  cm.setCursor({ line: line - 1, ch: 0 });
  cm.scrollIntoView({ line: line - 1, ch: 0 }, 100);
  cm.focus();
}

// ---- Tab 管理 ----

// 主进程的"未保存"标志（驱动关窗确认对话框）只需知道"是否有任意 Tab 脏"
function syncGlobalDirty() {
  window.api.setDirty(tabs.some((t) => t.dirty));
}

function setTabDirty(tab, value) {
  if (tab.dirty !== value) {
    tab.dirty = value;
    syncGlobalDirty();
  }
  if (tab === activeTab()) updateStatus();
  renderTabs();
  scheduleSessionSave();
}

function createTab(filePath, content, savedContent = content, dirty = false, format = DEFAULT_DOCUMENT_FORMAT) {
  const tab = {
    id: ++tabSeq,
    modified: filePath && !dirty ? null : Date.now(),
    filePath,
    doc: CodeMirror.Doc(content, 'markdown'),
    savedContent,
    format: documentFormat(format),
    missing: false,
    dirty
  };
  tabs.push(tab);
  scheduleSessionSave();
  return tab;
}

function activateTab(index) {
  if (index < 0 || index >= tabs.length) return;
  clearSearchMarkers();
  activeIndex = index;
  const tab = tabs[index];
  cm.swapDoc(tab.doc);
  setDocBaseUrl(tab.filePath);
  render();
  renderTabs();
  tabbar.querySelector('.tab.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  updateStatus();
  if (!findBar.hidden) refreshSearch(false);
  cm.focus();
  scheduleSessionSave();
}

// 已打开同一文件则直接切过去（保留其中未保存的编辑），否则新建 Tab
function openInNewTab(filePath, content, format) {
  if (filePath) {
    const existing = tabs.findIndex((t) => t.filePath === filePath);
    if (existing >= 0) {
      activateTab(existing);
      return;
    }
  }
  createTab(filePath, content, content, false, format);
  activateTab(tabs.length - 1);
}

function cycleTab(offset) {
  if (tabs.length < 2) return;
  activateTab((activeIndex + offset + tabs.length) % tabs.length);
}

let tabClosePending = false;
let tabReopenPending = false;
const closedTabs = [];

async function closeTab(index) {
  const tab = tabs[index];
  if (!tab || tabClosePending) return;
  if (tab.dirty) {
    tabClosePending = true;
    try {
      activateTab(index);
      if (!(await window.api.confirmDiscard(L().dialog.discard))) return;
    } finally {
      tabClosePending = false;
    }
  }
  const currentIndex = tabs.indexOf(tab);
  if (currentIndex < 0) return;
  if (tab.filePath || !tab.dirty) {
    closedTabs.push(tab.filePath);
    if (closedTabs.length > 20) closedTabs.shift();
  }
  removeTab(currentIndex);
}

async function reopenClosedTab() {
  if (tabReopenPending || closedTabs.length === 0) return;
  const filePath = closedTabs.pop();
  if (!filePath) {
    newFile();
    return;
  }

  const existing = tabs.findIndex(tab => tab.filePath === filePath);
  if (existing >= 0) {
    activateTab(existing);
    return;
  }

  tabReopenPending = true;
  try {
    const document = await window.api.readFile(filePath);
    if (document) openInNewTab(filePath, document.content, document.format);
  } finally {
    tabReopenPending = false;
  }
}

function removeTab(index) {
  const [tab] = tabs.splice(index, 1);
  clearTimeout(autoSaveTimers.get(tab.id));
  autoSaveTimers.delete(tab.id);
  if (tabs.length === 0) {
    createTab(null, '');
    activateTab(0);
  } else {
    // 关掉的 Tab 在当前激活项之前/就是当前项时，索引要回退一格
    activateTab(Math.min(index, tabs.length - 1));
  }
  syncGlobalDirty();
  scheduleSessionSave();
}

const workspace = document.getElementById('workspace');
const layoutSelect = document.getElementById('file-layout');
const toggleFiles = document.getElementById('toggle-files');
const filesGrip = document.getElementById('files-grip');
let fileLayout = localStorage.getItem('fileLayout') === 'horizontal' ? 'horizontal' : 'vertical';

function applyFileLayout() {
  const vertical = fileLayout === 'vertical';
  workspace.classList.toggle('vertical', vertical);
  toggleFiles.style.display = vertical ? '' : 'none';
  tabbar.hidden = vertical && localStorage.getItem('filesHidden') === 'true';
  toggleFiles.setAttribute('aria-expanded', String(!tabbar.hidden));
  cm.refresh();
}

toggleFiles.onclick = () => {
  localStorage.setItem('filesHidden', String(!tabbar.hidden));
  applyFileLayout();
  tabbar.querySelector('.active')?.scrollIntoView({ block: 'nearest' });
};
filesGrip.onpointerdown = event => filesGrip.setPointerCapture(event.pointerId);
filesGrip.onpointermove = event => {
  if (!filesGrip.hasPointerCapture(event.pointerId)) return;
  const distance = document.dir === 'rtl' ? innerWidth - event.clientX : event.clientX;
  const width = Math.max(160, Math.min(480, distance, innerWidth * .42));
  workspace.style.setProperty('--files-width', width + 'px');
  cm.refresh();
};
filesGrip.onlostpointercapture = () => localStorage.setItem('filesWidth', String(tabbar.offsetWidth));
workspace.style.setProperty('--files-width', (Number(localStorage.getItem('filesWidth')) || 244) + 'px');
applyFileLayout();

function fileDetails(tab, name) {
  const lines = tab.doc.getRange({line: 0, ch: 0}, {line: Math.min(20, tab.doc.lastLine()), ch: 512})
    .slice(0, 2048).split('\n').map(line => line.trim()).filter(Boolean);
  const heading = lines[0]?.match(/^#{1,6}\s*(.+)/);
  if (heading) {
    lines.shift();
    name.textContent = (tab.dirty ? '• ' : '') + (firstLineName(tab) || heading[1]);
  }
  const summary = document.createElement('small');
  summary.textContent = lines.join(' ').slice(0, 180);
  const date = document.createElement('small');
  const path = tab.filePath;
  if (path && !tab.modified) {
    tab.modified = Date.now();
    const initial = tab.modified;
    window.api.modified(path).then(value => {
      if (value && path === tab.filePath && tab.modified === initial) {
        tab.modified = value;
        renderTabs();
      }
    });
  }
  tab.modified ||= Date.now();
  date.textContent = new Date(tab.modified).toLocaleDateString(lang);
  const info = document.createElement('div');
  info.className = 'file-info';
  if (heading) date.textContent += ' · ' + docName(tab);
  info.append(name, summary, date);
  return info;
}

async function fileMenu(event, tab) {
  event.preventDefault();
  const source = tab.filePath;
  if (await window.api.sidebarMenu(source) !== 'rename' || !tabs.includes(tab)) return;
  if (!source) {
    activateTab(tabs.indexOf(tab));
    return saveFileAs();
  }
  const dialog = document.getElementById('rename-dialog');
  const input = dialog.querySelector('input');
  dialog.querySelector('span').textContent = dialog.querySelector('.primary').textContent = L().menu.rename;
  const cancel = dialog.querySelector('button');
  cancel.textContent = L().ui.close;
  cancel.onclick = () => dialog.close('');
  dialog.returnValue = '';
  input.value = docName(tab).replace(/\.[^.]+$/, '');
  dialog.showModal();
  input.select();
  await new Promise(resolve => dialog.addEventListener('close', resolve, { once: true }));
  if (!dialog.returnValue || !input.value.trim() || !tabs.includes(tab) || tab.filePath !== source) return;
  clearTimeout(autoSaveTimers.get(tab.id));
  const target = await window.api.renameFile(source, input.value.trim());
  if (target) {
    tab.autoName = false;
    tab.filePath = target;
    tab.missing = false;
    if (activeTab() === tab) {
      setDocBaseUrl(target);
      updateStatus();
    }
    renderTabs();
    await persistSessionNow();
  }
  scheduleAutoSave(tab);
}

let welcomePath;
async function openWelcome() {
  const index = tabs.findIndex(tab => tab.filePath === welcomePath);
  if (index >= 0) return activateTab(index);
  const doc = await window.api.openWelcome();
  openInNewTab(doc.filePath, doc.content, doc.format);
}

function renderTabs() {
  const { menu, ui } = L();
  document.getElementById('layout-label').textContent = ui.documentLayout;
  toggleFiles.title = menu.tabs;
  layoutSelect.options[0].text = ui.vertical;
  layoutSelect.options[1].text = ui.horizontal;
  const scroll = tabbar.scrollTop;
  const horizontalScroll = tabbar.scrollLeft;
  tabbar.innerHTML = '';
  const rows = tabs.map((tab, i) => ({ tab, i }));
  if (fileLayout === 'vertical') rows.sort((a, b) => (b.tab.modified || 0) - (a.tab.modified || 0));
  rows.forEach(({ tab, i }) => {
    if (fileLayout === 'vertical' && welcomePath && tab.filePath === welcomePath) return;
    const el = document.createElement('div');
    el.className = 'tab' + (i === activeIndex ? ' active' : '');
    el.addEventListener('contextmenu', event => fileMenu(event, tab));
    el.title = tab.filePath || docName(tab);

    const name = document.createElement('span');
    name.className = 'tab-name';
    name.textContent = (tab.dirty ? '• ' : '') + docName(tab);
    el.appendChild(fileLayout === 'vertical' ? fileDetails(tab, name) : name);

    const close = document.createElement('button');
    close.className = 'tab-close';
    close.textContent = '×';
    close.addEventListener('mousedown', (e) => e.stopPropagation());
    close.addEventListener('click', (e) => { e.stopPropagation(); closeTab(i); });
    el.appendChild(close);

    el.addEventListener('mousedown', (e) => {
      if (e.button === 1) { e.preventDefault(); closeTab(i); } // 中键关闭
    });
    el.addEventListener('click', () => activateTab(i));
    tabbar.appendChild(el);
  });

  const add = document.createElement('button');
  add.className = 'tab-add';
  add.textContent = '+';
  add.title = L().ui.new;
  add.addEventListener('click', newFile);
  tabbar.appendChild(add);
  if (fileLayout === 'vertical') {
    const welcome = document.createElement('button');
    const tab = tabs.find(item => item.filePath === welcomePath);
    welcome.className = 'welcome-link' + (tab && tab === activeTab() ? ' active' : '');
    welcome.textContent = (tab?.dirty ? '• ' : '') + 'Welcome to Bo Markdown';
    welcome.onclick = () => openWelcome().catch(error => flashStatus(error.message));
    if (tab) welcome.oncontextmenu = event => fileMenu(event, tab);
    tabbar.appendChild(welcome);
  }
  tabbar.scrollTop = scroll;
  tabbar.scrollLeft = horizontalScroll;
}

async function restorePreviousSession() {
  const session = await window.api.loadSession();
  welcomePath = session?.welcomePath;
  if (session?.firstRun) {
    await openWelcome();
    return true;
  }
  if (!session || !Array.isArray(session.tabs) || session.tabs.length === 0) return false;

  restoringSession = true;
  tabs = [];
  activeIndex = -1;
  for (const savedTab of session.tabs) {
    const restored = createTab(
      savedTab.filePath || null,
      typeof savedTab.content === 'string' ? savedTab.content : '',
      typeof savedTab.savedContent === 'string' ? savedTab.savedContent : '',
      !!savedTab.dirty,
      savedTab.format
    );
    restored.autoName = savedTab.autoName;
  }
  restoringSession = false;

  activateTab(Math.max(0, Math.min(session.activeIndex || 0, tabs.length - 1)));
  syncGlobalDirty();
  scheduleSessionSave();
  return true;
}

// ---- 编辑状态 ----

let renderTimer = null;
cm.on('change', () => {
  const tab = activeTab();
  if (!tab) return;
  clearTimeout(renderTimer);
  renderTimer = setTimeout(render, 120);
  tab.modified = Date.now();
  setTabDirty(tab, tab.missing || tab.doc.getValue() !== tab.savedContent);
  scheduleAutoSave(tab);
  if (!findBar.hidden) {
    clearTimeout(searchRefreshTimer);
    searchRefreshTimer = setTimeout(() => refreshSearch(false), 80);
  }
});

// 编辑区滚动时，预览区按比例同步
cm.on('scroll', () => {
  const info = cm.getScrollInfo();
  const ratio = info.top / Math.max(1, info.height - info.clientHeight);
  preview.scrollTop = ratio * (preview.scrollHeight - preview.clientHeight);
});

cm.on('cursorActivity', updateStatus);

// ---- 文件操作 ----

function newFile() {
  createTab(null, '');
  activateTab(tabs.length - 1);
}

async function openFile() {
  const result = await window.api.openFile();
  if (result) openInNewTab(result.filePath, result.content, result.format);
}

async function saveFile() {
  const tab = activeTab();
  if (!tab) return false;
  if (tab.filePath) {
    const content = tab.doc.getValue();
    const result = await window.api.saveFile(tab.filePath, content, tab.format);
    if (!result?.ok) {
      flashStatus(L().ui.saveFailed.replace('{error}', result?.error || L().ui.unknownError));
      return false;
    }
    tab.format = documentFormat(result.format);
    tab.missing = false;
    tab.savedContent = content;
    await followTitle(tab);
    setTabDirty(tab, tab.doc.getValue() !== tab.savedContent);
    flashStatus(L().ui.saved);
    return true;
  }
  return saveFileAs();
}

async function saveFileAs() {
  const tab = activeTab();
  if (!tab) return false;
  const suggested = `${docName(tab)}.md`;
  const content = tab.doc.getValue();
  const result = await window.api.saveFileAs(content, tab.filePath || suggested, tab.format);
  if (!result) return false;
  if (result.error) {
    flashStatus(L().ui.saveFailed.replace('{error}', result.error));
    return false;
  }
  tab.autoName = !tab.filePath && result.filePath.split(/[\\/]/).pop() === suggested;
  tab.filePath = result.filePath;
  tab.format = documentFormat(result.format);
  tab.missing = false;
  setDocBaseUrl(result.filePath);
  tab.savedContent = content;
  setTabDirty(tab, tab.doc.getValue() !== content);
  updateStatus();
  flashStatus(L().ui.saved);
  return true;
}

async function openHistory() {
  const tab = activeTab();
  historyModal.hidden = false;
  historyList.innerHTML = '';
  const entries = tab?.filePath ? await window.api.listHistory(tab.filePath) : [];
  if (entries.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'history-empty';
    empty.textContent = L().ui.noHistory;
    historyList.appendChild(empty);
    return;
  }
  entries.forEach((entry) => {
    const button = document.createElement('button');
    button.className = 'history-item';
    const time = document.createElement('time');
    time.textContent = new Date(entry.createdAt).toLocaleString(lang);
    const size = document.createElement('span');
    size.textContent = L().ui.chars.replace('{n}', entry.size);
    button.append(time, size);
    button.addEventListener('click', async () => {
      if (!(await window.api.confirmDiscard(L().ui.restoreVersion))) return;
      const content = await window.api.readHistory(tab.filePath, entry.id);
      if (typeof content !== 'string') return;
      const lastLine = cm.lastLine();
      cm.replaceRange(content, { line: 0, ch: 0 }, { line: lastLine, ch: cm.getLine(lastLine).length }, '+history');
      historyModal.hidden = true;
      cm.focus();
    });
    historyList.appendChild(button);
  });
}

function closeHistory() {
  historyModal.hidden = true;
  cm.focus();
}

let externalDiffResolver = null;

function resolveExternalDiff(loadLatest) {
  if (!externalDiffResolver) return;
  const resolve = externalDiffResolver;
  externalDiffResolver = null;
  diffModal.hidden = true;
  resolve(loadLatest);
}

function showExternalDiff(filePath, currentContent, diskContent) {
  if (externalDiffResolver) resolveExternalDiff(false);
  diffPath.textContent = filePath;
  diffContent.innerHTML = '';
  window.api.diffLines(currentContent, diskContent).forEach((row) => {
    const rowElement = document.createElement('div');
    rowElement.className = `diff-row ${row.type}`;
    for (const side of ['left', 'right']) {
      const cell = document.createElement('div');
      cell.className = 'diff-cell';
      const number = document.createElement('span');
      number.className = 'diff-line-number';
      number.textContent = row[`${side}Line`] ?? '';
      const text = document.createElement('span');
      text.className = 'diff-line-text';
      text.textContent = row[`${side}Text`] || ' ';
      cell.append(number, text);
      rowElement.appendChild(cell);
    }
    diffContent.appendChild(rowElement);
  });
  diffModal.hidden = false;
  return new Promise((resolve) => { externalDiffResolver = resolve; });
}

diffKeep.addEventListener('click', () => resolveExternalDiff(false));
diffLoad.addEventListener('click', () => resolveExternalDiff(true));

async function ensureDocumentPath() {
  const tab = activeTab();
  if (!tab) return null;
  if (!tab.filePath && !(await saveFileAs())) return null;
  return tab.filePath;
}

function insertImageMarkdown(relativePath, alt = 'image') {
  if (!relativePath) return;
  cm.replaceSelection(`![${alt}](${relativePath.replace(/\\/g, '/')})`, 'end', '+image');
  cm.focus();
}

async function importImageFile(file) {
  const documentPath = await ensureDocumentPath();
  if (!documentPath) return false;
  const sourcePath = window.api.getPathForFile(file);
  let relativePath = null;
  if (sourcePath) relativePath = await window.api.importImage(sourcePath, documentPath);
  else if (file.type?.startsWith('image/')) {
    relativePath = await window.api.saveImageData(new Uint8Array(await file.arrayBuffer()), file.type, documentPath);
  }
  if (!relativePath) return false;
  insertImageMarkdown(relativePath, file.name?.replace(/\.[^.]+$/, '') || 'image');
  return true;
}

async function pasteImage(e) {
  if (e.clipboardData?.getData('text/plain')) return;
  const imageItem = Array.from(e.clipboardData?.items || []).find((item) => item.type.startsWith('image/'));
  if (!imageItem) return;
  e.preventDefault();
  const file = imageItem.getAsFile();
  if (file) await importImageFile(file);
}

// ---- 拖放打开（把 Markdown 文件拖到窗口即在新 Tab 中打开） ----

// 与 main.js 的文件关联保持一致：只接受这些扩展名
const MD_EXTS = ['.md', '.markdown', '.txt'];
const IMG_EXTS = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg'];

function isMarkdownPath(p) {
  const i = p.lastIndexOf('.');
  return i >= 0 && MD_EXTS.includes(p.slice(i).toLowerCase());
}

function isImagePath(p) {
  const i = p.lastIndexOf('.');
  return i >= 0 && IMG_EXTS.includes(p.slice(i).toLowerCase());
}

// 用计数器抵消子元素进出造成的 dragenter/dragleave 抖动
let dragDepth = 0;

function isFileDrag(e) {
  return e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files');
}

// 捕获阶段处理，抢在 CodeMirror 自身的拖放逻辑之前
window.addEventListener('dragenter', (e) => {
  if (!isFileDrag(e)) return;
  e.preventDefault();
  dragDepth++;
  document.body.classList.add('drag-over');
}, true);

window.addEventListener('dragover', (e) => {
  if (!isFileDrag(e)) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'copy';
}, true);

window.addEventListener('dragleave', (e) => {
  if (!isFileDrag(e)) return;
  if (dragDepth > 0) dragDepth--;
  if (dragDepth === 0) document.body.classList.remove('drag-over');
}, true);

window.addEventListener('drop', async (e) => {
  if (!isFileDrag(e)) return; // 编辑器内的文本拖动交给 CodeMirror
  e.preventDefault();
  e.stopPropagation();
  dragDepth = 0;
  document.body.classList.remove('drag-over');

  let lastIndex = -1;
  for (const file of Array.from(e.dataTransfer.files)) {
    const filePath = window.api.getPathForFile(file);
    if (!filePath) continue;
    if (isMarkdownPath(filePath)) {
      const result = await window.api.readFile(filePath);
      if (result) {
        openInNewTab(result.filePath, result.content, result.format);
        lastIndex = activeIndex;
      }
    } else if (isImagePath(filePath)) {
      await importImageFile(file);
    }
  }
  if (lastIndex >= 0) activateTab(lastIndex);
}, true);

cm.getWrapperElement().addEventListener('paste', pasteImage, true);

// ---- 导出 ----

let msgTimer = null;
function flashStatus(text) {
  statusMsg.textContent = text;
  clearTimeout(msgTimer);
  msgTimer = setTimeout(() => { statusMsg.textContent = ''; }, 5000);
}

function exportBaseName(ext) {
  return docName().replace(/\.(md|markdown|txt)$/i, '') + ext;
}

async function doExportHtml() {
  const result = await window.api.exportHtml(renderMarkdown(), docName(), exportBaseName('.html'));
  if (result) flashStatus(L().ui.exported.replace('{path}', result));
}

async function doExportPdf() {
  const result = await window.api.exportPdf(renderMarkdown(), docName(), exportBaseName('.pdf'));
  if (result) flashStatus(L().ui.exported.replace('{path}', result));
}

function doPrint() {
  window.api.print(renderMarkdown(), docName());
}

// ---- 视图切换 ----

const viewButtons = {
  edit: document.getElementById('btn-view-edit'),
  split: document.getElementById('btn-view-split'),
  preview: document.getElementById('btn-view-preview')
};

function setView(mode) {
  main.className = `mode-${mode}`;
  for (const [key, btn] of Object.entries(viewButtons)) {
    btn.classList.toggle('active', key === mode);
  }
  if (mode !== 'preview') cm.refresh();
  if (mode !== 'edit') render();
}

// ---- 可拖动的分隔条（调整编辑区/预览区宽度） ----

const splitter = document.getElementById('splitter');

// 恢复上次的分屏比例
const savedSplit = parseFloat(localStorage.getItem('splitPos'));
if (savedSplit >= 15 && savedSplit <= 85) {
  main.style.setProperty('--split-pos', savedSplit + '%');
}

splitter.addEventListener('mousedown', (e) => {
  e.preventDefault();
  document.body.classList.add('dragging');

  const onMove = (ev) => {
    const rect = main.getBoundingClientRect();
    const distance = document.dir === 'rtl' ? rect.right - ev.clientX : ev.clientX - rect.left;
    let pct = (distance / rect.width) * 100;
    pct = Math.min(85, Math.max(15, pct));
    main.style.setProperty('--split-pos', pct + '%');
  };
  const onUp = () => {
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseup', onUp);
    document.body.classList.remove('dragging');
    const pct = main.style.getPropertyValue('--split-pos');
    if (pct) localStorage.setItem('splitPos', parseFloat(pct));
    cm.refresh();
  };
  document.addEventListener('mousemove', onMove);
  document.addEventListener('mouseup', onUp);
});

// 双击分隔条恢复到 50/50
splitter.addEventListener('dblclick', () => {
  main.style.setProperty('--split-pos', '50%');
  localStorage.setItem('splitPos', 50);
  cm.refresh();
});

// ---- 事件绑定 ----

document.getElementById('btn-new').addEventListener('click', newFile);
document.getElementById('btn-open').addEventListener('click', openFile);
document.getElementById('btn-save').addEventListener('click', saveFile);
document.getElementById('btn-save-as').addEventListener('click', saveFileAs);
document.getElementById('btn-export-html').addEventListener('click', doExportHtml);
document.getElementById('btn-export-pdf').addEventListener('click', doExportPdf);
document.getElementById('btn-print').addEventListener('click', doPrint);
document.getElementById('btn-outline').addEventListener('click', toggleOutline);
document.getElementById('btn-settings').addEventListener('click', openSettings);
viewButtons.edit.addEventListener('click', () => setView('edit'));
viewButtons.split.addEventListener('click', () => setView('split'));
viewButtons.preview.addEventListener('click', () => setView('preview'));
document.getElementById('formatbar').addEventListener('click', (e) => {
  const button = e.target.closest('[data-format]');
  if (button) applyFormat(button.dataset.format);
});
autoSaveToggle.addEventListener('click', () => {
  autoSaveEnabled = !autoSaveEnabled;
  persistEditorSettings();
  autoSaveToggle.setAttribute('aria-pressed', String(autoSaveEnabled));
  if (autoSaveEnabled) scheduleAutoSave(activeTab());
  else {
    autoSaveTimers.forEach((timer) => clearTimeout(timer));
    autoSaveTimers.clear();
  }
});
historyClose.addEventListener('click', closeHistory);
historyModal.addEventListener('click', (e) => { if (e.target === historyModal) closeHistory(); });
settingsClose.addEventListener('click', closeSettings);
settingsCancel.addEventListener('click', closeSettings);
settingsSave.addEventListener('click', saveSettings);
settingsModal.addEventListener('click', (e) => { if (e.target === settingsModal) closeSettings(); });
gotoClose.addEventListener('click', closeGoToLine);
gotoCancel.addEventListener('click', closeGoToLine);
gotoSubmit.addEventListener('click', goToLine);
gotoInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); goToLine(); }
  else if (e.key === 'Escape') { e.preventDefault(); closeGoToLine(); }
});

window.api.onMenu((action) => {
  if ((action.startsWith('tab-') || action === 'insert-link') &&
      (tabClosePending || document.querySelector('.modal-backdrop:not([hidden])'))) return;
  ({
    'new': newFile,
    'open': openFile,
    'save': saveFile,
    'save-as': saveFileAs,
    'export-html': doExportHtml,
    'export-pdf': doExportPdf,
    'print': doPrint,
    'undo': () => cm.undo(),
    'redo': () => cm.redo(),
    'find': openFind,
    'replace': openReplace,
    'history': openHistory,
    'settings': openSettings,
    'go-to-line': openGoToLine,
    'insert-link': () => {
      if (cm.hasFocus() && !main.classList.contains('mode-preview')) insertMarkdownLink();
    },
    'cut': cutSelection,
    'copy': copySelection,
    'paste': pasteClipboard,
    'select-all': () => { cm.focus(); cm.execCommand('selectAll'); },
    'tab-new': newFile,
    'tab-close': () => closeTab(activeIndex),
    'tab-reopen': reopenClosedTab,
    'tab-next': () => cycleTab(1),
    'tab-previous': () => cycleTab(-1),
    'view-edit': () => setView('edit'),
    'view-split': () => setView('split'),
    'view-preview': () => setView('preview')
  })[action]?.();
});

// 双击 .md 文件 / 单实例转发过来的文件：在新 Tab 中打开
window.api.onDocLoad(({ filePath, content, format }) => {
  openInNewTab(filePath, content, format);
});

let externalChangeQueue = Promise.resolve();
window.api.onExternalFileChange(({ filePath, content, format }) => {
  externalChangeQueue = externalChangeQueue.then(async () => {
    const index = tabs.findIndex((tab) => tab.filePath === filePath);
    if (index < 0) return;
    const tab = tabs[index];
    tab.format = documentFormat(format);
    tab.missing = false;
    if (content === tab.savedContent) {
      setTabDirty(tab, tab.doc.getValue() !== tab.savedContent);
      scheduleSessionSave();
      return;
    }

    const loadLatest = await showExternalDiff(filePath, tab.doc.getValue(), content);
    tab.missing = false;
    if (loadLatest) {
      tab.savedContent = content;
      tab.doc.setValue(content);
      setTabDirty(tab, false);
      if (tab === activeTab()) {
        render();
        updateStatus();
      }
    } else {
      // 保留编辑器内容，但把新的磁盘内容作为比较基线，使当前版本保持“未保存”状态。
      tab.savedContent = content;
      setTabDirty(tab, tab.doc.getValue() !== content);
    }
    scheduleSessionSave();
  }).catch(() => {});
});

window.api.onExternalFileMissing(({ filePath }) => {
  externalChangeQueue = externalChangeQueue.then(async () => {
    const index = tabs.findIndex((tab) => tab.filePath === filePath);
    if (index < 0) return;
    const tab = tabs[index];
    tab.missing = true;
    setTabDirty(tab, true);
    const action = await window.api.handleMissingFile(filePath, tab.dirty);
    if (action === 'locate') {
      const located = await window.api.locateFile(filePath);
      if (!located) return;
      const loadLocated = located.content === tab.doc.getValue()
        ? true
        : await showExternalDiff(located.filePath, tab.doc.getValue(), located.content);
      tab.filePath = located.filePath;
      tab.format = documentFormat(located.format);
      tab.savedContent = located.content;
      tab.missing = false;
      if (loadLocated) tab.doc.setValue(located.content);
      setTabDirty(tab, tab.doc.getValue() !== located.content);
      if (tab === activeTab()) {
        setDocBaseUrl(tab.filePath);
        render();
        updateStatus();
      }
    } else if (action === 'save-as') {
      activateTab(index);
      await saveFileAs();
    } else if (action === 'close') {
      removeTab(index);
    }
    scheduleSessionSave();
  }).catch(() => {});
});

// 关闭窗口时用户选择了"保存"：逐个保存所有脏 Tab 后再关闭
window.api.onSaveThenClose(async () => {
  for (let i = 0; i < tabs.length; i++) {
    if (tabs[i].dirty) {
      activateTab(i);
      if (!(await saveFile())) return; // 用户在"另存为"对话框取消，则中止关闭
    }
  }
  await persistSessionNow();
  window.api.closeAfterSave();
});

// 没有未保存修改时，也在真正关窗前等待最后一次会话写入完成。
window.api.onPrepareClose(async () => {
  await persistSessionNow();
  window.api.closeAfterSave();
});

// 用户明确选择“不保存”时丢弃修改，但保留原来的 Tab 布局供下次启动恢复。
window.api.onDiscardThenClose(async () => {
  tabs.forEach((tab) => {
    if (!tab.dirty) return;
    tab.doc.setValue(tab.savedContent);
    tab.dirty = false;
  });
  syncGlobalDirty();
  activateTab(activeIndex);
  await persistSessionNow();
  window.api.closeAfterSave();
});

// ---- 初始化 ----

async function initialize() {
  applyTheme();
  applyEditorSettings();
  if (!(await restorePreviousSession())) newFile();
  setView(editorSettings.defaultView);
  if (localStorage.getItem('outlineVisible') === 'true') toggleOutline();
  applyLang();
  window.api.sessionReady(); // 会话恢复完毕后，主进程才能安全转发双击打开的文件
}

initialize().catch(() => {
  if (tabs.length === 0) newFile();
  applyLang();
  window.api.sessionReady();
}).finally(() => {
  const launch = document.getElementById('launch');
  launch.addEventListener('animationend', () => launch.remove(), { once: true });
  setTimeout(() => launch.classList.add('ready'), Math.max(0, 450 - performance.now()));
});
