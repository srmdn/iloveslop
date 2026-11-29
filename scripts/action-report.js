'use strict';

// Renders a safe Markdown summary from the checker's JSON output. Only the
// score and the rule ids, names, and statuses are used. Rule details can carry
// page text, so they never reach the comment.

const fs = require('fs');

function oneLine(value) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function renderReport(report) {
  const score = Number(report.score);
  const max = Number(report.max) || 100;
  const accepted = Boolean(report.accepted);
  const misses = (report.rules || []).filter((rule) => rule.status === 'fail' || rule.status === 'partial');

  const lines = [];
  lines.push('<!-- iloveslop-score -->');
  lines.push(`### iloveslop score: ${score}/${max}`);
  lines.push('');
  lines.push(accepted ? 'Accepted. The page clears the 90 floor.' : 'Rejected. The page is below the 90 floor.');

  if (misses.length) {
    lines.push('');
    lines.push('**Misses**');
    for (const rule of misses) {
      lines.push(`- ${oneLine(rule.id)} ${oneLine(rule.name)}: ${oneLine(rule.status)}`);
    }
  } else {
    lines.push('');
    lines.push('No misses.');
  }

  lines.push('');
  lines.push('The score comes from the checker, not from this comment.');
  return lines.join('\n') + '\n';
}

if (require.main === module) {
  const [input, output] = process.argv.slice(2);
  if (!input) {
    console.error('usage: node scripts/action-report.js <report.json> [out.md]');
    process.exitCode = 2;
  } else {
    const report = JSON.parse(fs.readFileSync(input, 'utf8'));
    const markdown = renderReport(report);
    if (output) fs.writeFileSync(output, markdown);
    else process.stdout.write(markdown);
  }
}

module.exports = { renderReport };
