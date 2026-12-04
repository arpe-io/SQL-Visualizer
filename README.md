# SQL-Visualizer — T-SQL join visualizer

A single-file web page that draws the join structure of a T-SQL `SELECT` query as an interactive graph, linked both ways to the query text.

**Everything runs in the browser.** The query is parsed locally by a hand-written parser embedded in the page; there are no external libraries, no web fonts and no network requests. Open `index.html` from disk and it works offline.

## Features

- **Live graph** — edit or paste a query and the graph is rebuilt as you type (250 ms debounce). If the query can't be read yet, the last good graph is kept and the error is underlined in the code.
- **Two-way linking** — click a table or a join to highlight its code (declaration, ON clause, selected columns); click in the code to find the matching table or join in the graph.
- **Highlight ruler** — a strip next to the editor scrollbar shows where highlighted lines are; ↑ / ↓ jump between them.
- **Two views**
  - *Condensed*: the main join chain runs vertically, side tables branch to the right, and three or more identical sibling branches are folded into one stacked box (e.g. key/value property joins).
  - *Extended*: layered left-to-right graph with three-line nodes and join-type badges.
- **Expand / collapse** any branch, *Expand all* / *Collapse all*.
- **Move tables by hand** (Shift-drag moves the whole branch); positions are kept per tab and per view, *Reset positions* restores the automatic layout.
- **Auto-fit** keeps the whole graph in view; zooming or panning turns it off.
- **Tabs** — several queries side by side, rename with double-click / ✎ / F2, close with undo.
- **Undo / redo** per tab (Ctrl+Z, Ctrl+Shift+Z / Ctrl+Y), including Format / Sample / Clear.
- **Save / open** — save all tabs or only the current one to a `.json` file (queries, names, folded branches, moved tables); open it again later, or open a `.sql` file as a new tab.
- **Formatter** — re-indents the query, including nested joins with deferred `ON` clauses; it never changes a token.
- **Insights** — nested joins, `RIGHT JOIN`s, tables joined only to filter (duplicate risk), repeated key/value joins (pivot candidates), `WHERE` filters that turn an outer join into an inner join, Cartesian products, unknown aliases.

## What the parser understands

`INNER` / `LEFT` / `RIGHT` / `FULL [OUTER] JOIN`, join hints (`LOOP`, `HASH`, `MERGE`, `REMOTE`), nested joins whose `ON` clause comes after the nested block, `CROSS JOIN`, `CROSS` / `OUTER APPLY`, old-style comma joins (linked through `WHERE`), `IN` / `EXISTS` / `ANY` / `ALL` / scalar subqueries, derived tables, `VALUES` lists, CTEs (`WITH`), `UNION` / `EXCEPT` / `INTERSECT` branches, table hints (`WITH (NOLOCK)`, `(NOLOCK)`), `TABLESAMPLE`, `FOR SYSTEM_TIME`, `PIVOT` / `UNPIVOT`, `TOP`, bracketed and quoted identifiers, `N'…'` strings and comments.

Limitation: only the first `SELECT` statement of the text is drawn; anything before it (for example `CREATE VIEW … AS`) is skipped.

## Usage

Open `index.html` in a recent browser (Chrome, Edge, Firefox, Safari). Tabs, the current view and the panel layout are remembered in the browser's local storage.

## Development

The page is deliberately one self-contained file. The parser, analyser and formatter are pure functions (no DOM access) located between the `/*PARSER-START*/` and `/*PARSER-END*/` markers in `index.html`; the tests extract that block and run it under Node.js.

```sh
node --test tests/parser.test.mjs
```

Requires Node.js 18 or later; no dependencies to install.

## Repository layout

```
index.html                 the application (HTML + CSS + JS, no dependencies)
tests/parser.test.mjs      parser / analyser / formatter tests (node:test)
```
