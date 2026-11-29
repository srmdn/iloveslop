const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const SCRIPT = path.join(ROOT, 'scripts/score-eval.js');
const { findChrome } = require('../lib/collect');

const chrome = findChrome();
const requireBrowser = process.env.REQUIRE_BROWSER === '1';
const skip = chrome ? false : requireBrowser ? 'REQUIRE_BROWSER=1 but no Chrome binary' : 'no Chrome binary on this machine';

test('the eval harness scores a submission and writes the result set', { skip }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iloveslop-eval-'));
  const manifest = path.join(dir, 'manifest.json');
  const out = path.join(dir, 'results.json');
  fs.writeFileSync(manifest, JSON.stringify({
    generated: '2026-11-24',
    brief: 'brief.md',
    submissions: [
      {
        model: 'test/model',
        source: 'clean.html',
        file: path.join(ROOT, 'examples/clean.html'),
        date: '2026-11-24'
      }
    ]
  }));

  const result = spawnSync(process.execPath, [SCRIPT, manifest, '-o', out], {
    encoding: 'utf8',
    env: { ...process.env, NO_COLOR: '1' },
    maxBuffer: 8 * 1024 * 1024
  });

  assert.strictEqual(result.status, 0, result.stderr);
  const data = JSON.parse(fs.readFileSync(out, 'utf8'));
  assert.strictEqual(data.results.length, 1);
  assert.strictEqual(data.results[0].model, 'test/model');
  assert.strictEqual(data.results[0].score, 33);
  assert.strictEqual(data.results[0].max, 100);
  assert.ok(data.results[0].misses.length > 0);

  fs.rmSync(dir, { recursive: true, force: true });
});

test('the eval harness redacts model names when asked', { skip }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iloveslop-redact-'));
  const manifest = path.join(dir, 'manifest.json');
  const out = path.join(dir, 'results.json');
  fs.writeFileSync(manifest, JSON.stringify({
    generated: '2026-11-24',
    brief: 'briefs/hidden/provider-model.md',
    submissions: [
      {
        model: 'hidden/provider-model',
        source: 'hidden/provider-model',
        file: path.join(ROOT, 'examples/clean.html'),
        date: '2026-11-24',
        rounds: 2,
        notes: 'built by hidden/provider-model, the provider-model run'
      }
    ]
  }));

  const result = spawnSync(process.execPath, [SCRIPT, manifest, '--redact', '-o', out], {
    encoding: 'utf8',
    env: { ...process.env, NO_COLOR: '1' },
    maxBuffer: 8 * 1024 * 1024
  });

  assert.strictEqual(result.status, 0, result.stderr);
  const raw = fs.readFileSync(out, 'utf8');
  assert.ok(!raw.includes('hidden'), 'the provider name leaked');
  assert.ok(!raw.includes('provider-model'), 'the model name leaked');

  const data = JSON.parse(raw);
  assert.strictEqual(data.redacted, true);
  assert.strictEqual(data.results[0].model, 'model-a');
  assert.strictEqual(data.results[0].source, 'model-a');
  assert.match(data.results[0].notes, /model-a/);
  assert.strictEqual(data.results[0].rounds, 2);
  assert.strictEqual(data.results[0].score, 33);

  fs.rmSync(dir, { recursive: true, force: true });
});

test('the example manifest is runnable and its result is redacted', { skip }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iloveslop-example-'));
  const out = path.join(dir, 'results.json');
  const result = spawnSync(process.execPath, [SCRIPT, path.join(ROOT, 'eval/manifest.example.json'), '--public', '-o', out], {
    encoding: 'utf8',
    env: { ...process.env, NO_COLOR: '1' },
    maxBuffer: 8 * 1024 * 1024
  });

  assert.strictEqual(result.status, 0, result.stderr);
  const data = JSON.parse(fs.readFileSync(out, 'utf8'));
  assert.strictEqual(data.redacted, true);
  assert.strictEqual(data.results.length, 1);
  assert.strictEqual(data.results[0].model, 'model-a');
  assert.ok(data.results[0].score >= 90, `example scored ${data.results[0].score}`);
  assert.ok(Array.isArray(data.results[0].misses));

  fs.rmSync(dir, { recursive: true, force: true });
});

test('the public eval dataset is valid JSON with alias-only models', () => {
  const raw = fs.readFileSync(path.join(ROOT, 'data/eval.json'), 'utf8');
  const data = JSON.parse(raw);

  assert.strictEqual(data.redacted, true);
  assert.strictEqual(data.results.length, 3);
  for (const entry of data.results) {
    assert.match(entry.model, /^model-[a-z]$/, `${entry.model} is not an alias`);
    assert.ok(!entry.model.includes('/'), 'a model alias contains a provider path');
    assert.ok(Number.isInteger(entry.score) && entry.score > 0, 'score is missing');
    assert.ok(Number.isInteger(entry.max), 'max is missing');
    assert.ok(Number.isInteger(entry.rounds), 'rounds is missing');
    assert.ok(Array.isArray(entry.misses), 'misses is missing');
    assert.ok(Array.isArray(entry.na), 'na is missing');
  }
});
