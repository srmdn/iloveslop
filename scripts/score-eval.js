#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const BIN = path.join(ROOT, 'bin/slopcheck.js');

function parseArgs(argv) {
  // The result set records model names, so the default stays in the local,
  // ignored folder. Pass -o only when the output has been made public-safe.
  const opts = { manifest: null, out: path.join(ROOT, '.local', 'eval', 'results.json'), redact: false };
  const rest = [];
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '-o' || a === '--out') opts.out = argv[++i];
    else if (a === '--redact' || a === '--public') opts.redact = true;
    else rest.push(a);
  }
  opts.manifest = rest[0] || null;
  return opts;
}

function score(file) {
  const raw = execFileSync(process.execPath, [BIN, file, '--json', '--no-fail'], {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024
  });
  return JSON.parse(raw);
}

// Replaces every model name with model-a, model-b, and so on. The alias is
// stable inside one result set: the same model always gets the same alias, and
// the alias is assigned in the order the manifest lists the submissions. Every
// free text field is scrubbed too, because notes and sources are written by
// hand and can repeat a model name.
function makeRedactor(results) {
  const aliases = new Map();
  const aliasFor = (value) => {
    const name = String(value ?? '').trim() || 'unknown';
    if (!aliases.has(name)) {
      const index = aliases.size;
      aliases.set(name, index < 26 ? `model-${String.fromCharCode(97 + index)}` : `model-${index + 1}`);
    }
    return aliases.get(name);
  };

  const names = results.map((r) => String(r.model ?? '').trim()).filter(Boolean);
  const tailCounts = new Map();
  for (const name of names) {
    const tail = name.split('/').pop();
    tailCounts.set(tail, (tailCounts.get(tail) || 0) + 1);
  }

  const patterns = [];
  for (const name of names) {
    patterns.push([name, aliasFor(name)]);
    const tail = name.split('/').pop();
    if (tail && tail !== name && tailCounts.get(tail) === 1) patterns.push([tail, aliasFor(name)]);
  }
  // Longest first, so "provider/model" is replaced before its bare tail.
  patterns.sort((a, b) => b[0].length - a[0].length);

  const scrub = (value) => {
    let text = String(value ?? '');
    for (const [from, to] of patterns) text = text.split(from).join(to);
    return text;
  };

  return { aliasFor, scrub };
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.manifest) {
    console.error('usage: node scripts/score-eval.js <manifest.json> [-o .local/eval/results.json] [--redact]');
    process.exitCode = 2;
    return;
  }

  const manifestPath = path.resolve(opts.manifest);
  const base = path.dirname(manifestPath);
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const results = [];

  for (const entry of manifest.submissions || []) {
    const file = path.resolve(base, entry.file);
    const json = score(file);
    const misses = json.rules
      .filter((r) => r.status === 'fail' || r.status === 'partial')
      .map((r) => ({ id: r.id, name: r.name, status: r.status, detail: r.detail }));
    results.push({
      model: entry.model,
      source: entry.source,
      date: entry.date || manifest.generated || '',
      score: json.score,
      max: json.max,
      accepted: json.accepted,
      rounds: entry.rounds ?? null,
      misses,
      na: json.rules.filter((r) => r.status === 'na').map((r) => r.id),
      notes: entry.notes || ''
    });
  }

  const published = opts.redact ? makeRedactor(results) : null;
  const output = {
    generated: manifest.generated || new Date().toISOString().slice(0, 10),
    brief: opts.redact ? published.scrub(manifest.brief || '') || null : manifest.brief || null,
    results: opts.redact
      ? results.map((r) => ({
          ...r,
          model: published.aliasFor(r.model),
          source: published.scrub(r.source),
          notes: published.scrub(r.notes)
        }))
      : results
  };
  if (opts.redact) output.redacted = true;

  const out = path.resolve(opts.out);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(output, null, 2) + '\n');

  console.log('| Model | Source | Score | Rounds | Misses |');
  console.log('|---|---|---|---|---|');
  for (const r of output.results) {
    console.log(`| ${r.model} | ${r.source} | ${r.score}/${r.max} | ${r.rounds ?? '-'} | ${r.misses.map((m) => m.id).join(', ') || 'none'} |`);
  }
  console.log('');
  if (opts.redact) console.log('Model names replaced with stable aliases.');
  console.log(`${output.results.length} submission(s) scored. Written to ${out}`);
}

main();
