const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const { RULES, PALETTES } = require('../lib/checks');

const ROOT = path.join(__dirname, '..');
const R1 = RULES.find((rule) => rule.ruleId === 'R1');
const gradient = (from, to) =>
  `linear-gradient(135deg, rgb(${from.join(', ')}) 0%, rgb(${to.join(', ')}) 100%)`;
const facts = (bg) => ({ gradients: [{ tag: 'SECTION', bg }] });

test('R1 accepts every approved palette family', () => {
  assert.strictEqual(PALETTES.length, 6);
  for (const palette of PALETTES) {
    const result = R1(facts(gradient(palette.from, palette.to)), {});
    assert.strictEqual(result.status, 'pass', `${palette.name} should pass R1`);
    assert.match(result.detail, new RegExp(palette.name));
  }
});

test('R1 rejects a gradient outside the approved families', () => {
  const result = R1(facts('linear-gradient(135deg, rgb(1, 2, 3) 0%, rgb(4, 5, 6) 100%)'), {});
  assert.strictEqual(result.status, 'fail');
});

test('palette data and the generated tables agree', () => {
  const out = execFileSync(process.execPath, ['scripts/build-palettes.js', '--check'], {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: 'pipe'
  });
  assert.match(out, /agree/);
});

test('R1 names every approved palette family', () => {
  const rules = JSON.parse(fs.readFileSync(path.join(ROOT, 'rules.json'), 'utf8'));
  const r1 = rules.rules.find((rule) => rule.id === 'R1');
  for (const palette of PALETTES) {
    assert.ok(r1.text.includes(palette.name), `${palette.name} is missing from the R1 text`);
  }
});
