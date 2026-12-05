// Encodes the frames of record.mjs into an H.264 MP4 (WebCodecs in the headless browser; encode.html writes the MP4 boxes).
// Run with: node Demo/video/encode.mjs [name]
import { launch, sleep, OUT } from './cdp.mjs';
import { readFileSync, statSync, rmSync, existsSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const here = dirname(fileURLToPath(import.meta.url));
const { frames } = JSON.parse(readFileSync(`${OUT}/frames/frames.json`, 'utf8'));
const png = readFileSync(`${OUT}/frames/00000.png`), w = png.readUInt32BE(16), h = png.readUInt32BE(20); // PNG: the JPEG screencast of Chromium is narrower than the page
const name = process.argv[2] || 'sql-visualizer-demo';
const file = `${OUT}/${name}.mp4`;
rmSync(file, { force: true });
const b = await launch({ w: 900, h: 700, port: 9340, args: ['--allow-file-access-from-files'] });
await b.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: process.platform === 'win32' ? OUT.split('/').join('\\') : OUT });
await b.send('Page.navigate', { url: pathToFileURL(join(here, 'encode.html')).href }); await sleep(800);
console.log(`${frames.length} frames, ${w}x${h}`);
const base = pathToFileURL(join(OUT, 'frames')).href + '/';
b.send('Runtime.evaluate', { expression: `encode(${JSON.stringify(frames)}, ${w}, ${h}, 30, ${JSON.stringify(name)}, ${JSON.stringify(base)}).then(r=>window.__r=r,e=>window.__r='ERR '+e)` });
let res;
for (;;) { await sleep(5000); const [p, r] = JSON.parse(await b.js('JSON.stringify([window.__p,window.__r])')); console.log(p || ''); if (r) { res = r; console.log(r); break; } }
// the browser writes the download after the page hands it over: wait for the whole file before closing it
for (let k = 0; k < 120 && !(existsSync(file) && statSync(file).size === res.size); k++) await sleep(500);
console.log(existsSync(file) ? `${file} ${statSync(file).size} bytes` : `${file} was not written`);
if (b.errors.length) console.log(b.errors);
await b.close(); process.exit(0);
