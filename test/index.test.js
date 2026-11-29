const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const DATA = path.join(ROOT, 'data/slop-index.json');

test('the slop index page is up to date with its data', () => {
  const out = execFileSync(process.execPath, ['scripts/build-index.js', '--check'], {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: 'pipe'
  });
  assert.match(out, /agree/);
});

test('every scored source records the rules it missed', () => {
  const data = JSON.parse(fs.readFileSync(DATA, 'utf8'));
  for (const source of data.sources.filter((entry) => entry.status === 'scored')) {
    assert.ok(Array.isArray(source.misses), `${source.name} has no misses array`);
    for (const miss of source.misses) {
      assert.match(miss.id, /^R\d+$/, `${source.name} has an invalid miss id`);
      assert.ok(['fail', 'partial'].includes(miss.status), `${source.name} has an invalid miss status`);
    }
  }
});
