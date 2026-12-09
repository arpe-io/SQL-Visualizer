// Records the desktop demo video: drives index.html in a headless browser with real mouse events and keeps the
// screencast frames in Demo/video/out/frames. Then: node Demo/video/encode.mjs  →  Demo/video/out/sql-visualizer-demo.mp4
// Run with: node Demo/video/record.mjs   (Node 22+, Microsoft Edge or another Chromium browser in BROWSER)
// The story: an empty query tab, the CTE sample pasted into it, then the DSS and INDUS samples (INDUS in the condensed view).
import { launch, sleep, OUT, PAGE } from './cdp.mjs';
import { writeFileSync, readFileSync, mkdirSync, rmSync } from 'node:fs';

const W = 1920, H = 1080;
/** The pace of the whole video: every wait and every mouse move is divided by it. */
const SPEED = 2;
/** The size of the query text (the Ctrl + wheel zoom of the editor). */
const ED_ZOOM = 1.5;
const wait = (ms) => sleep(ms / SPEED);
const FR = `${OUT}/frames`;
const SAMPLES = JSON.parse(readFileSync(new URL('../samples/tsql.json', import.meta.url), 'utf8'));
const CTE = SAMPLES.tabs.find((t) => t.name === 'CTE').query.replace(/^\n+/, '');

rmSync(FR, { recursive: true, force: true }); mkdirSync(FR, { recursive: true });
const b = await launch({ w: W + 26, h: H + 93, port: 9335 });
/* a first visit that starts on one empty query tab, the query text enlarged, the extended view flowing top to bottom.
   Set before the page runs: the page writes its tabs back when it is left, so a reload would undo it */
await b.send('Page.addScriptToEvaluateOnNewDocument', { source: `try{localStorage.setItem('tsql-viz-tabs',JSON.stringify({active:'q1',tabs:[{id:'q1',name:'Query 1',text:''}]}));
localStorage.setItem('tsql-viz-edzoom','${ED_ZOOM}');localStorage.setItem('tsql-viz-mode','extended');localStorage.setItem('tsql-viz-orient','tb')}catch(_){}` });
await b.send('Page.navigate', { url: PAGE });
await sleep(2500);
if (await b.js('innerWidth') !== W) await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
console.log('viewport', await b.js('innerWidth+"x"+innerHeight'));

/* overlay: a mouse pointer (headless draws none), a click ring, a key cap, captions and title cards */
await b.js(`(()=>{const s=document.createElement('style');s.textContent=\`
#__cur{position:fixed;left:0;top:0;z-index:99999;pointer-events:none;width:52px;height:52px;transform:translate(960px,600px);filter:drop-shadow(0 3px 5px rgba(0,0,0,.55))}
#__ring{position:fixed;z-index:99998;pointer-events:none;width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:50%;border:3px solid #e4002b;opacity:0}
#__ring.go{animation:__r .4s ease-out}@keyframes __r{from{opacity:.95;transform:scale(.3)}to{opacity:0;transform:scale(1.25)}}
#__key{position:fixed;z-index:99997;pointer-events:none;display:flex;gap:10px;align-items:center;font:700 34px system-ui,'Segoe UI',sans-serif;color:#fff;opacity:0;transition:opacity .2s}
#__key.on{opacity:1}#__key kbd{font:inherit;background:#1c2430;border:2px solid #e6edf3;border-bottom-width:5px;border-radius:10px;padding:6px 18px;box-shadow:0 8px 24px rgba(0,0,0,.5)}
#__cap{position:fixed;left:50%;bottom:34px;transform:translateX(-50%) translateY(8px);z-index:99997;pointer-events:none;background:rgba(14,14,14,.9);color:#fff;
 font:600 27px/1.3 system-ui,'Segoe UI',sans-serif;padding:14px 26px;border-radius:12px;width:max-content;border-left:6px solid #e4002b;opacity:0;transition:opacity .2s,transform .2s;max-width:1500px;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,.35)}
#__cap.on{opacity:1;transform:translateX(-50%)}
#__card{position:fixed;inset:0;z-index:99996;display:grid;place-items:center;background:rgba(255,255,255,.94);opacity:0;transition:opacity .4s;pointer-events:none;text-align:center;font-family:system-ui,'Segoe UI',sans-serif}
#__card.on{opacity:1}#__card h1{font-size:76px;margin:0 0 10px;font-weight:800;letter-spacing:-.02em;color:#111}#__card p{font-size:34px;margin:6px 0;color:#444}
#__card .r{display:inline-block;width:90px;height:7px;background:#e4002b;margin-bottom:26px}#__card .u{font:600 30px ui-monospace,Consolas,monospace;color:#e4002b;margin-top:26px}
#__card .d{font-size:26px;color:#666;margin-top:14px}\`;document.head.appendChild(s);
const c=document.createElement('div');c.id='__cur';c.innerHTML='<svg viewBox="0 0 26 26" width="52" height="52"><path d="M3 2 L3 21 L8 16.5 L11.5 24 L15 22.5 L11.6 15.2 L18 15.2 Z" fill="#fff" stroke="#111" stroke-width="1.5" stroke-linejoin="round"/></svg>';document.body.appendChild(c);
const r=document.createElement('div');r.id='__ring';document.body.appendChild(r);
const k=document.createElement('div');k.id='__key';document.body.appendChild(k);
const cap=document.createElement('div');cap.id='__cap';document.body.appendChild(cap);
const card=document.createElement('div');card.id='__card';document.body.appendChild(card);
addEventListener('mousemove',e=>{c.style.transform='translate('+(e.clientX-6)+'px,'+(e.clientY-4)+'px)'},true);
addEventListener('mousedown',e=>{r.style.left=e.clientX+'px';r.style.top=e.clientY+'px';r.classList.remove('go');void r.offsetWidth;r.classList.add('go')},true);
window.__key=(keys,x,y)=>{if(!keys){k.classList.remove('on');return}k.innerHTML=keys.map(t=>'<kbd>'+t+'</kbd>').join('+');k.style.left=x+'px';k.style.top=y+'px';k.classList.add('on')};
window.__cap=t=>{if(!t){cap.classList.remove('on');return}cap.classList.remove('on');setTimeout(()=>{cap.innerHTML=t;cap.classList.add('on')},t&&cap.textContent?150:0)};
window.__card=h=>{if(!h){card.classList.remove('on');return}card.innerHTML=h;card.classList.add('on')};
return 1})()`);

