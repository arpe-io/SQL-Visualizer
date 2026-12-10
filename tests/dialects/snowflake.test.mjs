// Snowflake. Run with: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forDialect } from './helpers.mjs';
import { tpchTests } from './tpch.mjs';

const h = forDialect('snowflake');
const { check, edges, names, node, insights, kinds, format } = h;

test('LATERAL FLATTEN, paths into VARIANT columns and QUALIFY', () => {
  const A = check(`SELECT o.id, f.value:sku::string AS sku, o.payload:customer.name AS cust
    FROM orders o, LATERAL FLATTEN(input => o.payload:items) f
    JOIN products p ON p.sku = f.value:sku::string
    QUALIFY row_number() OVER (PARTITION BY o.id ORDER BY o.ts DESC) = 1`);
  assert.deepEqual(edges(A), ['f-INNER-p', 'o-LATERAL-f']);
  assert.doesNotMatch(insights(A), /Cartesian|Unknown alias/);
  assert.ok(!A.nodes.some((n) => n.refs.some((r) => r.col === 'customer' || r.col === 'input')), 'neither a path nor an argument name is a column');
});

test('TABLE(FLATTEN(…)) is named after the function and LATERAL', () => {
  const A = check('SELECT c.id, t.value FROM customers c, TABLE(FLATTEN(input => c.tags)) t');
  assert.deepEqual(edges(A), ['c-LATERAL-t']);
  assert.equal(node(A, 't').name, 'FLATTEN');
});

test('ASOF JOIN … MATCH_CONDITION keeps every row on the left', () => {
  const A = check(`SELECT t.sym, t.ts, q.bid FROM trades t
    ASOF JOIN quotes q MATCH_CONDITION (t.ts >= q.ts) ON t.sym = q.sym
    JOIN symbols s ON s.sym = t.sym`);
  assert.deepEqual(edges(A), ['t-LEFT ASOF-q', 't-INNER-s']);
  assert.equal(node(A, 'q').nullable, true);
  const B = check('SELECT * FROM l ASOF JOIN r MATCH_CONDITION (l.ts >= r.ts)');
  assert.deepEqual(edges(B), ['l-LEFT ASOF-r']);
});

test('time travel, SAMPLE and stages', () => {
  const A = check(`SELECT a.id, b.id, s.$1 FROM orders AT(OFFSET => -3600) a
    JOIN orders BEFORE(STATEMENT => '01a2b3') AS b SAMPLE (10) ON a.id = b.id
    JOIN @raw.landing/2024/ (FILE_FORMAT => 'csv_fmt', PATTERN => '.*[.]csv') s ON s.$2 = a.id`);
  assert.deepEqual(edges(A), ['a-INNER-b', 'a-INNER-s']);
  assert.equal(node(A, 's').name, '@raw.landing/2024/');
  assert.ok(node(A, 's').file);
  assert.ok(node(A, 's').refs.some((r) => r.col === '$2'), 's.$2 is a column of the stage');
});

test('// comments, $$ strings, $variables, TOP, MINUS and CONNECT BY', () => {
  const q = `// managers first
SELECT TOP 5 e.id, $$it's$$ AS s FROM employees e WHERE e.region = $region
START WITH e.manager_id IS NULL CONNECT BY PRIOR e.id = e.manager_id
MINUS SELECT x.id, 'a' FROM excluded x`;
  const A = check(q);
  assert.deepEqual(names(A), ['e', 'x']);
  assert.deepEqual(edges(A), ['e-MINUS-x']);
  assert.ok(kinds(q).includes('com:// managers first'));
  assert.ok(kinds(q).includes("str:$$it's$$"));
  assert.ok(kinds(q).includes('par:$region'));
});

test('MATCH_RECOGNIZE and PIVOT keep the table, EXCLUDE is not a column', () => {
  const A = check(`SELECT * EXCLUDE (note) FROM stock_prices MATCH_RECOGNIZE (
      PARTITION BY company ORDER BY price_date
      MEASURES MATCH_NUMBER() AS m PATTERN (down+ up+) DEFINE down AS price < LAG(price)) AS mr`);
  assert.deepEqual(names(A), ['stock_prices']);
  const B = check("SELECT * FROM monthly_sales PIVOT (SUM(amount) FOR month IN ('JAN', 'FEB')) AS p ORDER BY empid");
  assert.deepEqual(names(B), ['monthly_sales']);
});

test('Format: MATCH_CONDITION closes the join, the ON after it lines up', () => {
  const f = format('select t.a from t asof join q match_condition (t.ts >= q.ts) on t.k = q.k join r on r.k = t.k qualify t.a = 1');
  assert.equal(f, 'select\n    t.a\nfrom t\nasof join q\n    match_condition (t.ts >= q.ts)\n    on t.k = q.k\njoin r\n    on r.k = t.k\nqualify t.a = 1\n');
});

tpchTests(h, 'snowflake');
