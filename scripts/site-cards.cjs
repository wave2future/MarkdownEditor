// Run from the project root with node_modules/.bin/electron scripts/site-cards.cjs
const {app, BrowserWindow} = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const assets = path.join(__dirname, '../site/assets');
app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.whenReady().then(async () => {
  const w = new BrowserWindow({width:1200,height:630,frame:false,show:false});
  for (const [lang,[route]] of Object.entries(require('./languages.json'))) {
    if (process.argv.includes('--missing') && fs.existsSync(path.join(assets,lang==='en'?'share.png':'share-'+route.split('/')[1]+'.png'))) continue;
    const label = lang==='en' ? 'Offline writing, math and diagrams' : lang==='zh-Hans' ?
      '离线写作 · 数学公式 · 流程图' : require('./locales/'+lang+'.json').ui.card;
    const name = lang==='en' ? 'share.png' : 'share-'+route.split('/')[1]+'.png';
    const file = path.join(app.getPath('temp'), 'bo-share-'+process.pid+'.html');
    const data = (name,type) => 'data:image/'+type+';base64,'+fs.readFileSync(path.join(assets,name)).toString('base64');
    const html = `<!doctype html><meta charset="utf-8"><style>
    body{margin:0;text-align:center;color:#101935;background:url("${data('ridge.svg','svg+xml')}") center/100% 100% no-repeat;height:630px;font-family:-apple-system,sans-serif}
    img{margin-top:65px;width:160px}h1{font-size:90px;letter-spacing:-5px;margin:6px 0 18px}
    p{font-size:34px;font-weight:550;margin:0;color:#1435ad}
    </style><img src="${data('icon.png','png')}"><h1>Bo Markdown</h1><p dir="auto">${label}</p>`;
    fs.writeFileSync(file,html);
    await w.loadFile(file);
    await w.webContents.executeJavaScript('document.images[0].decode().then(()=>true)');
    const shot = await w.webContents.capturePage();
    fs.writeFileSync(path.join(assets,name),shot.toPNG());
    fs.unlinkSync(file);
  }
}).then(()=>app.exit(0)).catch(e=>{console.error(e);app.exit(1)});
