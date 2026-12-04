# Plan: several SQL dialects (T-SQL by default)

Status on 2026-12-04: the **switch is in place, but only T-SQL is read**. The page shows a *Dialect* chip in the header. It opens a dialect panel that can be hidden again, with a card per dialect. T-SQL is selected by default. The other cards are marked *Planned* and can't be selected yet. The choice is saved in local storage (`tsql-viz-dialect`), and so is whether the panel is open (`tsql-viz-dialectbar`). Saved `.json` files carry a `dialect` field.

This document is the plan for making the other cards work.

## 1. What changes from one dialect to another

Only the parts that affect the **join graph** matter here. A query that runs but draws the same graph needs nothing more than tokenizing correctly.

| Area | T-SQL (today) | Differences to support |
| --- | --- | --- |
| Quoted identifiers | `[x]`, `"x"` | `` `x` `` (MySQL, BigQuery, Databricks, ClickHouse); `[` is an operator outside T-SQL |
| Strings | `'x'`, `N'x'` | `E'x'`, `$$x$$` / `$tag$x$tag$` (PostgreSQL, Snowflake, DuckDB), `q'[x]'` (Oracle), `"x"` strings (MySQL by default), `r'x'` and `'''x'''` (BigQuery) |
| Comments | `--`, `/* */` | `#` (MySQL, BigQuery, ClickHouse); Oracle hints `/*+ … */` to show rather than drop |
| Operators | `::` already tokenized | casts `::`, JSON `->`, `->>`, `#>`, `@>`, `<@`, `?|` (PostgreSQL); `:=` (MySQL) |
| Parameters | `@p` | `:p` (Oracle), `$1` (PostgreSQL), `?`, `${p}` (Databricks), `@@` system variables |
| Join keys | `ON` | `USING (a, b)` (all except T-SQL), `NATURAL JOIN` (no keys written at all) |
| Join kinds | `CROSS` / `OUTER APPLY`, hints `LOOP` / `HASH` / `MERGE` / `REMOTE` | `LATERAL` (PostgreSQL, MySQL 8, Oracle 12c+, Snowflake, DuckDB, Db2); `LEFT SEMI` / `LEFT ANTI JOIN` (Databricks, DuckDB, ClickHouse); `ASOF`, `POSITIONAL` (DuckDB); `STRAIGHT_JOIN` (MySQL); `ANY` / `ALL` / `GLOBAL` / `ARRAY JOIN` (ClickHouse) |
| Old-style outer joins | — | Oracle `(+)` in `WHERE`: it turns a comma join into a LEFT / RIGHT join and must be drawn as one |
| Arrays and semi-structured data | — | `UNNEST` (PostgreSQL, BigQuery, DuckDB), `LATERAL FLATTEN` (Snowflake), `LATERAL VIEW explode` (Databricks), `ARRAY JOIN` (ClickHouse), `TABLE(...)` (Oracle, Db2) |
| Row limits and filters | `TOP`, `OFFSET … FETCH` | `LIMIT` / `LIMIT a, b`, `FETCH FIRST`, `QUALIFY` (Snowflake, Teradata, Databricks, DuckDB, BigQuery), `ROWNUM` (Oracle), `SAMPLE` (Teradata), `DISTINCT ON` (PostgreSQL) |
| Table references | `WITH (NOLOCK)`, `FOR SYSTEM_TIME`, `TABLESAMPLE` | `AS OF` (Oracle, BigQuery, Databricks), `AT` / `BEFORE` (Snowflake), `@dblink` (Oracle), `FINAL` (ClickHouse), `USE` / `FORCE INDEX` (MySQL), `PARTITION (p)`, file reads `'x.parquet'` / `read_parquet(...)` (DuckDB), `project.dataset.table` (BigQuery) |
| Hierarchies | — | `CONNECT BY` / `START WITH` (Oracle, Snowflake) |
| Reserved words | `RES` set | each dialect has its own: in T-SQL mode `FROM t LIMIT 10` takes `LIMIT` as an alias, which is right for T-SQL and wrong everywhere else |

## 2. Code changes

### 2.1 A dialect profile, inside the pure parser block

Move the `DIALECTS` list from the UI part of `index.html` into the `/*PARSER-START*/ … /*PARSER-END*/` block, so the tests can load it. Give each entry a profile:

```js
{
  id: 'postgres', name: 'PostgreSQL', ready: true,
  quotes: { '"': '"' },                       // identifier delimiters
  strings: { prefixes: ['E', 'U&'], dollar: true },
  lineComments: ['--'],
  params: ['$n', '?'],
  reserved: [...COMMON_RES, 'LIMIT', 'LATERAL', 'NATURAL', 'USING', 'RETURNING'],
  keywords: [...],                            // colouring and the formatter
  joins: { apply: false, lateral: true, natural: true, using: true, semiAnti: false, asof: false, hints: [] },
  limit: { top: false, limit: true, fetch: true, qualify: false },
  tableSuffixes: ['TABLESAMPLE', 'ONLY'],
}
```