/* where things are on screen (the page keeps its state in a block: read sizes from the DOM) */
await b.js(`(()=>{
const ctr=r=>({x:r.left+r.width/2,y:r.top+r.height/2});
window.__node=l=>{const g=[...document.querySelectorAll('#vp .node')].find(g=>g.querySelector('.t1')?.textContent===l);if(!g)throw new Error('no node '+l);return ctr(g.querySelector('.box').getBoundingClientRect())};
window.__badge=(t,a,b)=>{const pa=__node(a),pb=__node(b),mx=(pa.x+pb.x)/2,my=(pa.y+pb.y)/2;let best=null,bd=1e9;
 for(const g of document.querySelectorAll('#vp .badge')){if(g.querySelector('text')?.textContent!==t)continue;const c=ctr(g.getBoundingClientRect()),d=Math.hypot(c.x-mx,c.y-my);if(d<bd){bd=d;best=c}}if(!best)throw new Error('no badge '+t);return best};
window.__glabel=t=>{const g=[...document.querySelectorAll('#vp .gl.click')].find(g=>g.textContent===t);if(!g)throw new Error('no label '+t);return ctr(g.getBoundingClientRect())};
window.__unfold=()=>{const t=[...document.querySelectorAll('#vp .tog')].find(t=>/\\+\\d/.test(t.textContent));if(!t)throw new Error('no folded branch');return ctr(t.querySelector('circle').getBoundingClientRect())};
/* the editor: line height and character width of its current zoom */
window.__ed=()=>{const cs=getComputedStyle(src),m=document.createElement('span');m.style.cssText='position:absolute;visibility:hidden;white-space:pre;font:'+cs.font;m.textContent='M'.repeat(40);document.body.appendChild(m);
 const cw=m.getBoundingClientRect().width/40;m.remove();return{lh:parseFloat(cs.lineHeight),cw,pl:parseFloat(cs.paddingLeft),pt:parseFloat(cs.paddingTop)}};
/* a point on the k-th occurrence of text in the query, at character off inside it */
window.__codeIdx=(t,k=0)=>{const s=src.value;let i=-1;for(let j=0;j<=k;j++){i=s.indexOf(t,i+1);if(i<0)throw new Error('no text '+t)}return i};
window.__code=(t,k=0,off=1)=>{const E=__ed(),s=src.value,i=__codeIdx(t,k)+off,ln=s.slice(0,i).split('\\n').length-1,col=i-(s.lastIndexOf('\\n',i-1)+1),r=src.getBoundingClientRect();
 return {x:r.left+E.pl+col*E.cw-src.scrollLeft+E.cw/2,y:r.top+E.pt+ln*E.lh-src.scrollTop+E.lh/2,line:ln,col,cw:E.cw,top:r.top,bottom:r.bottom,left:r.left,right:r.left+src.clientWidth}};
window.__el=sel=>ctr(document.querySelector(sel).getBoundingClientRect());
window.__menu=t=>{const m=[...document.querySelectorAll('#smpm [role=menuitem]')].find(x=>x.textContent.startsWith(t));if(!m)throw new Error('no sample '+t);return ctr(m.getBoundingClientRect())};
return 1})()`);

