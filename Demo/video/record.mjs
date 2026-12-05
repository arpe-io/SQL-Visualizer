// Records the desktop demo video: drives index.html in a headless browser with real mouse events and keeps the
// screencast frames in Demo/video/out/frames. Then: node Demo/video/encode.mjs  →  Demo/video/out/sql-visualizer-demo.mp4
// Run with: node Demo/video/record.mjs   (Node 22+, Microsoft Edge or another Chromium browser in BROWSER)
import { launch, sleep, OUT, PAGE } from './cdp.mjs';
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';

const W = 1920, H = 1080;
const FR = `${OUT}/frames`;
rmSync(FR, { recursive: true, force: true }); mkdirSync(FR, { recursive: true });
const b = await launch({ w: W + 26, h: H + 93, port: 9335 });
console.log('viewport', await b.js('innerWidth+"x"+innerHeight'));
await b.send('Page.navigate', { url: PAGE });
await sleep(2500);

/* overlay: a mouse pointer (headless draws none), a click ring, captions and title cards */
await b.js(`(()=>{const s=document.createElement('style');s.textContent=\`
#__cur{position:fixed;left:0;top:0;z-index:99999;pointer-events:none;width:26px;height:26px;transform:translate(960px,600px);filter:drop-shadow(0 2px 3px rgba(0,0,0,.45))}
#__ring{position:fixed;z-index:99998;pointer-events:none;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;border:3px solid #e4002b;opacity:0}
#__ring.go{animation:__r .5s ease-out}@keyframes __r{from{opacity:.95;transform:scale(.3)}to{opacity:0;transform:scale(1.25)}}
#__cap{position:fixed;left:50%;bottom:34px;transform:translateX(-50%) translateY(8px);z-index:99997;pointer-events:none;background:rgba(14,14,14,.9);color:#fff;
 font:600 27px/1.3 system-ui,'Segoe UI',sans-serif;padding:14px 26px;border-radius:12px;width:max-content;border-left:6px solid #e4002b;opacity:0;transition:opacity .35s,transform .35s;max-width:1500px;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,.35)}
#__cap.on{opacity:1;transform:translateX(-50%)}
#__card{position:fixed;inset:0;z-index:99996;display:grid;place-items:center;background:rgba(255,255,255,.94);opacity:0;transition:opacity .6s;pointer-events:none;text-align:center;font-family:system-ui,'Segoe UI',sans-serif}
#__card.on{opacity:1}#__card h1{font-size:76px;margin:0 0 10px;font-weight:800;letter-spacing:-.02em;color:#111}#__card p{font-size:34px;margin:6px 0;color:#444}
#__card .r{display:inline-block;width:90px;height:7px;background:#e4002b;margin-bottom:26px}#__card .u{font:600 30px ui-monospace,Consolas,monospace;color:#e4002b;margin-top:26px}
#__card .d{font-size:26px;color:#666;margin-top:14px}\`;document.head.appendChild(s);
const c=document.createElement('div');c.id='__cur';c.innerHTML='<svg viewBox="0 0 26 26" width="26" height="26"><path d="M3 2 L3 21 L8 16.5 L11.5 24 L15 22.5 L11.6 15.2 L18 15.2 Z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';document.body.appendChild(c);
const r=document.createElement('div');r.id='__ring';document.body.appendChild(r);
const cap=document.createElement('div');cap.id='__cap';document.body.appendChild(cap);
const card=document.createElement('div');card.id='__card';document.body.appendChild(card);
addEventListener('mousemove',e=>{c.style.transform='translate('+(e.clientX-3)+'px,'+(e.clientY-2)+'px)'},true);
addEventListener('mousedown',e=>{r.style.left=e.clientX+'px';r.style.top=e.clientY+'px';r.classList.remove('go');void r.offsetWidth;r.classList.add('go')},true);
window.__cap=t=>{if(!t){cap.classList.remove('on');return}cap.classList.remove('on');setTimeout(()=>{cap.innerHTML=t;cap.classList.add('on')},t&&cap.textContent?250:0)};
window.__card=h=>{if(!h){card.classList.remove('on');return}card.innerHTML=h;card.classList.add('on')};
return 1})()`);

