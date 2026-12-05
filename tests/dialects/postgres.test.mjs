// PostgreSQL (also Redshift, Greenplum). Run with: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forDialect, analyse, dialectOf } from './helpers.mjs';
import { tpchTests } from './tpch.mjs';

const h = forDialect('postgres');
const { read, check, edges, names, node, insights, kinds, format } = h;

test('USING, LIMIT and OFFSET', () => {
  const A = check(`SELECT c.name, o.total FROM customers c JOIN orders o USING (customer_id)
    LEFT JOIN order_items oi ON oi.order_id = o.id ORDER BY o.total DESC LIMIT 10 OFFSET 5`);
  assert.deepEqual(edges(A), ['c-INNER-o', 'o-LEFT-oi']);
  assert.deepEqual(A.joins[0].on.using, ['customer_id']);
});

test('USING: the left table is guessed from the column name', () => {
  const A = check(`SELECT oi.qty, o.customer_id FROM order_items oi JOIN orders o USING (order_id)
    JOIN products p USING (product_id) JOIN customers c USING (customer_id) JOIN categories USING (category_id)`);
  // order_id and category_id: nothing says which table on the left holds them, so the first one;
  // customer_id: o.customer_id is written in the SELECT list
  assert.deepEqual(edges(A), ['oi-INNER-o', 'oi-INNER-p', 'o-INNER-c', 'oi-INNER-categories']);
  const B = check('SELECT * FROM customers JOIN orders USING (customer_id) JOIN order_lines USING (order_id)');
  assert.deepEqual(edges(B), ['customers-INNER-orders', 'orders-INNER-order_lines'], 'a left table named after the column');
});

test('the same text read as T-SQL stops at LIMIT', () => {
  const q = 'SELECT a.x FROM a LIMIT 10';
  assert.equal(read(q).notes.length, 0);
  assert.equal(analyse(q).notes.length, 1);
});

test('LEFT JOIN LATERAL … ON true, DISTINCT ON, JSON operators, casts and $n parameters', () => {
  const A = check(`SELECT DISTINCT ON (c.id) c.id, o.id, o.data->>'status' AS st, o.data #>> '{a,b}' AS ab
    FROM customers c
    LEFT JOIN LATERAL (SELECT x.* FROM orders x WHERE x.customer_id = c.id ORDER BY x.created_at DESC LIMIT 3) o ON true
    WHERE c.tags @> ARRAY['vip']::text[] AND c.id::text ILIKE $1`);
  assert.deepEqual(edges(A), ['c-LEFT LATERAL-o', 'o-DERIVED-x']);
  assert.equal(node(A, 'o').nullable, true);
  assert.ok(kinds('SELECT $1, a->>b, a #>> b').includes('par:$1'));
  assert.ok(kinds('SELECT a->>b').includes('op:->>'));
});

test('functions in FROM that read a table on their left are LATERAL', () => {
  const A = check(`SELECT p.id, t.tag, l.value FROM posts p CROSS JOIN LATERAL jsonb_array_elements(p.meta -> 'links') l,
    unnest(p.tags) WITH ORDINALITY AS t(tag, n)`);
  assert.deepEqual(edges(A), ['p-LATERAL-l', 'p-LATERAL-t']);
  assert.doesNotMatch(insights(A), /Cartesian/);
  const B = check('SELECT * FROM generate_series(1, 10) g, other o');
  assert.ok(B.joins[0].cartesian, 'a function that reads nothing on its left stays a comma join');
});

test('NATURAL JOIN gets a warning', () => {
  const A = check('SELECT * FROM employees e NATURAL LEFT JOIN departments d');
  assert.deepEqual(edges(A), ['e-LEFT-d']);
  assert.ok(A.joins[0].natural);
  assert.match(insights(A), /NATURAL JOIN of d: the keys are not written/);
});

test('dollar quoting and E strings are one token', () => {
  const q = "SELECT $body$ it's ; SELECT 1 FROM x $body$ AS s, $$a$$ AS t, E'it\\'s' AS e, a.x FROM a";
  const A = check(q);
  assert.deepEqual(names(A), ['a']);
  assert.deepEqual(kinds(q).filter((k) => k.startsWith('str:')), ["str:$body$ it's ; SELECT 1 FROM x $body$", 'str:$$a$$', "str:E'it\\'s'"]);
});

test('WITH RECURSIVE and MATERIALIZED', () => {
  const A = check(`WITH RECURSIVE tree AS MATERIALIZED (
      SELECT n.id, n.parent_id FROM nodes n WHERE n.parent_id IS NULL
      UNION ALL SELECT c.id, c.parent_id FROM nodes c JOIN tree t ON c.parent_id = t.id)
    SELECT * FROM tree`);
  assert.ok(edges(A).includes('c-INNER-t'));
  assert.ok(A.nodes.filter((n) => n.kind === 'cte').length === 2);
});

test('ONLY, TABLESAMPLE, column aliases, FETCH FIRST, WINDOW and FOR UPDATE', () => {
  const A = check(`SELECT a.x, sum(b.y) OVER w FROM ONLY public.a AS a(x, y) TABLESAMPLE BERNOULLI (10) REPEATABLE (42)
    JOIN b ON b.x = a.x WINDOW w AS (PARTITION BY a.x) ORDER BY a.x FETCH FIRST 5 ROWS ONLY FOR UPDATE OF a SKIP LOCKED`);
  assert.deepEqual(edges(A), ['a-INNER-b']);
  assert.equal(node(A, 'a').name, 'public.a');
});

test('Format glues casts and subscripts', () => {
  const f = format('select a.x::int, a.arr[1], ARRAY[1,2] from a');
  assert.match(f, /a\.x::int/);
  assert.match(f, /a\.arr\[1\]/);
  assert.match(f, /ARRAY\[1, 2\]/);
});

test('planned dialects fall back to T-SQL', () => {
  assert.equal(dialectOf('snowflake').id, 'tsql');
  assert.equal(dialectOf('nope').id, 'tsql');
});

tpchTests(h, 'postgres');
