#!/usr/bin/env node
'use strict';

/**
 * build-palettes.js - lib/palettes.json is the only place a palette is written.
 *
 *   node scripts/build-palettes.js           rewrite the generated regions
 *   node scripts/build-palettes.js --check   fail if a generated table is stale
 *
 * The tables in DIRECTION.md and skills/slop-ui/SKILL.md are generated between
 * HTML comment markers. Everything outside the markers is hand-written.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DATA_PATH = path.join(ROOT, 'lib/palettes.json');
const MARK = {
  start: '<!-- iloveslop:palettes:start -->',
  end: '<!-- iloveslop:palettes:end -->'
};

function load() {
  const palettes = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
  if (!Array.isArray(palettes)) throw new Error('palettes.json: expected an array');
  if (palettes.length !== 6) throw new Error(`palettes.json: expected 6 palettes, found ${palettes.length}`);

  const names = palettes.map((palette) => palette.name);
  if (new Set(names).size !== names.length) throw new Error('palettes.json: duplicate palette names');

  for (const palette of palettes) {
    if (!palette.name) throw new Error('palettes.json: a palette has no name');
    for (const key of ['from', 'to']) {
      const value = palette[key];
      if (!Array.isArray(value) || value.length !== 3 || value.some((v) => !Number.isInteger(v) || v < 0 || v > 255)) {
        throw new Error(`palettes.json: ${palette.name} has an invalid ${key} color`);
      }
    }
    for (const key of ['ground', 'card', 'line', 'shadow']) {
      if (typeof palette[key] !== 'string' || !palette[key]) {
        throw new Error(`palettes.json: ${palette.name} is missing ${key}`);
      }
    }
  }
  return palettes;
}

function hex(rgb) {
  return '#' + rgb.map((value) => value.toString(16).padStart(2, '0')).join('');
}

function renderDirection(palettes) {
  const rows = palettes.map((palette, index) => {
    const name = index === 0 ? `${palette.name} (default)` : palette.name;
    return `| ${name} | \`${hex(palette.from)}\` to \`${hex(palette.to)}\` | \`${palette.ground}\` | \`${palette.card}\` | \`${palette.line}\` | \`${palette.shadow}\` |`;
  });
  return [
    '| Family | Gradient | Ground | Card | Line | Shadow |',
    '|---|---|---|---|---|---|',
    ...rows
  ].join('\n');
}

function renderSkill(palettes) {
  const lines = palettes.map((palette, index) => {
    const suffix = index === 0 ? '   (default)' : '';
    return `${palette.name.padEnd(16)}${hex(palette.from)} to ${hex(palette.to)}${suffix}`;
  });
  return ['```', ...lines, '```'].join('\n');
}

function replaceRegion(file, text, body) {
  const start = text.indexOf(MARK.start);
  const end = text.indexOf(MARK.end);
  if (start === -1 || end === -1 || end < start) {
    throw new Error(`${file}: missing generated-region markers`);
  }
  return text.slice(0, start + MARK.start.length) + '\n' + body + '\n' + text.slice(end);
}

function readRegion(text) {
  const start = text.indexOf(MARK.start);
  const end = text.indexOf(MARK.end);
  if (start === -1 || end === -1) throw new Error('missing markers');
  return text.slice(start + MARK.start.length, end).replace(/^\n/, '').replace(/\n$/, '');
}

function plan(palettes) {
  return [
    { file: path.join(ROOT, 'DIRECTION.md'), body: renderDirection(palettes) },
    { file: path.join(ROOT, 'skills/slop-ui/SKILL.md'), body: renderSkill(palettes) }
  ];
}

function build({ check }) {
  const palettes = load();
  let stale = 0;

  for (const target of plan(palettes)) {
    const original = fs.readFileSync(target.file, 'utf8');
    const current = readRegion(original);
    if (current.trim() !== target.body.trim()) {
      stale += 1;
      if (check) {
        console.error(`stale: ${path.relative(ROOT, target.file)}`);
      } else {
        fs.writeFileSync(target.file, replaceRegion(path.relative(ROOT, target.file), original, target.body));
      }
    }
  }

  if (check) {
    if (stale) {
      console.error('run npm run build:palettes to rewrite the tables');
      process.exitCode = 1;
    } else {
      console.log('lib/palettes.json and the palette tables agree');
    }
    return;
  }

  console.log(stale ? 'palette tables written' : 'palette tables already current');
}

build({ check: process.argv.includes('--check') });
