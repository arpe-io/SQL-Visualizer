// The built-in samples: one file per dialect in Demo/samples, embedded in index.html. Run with: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { forDialect, DIALECTS } from './dialects/helpers.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, '..', 'index.html'), 'utf8');
const dir = join(here, '..', 'Demo', 'samples');
const files = Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith('.json'))
  .map((f) => [f.replace(/\.json$/, ''), JSON.parse(readFileSync(join(dir, f), 'utf8'))]));
const SOURCES = ['CTE', 'TPC-H Q8', 'TPC-DS Q72', 'EF Core', 'DSS', 'INDUS'];

test('one sample file per ready dialect, each embedded in index.html as it is', () => {
  assert.deepEqual(Object.keys(files).sort(), DIALECTS.filter((d) => d.ready).map((d) => d.id).sort());
  const blocks = [...html.matchAll(/<script type="application\/json" id="demo-([\w]+)">([\s\S]*?)<\/script>/g)];
  assert.deepEqual(blocks.map((b) => b[1]).sort(), Object.keys(files).sort());
  for (const [, id, json] of blocks) assert.deepEqual(JSON.parse(json), files[id], `index.html holds another copy of Demo/samples/${id}.json: run node Demo/embed-samples.mjs`);
});

for (const [id, file] of Object.entries(files)) {
  test(`${id} samples: every source, read in full, drawn without a false alarm`, () => {
    const h = forDialect(id);
    assert.deepEqual(file.tabs.map((t) => t.name), SOURCES);
    for (const t of file.tabs) {
      assert.equal(t.dialect, id, `${t.name}: dialect`);
      const A = h.check(t.query, `${id} ${t.name}`);
      assert.ok(A.nodes.length > 1, `${t.name}: no join found`);
      assert.doesNotMatch(h.insights(A), /Unknown alias|Cartesian/, `${id} ${t.name}`);
      // a few tables: top to bottom; many: right to left
      assert.equal(t.mode, 'extended');
      assert.equal(t.orient, A.nodes.length <= 10 ? 'tb' : 'rl', `${id} ${t.name}: ${A.nodes.length} tables`);
    }
  });
}

test('the same source draws the same tables in every dialect', () => {
  for (const name of ['CTE', 'TPC-H Q8', 'TPC-DS Q72', 'DSS', 'INDUS']) {
    const counts = Object.entries(files).map(([id, f]) => forDialect(id).read(f.tabs.find((t) => t.name === name).query).nodes.length);
    assert.equal(new Set(counts).size, 1, `${name}: ${counts}`);
  }
});

test('Oracle DSS is written with (+) and drawn as an outer join', () => {
  const h = forDialect('oracle');
  const A = h.read(files.oracle.tabs.find((t) => t.name === 'DSS').query);
  assert.ok(h.edges(A).includes('EMPLOYEE-OUTER (+)-V33_AGR_CA_1050') || h.edges(A).includes('V33_AGR_CA_1050-OUTER (+)-EMPLOYEE'), h.edges(A).join(' '));
  assert.equal(h.node(A, 'EMPLOYEE').nullable, true);
});
