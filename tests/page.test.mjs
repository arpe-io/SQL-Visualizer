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
