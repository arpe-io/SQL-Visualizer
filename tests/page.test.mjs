// The page around the parser: the Help dialog and what it points to. Run with: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');

test('Help shows a version and plays a video kept in the repository', () => {
  assert.match(html, /const APP_VERSION='\d+\.\d+\.\d+'/);
  const video = html.match(/VIDEO='([^']+)'/)[1];
  const size = statSync(join(root, video)).size;
  assert.ok(size > 1e6 && size < 50e6, `${video}: ${size} bytes`);
  for (const url of ['https://www.linkedin.com/in/romainferraton/', 'https://github.com/arpe-io/SQL-Visualizer']) assert.ok(html.includes(`href="${url}"`), url);
});

test('the arpe.io links carry their hidden label and say where the visit comes from', () => {
  const links = [...html.matchAll(/<a [^>]*href="https:\/\/arpe\.io\/[^"]*"[^>]*>[\s\S]*?<\/a>/g)].map((m) => m[0]);
  assert.ok(links.length >= 2);
  for (const a of links) {
    assert.match(a, /utm_source=sql-visualizer/);
    assert.match(a, /<span class="vh">[^<]*Fast export or import your data, on-premise or in the cloud<\/span>/);
  }
});

test('the license asks to keep the arpe.io credit, and the page says so', () => {
  const lic = readFileSync(join(root, 'LICENSE'), 'utf8');
  assert.match(lic, /^MIT License/);
  assert.match(lic, /credit "arpe\.io" with a working link to https:\/\/arpe\.io/);
  assert.match(html.slice(0, 600), /attribution condition \(see LICENSE\)/);
  assert.ok(html.includes('href="https://github.com/arpe-io/SQL-Visualizer/blob/main/LICENSE"'));
});
