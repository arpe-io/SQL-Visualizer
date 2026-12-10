// Google BigQuery (GoogleSQL). Run with: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forDialect } from './helpers.mjs';
import { tpchTests } from './tpch.mjs';

const h = forDialect('bigquery');
const { check, edges, names, node, insights, kinds, format } = h;

test('`project.dataset.table`, UNNEST and arrays read by their path are LATERAL', () => {
  const A = check(`SELECT o.id, item.sku, pos, p.name, tag
    FROM \`proj.shop.orders\` AS o
    JOIN \`proj.shop.products\` p ON p.id = o.product_id
    LEFT JOIN o.tags AS tag ON TRUE
    CROSS JOIN UNNEST(o.items) AS item WITH OFFSET AS pos
    WHERE o.day = @day`);
  assert.deepEqual(names(A), ['o', 'p', 'tag', 'item']);
  assert.deepEqual(edges(A), ['o-INNER-p', 'o-LEFT LATERAL-tag', 'o-LATERAL-item']);
  assert.equal(node(A, 'o').name, 'proj.shop.orders');
  assert.equal(node(A, 'o').short, 'orders');
  assert.equal(node(A, 'tag').nullable, true);
  const B = check('SELECT o.id, i.sku FROM shop.orders o, o.items i, UNNEST(o.tags) t');
  assert.deepEqual(edges(B), ['o-LATERAL-i', 'o-LATERAL-t']);
  assert.doesNotMatch(insights(B), /Cartesian/);
});

test('* EXCEPT / REPLACE, wildcard tables, FOR SYSTEM_TIME AS OF, SELECT AS STRUCT, QUALIFY', () => {
  const A = check(`SELECT * EXCEPT (secret) REPLACE (upper(e.name) AS name)
    FROM analytics.events_* FOR SYSTEM_TIME AS OF TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 1 HOUR) AS e
    WHERE _TABLE_SUFFIX BETWEEN '20240101' AND '20240131'
      AND EXISTS (SELECT AS STRUCT 1 AS one FROM analytics.users u WHERE u.id = e.user_id)
    QUALIFY ROW_NUMBER() OVER (PARTITION BY e.user_id ORDER BY e.ts DESC) = 1`);
  assert.deepEqual(names(A), ['e', 'u']);
  assert.deepEqual(edges(A), ['e-EXISTS-u']);
  assert.equal(node(A, 'e').name, 'analytics.events_*');
});

test('# comments, triple-quoted, raw and bytes strings, @params and struct fields', () => {
  const q = `# daily
SELECT o.customer.name, '''it's''' AS a, r'\\d' AS b, b'\\x00' AS c, """x""" AS d, @@dataset_id AS ds
FROM shop.orders o JOIN shop.customers c ON c.id = o.customer.id WHERE o.day = @day`;
  const A = check(q);
  assert.deepEqual(edges(A), ['o-INNER-c']);
  assert.doesNotMatch(insights(A), /Unknown alias/);
  const k = kinds(q);
  for (const s of ["str:'''it's'''", "str:r'\\d'", "str:b'\\x00'", 'str:"""x"""', 'com:# daily']) assert.ok(k.includes(s), s);
});

test('no NATURAL JOIN in BigQuery: the text stops being read there', () => {
  assert.equal(h.read('SELECT * FROM a NATURAL JOIN b').notes.length, 1);
});

test('Format keeps EXCEPT after * on the SELECT line', () => {
  const f = format('select * except (a) from t, unnest(t.x) as y with offset as p');
  assert.equal(f, 'select\n    * except (a)\nfrom t,\n    unnest(t.x) as y with offset as p\n');
});

tpchTests(h, 'bigquery');