/* where things are on screen */
await b.js(`(()=>{
const m=document.createElement('span');m.style.cssText='position:absolute;visibility:hidden;font:12.5px/20px '+getComputedStyle(document.documentElement).getPropertyValue('--mono');m.textContent='M'.repeat(40);document.body.appendChild(m);window.__CW=m.getBoundingClientRect().width/40;m.remove();
const ctr=r=>({x:r.left+r.width/2,y:r.top+r.height/2});
window.__node=l=>{const g=[...document.querySelectorAll('#vp .node')].find(g=>g.querySelector('.t1')?.textContent===l);if(!g)throw new Error('no node '+l);return ctr(g.querySelector('.box').getBoundingClientRect())};
window.__badge=(t,a,b)=>{const pa=__node(a),pb=__node(b),mx=(pa.x+pb.x)/2,my=(pa.y+pb.y)/2;let best=null,bd=1e9;
 for(const g of document.querySelectorAll('#vp .badge')){if(g.querySelector('text')?.textContent!==t)continue;const c=ctr(g.getBoundingClientRect()),d=Math.hypot(c.x-mx,c.y-my);if(d<bd){bd=d;best=c}}if(!best)throw new Error('no badge '+t);return best};
window.__glabel=t=>{const g=[...document.querySelectorAll('#vp .gl.click')].find(g=>g.textContent===t);if(!g)throw new Error('no label '+t);return ctr(g.getBoundingClientRect())};
/* a point on the k-th occurrence of text in the query, at character off inside it */
window.__codeIdx=(t,k=0)=>{const s=src.value;let i=-1;for(let j=0;j<=k;j++){i=s.indexOf(t,i+1);if(i<0)throw new Error('no text '+t)}return i};
window.__code=(t,k=0,off=1)=>{const s=src.value,i=__codeIdx(t,k)+off,ln=s.slice(0,i).split('\\n').length-1,col=i-(s.lastIndexOf('\\n',i-1)+1),r=src.getBoundingClientRect();
 return {x:r.left+14+col*__CW-src.scrollLeft+__CW/2,y:r.top+10+ln*20-src.scrollTop+10,line:ln,top:r.top,bottom:r.bottom}};
window.__el=sel=>ctr(document.querySelector(sel).getBoundingClientRect());
window.__tab=n=>ctr([...document.querySelectorAll('.tab')].find(t=>t.querySelector('.tn').textContent===n).getBoundingClientRect());
return 1})()`);

/* recording */
const frames = [];
let t0 = null;
b.on((m) => {
  if (m.method !== 'Page.screencastFrame') return;
  const { data, metadata, sessionId } = m.params;
  if (t0 === null) t0 = metadata.timestamp;
  const n = frames.length;
  writeFileSync(`${FR}/${String(n).padStart(5, '0')}.jpg`, Buffer.from(data, 'base64'));
  frames.push(+(metadata.timestamp - t0).toFixed(4));
  b.send('Page.screencastFrameAck', { sessionId });
});

/* the mouse: eased moves, clicks, drags, wheel */
let mx = 960, my = 600;
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const mouse = (type, x, y, extra = {}) => b.send('Input.dispatchMouseEvent', { type, x, y, ...extra });
async function move(p, ms = 650, buttons = 0) {
  const x0 = mx, y0 = my, steps = Math.max(8, Math.round(ms / 16));
  for (let i = 1; i <= steps; i++) {
    const k = ease(i / steps);
    mx = x0 + (p.x - x0) * k; my = y0 + (p.y - y0) * k;
    await mouse('mouseMoved', mx, my, buttons ? { buttons, button: 'left' } : {});
    await sleep(ms / steps);
  }
}
async function click(p, ms) {
  await move(p, ms); await sleep(120);
  await mouse('mousePressed', mx, my, { button: 'left', buttons: 1, clickCount: 1 }); await sleep(90);
  await mouse('mouseReleased', mx, my, { button: 'left', buttons: 0, clickCount: 1 });
}
async function drag(p, dx, dy, ms = 1100) {
  await move(p); await sleep(150);
  await mouse('mousePressed', mx, my, { button: 'left', buttons: 1, clickCount: 1 });
  await sleep(120);
  await move({ x: p.x + dx, y: p.y + dy }, ms, 1);
  await sleep(120);
  await mouse('mouseReleased', mx, my, { button: 'left', buttons: 0, clickCount: 1 });
}
async function wheelCodeTo(text, k = 0) {
  // scroll the editor smoothly so that the text sits at 40% of its height (the wheel of a headless page does not scroll it)
  const ed = await b.js(`__el('#src')`);
  if (Math.abs(mx - ed.x) > 200) await move({ x: ed.x + 150, y: ed.y }, 500);
  await b.js(`(()=>{const c=__code(${JSON.stringify(text)},${k});const want=c.top+(c.bottom-c.top)*0.4;src.scrollTo({top:src.scrollTop+(c.y-want),behavior:'smooth'});return 1})()`);
  await sleep(900);
}
const cap = (t) => b.js(`__cap(${JSON.stringify(t)});1`);
const at = (expr) => b.js(expr);

await b.send('Page.startScreencast', { format: 'jpeg', quality: 92, everyNthFrame: 1 });
await sleep(300);

/* ---- title ---- */
await at(`__card('<div><div class="r"></div><h1>Arpe SQL Visualizer</h1><p>See how a SQL query joins its tables.</p><p class="d">The graph and the query, linked both ways · runs only in your browser</p></div>');1`);
await sleep(3200);
await at(`__card(null);1`);
await sleep(900);

