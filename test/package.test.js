const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const lock = JSON.parse(fs.readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8'));
const root = lock.packages[''];

// Minimal semver range support for the Node engines fields npm writes into the
// lockfile. It fails loudly on syntax it does not understand instead of
// letting an unparsed requirement pass silently.
const FULL = { lo: null, loInc: true, hi: null, hiInc: true };

function compare(a, b) {
  for (let i = 0; i < 3; i += 1) {
    if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  }
  return 0;
}

function versionRange(text) {
  const match = /^v?(\d+)(?:\.(\d+|x|X|\*))?(?:\.(\d+|x|X|\*))?$/.exec(text);
  if (!match) throw new Error(`unsupported version in engines range: ${text}`);
  const major = Number(match[1]);
  const minorWild = match[2] === undefined || /^[xX*]$/.test(match[2]);
  const patchWild = match[3] === undefined || /^[xX*]$/.test(match[3]);
  if (minorWild) {
    return { lo: [major, 0, 0], loInc: true, hi: [major + 1, 0, 0], hiInc: false, minorWild, patchWild };
  }
  const minor = Number(match[2]);
  if (patchWild) {
    return { lo: [major, minor, 0], loInc: true, hi: [major, minor + 1, 0], hiInc: false, minorWild, patchWild };
  }
  const patch = Number(match[3]);
  return { lo: [major, minor, patch], loInc: true, hi: [major, minor, patch], hiInc: true, minorWild, patchWild };
}

function comparatorRange(token) {
  if (/^[xX*]$/.test(token)) return FULL;
  const match = /^(>=|<=|>|<|=|\^|~)?(.+)$/.exec(token);
  const operator = match[1] || '';
  const version = versionRange(match[2]);
  if (operator === '>=') return { lo: version.lo, loInc: true, hi: null, hiInc: true };
  if (operator === '>') {
    const partial = version.minorWild || version.patchWild;
    return { lo: partial ? version.hi : version.lo, loInc: partial, hi: null, hiInc: true };
  }
  if (operator === '<=') return { lo: null, loInc: true, hi: version.hi, hiInc: version.hiInc };
  if (operator === '<') return { lo: null, loInc: true, hi: version.lo, hiInc: false };
  if (operator === '=') return version;
  if (operator === '^') {
    const [major, minor, patch] = version.lo;
    let hi;
    if (major > 0) hi = [major + 1, 0, 0];
    else if (version.minorWild) hi = [1, 0, 0];
    else if (version.patchWild || minor > 0) hi = [0, minor + 1, 0];
    else hi = [0, 0, patch + 1];
    return { lo: version.lo, loInc: true, hi, hiInc: false };
  }
  if (operator === '~') {
    const [major, minor] = version.lo;
    const hi = version.minorWild ? [major + 1, 0, 0] : [major, minor + 1, 0];
    return { lo: version.lo, loInc: true, hi, hiInc: false };
  }
  return version;
}

function max(a, b) {
  return compare(a, b) >= 0 ? a : b;
}

function min(a, b) {
  return compare(a, b) <= 0 ? a : b;
}

function intersect(left, right) {
  const result = { ...FULL };
  if (left.lo && right.lo) {
    const pick = max(left.lo, right.lo);
    result.lo = pick;
    result.loInc = compare(left.lo, right.lo) === 0 ? left.loInc && right.loInc : pick === left.lo ? left.loInc : right.loInc;
  } else {
    result.lo = left.lo || right.lo;
    result.loInc = left.lo ? left.loInc : right.loInc;
  }
  if (left.hi && right.hi) {
    const pick = min(left.hi, right.hi);
    result.hi = pick;
    result.hiInc = compare(left.hi, right.hi) === 0 ? left.hiInc && right.hiInc : pick === left.hi ? left.hiInc : right.hiInc;
  } else {
    result.hi = left.hi || right.hi;
    result.hiInc = left.hi ? left.hiInc : right.hiInc;
  }
  return result;
}

function branchRange(branch) {
  const text = branch.trim();
  const hyphen = /^(\S+)\s+-\s+(\S+)$/.exec(text);
  if (hyphen) {
    const from = versionRange(hyphen[1]);
    const to = versionRange(hyphen[2]);
    return { lo: from.lo, loInc: true, hi: to.hi, hiInc: to.hiInc };
  }
  const tokens = text.replace(/(>=|<=|>|<|=|\^|~)\s+/g, '$1').split(/\s+/).filter(Boolean);
  if (!tokens.length) throw new Error('empty engines range');
  return tokens.reduce((range, token) => intersect(range, comparatorRange(token)), FULL);
}

function contains(range, version) {
  if (range.lo) {
    const order = compare(version, range.lo);
    if (order < 0 || (order === 0 && !range.loInc)) return false;
  }
  if (range.hi) {
    const order = compare(version, range.hi);
    if (order > 0 || (order === 0 && !range.hiInc)) return false;
  }
  return true;
}

function satisfies(version, range) {
  return range.split('||').some((branch) => contains(branchRange(branch), version));
}

function declaredFloor(range) {
  const floors = range
    .split('||')
    .map((branch) => branchRange(branch).lo)
    .filter(Boolean);
  if (!floors.length) return null;
  return floors.reduce((lowest, version) => (compare(version, lowest) < 0 ? version : lowest));
}

test('the package refuses npm publish', () => {
  assert.strictEqual(pkg.private, true, 'package.json must stay private');
});

test('the declared Node floor satisfies every dependency engine', () => {
  const floor = declaredFloor(pkg.engines.node);
  assert.ok(floor, `package.json has no lower Node bound: ${pkg.engines.node}`);
  for (const [name, meta] of Object.entries(lock.packages)) {
    if (!meta.engines || !meta.engines.node) continue;
    const label = name || 'package root';
    assert.ok(
      satisfies(floor, meta.engines.node),
      `${label} requires node ${meta.engines.node}, but package.json declares ${pkg.engines.node}`
    );
  }
});

test('the dependency floor check would reject the old Node 20 floor', () => {
  assert.strictEqual(satisfies([20, 0, 0], '>=22.12.0'), false);
  assert.strictEqual(satisfies([22, 12, 0], '>=20.19.0 <22.0.0 || >=22.12.0'), true);
  assert.strictEqual(satisfies([22, 11, 0], '>=20.19.0 <22.0.0 || >=22.12.0'), false);
});

test('the range parser keeps major-zero carets inside their bound', () => {
  assert.strictEqual(satisfies([0, 5, 0], '^0'), true);
  assert.strictEqual(satisfies([0, 0, 5], '^0.x'), true);
  assert.strictEqual(satisfies([0, 0, 9], '^0.0'), true);
  assert.strictEqual(satisfies([0, 0, 3], '^0.0.3'), true);
  assert.strictEqual(satisfies([0, 0, 4], '^0.0.3'), false);
});

test('the lockfile root mirrors the package bin, engines, and version', () => {
  assert.ok(root, 'package-lock.json has no root package entry');
  assert.deepStrictEqual(root.bin, pkg.bin, 'package-lock.json bin drifted from package.json');
  assert.deepStrictEqual(root.engines, pkg.engines, 'package-lock.json engines drifted from package.json');
  assert.strictEqual(root.version, pkg.version, 'package-lock.json version drifted from package.json');
});
