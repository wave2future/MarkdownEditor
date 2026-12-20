// Run from the repository root after upgrading the editor dependencies.
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const dir = 'site/assets/preview';
fs.mkdirSync(dir + '/fonts', {recursive:true});
const copy = (from,to) => fs.copyFileSync(from, path.join(dir,to));
copy('renderer/images/jupiter.jpg','jupiter.jpg');
copy('node_modules/mermaid/dist/mermaid.min.js','mermaid.js');
copy('node_modules/katex/dist/katex.min.js','katex.js');
copy('node_modules/katex/dist/katex.min.css','katex.css');
for (const name of fs.readdirSync('node_modules/katex/dist/fonts')) {
  if (name.endsWith('.woff2')) copy('node_modules/katex/dist/fonts/'+name,'fonts/'+name);
}
copy('node_modules/highlight.js/styles/github.min.css','highlight.css');
execFileSync(process.env.ESBUILD || 'esbuild', [
  'node_modules/highlight.js/lib/common.js','--bundle','--minify','--global-name=hljs',
  '--outfile='+dir+'/highlight.js'
]);
fs.writeFileSync(dir+'/licenses.txt', ['katex','mermaid','highlight.js'].map(pkg =>
  pkg+' '+require('../node_modules/'+pkg+'/package.json').version+'\n'+
  fs.readFileSync('node_modules/'+pkg+'/LICENSE','utf8')).join('\n\n'));