/* ---- CTE ---- */
await cap('A query with three chained CTEs, drawn as you type');
await move(await at(`__node('O (CTE)')`), 900);
await sleep(1600);
await cap('Click a table: its columns and joins light up in the query');
await click(await at(`__node('O (CTE)')`));
await sleep(2600);
await cap('Click a CTE: its definition and every use are highlighted');
await click(await at(`__glabel('CTE CustomerTotals')`));
await sleep(2800);
await cap('Click a join: its ON clause is highlighted');
await click(await at(`__badge('INNER','O (CTE)','C (CTE)')`));
await sleep(2600);
await cap('Click in the query: the graph finds it — an alias…');
await click(await at(`__code('G.grandtotalval',0,0)`), 900);
await sleep(2300);
await cap('…a join…');
await click(await at(`__code('CROSS JOIN',0,2)`), 700);
await sleep(2100);
await cap('…a column…');
await click(await at(`__code('C.custtotalval',0,3)`), 700);
await sleep(2100);
await cap('…or the name of a CTE');
await click(await at(`__code('GrandTotal',0,3)`), 700);
await sleep(2400);
await cap('Drag a table to arrange the view; the links follow');
await drag(await at(`__node('C (CTE)')`), 70, 36);
await sleep(1800);
await click(await at(`(()=>{const r=document.getElementById('gw').getBoundingClientRect();return{x:r.left+r.width-60,y:r.top+40}})()`), 600);
await sleep(600);

/* ---- DSS ---- */
await cap('A data-warehouse query: 22 tables around one fact table');
await click(await at(`__tab('DSS')`), 900);
await sleep(2600);
await cap('The fact table: every column it gives, every join it takes part in');
await click(await at(`__node('V33_AGR_CA_1050')`), 900);
await sleep(2200);
await cap('Step through the highlighted lines of the query');
await click(await at(`__el('#hnext')`), 800);
await sleep(900);
await click(await at(`__el('#hnext')`), 200);
await sleep(900);
await click(await at(`__el('#hnext')`), 200);
await sleep(1400);
await cap('The optional side of an outer join is drawn in orange');
await click(await at(`__node('EMPLOYEE')`), 900);
await sleep(2400);
await cap('Click RIGHT JOIN in the query: the join is selected in the graph');
await wheelCodeTo('RIGHT JOIN');
await click(await at(`__code('RIGHT JOIN',0,2)`), 900);
await sleep(2400);
await cap('Show the details: what the join does, and what is worth knowing');
await click(await at(`__el('#infotog')`), 900);
await sleep(3600);
await cap('Click a table alias in the query to find it in the graph');
await wheelCodeTo('admbowh.EMPLOYEE DIRECTION_REGION');
await sleep(400);
await click(await at(`__code('admbowh.EMPLOYEE DIRECTION_REGION',0,20)`), 800);
await sleep(2600);
await cap('…and a column of a dimension');
await wheelCodeTo('admbowh.VW_PAYS.LB_PAYS');
await click(await at(`__code('admbowh.VW_PAYS.LB_PAYS',0,17)`), 800);
await sleep(2400);
await cap('Move a table a little: the layout keeps it there');
await drag(await at(`__node('VW_PAYS')`), -60, -28);
await sleep(1800);
await click(await at(`__el('#infotog')`), 700);
await sleep(500);
await click(await at(`(()=>{const r=document.getElementById('gw').getBoundingClientRect();return{x:r.left+40,y:r.top+r.height-40}})()`), 600);
await sleep(500);

/* ---- dialects ---- */
await cap('T-SQL, PostgreSQL, Oracle, MySQL / MariaDB and DuckDB');
await click(await at(`__el('#smp')`), 900);
await sleep(900);
await click(await at(`__el('#smpm [data-sd=oracle]')`), 700);
await sleep(1500);
await click(await at(`[...document.querySelectorAll('#smpm [role=menuitem]')].map(x=>x).find(x=>x.textContent.startsWith('DSS')).getBoundingClientRect().toJSON()`).then((r) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 })), 700);
await sleep(1200);
await cap('The same query for Oracle: joins in WHERE, the outer one with (+)');
await sleep(1800);
await click(await at(`__node('EMPLOYEE')`), 900);
await sleep(3400);
await cap(null);

/* ---- end ---- */
await at(`__card('<div><div class="r"></div><h1>Arpe SQL Visualizer</h1><p>Free · nothing is sent anywhere</p><p class="u">arpe-io.github.io/SQL-Visualizer</p></div>');1`);
await sleep(3800);

await b.send('Page.stopScreencast');
await sleep(500);
writeFileSync(`${FR}/frames.json`, JSON.stringify({ w: W, h: H, frames }));
console.log(`${frames.length} frames, ${frames.at(-1)} s`, b.errors.length ? b.errors : 'no page errors');
await b.close();
process.exit(0);
