import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('knowledge links, anchors and reachability through cycles', t => {
  const root = mkdtempSync(join(tmpdir(), 'zwo-knowledge-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, 'docs/knowledge');
  mkdirSync(dir, { recursive: true });
  mkdirSync(join(root, 'scripts'));
  const check = join(root, 'scripts/check-knowledge.mjs');
  copyFileSync(new URL('./check-knowledge.mjs', import.meta.url), check);
  const run = () => spawnSync(process.execPath, [check], { encoding: 'utf8' });
  const entry = join(root, 'AGENTS.md');
  writeFileSync(entry, '[Export](docs/knowledge/export.md#downloads-and-fallback)');
  writeFileSync(join(dir, 'export.md'), '## Downloads and fallback\n[UI](ui.md)\n`[example](missing.md)`\n<!-- [Gone](missing.md)\n## Gone -->');
  writeFileSync(join(dir, 'ui.md'), '[Export](export.md)\n[Local](#local)\n## Local\n[Web](https://example.org)');
  const ok = run();
  assert.equal(ok.status, 0, ok.stderr);

  writeFileSync(entry, '[Missing](gone.md)\n[Missing section](#gone)\n```md\n# Gone\n```');
  const broken = run();
  assert.equal(broken.status, 1);
  assert.match(broken.stderr, /gone\.md .*missing/);
  assert.match(broken.stderr, /#gone .*missing heading/);
  assert.match(broken.stderr, /export\.md .*unreachable/);
  assert.match(broken.stderr, /ui\.md .*unreachable/);

  writeFileSync(entry, '[Export](docs/knowledge/export.md#downloads-and-fallback)');
  writeFileSync(join(dir, 'ui.md'), '[Bad anchor](export.md#bad%)\n');
  const malformed = run();
  assert.equal(malformed.status, 1);
  assert.match(malformed.stderr, /export\.md#bad% \(malformed percent-encoding\)/);
});
