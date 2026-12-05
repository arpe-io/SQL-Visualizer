// A small driver for a headless Chromium browser (Edge by default) over the DevTools protocol. Node 22+ (built-in WebSocket).
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
const here = dirname(fileURLToPath(import.meta.url));
/** Frames and the video go here (ignored by git). */
export const OUT = join(here, 'out').split('\\').join('/');
export const PAGE = pathToFileURL(join(here, '..', '..', 'index.html')).href;
const BROWSER = process.env.BROWSER || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function launch({ port = 9334, w = 1500, h = 950, fresh = true, profile = join(tmpdir(), 'sqlviz-video-' + port), headless = true, args = [] } = {}) {
  if (fresh) { rmSync(profile, { recursive: true, force: true }); mkdirSync(profile, { recursive: true }); }
  const edge = spawn(BROWSER, [
    ...(headless ? ['--headless=new'] : []), `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', ...args,
    `--window-size=${w},${h}`, 'about:blank'], { stdio: 'ignore' });
  let ws;
  for (let i = 0; i < 60 && !ws; i++) {
    await sleep(200);
    try { const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); const p = list.find((x) => x.type === 'page'); if (p) ws = new WebSocket(p.webSocketDebuggerUrl); } catch {}
  }
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0; const pending = new Map(); const errors = []; const listeners = [];
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value).join(' '));
    for (const l of listeners) l(m);
  });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const js = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.result.exceptionDetails) throw new Error(expr.slice(0, 80) + ' → ' + JSON.stringify(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text));
    return r.result.result.value;
  };
  const shot = async (name, opts = {}) => { const r = await send('Page.captureScreenshot', { format: 'png', ...opts }); writeFileSync(`${OUT}/${name}.png`, Buffer.from(r.result.data, 'base64')); };
  await send('Runtime.enable'); await send('Page.enable');
  const close = async () => { await send('Browser.close').catch(() => {}); await sleep(1500); edge.kill(); };
  return { send, js, shot, errors, close, on: (f) => listeners.push(f) };
}
