// Databricks SQL (also Spark SQL). Run with: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forDialect } from './helpers.mjs';
import { tpchTests } from './tpch.mjs';

const h = forDialect('databricks');
const { check, edges, names, node, insights, kinds, format } = h;

test('LATERAL VIEW [OUTER] explode, LEFT SEMI and LEFT ANTI joins', () => {
  const A = check(`SELECT o.\`id\`, item.sku, tag FROM sales.orders o
    LEFT SEMI JOIN vip v ON v.cust = o.cust
    LEFT ANTI JOIN banned b ON b.cust = o.cust
    LATERAL VIEW explode(o.items) it AS item
    LATERAL VIEW OUTER posexplode(o.tags) tg AS pos, tag
    WHERE o.amount > 10`);
  assert.deepEqual(edges(A), ['o-SEMI-v', 'o-ANTI-b', 'o-LATERAL-it', 'o-LEFT LATERAL-tg']);
  assert.equal(node(A, 'tg').nullable, true);
  assert.doesNotMatch(insights(A), /Unknown alias/, 'item is a column made by the LATERAL VIEW');
  assert.deepEqual(node(A, 'tg').outs, ['tag'], 'tag, written alone, is a column of tg');
});

test('Delta time travel, :name and ${var} parameters, paths into JSON strings', () => {
  const q = `SELECT e.raw:owner.name AS owner, u.name FROM events VERSION AS OF 12 e
    JOIN users TIMESTAMP AS OF current_timestamp() - INTERVAL 1 DAY AS u ON u.id = e.user_id
    JOIN dims@v3 d ON d.k = e.k
    WHERE e.day = :day AND e.src = \${source} AND e.note RLIKE r'\\d+'`;
  const A = check(q);
  assert.deepEqual(names(A), ['e', 'u', 'd']);
  assert.deepEqual(edges(A), ['e-INNER-u', 'e-INNER-d']);
  assert.ok(kinds(q).includes('par:${source}'));
  assert.ok(kinds(q).includes("str:r'\\d+'"));
});

test('struct fields, "…" strings and backticks', () => {
  const A = check('SELECT o.customer.name, "it\'s" AS s FROM `cat`.`sch`.`orders` o JOIN c ON c.id = o.customer.id');
  assert.deepEqual(edges(A), ['o-INNER-c']);
  assert.equal(node(A, 'o').name, 'cat.sch.orders');
  assert.doesNotMatch(insights(A), /Unknown alias/);
});

test('SELECT * EXCEPT (…) is not a set operation; DISTRIBUTE / SORT / CLUSTER BY', () => {
  const A = check('SELECT * EXCEPT (secret) FROM t JOIN u ON u.id = t.id DISTRIBUTE BY t.k SORT BY t.ts');
  assert.deepEqual(edges(A), ['t-INNER-u']);
  check('SELECT t.a FROM t CLUSTER BY t.a');
  const B = check('SELECT a.x FROM a EXCEPT SELECT b.x FROM b');
  assert.deepEqual(edges(B), ['a-EXCEPT-b']);
});

test('Format: LATERAL VIEW and SORT BY start a line, EXCEPT after * does not', () => {
  const f = format('select * except (a) from t lateral view explode(t.xs) x as v sort by t.a');
  assert.equal(f, 'select\n    * except (a)\nfrom t\nlateral view explode(t.xs) x as v\nsort by t.a\n');
});

tpchTests(h, 'databricks');
