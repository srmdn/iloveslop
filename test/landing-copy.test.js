const test = require('node:test');
const assert = require('node:assert');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DOCS = path.join(ROOT, 'docs');

const puppeteer = require('puppeteer-core');
const { findChrome } = require('../lib/collect');

const chrome = findChrome();
const requireBrowser = process.env.REQUIRE_BROWSER === '1';
const skip = chrome ? false : requireBrowser ? 'REQUIRE_BROWSER=1 but no Chrome binary' : 'no Chrome binary on this machine';

test('the landing score command has a working copy button', { skip }, async () => {
  const browser = await puppeteer.launch({
    executablePath: chrome,
    headless: true,
    args: ['--no-sandbox'],
    protocolTimeout: 30000
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1024, height: 900 });
    await page.goto('file://' + path.join(DOCS, 'index.html'), { waitUntil: 'load' });

    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: async (text) => { window.__copied = text; } }
      });
      document.getElementById('copy-score').click();
    });

    const result = await page.evaluate(() => ({
      copied: window.__copied,
      label: document.getElementById('copy-score').textContent,
      flag: document.getElementById('copy-score').dataset.copied
    }));
    assert.strictEqual(result.copied, 'npx github:srmdn/iloveslop ./docs/index.html');
    assert.strictEqual(result.label, 'Copied');
    assert.strictEqual(result.flag, 'true');
  } finally {
    await browser.close();
  }
});
