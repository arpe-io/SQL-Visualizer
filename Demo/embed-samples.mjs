// Copies the sample files (Demo/samples/<dialect>.json, saved with Save…) into index.html.
// Run with: node Demo/embed-samples.mjs   (tests/parser.test.mjs fails while index.html holds other copies)
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const page = join(here, '..', 'index.html');
let html = readFileSync(page, 'utf8');
for (const f of readdirSync(join(here, 'samples')).filter((x) => x.endsWith('.json'))) {
  const id = f.replace(/\.json$/, '');
  const json = JSON.stringify(JSON.parse(readFileSync(join(here, 'samples', f), 'utf8')), null, 2);
  const re = new RegExp(`(<script type="application/json" id="demo-${id}">)[\\s\\S]*?(</script>)`);
  if (!re.test(html)) throw new Error(`index.html has no <script id="demo-${id}"> block`);
  html = html.replace(re, (m, a, b) => `${a}\n${json}\n${b}`);
  console.log(`embedded ${f}`);
}
writeFileSync(page, html);
