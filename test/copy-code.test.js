const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DOCS = path.join(ROOT, 'docs');
const WORKFLOW = path.join(DOCS, 'workflow.html');
const DOC_PAGES = [
  'rules.html',
  'slop-index.html',
  'reslop.html',
  'gallery.html',
  'install.html',
  'workflow.html'
];

test('every docs page with a code block loads the copy button', () => {
  for (const page of DOC_PAGES) {
    const html = fs.readFileSync(path.join(DOCS, page), 'utf8');
    if (!/<pre[ >]/.test(html)) continue;
    assert.ok(html.includes('static/css/code-copy.css'), `${page} does not load the copy styles`);
    assert.ok(html.includes('static/js/copy-code.js'), `${page} does not load the copy script`);
  }
});

const puppeteer = require('puppeteer-core');
const { findChrome } = require('../lib/collect');

const chrome = findChrome();
const requireBrowser = process.env.REQUIRE_BROWSER === '1';
const skip = chrome ? false : requireBrowser ? 'REQUIRE_BROWSER=1 but no Chrome binary' : 'no Chrome binary on this machine';

test('the copy button copies the block text and reports success', { skip }, async () => {
  const browser = await puppeteer.launch({
    executablePath: chrome,
    headless: true,
    args: ['--no-sandbox'],
    protocolTimeout: 30000
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1024, height: 900 });
    await page.goto('file://' + WORKFLOW, { waitUntil: 'load' });

    const structure = await page.evaluate(() => {
      const buttons = [...document.querySelectorAll('.code-copy')];
      return {
        pre: document.querySelectorAll('pre').length,
        buttons: buttons.length,
        buttonBeforePre: buttons.every((b) => b.nextElementSibling && b.nextElementSibling.tagName === 'PRE')
      };
    });
    assert.ok(structure.pre > 0, 'workflow page has no code blocks');
    assert.strictEqual(structure.buttons, structure.pre, 'not every code block has a copy button');
    assert.strictEqual(structure.buttonBeforePre, true, 'copy button is not before its code block');

    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: async (text) => { window.__copied = text; } }
      });
    });
    await page.click('.code-copy');

    const result = await page.evaluate(() => ({
      copied: window.__copied,
      label: document.querySelector('.code-copy').textContent,
      copiedFlag: document.querySelector('.code-copy').dataset.copied
    }));
    assert.match(result.copied, /npx skills add srmdn\/iloveslop/);
    assert.doesNotMatch(result.copied, /^\s|\s$/, 'copied text has surrounding whitespace');
    assert.strictEqual(result.label, 'Copied');
    assert.strictEqual(result.copiedFlag, 'true');

    await page.setViewport({ width: 360, height: 800 });
    await page.goto('file://' + WORKFLOW, { waitUntil: 'load' });
    const mobile = await page.evaluate(() => {
      const button = document.querySelector('.code-copy').getBoundingClientRect();
      const pre = document.querySelector('pre').getBoundingClientRect();
      return {
        inside: button.left >= pre.left && button.right <= pre.right,
        overflow: document.documentElement.scrollWidth > window.innerWidth
      };
    });
    assert.strictEqual(mobile.inside, true, 'copy button leaves its code block at 360px');
    assert.strictEqual(mobile.overflow, false, 'copy button overflows the page at 360px');
  } finally {
    await browser.close();
  }
});