Then thread it through the pure functions, with T-SQL as the default so nothing that calls them today changes:

- `tokenize(src, D = DIALECTS.tsql)`
- `parseSQL(src, D)`, `analyse(src, D)`, `formatSQL(src, D)`
- `KW`, `RES`, `EXPRKW`, `HINTS` become lookups on `D` rather than globals.

The UI passes the current dialect. `setDialect()` already re-runs the parse and redraws.

### 2.2 New things to draw

| Construct | Drawn as |
| --- | --- |
| `USING (a, b)` | a normal join; the `USING` list is the code highlighted for the join |
| `NATURAL JOIN` | a join with an `N` badge, plus an insight: keys are implicit and change when a column is added |
| `LATERAL`, `CROSS JOIN LATERAL` | same style as `CROSS APPLY` / `OUTER APPLY` (red / blue), badge `LATERAL` |
| `SEMI` / `ANTI JOIN` | the `EXISTS` / `NOT EXISTS` style (subquery colour), since the table only filters |
| `ASOF JOIN` | an `ASOF` badge, with the inequality highlighted |
| Oracle `(+)` | rewritten as a LEFT / RIGHT join on the comma edge; insight suggesting the ANSI form |
| `UNNEST`, `FLATTEN`, `ARRAY JOIN`, `LATERAL VIEW` | a derived node (CTE / derived colour) named after the column it expands |
| `QUALIFY`, `ROWNUM` | no edge; counted with `WHERE` when looking for outer joins that turn into inner joins |

### 2.3 Tabs and files

- Dialect **per tab**, with the global choice as the default for new tabs: a script file is usually written for one engine, and two tabs can hold queries for two engines. Saved files get `tabs[i].dialect`, and the top-level `dialect` stays as the default for files with no per-tab value.
- A file saved for a dialect that isn't ready yet opens as T-SQL, with a toast (already done).
- `Sample` loads a sample written for the selected dialect.

### 2.4 Help when the dialect is wrong

When the parse fails, look for clear signs of another dialect (backticks, `LIMIT`, `::`, `$$`, `(+)`, `QUALIFY`) and say so in the error box, with a button that switches: "This looks like PostgreSQL. Read it as PostgreSQL?". No silent auto-detection: the same text can be valid in two dialects and draw differently.

## 3. Order of work

| Step | Content | Size | Why this order |
| --- | --- | --- | --- |
| 0 | Refactor: profiles, `D` passed through, T-SQL profile. No change in behaviour; the current tests must still pass unchanged | M | Everything else relies on it |
| 1 | **PostgreSQL** (and Redshift / Greenplum, which share its syntax) | M | `USING`, `LATERAL`, `LIMIT`, `::` and dollar quoting cover most of the other dialects too |
| 2 | **Oracle** | M | `(+)` joins and old Oracle code are where a join graph helps most; a common migration source |
| 3 | **MySQL / MariaDB** | S | Mostly tokenizer: backticks, `#`, `"` strings, `LIMIT a, b`, index hints |
| 4 | **DuckDB**, **Snowflake**, **Databricks SQL**, **BigQuery** | M | Mostly PostgreSQL rules plus `QUALIFY`, `SEMI` / `ANTI` / `ASOF`, arrays, time travel |
| 5 | **IBM Db2**, **SAP HANA**, **Teradata**, **ClickHouse** | M | Fewer users; Teradata (`SEL`, `SAMPLE`, `QUALIFY`) and ClickHouse (`ARRAY JOIN`, `ANY` / `GLOBAL`) need their own rules |
| 6 | Per-tab dialect, dialect samples, the "looks like …" hint | S | Worth it once at least two dialects work |

A card switches from *Planned* to *Available* (`ready: true`) only when its step is done.

## 4. Tests and the bar for "done"

- One test file per dialect: `tests/dialects/<id>.test.mjs`, loading the parser block the way `tests/parser.test.mjs` does and passing the profile.
- Corpus: the 22 TPC-H queries and a selection of TPC-DS queries in the dialect's own syntax (both benchmarks publish per-engine versions), plus one hand-written query per construct listed in section 2.2.
- For each query:
  - it parses;
  - the tables, joins and join types found match the expected list written next to it;
  - `formatSQL` keeps every token (the existing check) and running it twice gives the same text.
- T-SQL tests run against the T-SQL profile and stay unchanged: they guard against regressions from the refactor.

## 5. Open questions

1. Is the dialect list right? It follows the engines arpe.io products read from, plus the common cloud warehouses. Netezza (close to PostgreSQL) and Sybase / SAP ASE (close to T-SQL) could be added as profiles that reuse those two.
2. Should a dialect switch also re-format the query? Proposal: no, formatting stays a click on *Format*.
3. Should the header chip show the engine (`SQL Server`) rather than the language (`T-SQL`)? The cards show both today.
