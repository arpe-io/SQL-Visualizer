// Loads the parser block of index.html (as tests/parser.test.mjs does) and gives the dialect tests a few helpers.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, '..', '..', 'index.html'), 'utf8');
const m = html.match(/\/\*PARSER-START\*\/([\s\S]*?)\/\*PARSER-END\*\//);
if (!m) throw new Error('Parser markers not found in index.html');
export const { tokenize, analyse, formatSQL, DIALECTS, dialectOf } = new Function(
  `${m[1]}\nreturn { tokenize, analyse, formatSQL, DIALECTS, dialectOf };`
)();

/** Helpers bound to one dialect. */
export function forDialect(id) {
  const D = dialectOf(id);
  assert.equal(D.id, id, `dialect ${id} is not ready`);
  const read = (q) => analyse(q, D);
  const tokens = (q) => tokenize(q, D).map((t) => t.v).join(' ');
  return {
    D,
    read,
    tokens,
    kinds: (q) => tokenize(q, D).map((t) => `${t.t}:${t.v}`),
    format: (q) => formatSQL(q, D),
    names: (A) => A.nodes.map((n) => A.disp(n)),
    edges: (A) => A.edges.map((e) => `${A.disp(e.a)}-${e.J.type}-${A.disp(e.b)}`),
    node: (A, name) => A.nodes.find((n) => A.disp(n) === name),
    insights: (A) => A.ins.map((i) => i.text.replace(/<[^>]+>/g, '')).join('\n'),
    /** The whole text is read (no "only the first statement" note) and Format keeps every token, twice. */
    check(q, label = q.slice(0, 50)) {
      const A = read(q);
      assert.ok(!A.notes.length, `${label}: ${A.notes.join(' ')}`);
      const f = formatSQL(q, D);
      assert.equal(tokens(f), tokens(q), `${label}: Format changed a token`);
      assert.equal(formatSQL(f, D), f, `${label}: Format is not idempotent`);
      return A;
    },
  };
}
