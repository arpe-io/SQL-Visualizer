# Security policy

## Supported version

Only the latest version is supported: the `main` branch, which is also the version served at <https://arpe-io.github.io/SQL-Visualizer/>.

## What the tool does with your data

Arpe - SQL Visualizer is a single static HTML file. It has no server side, no library, no web font and makes no network request: the queries you paste are parsed in your browser and kept only in its local storage.

Issues worth reporting include, for example:

- a query or a saved `.json` file that runs script in the page (cross-site scripting);
- anything that makes the page send data over the network;
- a way to read another site's data when the page is embedded in a frame.

## Reporting a vulnerability

Please do not open a public issue. Report it privately through GitHub:
**[Report a vulnerability](https://github.com/arpe-io/SQL-Visualizer/security/advisories/new)** (the *Security* tab of the repository, then *Report a vulnerability*).

Include the steps, the query or file that triggers the problem, and the browser you used. You should get a first answer within a week. Once a fix is published, the advisory is made public and credits you unless you prefer otherwise.
