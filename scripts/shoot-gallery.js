#!/usr/bin/env node
// Renders the two thumbnails used by the gallery page.
//
// Output is exactly two files in docs/assets/gallery. Run it again after a
// template changes so the cards never show an old layout.

const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-core');
const { findChrome } = require('../lib/collect');

const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'docs', 'assets', 'gallery');
const TEMPLATES = [
  { file: 'docs/templates/velvet-pause.html', out: 'velvet-pause.webp' },
  { file: 'docs/templates/pawfolio.html', out: 'pawfolio.webp' }
];

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await puppeteer.launch({
    executablePath: findChrome(),
    headless: true,
    args: ['--no-sandbox', '--hide-scrollbars'],
    protocolTimeout: 60000
  });
  try {
    const page = await browser.newPage();
    for (const template of TEMPLATES) {
      await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
      await page.goto('file://' + path.join(root, template.file), { waitUntil: 'networkidle0' });
      await page.evaluate(() => {
        document.querySelectorAll('.reveal').forEach((el) => el.classList.add('in'));
        document.querySelectorAll('.cookie').forEach((el) => el.remove());
      });
      await page.evaluate(async () => {
        if (document.fonts) await document.fonts.ready;
      });
      const out = path.join(outDir, template.out);
      await page.screenshot({ path: out, type: 'webp', quality: 82 });
      const size = Math.round(fs.statSync(out).size / 1024);
      console.log(`${template.out} ${size} KB`);
    }
  } finally {
    await browser.close();
  }
})();
