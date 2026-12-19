// Render desktop icons from the shared Bo Markdown artwork.
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

app.disableHardwareAcceleration(); // keeps transparent capturePage from going black

const OUT_DIR = path.join(__dirname, '..', 'build');
const ICO_SIZES = [16, 32, 48, 64, 128, 256];
const PNG_SIZE = 1024; // high-res source for macOS/Linux

function artwork() {
  const source = path.join(OUT_DIR, '../ios/Assets.xcassets/AppIcon.appiconset/icon.png');
  const data = fs.readFileSync(source).toString('base64');
  return `<img style="width:82%;margin:9%;border-radius:22%;box-shadow:0 12px 24px #0003" src="data:image/png;base64,${data}">`;
}

async function renderBase(size) {
  const win = new BrowserWindow({
    width: size,
    height: size,
    x: -4000, // parked far offscreen; visible to Chromium, not to the user
    y: -4000,
    show: false,
    frame: false,
    transparent: true,
    skipTaskbar: true,
    useContentSize: true,
    webPreferences: { offscreen: false }
  });
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8">
    <style>html,body{margin:0;padding:0;background:transparent;overflow:hidden}img{display:block}</style>
    </head><body>${artwork()}</body></html>`;
  const tmp = path.join(os.tmpdir(), `md-icon-${Date.now()}.html`);
  try {
    fs.writeFileSync(tmp, html, 'utf-8');
    await win.loadFile(tmp);
    await new Promise((r) => setTimeout(r, 500)); // let it paint
    const image = await win.webContents.capturePage();
    if (image.isEmpty()) throw new Error('capturePage returned empty image');
    return image.resize({ width: size, height: size });
  } finally {
    win.destroy();
    fs.unlink(tmp, () => {});
  }
}

// Minimal ICO writer; embeds PNG payloads (supported on Windows Vista+).
function buildIco(entries) {
  const count = entries.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(count, 4);

  let offset = 6 + count * 16;
  const dir = [];
  const blobs = [];
  for (const { size, buf } of entries) {
    const e = Buffer.alloc(16);
    e.writeUInt8(size >= 256 ? 0 : size, 0); // width (0 => 256)
    e.writeUInt8(size >= 256 ? 0 : size, 1); // height
    e.writeUInt8(0, 2); // palette
    e.writeUInt8(0, 3); // reserved
    e.writeUInt16LE(1, 4); // color planes
    e.writeUInt16LE(32, 6); // bits per pixel
    e.writeUInt32LE(buf.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += buf.length;
    dir.push(e);
    blobs.push(buf);
  }
  return Buffer.concat([header, ...dir, ...blobs]);
}

app.whenReady().then(async () => {
  try {
    fs.mkdirSync(OUT_DIR, { recursive: true });

    const base = await renderBase(PNG_SIZE); // one high-res capture
    console.log(`captured ${PNG_SIZE}x${PNG_SIZE}`);

    const icoEntries = ICO_SIZES.map((size) => ({
      size,
      buf: base.resize({ width: size, height: size, quality: 'best' }).toPNG()
    }));
    fs.writeFileSync(path.join(OUT_DIR, 'icon.ico'), buildIco(icoEntries));
    console.log(`wrote build/icon.ico (${ICO_SIZES.join(', ')})`);

    fs.writeFileSync(path.join(OUT_DIR, 'icon.png'), base.toPNG());
    console.log(`wrote build/icon.png (${PNG_SIZE}x${PNG_SIZE})`);

    app.exit(0);
  } catch (err) {
    console.error('icon generation failed:', err);
    app.exit(1);
  }
});
