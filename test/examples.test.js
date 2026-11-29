const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'examples/parody');
const SOURCE = path.join(DIR, 'fern-and-fable.html');
const BRIEF = path.join(DIR, 'brief.md');
const SLOP = path.join(DIR, 'slop.html');
const BIN = path.join(ROOT, 'bin/slopcheck.js');
const { findChrome } = require('../lib/collect');

test('the worked example is committed and public-safe', () => {
  for (const file of [SOURCE, BRIEF, SLOP]) {
    assert.ok(fs.existsSync(file), `${path.basename(file)} is missing`);
  }

  const brief = fs.readFileSync(BRIEF, 'utf8');
  assert.match(brief, /## Structure/);
  assert.match(brief, /## The parody/);
  assert.ok(!brief.includes('file://'), 'the brief carries a file URL');
  assert.ok(!brief.includes('/Users/'), 'the brief carries a machine path');

  const slop = fs.readFileSync(SLOP, 'utf8');
  assert.match(slop, /Parody of fern-and-fable\.html\. Not affiliated\./);
  assert.ok(!/<script[^>]+src=/i.test(slop), 'the starter loads an external script');
  assert.ok(!/<link[^>]+href="https?:/i.test(slop), 'the starter loads an external stylesheet');
  assert.ok(!/src="https?:/i.test(slop), 'the starter loads an external asset');

  const source = fs.readFileSync(SOURCE, 'utf8');
  assert.ok(!/<script/i.test(source), 'the source fixture contains a script');
  assert.ok(!/<link[^>]+href="https?:/i.test(source), 'the source fixture loads an external stylesheet');
  assert.ok(!/src="https?:/i.test(source), 'the source fixture loads an external asset');
});

const chrome = findChrome();
const requireBrowser = process.env.REQUIRE_BROWSER === '1';
const skip = chrome ? false : requireBrowser ? 'REQUIRE_BROWSER=1 but no Chrome binary' : 'no Chrome binary on this machine';

function score(file) {
  const run = spawnSync(process.execPath, [BIN, file, '--json', '--no-fail'], {
    encoding: 'utf8',
    env: { ...process.env, NO_COLOR: '1' },
    maxBuffer: 8 * 1024 * 1024
  });
  assert.strictEqual(run.status, 0, run.stderr);
  return JSON.parse(run.stdout);
}

test('the example source stays clean and the starter clears 90', { skip }, () => {
  const source = score(SOURCE);
  assert.ok(source.score < 90, `the source fixture became slop at ${source.score}`);
  assert.strictEqual(source.accepted, false);

  const slop = score(SLOP);
  assert.strictEqual(slop.score, 90, `the committed starter moved to ${slop.score}`);
  assert.strictEqual(slop.accepted, true);
  const r33 = slop.rules.find((rule) => rule.id === 'R33');
  assert.strictEqual(r33.status, 'fail', 'the starter should lose R33 inside the repository');
});
