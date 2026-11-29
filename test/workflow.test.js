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
  'install.html'
];

test('the workflow page links to local files that exist', () => {
  const html = fs.readFileSync(WORKFLOW, 'utf8');
  const links = [...html.matchAll(/(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
  const local = links.filter((href) => !/^(https?:|mailto:|#)/.test(href));

  assert.ok(local.length > 0, 'workflow page has no local links');
  for (const href of local) {
    const target = path.resolve(DOCS, href.split('#')[0]);
    assert.ok(fs.existsSync(target), `workflow link does not resolve: ${href}`);
  }
});

test('the docs nav reaches the workflow page from every docs page', () => {
  for (const page of DOC_PAGES) {
    const html = fs.readFileSync(path.join(DOCS, page), 'utf8');
    assert.ok(html.includes('href="workflow.html"'), `${page} does not link the workflow page`);
  }
  const workflow = fs.readFileSync(WORKFLOW, 'utf8');
  assert.match(workflow, /href="workflow\.html" class="active"/, 'workflow page does not mark itself active');
});

test('the workflow page covers all three paths and the brief limit', () => {
  const html = fs.readFileSync(WORKFLOW, 'utf8');
  assert.match(html, /path A/);
  assert.match(html, /path B/);
  assert.match(html, /path C/);
  assert.match(html, /brief[\s\S]{0,200}cannot help/i);
  assert.match(html, /petshop/i);
  assert.match(html, /gallery\.html/);
  assert.match(html, /install\.html/);
});

test('every docs page loads the shared responsive nav', () => {
  for (const page of [...DOC_PAGES, 'workflow.html']) {
    const html = fs.readFileSync(path.join(DOCS, page), 'utf8');
    assert.ok(html.includes('static/css/docs-nav.css'), `${page} does not load the nav stylesheet`);
    assert.ok(html.includes('static/js/nav.js'), `${page} does not load the nav script`);
    assert.match(html, /class="nav-toggle"[\s\S]*?aria-controls="docs-nav"/, `${page} has no menu button`);
    assert.match(html, /class="nav-links" id="docs-nav"/, `${page} has no nav target`);
  }
});

const puppeteer = require('puppeteer-core');
const { findChrome } = require('../lib/collect');

const chrome = findChrome();
const requireBrowser = process.env.REQUIRE_BROWSER === '1';
const skip = chrome ? false : requireBrowser ? 'REQUIRE_BROWSER=1 but no Chrome binary' : 'no Chrome binary on this machine';

test('the docs nav collapses into a menu at 360px', { skip }, async () => {
  const browser = await puppeteer.launch({
    executablePath: chrome,
    headless: true,
    args: ['--no-sandbox'],
    protocolTimeout: 30000
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 360, height: 800 });
    await page.goto('file://' + WORKFLOW, { waitUntil: 'load' });

    const closed = await page.evaluate(() => {
      const nav = document.querySelector('.nav');
      const links = document.querySelector('.nav-links');
      const toggle = document.querySelector('.nav-toggle');
      return {
        ready: nav.dataset.navReady === 'true',
        navHeight: Math.round(nav.getBoundingClientRect().height),
        linksDisplay: getComputedStyle(links).display,
        toggleDisplay: getComputedStyle(toggle).display,
        logoHeight: Math.round(document.querySelector('.logo').getBoundingClientRect().height),
        overflow: document.documentElement.scrollWidth > window.innerWidth
      };
    });
    assert.strictEqual(closed.ready, true, 'nav script did not run');
    assert.ok(closed.navHeight < 75, `nav is ${closed.navHeight}px tall`);
    assert.strictEqual(closed.linksDisplay, 'none', 'links still stack in the header');
    assert.notStrictEqual(closed.toggleDisplay, 'none', 'menu button is hidden');
    assert.ok(closed.logoHeight < 40, 'logo wrapped to two lines');
    assert.strictEqual(closed.overflow, false, 'header overflows at 360px');

    await page.click('.nav-toggle');
    const open = await page.evaluate(() => {
      const links = document.querySelector('.nav-links');
      const rect = links.getBoundingClientRect();
      return {
        display: getComputedStyle(links).display,
        expanded: document.querySelector('.nav-toggle').getAttribute('aria-expanded'),
        left: Math.round(rect.left),
        right: Math.round(rect.right),
        width: window.innerWidth
      };
    });
    assert.strictEqual(open.display, 'grid');
    assert.strictEqual(open.expanded, 'true');
    assert.ok(open.left >= 0 && open.right <= open.width, 'menu panel overflows the viewport');

    await page.keyboard.press('Escape');
    const reopened = await page.evaluate(() => ({
      display: getComputedStyle(document.querySelector('.nav-links')).display,
      expanded: document.querySelector('.nav-toggle').getAttribute('aria-expanded')
    }));
    assert.strictEqual(reopened.display, 'none');
    assert.strictEqual(reopened.expanded, 'false');
  } finally {
    await browser.close();
  }
});