/* recording */
const frames = [];
let t0 = null;
b.on((m) => {
  if (m.method !== 'Page.screencastFrame') return;
  const { data, metadata, sessionId } = m.params;
  if (t0 === null) t0 = metadata.timestamp;
  const n = frames.length;
  writeFileSync(`${FR}/${String(n).padStart(5, '0')}.png`, Buffer.from(data, 'base64'));
  frames.push(+(metadata.timestamp - t0).toFixed(4));
  b.send('Page.screencastFrameAck', { sessionId });
});

/* the mouse: eased moves, clicks, drags */
let mx = 960, my = 600;
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const mouse = (type, x, y, extra = {}) => b.send('Input.dispatchMouseEvent', { type, x, y, ...extra });
async function move(p, ms = 650, buttons = 0) {
  ms /= SPEED;
  const x0 = mx, y0 = my, steps = Math.max(8, Math.round(ms / 16));
  for (let i = 1; i <= steps; i++) {
    const k = ease(i / steps);
    mx = x0 + (p.x - x0) * k; my = y0 + (p.y - y0) * k;
    await mouse('mouseMoved', mx, my, buttons ? { buttons, button: 'left' } : {});
    await sleep(ms / steps);
  }
}
async function click(p, ms) {
  await move(p, ms); await wait(120);
  await mouse('mousePressed', mx, my, { button: 'left', buttons: 1, clickCount: 1 }); await sleep(60);
  await mouse('mouseReleased', mx, my, { button: 'left', buttons: 0, clickCount: 1 });
}
async function drag(p, dx, dy, ms = 1100) {
  await move(p); await wait(150);
  await mouse('mousePressed', mx, my, { button: 'left', buttons: 1, clickCount: 1 });
  await wait(120);
  await move({ x: p.x + dx, y: p.y + dy }, ms, 1);
  await wait(120);
  await mouse('mouseReleased', mx, my, { button: 'left', buttons: 0, clickCount: 1 });
}
async function wheelCodeTo(text, k = 0) {
  // scroll the editor smoothly so that the text sits at 40% of its height and in view across (the wheel of a headless page does not scroll it)
  const ed = await b.js(`__el('#src')`);
  if (Math.abs(mx - ed.x) > 200) await move({ x: ed.x + 150, y: ed.y }, 500);
  await b.js(`(()=>{const c=__code(${JSON.stringify(text)},${k});const want=c.top+(c.bottom-c.top)*0.4;
   const dx=c.x>c.right-12*c.cw?c.x-(c.right-12*c.cw):c.x<c.left+4*c.cw?c.x-(c.left+4*c.cw):0;
   src.scrollTo({top:src.scrollTop+(c.y-want),left:Math.max(0,src.scrollLeft+dx),behavior:'smooth'});return 1})()`);
  await sleep(700);
}
async function samples(name) {
  await click(await at(`__el('#smp')`), 900);
  await wait(700);
  await click(await at(`__menu(${JSON.stringify(name)})`), 600);
}
const cap = (t) => b.js(`__cap(${JSON.stringify(t)});1`);
const at = (expr) => b.js(expr);
const blank = (corner) => at(`(()=>{const r=document.getElementById('gw').getBoundingClientRect();return ${corner}})()`);

await b.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 });
await sleep(300);

/* ---- title ---- */
await at(`__card('<div><div class="r"></div><h1>Arpe SQL Visualizer</h1><p>See how a SQL query joins its tables.</p><p class="d">The graph and the query, linked both ways · runs only in your browser</p></div>');1`);
await wait(3600);
await at(`__card(null);1`);
await wait(900);

