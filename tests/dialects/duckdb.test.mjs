// DuckDB (also MotherDuck). Run with: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forDialect } from './helpers.mjs';
import { tpchTests } from './tpch.mjs';

const h = forDialect('duckdb');
const { check, edges, names, node, format } = h;

test('FROM first, files read by name and QUALIFY', () => {
  const A = check(`FROM 'data/sales.parquet' s JOIN read_csv('stores.csv') st ON st.id = s.store_id
    SELECT s.amount, st.name WHERE s.amount > 10
    QUALIFY row_number() OVER (PARTITION BY st.id ORDER BY s.amount DESC) = 1`);
  assert.deepEqual(edges(A), ['s-INNER-st']);
  assert.equal(node(A, 's').name, 'data/sales.parquet');
  assert.ok(node(A, 's').file);
  const B = check("SELECT sales.amount FROM 'sales.parquet' WHERE sales.amount > 0");
  assert.doesNotMatch(B.ins.map((i) => i.text).join(), /Unknown alias/, 'an unaliased file is named after its stem');
  check('FROM orders');
});

test('ASOF, SEMI, ANTI and POSITIONAL joins', () => {
  const A = check(`SELECT t.ts, q.price FROM trades t
    ASOF LEFT JOIN quotes q ON t.sym = q.sym AND t.ts >= q.ts
    SEMI JOIN symbols s USING (sym)
    ANTI JOIN banned b ON b.sym = t.sym
    ASOF JOIN fx f ON f.ccy = t.ccy AND t.ts >= f.ts`);
  assert.deepEqual(edges(A), ['t-LEFT ASOF-q', 't-SEMI-s', 't-ANTI-b', 't-ASOF-f']);
  assert.equal(node(A, 'q').nullable, true);
  assert.equal(node(A, 's').nullable, false);
  const B = check('SELECT * FROM a POSITIONAL JOIN b');
  assert.deepEqual(edges(B), ['a-POSITIONAL-b']);
});

test('EXCLUDE, lists, structs, casts, USING SAMPLE and UNION BY NAME', () => {
  const A = check(`SELECT * EXCLUDE (x), list[1], {'a': 1} AS st, x::INT FROM tbl USING SAMPLE 10% (bernoulli)
    UNION ALL BY NAME FROM tbl2 LIMIT 5`);
  assert.deepEqual(names(A), ['tbl', 'tbl2']);
  assert.deepEqual(edges(A), ['tbl-UNION-tbl2']);
});

test('unnest is LATERAL, $ parameters, FROM-first subqueries', () => {
  const A = check('SELECT a.id, u.v FROM a, unnest(a.list) AS u(v) WHERE a.id = $1 AND a.k IN (FROM b SELECT b.k)');
  assert.deepEqual(edges(A), ['a-LATERAL-u', 'a-IN-b']);
});

test('Format: QUALIFY on its own line, ASOF joins like other joins', () => {
  const f = format('select t.a from t asof join q on q.k=t.k and t.ts>=q.ts qualify row_number() over (order by t.a)=1');
  assert.equal(f, 'SELECT\n    t.a\nFROM t\nASOF JOIN q\n    ON q.k = t.k\n    AND t.ts >= q.ts\nQUALIFY row_number() OVER (ORDER BY t.a) = 1\n'.replace(/SELECT|FROM|ASOF JOIN|ON|AND|QUALIFY|OVER|ORDER BY/g, (w) => w.toLowerCase()));
});

tpchTests(h, 'duckdb');
