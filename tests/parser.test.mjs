// Tests for the T-SQL parser, analyser and formatter embedded in index.html.
// Run with: node --test tests/parser.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, '..', 'index.html'), 'utf8');
const m = html.match(/\/\*PARSER-START\*\/([\s\S]*?)\/\*PARSER-END\*\//);
if (!m) throw new Error('Parser markers not found in index.html');
const { tokenize, analyse, formatSQL } = new Function(`${m[1]}\nreturn { tokenize, analyse, formatSQL };`)();

const names = (A) => A.nodes.map((n) => A.disp(n));
const edges = (A) => A.edges.map((e) => `${A.disp(e.a)}-${e.J.type}-${A.disp(e.b)}`);
const tokens = (s) => tokenize(s).map((t) => t.v).join(' ');

test('simple left-deep joins', () => {
  const A = analyse('SELECT a.x, b.y FROM dbo.A a INNER JOIN B b ON b.aid = a.id LEFT JOIN C c ON c.bid = b.id');
  assert.deepEqual(names(A), ['a', 'b', 'c']);
  assert.deepEqual(edges(A), ['a-INNER-b', 'b-LEFT-c']);
  assert.equal(A.nodes.find((n) => n.alias === 'c').nullable, true);
  assert.deepEqual(A.nodes.find((n) => n.alias === 'a').outs, ['x']);
});

test('nested join with deferred ON clause', () => {
  const A = analyse(
    'SELECT a.x FROM A a RIGHT OUTER JOIN B b INNER JOIN C c ON c.id = b.cid ON b.aid = a.id'
  );
  assert.deepEqual(edges(A).sort(), ['a-RIGHT-b', 'b-INNER-c']);
  assert.equal(A.nodes.find((n) => n.alias === 'a').nullable, true);
  assert.ok(A.joins.some((J) => J.nested));
});

test('unaliased schema-qualified table is resolved', () => {
  const A = analyse('SELECT dbo.T.Col FROM dbo.T INNER JOIN U u ON u.tid = dbo.T.id');
  assert.deepEqual(edges(A), ['T-INNER-u']);
  assert.deepEqual(A.nodes[0].outs, ['Col']);
});

test('CTE, derived table, IN and EXISTS subqueries', () => {
  const A = analyse(`WITH c AS (SELECT o.CustomerId, COUNT(*) n FROM dbo.Orders o GROUP BY o.CustomerId)
SELECT cu.Name, c.n, x.Total FROM dbo.Customers cu INNER JOIN c ON c.CustomerId = cu.Id
LEFT JOIN (SELECT ol.OrderId, SUM(ol.Amount) Total FROM OrderLines ol GROUP BY ol.OrderId) AS x ON x.OrderId = cu.LastOrderId
WHERE cu.Active = 1 AND EXISTS (SELECT 1 FROM dbo.Payments p WHERE p.CustomerId = cu.Id)
AND cu.Region IN (SELECT r.Id FROM Regions r WHERE r.Zone = 'EU')`);
  const e = edges(A);
  for (const x of ['cu-INNER-c', 'cu-LEFT-x', 'cu-EXISTS-p', 'cu-IN-r', 'c-CTE-o', 'x-DERIVED-ol']) {
    assert.ok(e.includes(x), `missing edge ${x} in ${e.join(', ')}`);
  }
});

test('old-style comma joins: linked in WHERE vs Cartesian', () => {
  const A = analyse('select a.x, b.y from TableA a, TableB b, TableC c where a.id = b.aid and c.k = 3');
  const e = edges(A);
  assert.ok(e.includes('a-WHERE-b'));
  assert.ok(A.joins.some((J) => J.cartesian));
});

test('UNION branches, CROSS APPLY, FULL JOIN and table hints', () => {
  const A = analyse(
    'SELECT t.a FROM T1 t WITH (NOLOCK) CROSS APPLY dbo.fn(t.id) f UNION ALL SELECT u.a FROM T2 u FULL OUTER JOIN T3 v ON v.id = u.id'
  );
  const e = edges(A);
  for (const x of ['t-CROSS APPLY-f', 't-UNION-u', 'u-FULL-v']) assert.ok(e.includes(x), x);
});

test('insights: filter-only join, key/value pattern, WHERE on optional table', () => {
  const props = [1, 2, 3]
    .map((i) => `LEFT JOIN Prop p${i} ON p${i}.oid = o.id AND p${i}.name = 'k${i}'`)
    .join(' ');
  const A = analyse(
    `SELECT o.id, p1.v, p2.v, p3.v FROM Orders o INNER JOIN Audit au ON au.oid = o.id ${props} WHERE p1.v = 'x'`
  );
  const text = A.ins.map((i) => i.text).join('\n');
  assert.match(text, /only filters/);
  assert.match(text, /joined 3 times/);
  assert.match(text, /behaves like an INNER JOIN/);
});

test('syntax errors are reported with a position', () => {
  assert.throws(() => analyse('SELECT a.x FROM A a LEFT JOIN B b'), (e) => /Expected ON/.test(e.msg) && e.s > 0);
});

test('formatter keeps every token and is idempotent', () => {
  const q = `select a.x,b.y from A a right join B b inner join C c on c.id=b.cid on b.aid=a.id
    where a.k between 1 and 2 and exists(select 1 from D d where d.id=a.id) -- trailing comment
    order by a.x`;
  const f = formatSQL(q);
  assert.equal(tokens(f), tokens(q));
  assert.equal(formatSQL(f), f);
});

// Built-in samples: index.html embeds a copy of Demo/SQLVizDemo.json.
const demoFile = JSON.parse(readFileSync(join(here, '..', 'Demo', 'SQLVizDemo.json'), 'utf8'));

test('embedded samples match Demo/SQLVizDemo.json', () => {
  const e = html.match(/<script type="application\/json" id="demo">([\s\S]*?)<\/script>/);
  assert.ok(e, 'demo block not found in index.html');
  assert.deepEqual(JSON.parse(e[1]), demoFile);
});

test('every sample query is read without error', () => {
  assert.ok(demoFile.tabs.length > 0);
  for (const t of demoFile.tabs) {
    const A = analyse(t.query);
    assert.ok(A.nodes.length > 1, `${t.name}: no join found`);
    assert.equal(tokens(formatSQL(t.query)), tokens(t.query), `${t.name}: Format changed a token`);
  }
});

test('a CTE records where its name is written', () => {
  const q = 'WITH OrderTotals AS (SELECT o.id FROM Orders o) SELECT t.id FROM OrderTotals AS t';
  const sc = analyse(q).scopes.find((s) => s.kind === 'cte');
  assert.equal(q.slice(sc.nameAt.s, sc.nameAt.e), 'OrderTotals');
  assert.equal(q.slice(sc.def.s, sc.def.e), 'OrderTotals AS (SELECT o.id FROM Orders o)');
});

test('every reference to a CTE is linked to it', () => {
  const q = `WITH T AS (SELECT o.id, o.cust FROM Orders o),
    G AS (SELECT COUNT(*) AS n FROM T),
    C AS (SELECT cust, COUNT(*) AS n FROM T GROUP BY cust)
    SELECT t.id FROM T AS t CROSS JOIN G AS g INNER JOIN C AS c ON c.cust = t.cust`;
  const A = analyse(q);
  const refs = A.nodes.filter((n) => n.kind === 'cte' && n.cte && n.cte.name === 'T');
  assert.equal(refs.length, 3);
  for (const n of refs) assert.ok(A.edges.some((e) => e.J.type === 'CTE' && e.a === n), `no CTE link from ${A.disp(n)}`);
});

test('PIVOT after a derived table', () => {
  const A = analyse(`SELECT p.* FROM (SELECT o.year, o.region, o.amount FROM Orders o) AS src
    PIVOT (SUM(amount) FOR region IN ([North], [South])) AS p`);
  assert.equal(A.notes.length, 0);
  assert.deepEqual(edges(A), ['src-DERIVED-o']);
  assert.equal(A.ins.length, 0, 'p, the alias after PIVOT, names the derived table');
});

test('joins without a condition do not indent the joins after them', () => {
  const f = formatSQL('SELECT a.x FROM A a CROSS JOIN B b CROSS APPLY dbo.f(b.id) f INNER JOIN C c ON c.id = b.id');
  assert.match(f, /\nCROSS APPLY dbo\.f\(b\.id\) f\nINNER JOIN C c\n    ON c\.id = b\.id\n/);
  assert.match(formatSQL('SELECT TOP 5 WITH TIES a.x FROM A a ORDER BY a.x'), /TOP 5 WITH TIES a\.x\nFROM/);
});