/* ---- CTE: pasted into an empty tab ---- */
await cap('Start from an empty query tab');
await click(await at(`(()=>{const r=src.getBoundingClientRect();return{x:r.left+r.width*.45,y:r.top+r.height*.35}})()`), 1100);
await wait(1400);
await cap('Paste a query: the graph is drawn at once');
await at(`__key(['Ctrl','V'],${Math.round(mx + 40)},${Math.round(my + 30)});1`);
await wait(900);
await b.send('Input.insertText', { text: CTE });
await wait(500);
await at(`__key(null);1`);
await wait(2600);
await cap('Click a table: its columns and joins light up in the query');
await click(await at(`__node('O (CTE)')`), 1000);
await wait(2600);
await cap('Click a CTE: its definition and every use are highlighted');
await click(await at(`__glabel('CTE CustomerTotals')`));
await wait(2800);
await cap('Click a join: its ON clause is highlighted');
await click(await at(`__badge('INNER','O (CTE)','C (CTE)')`));
await wait(2600);
await cap('Click in the query: the graph finds it — an alias…');
await click(await at(`__code('G.grandtotalval',0,0)`), 900);
await wait(2300);
await cap('…a join…');
await click(await at(`__code('CROSS JOIN',0,2)`), 700);
await wait(2100);
await cap('…a column…');
await click(await at(`__code('C.custtotalval',0,3)`), 700);
await wait(2100);
await cap('…or the name of a CTE');
await click(await at(`__code('GrandTotal',0,3)`), 700);
await wait(2400);
await cap('Drag a table to arrange the view; the links follow');
await drag(await at(`__node('C (CTE)')`), 70, 36);
await wait(1800);
await click(await blank(`{x:r.left+r.width-60,y:r.top+40}`), 600);
await wait(600);

/* ---- DSS ---- */
await cap('Samples: a data-warehouse query, 22 tables around one fact table');
await samples('DSS');
await wait(2800);
await cap('Select a table: its columns and joins light up in the query');
await click(await at(`__node('V33_AGR_CA_1050')`), 900);
await wait(2400);
await cap('With a table selected, ↑ ↓ jump from one of its parts of the query to the next');
await click(await at(`__el('#hnext')`), 900);
await wait(1500);
for (let i = 0; i < 4; i++) {
  await click(await at(`__el('#hnext')`), 200);
  await wait(1500);
}
await click(await at(`__el('#hprev')`), 300);
await wait(1800);
await cap('The optional side of an outer join is drawn in orange');
await click(await at(`__node('EMPLOYEE')`), 900);
await wait(2400);
await cap('Click RIGHT JOIN in the query: the join is selected in the graph');
await wheelCodeTo('RIGHT JOIN');
await click(await at(`__code('RIGHT JOIN',0,2)`), 900);
await wait(2400);
await cap('Show the details: what the join does, and what is worth knowing');
await click(await at(`__el('#infotog')`), 900);
await wait(3600);
await cap('Click a table alias in the query to find it in the graph');
await wheelCodeTo('admbowh.EMPLOYEE DIRECTION_REGION');
await wait(400);
await click(await at(`__code('admbowh.EMPLOYEE DIRECTION_REGION',0,20)`), 800);
await wait(2600);
await cap('Move a table a little: the layout keeps it there');
await drag(await at(`__node('VW_PAYS')`), -60, -28);
await wait(1800);
await click(await at(`__el('#infotog')`), 700);
await wait(500);
await click(await blank(`{x:r.left+40,y:r.top+r.height-40}`), 600);
await wait(500);

/* ---- INDUS, condensed ---- */
await cap('A larger one: 41 tables, nested joins and a subquery');
await samples('INDUS');
await wait(2600);
await cap('The condensed view: one line per table, long branches folded');
await click(await at(`__el('[data-mode=condensed]')`), 900);
await wait(2800);
await cap('Unfold a branch: the joins that repeat are grouped');
await click(await at(`__unfold()`), 1000);
await wait(2800);
await cap('Click the group: its 14 table pairs light up in the query');
await click(await at(`__node('14 × MaterialRequirementProperty → Value')`), 900);
await wait(3200);
await cap('…or one table of the chain');
await click(await at(`__node('SegmentRequirement_1SegmentRequirement')`), 900);
await wait(2800);
await cap(null);

/* ---- end ---- */
await at(`__card('<div><div class="r"></div><h1>Arpe SQL Visualizer</h1><p>Free · nothing is sent anywhere</p><p class="u">arpe-io.github.io/SQL-Visualizer</p></div>');1`);
await wait(4400);

await b.send('Page.stopScreencast');
await sleep(500);
writeFileSync(`${FR}/frames.json`, JSON.stringify({ w: W, h: H, frames }));
console.log(`${frames.length} frames, ${frames.at(-1)} s`, b.errors.length ? b.errors : 'no page errors');
await b.close();
process.exit(0);
