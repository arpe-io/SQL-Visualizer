// Encodes the frames of record.mjs into an H.264 MP4 (WebCodecs in the headless browser; encode.html writes the MP4 boxes).
// Run with: node Demo/video/encode.mjs [name]
import { launch, sleep, OUT } from './cdp.mjs';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const here = dirname(fileURLToPath(import.meta.url));
const { frames } = JSON.parse(readFileSync(`${OUT}/frames/frames.json`, 'utf8'));
const jpg = readFileSync(`${OUT}/frames/00000.jpg`); let i = 2, w = 0, h = 0;
while (i < jpg.length) { if (jpg[i] !== 0xff) { i++; continue; } const m = jpg[i + 1]; if (m >= 0xc0 && m <= 0xc2) { h = jpg.readUInt16BE(i + 5); w = jpg.readUInt16BE(i + 7); break; } i += 2 + jpg.readUInt16BE(i + 2); }
const name = process.argv[2] || 'sql-visualizer-demo';
const b = await launch({ w: 900, h: 700, port: 9340, args: ['--allow-file-access-from-files'] });
await b.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: process.platform === 'win32' ? OUT.split('/').join('\\') : OUT });
await b.send('Page.navigate', { url: pathToFileURL(join(here, 'encode.html')).href }); await sleep(800);
console.log(`${frames.length} frames, ${w}x${h}`);
const base = pathToFileURL(join(OUT, 'frames')).href + '/';
b.send('Runtime.evaluate', { expression: `encode(${JSON.stringify(frames)}, ${w}, ${h}, 30, ${JSON.stringify(name)}, ${JSON.stringify(base)}).then(r=>window.__r=r,e=>window.__r='ERR '+e)` });
for (;;) { await sleep(5000); const [p, r] = JSON.parse(await b.js('JSON.stringify([window.__p,window.__r])')); console.log(p || ''); if (r) { console.log(r); break; } }
await sleep(3000);
for (const f of readdirSync(OUT).filter((x) => x.endsWith('.mp4'))) console.log(`${OUT}/${f}`, statSync(`${OUT}/${f}`).size, 'bytes');
if (b.errors.length) console.log(b.errors);
await b.close(); process.exit(0);
