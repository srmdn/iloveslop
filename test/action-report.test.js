const test = require('node:test');
const assert = require('node:assert');

const { renderReport } = require('../scripts/action-report');

test('the action report shows the score and misses without page details', () => {
  const markdown = renderReport({
    score: 89,
    max: 100,
    accepted: false,
    rules: [
      { id: 'R1', name: 'Gradient Mandate', status: 'pass', detail: 'fine' },
      { id: 'R24', name: 'God Component', status: 'fail', detail: '<script>alert(1)</script> /Users/someone/secret' },
      { id: 'R16', name: 'Scroll Reveal Everything', status: 'partial', detail: 'page copy that must not leak' }
    ]
  });

  assert.ok(markdown.startsWith('<!-- iloveslop-score -->'));
  assert.match(markdown, /89\/100/);
  assert.match(markdown, /Rejected/);
  assert.match(markdown, /R24 God Component: fail/);
  assert.match(markdown, /R16 Scroll Reveal Everything: partial/);
  assert.ok(!markdown.includes('script'), 'a rule detail leaked into the report');
  assert.ok(!markdown.includes('/Users/'), 'a machine path leaked into the report');
  assert.ok(!markdown.includes('must not leak'), 'page copy leaked into the report');
});

test('the action report says when nothing was missed', () => {
  const markdown = renderReport({
    score: 100,
    max: 100,
    accepted: true,
    rules: [
      { id: 'R1', name: 'Gradient Mandate', status: 'pass' },
      { id: 'R32', name: 'Lighthouse Ceremony', status: 'na' }
    ]
  });

  assert.match(markdown, /100\/100/);
  assert.match(markdown, /Accepted/);
  assert.match(markdown, /No misses/);
});
