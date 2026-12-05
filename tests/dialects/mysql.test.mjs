// MySQL / MariaDB. Run with: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forDialect } from './helpers.mjs';
import { tpchTests } from './tpch.mjs';

const h = forDialect('mysql');
const { check, edges, names, node, insights, kinds, format } = h;

test('backticks, double-quoted strings, # and -- comments, backslash escapes', () => {
  const q = "SELECT `o`.`id`, \"it\\\"s\" AS s, 'it\\'s' AS t FROM `shop`.`orders` AS o # comment\n-- other\nWHERE o.x--1 > 0";
  const A = check(q);
  assert.equal(node(A, 'o').name, 'shop.orders');
  const k = kinds(q);
  assert.ok(k.includes('id:`o`') && k.includes('str:"it\\"s"') && k.includes("str:'it\\'s'"));
  assert.equal(k.filter((x) => x.startsWith('com:')).length, 2, '--1 is not a comment');
});

test('STRAIGHT_JOIN, index hints and LIMIT offset, count', () => {
  const A = check(`SELECT SQL_CALC_FOUND_ROWS o.id, c.name FROM orders o USE INDEX (idx_date)
    STRAIGHT_JOIN customers c ON c.id = o.customer_id
    LEFT JOIN items i FORCE INDEX FOR JOIN (pk) ON i.order_id = o.id
    WHERE o.total > 0 LIMIT 10, 20`);
  assert.deepEqual(edges(A), ['o-INNER-c', 'o-LEFT-i']);
});

test('a JOIN without ON is a cross join, and the next join belongs to the outer chain', () => {
  const A = check('SELECT a.x, b.y FROM a JOIN b JOIN c ON c.id = a.cid');
  assert.deepEqual(edges(A), ['a-CROSS-b', 'a-INNER-c']);
  assert.ok(!A.joins.some((J) => J.nested));
  const B = check('SELECT a.x FROM a INNER JOIN b CROSS JOIN c ON c.k = b.k');
  assert.deepEqual(edges(B), ['a-CROSS-b', 'b-INNER-c']);
  const C = check('SELECT a.x FROM a JOIN b JOIN c ON c.id = b.cid ON b.aid = a.id');
  assert.deepEqual(edges(C).sort(), ['a-INNER-b', 'b-INNER-c'], 'a nested join with its ON clauses is still nested');
});

test('LATERAL derived tables and JSON_TABLE', () => {
  const A = check(`SELECT t.id, j.v, dt.m FROM t PARTITION (p0, p1),
    JSON_TABLE(t.doc, '$[*]' COLUMNS (v INT PATH '$')) AS j,
    LATERAL (SELECT MAX(x.v) m FROM x WHERE x.t = t.id) AS dt`);
  assert.deepEqual(edges(A), ['t-LATERAL-j', 't-LATERAL-dt', 'dt-DERIVED-x']);
});

test('user variables are not columns', () => {
  const A = check('SELECT @rn := @rn + 1 AS rn, a.x FROM a, (SELECT @rn := 0) init');
  assert.deepEqual(names(A), ['a', 'init']);
  assert.equal(A.scopes[0].refs.filter((r) => r.col.startsWith('@')).length, 0);
});

test('locking clauses and WITH ROLLUP', () => {
  check('SELECT a.k, COUNT(*) FROM a JOIN b ON b.k = a.k GROUP BY a.k WITH ROLLUP');
  check('SELECT a.x FROM a WHERE a.id = 1 FOR UPDATE');
  check('SELECT a.x FROM a WHERE a.id = 1 LOCK IN SHARE MODE');
});

test('Format keeps backticks and puts LIMIT on its own line', () => {
  const f = format('select `a`.`x` from `a` join b on b.id=`a`.id limit 5');
  assert.match(f, /`a`\.`x`/);
  assert.match(f, /\nlimit 5\n$/);
  assert.doesNotMatch(insights(check('select `a`.`x` from `a` join b on b.id=`a`.id limit 5')), /Unknown alias/);
});

tpchTests(h, 'mysql');
