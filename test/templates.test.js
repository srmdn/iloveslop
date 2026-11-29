const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const GALLERY = path.join(ROOT, 'docs/gallery.html');
const TEMPLATES = [
  { file: 'velvet-pause.html', score: 97, family: 'trinity' },
  { file: 'pawfolio.html', score: 97, family: 'zigzag' }
];
const { findChrome } = require('../lib/collect');

test('the gallery links to every published template', () => {
  const html = fs.readFileSync(GALLERY, 'utf8');
  for (const template of TEMPLATES) {
    const file = path.join(ROOT, 'docs/templates', template.file);
    assert.ok(fs.existsSync(file), `${template.file} is missing`);
    assert.ok(html.includes(`templates/${template.file}`), `gallery does not link ${template.file}`);
  }
});

test('the gallery shows a thumbnail for every template', () => {
  const html = fs.readFileSync(GALLERY, 'utf8');
  for (const template of TEMPLATES) {
    const thumb = `assets/gallery/${template.file.replace('.html', '.webp')}`;
    const file = path.join(ROOT, 'docs', thumb);
    assert.ok(fs.existsSync(file), `${thumb} is missing`);
    assert.ok(fs.statSync(file).size > 1000, `${thumb} is too small to be a screenshot`);

    const escaped = thumb.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const img = html.match(new RegExp(`<img[^>]+src="${escaped}"[^>]*>`));
    assert.ok(img, `gallery does not show ${thumb}`);
    assert.match(img[0], /alt="[^"]+"/, `${thumb} has no alt text`);
  }
});

test('the templates are self-contained', () => {
  for (const template of TEMPLATES) {
    const html = fs.readFileSync(path.join(ROOT, 'docs/templates', template.file), 'utf8');
    assert.ok(!/<script[^>]+src=/i.test(html), `${template.file} loads an external script`);
    assert.ok(!/<link[^>]+href="https?:/i.test(html), `${template.file} loads an external stylesheet`);
    assert.ok(!/@import/i.test(html), `${template.file} uses @import`);
    assert.ok(!/src="https?:/i.test(html), `${template.file} loads an external asset`);
    assert.ok(!/srcset="https?:/i.test(html), `${template.file} hotlinks a srcset asset`);
    assert.ok(!/url\(\s*['"]?https?:/i.test(html), `${template.file} hotlinks a CSS asset`);
  }
});

const chrome = findChrome();
const requireBrowser = process.env.REQUIRE_BROWSER === '1';
const skip = chrome ? false : requireBrowser ? 'REQUIRE_BROWSER=1 but no Chrome binary' : 'no Chrome binary on this machine';

test('the published templates still score 97', { skip }, () => {
  for (const template of TEMPLATES) {
    const file = path.join(ROOT, 'docs/templates', template.file);
    const run = spawnSync(process.execPath, [path.join(ROOT, 'bin/slopcheck.js'), file, '--json', '--min', '0'], {
      encoding: 'utf8',
      env: { ...process.env, NO_COLOR: '1' }
    });
    assert.strictEqual(run.status, 0, run.stderr);
    const json = JSON.parse(run.stdout);
    assert.strictEqual(json.score, template.score, `${template.file} moved to ${json.score}`);
    const r2 = json.rules.find((rule) => rule.id === 'R2');
    assert.match(r2.detail, new RegExp(template.family), `${template.file} is not ${template.family}`);
  }
});
