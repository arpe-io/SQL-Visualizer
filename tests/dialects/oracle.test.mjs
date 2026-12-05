// Oracle Database. Run with: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forDialect } from './helpers.mjs';
import { tpchTests } from './tpch.mjs';

const h = forDialect('oracle');
const { check, edges, node, insights, kinds } = h;

test('(+) outer joins in WHERE are drawn as outer joins', () => {
  const A = check(`SELECT e.ename, d.dname, l.city FROM emp e, dept d, locations l
    WHERE e.deptno = d.deptno(+) AND e.site = d.site (+) AND d.loc_id = l.id(+) AND d.status(+) = 'A' AND e.sal > :min_sal`);
  assert.deepEqual(edges(A), ['e-OUTER (+)-d', 'd-OUTER (+)-l']);
  const J = A.edges[0].J;
  assert.equal(J.ranges.length, 2, 'two (+) conditions between the same tables make one link');
  assert.equal(node(A, 'd').nullable, true);
  assert.equal(node(A, 'l').nullable, true);
  assert.equal(node(A, 'e').nullable, false);
  assert.equal(A.edges[0].optB, true);
  assert.match(insights(A), /written with \(\+\): d is optional/);
  assert.doesNotMatch(insights(A), /Cartesian|behaves like an INNER JOIN/);
});

test('a filter without (+) on the optional table turns it back into an inner join', () => {
  const A = check("SELECT e.ename FROM emp e, dept d WHERE e.deptno = d.deptno(+) AND d.dname = 'SALES'");
  assert.match(insights(A), /filters on optional table d/);
});

test('hierarchical queries: START WITH, CONNECT BY, ORDER SIBLINGS BY', () => {
  const A = check(`SELECT LPAD(' ', 2 * LEVEL) || e.ename AS tree, m.ename AS boss FROM emp e LEFT JOIN emp m ON m.empno = e.mgr
    START WITH e.mgr IS NULL CONNECT BY NOCYCLE PRIOR e.empno = e.mgr ORDER SIBLINGS BY e.ename`);
  assert.deepEqual(edges(A), ['e-LEFT-m']);
  check('SELECT empno FROM emp CONNECT BY PRIOR empno = mgr START WITH mgr IS NULL');
});

test('q-quotes, database links, SAMPLE, PARTITION, AS OF, ROWNUM and MINUS', () => {
  const q = `SELECT q'[It's]' AS s, x.a FROM sales@remote_db x SAMPLE (10) PARTITION (p2024)
    JOIN products AS OF TIMESTAMP (SYSTIMESTAMP - INTERVAL '1' HOUR) p ON p.id = x.pid
    WHERE ROWNUM <= 10 MINUS SELECT 'x', y.a FROM archive y`;
  const A = check(q);
  assert.deepEqual(edges(A), ['x-INNER-p', 'x-MINUS-y']);
  assert.equal(node(A, 'x').name, 'sales');
  assert.ok(kinds(q).includes("str:q'[It's]'"));
  assert.ok(kinds('SELECT 1 FROM t WHERE a = :p1').includes('par::p1'));
});

test('CROSS APPLY, OUTER APPLY and LATERAL (12c)', () => {
  const A = check(`SELECT d.dname, v.cnt, t.x, w.n FROM dept d
    CROSS APPLY (SELECT COUNT(*) cnt FROM emp e WHERE e.deptno = d.deptno) v
    OUTER APPLY TABLE(get_rows(d.deptno)) t
    CROSS JOIN LATERAL (SELECT COUNT(*) n FROM bonus b WHERE b.deptno = d.deptno) w
    ORDER BY 1 OFFSET 5 ROWS FETCH NEXT 10 ROWS ONLY`);
  assert.deepEqual(edges(A), ['d-CROSS APPLY-v', 'd-OUTER APPLY-t', 'd-LATERAL-w', 'v-DERIVED-e', 'w-DERIVED-b']);
});

test('NATURAL JOIN, USING and quoted names', () => {
  const A = check('SELECT * FROM "Emp" NATURAL JOIN dept JOIN salgrade s USING (grade)');
  assert.deepEqual(edges(A), ['Emp-INNER-dept', 'Emp-INNER-s']);
});

test('PIVOT after a table', () => {
  const A = check("SELECT * FROM (SELECT e.job, e.sal FROM emp e) PIVOT (SUM(sal) FOR job IN ('CLERK' AS c, 'MANAGER' AS m))");
  assert.equal(A.nodes.length, 2);
});

tpchTests(h, 'oracle');
