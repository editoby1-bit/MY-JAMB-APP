// Run with node tests/study-plan.cjs from any timezone.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const plan = vm.runInNewContext(read('study-plan.js') + '\nStudyPlan');
const dates = [...read('index.html').matchAll(/<time id="exam(?:Start|End)" datetime="([^"]+)"/g)].map(match => match[1]);
assert.deepEqual(dates, ['2027-03-15', '2027-03-25']);
const label = iso => plan.countdown(Date.parse(iso), ...dates);
assert.equal(label('2026-12-13T09:00Z'), '92 days to UTME 2027');
assert.equal(label('2027-03-14T22:59Z'), '1 day to UTME 2027');
assert.equal(label('2027-03-14T23:00Z'), 'UTME is in progress');
assert.equal(label('2027-03-25T22:59Z'), 'UTME is in progress');
assert.equal(label('2027-03-25T23:00Z'), 'UTME 2027 has ended');

const now = Date.parse('2026-12-13T23:20Z');
const history = [
  {completedAt: now, total: 10, skipped: 9},
  {completedAt: Date.parse('2026-12-13T23:00Z'), total: 20, skipped: 2},
  {completedAt: Date.parse('2026-12-13T22:59Z'), total: 20, skipped: 0},
  {date: '12/13/2026, 11:50 PM', total: 20, skipped: 0}
];
assert.equal(plan.answered(history, now), 19);
assert.equal(plan.answered(history, now + 86400000), 0);
assert.equal(plan.answered([], now), 0);

const art = vm.runInNewContext(read('subject-art.js') + '\nSubjectArt');
const subjects = Object.keys(JSON.parse(read('content-manifest.json')).subjects);
const drawings = subjects.map(art);
assert.equal(new Set(drawings).size, subjects.length);
assert(drawings.every(svg => !svg.includes('undefined') && svg.endsWith('</svg>')));
console.log('PASS Nigerian exam dates, daily goal rollover, skipped answers and all subject illustrations');

// Exercise the same score rules and review exit used by the student app.
const app = read('app.js');
function fromApp(name) {
  const start = app.indexOf('  function ' + name + '(');
  const end = app.indexOf('\n  }', start);
  assert(start >= 0 && end > start, name);
  return app.slice(start, end + 4);
}
const correct = vm.runInNewContext(fromApp('isCorrect') + '\nisCorrect');
const sample = { answer: 1, explanation: 'A worked explanation.' };
const list = [
  sample, { ...sample, keyVerdict: 'noanswer' }, { ...sample, alsoAccept: [3] },
  { ...sample, reviewPending: true }, { ...sample, explanation: '' }, sample
];
assert.equal(plan.reviewIndex(list, [null, 0, 3, 0, 0, 2], correct), 5);
assert.equal(plan.reviewIndex(list, [null, 0, 3, 0, 0, 1], correct), 0);
assert.equal(plan.reviewIndex(list, [1, 0, 3, 1, 1, 1], correct), -1);
const screens = [];
const done = vm.runInNewContext(fromApp('finishQuiz') + '\nfinishQuiz', {
  state: { reviewMode: true, currentQuestions: list },
  showScreen: name => screens.push(name),
  clearActivePaper: () => assert.fail('Review must not record a second result')
});
done(false);
assert.deepEqual(screens, ['result']);
console.log('PASS targeted review, special verdicts, skipped answers and duplicate submission guard');

// The same answered count drives the native progress bar, marker and text.
const counts = {};
const dailyProgress = {
  get position() { return Math.min(this.value / this.max, 1); },
  parentElement: { style: { setProperty(key, value) { counts[key] = value; } } }
};
const goalCount = {};
const drawGoal = vm.runInNewContext(fromApp('renderDailyGoal') + '\nrenderDailyGoal', {
  StudyPlan: plan, state: {}, goalKey: () => '', loadPref: () => counts.target,
  getCurrentHistory: () => [{ completedAt: now, total: 10, skipped: counts.skipped }],
  Date: { now: () => now },
  document: { getElementById: id => ({ dailyProgress, goalCount })[id] }
});
for (const [target, skipped, position, caption] of [
  [20, 10, '0%', '0 / 20 questions'],
  [2, 9, '50%', '1 / 2 questions'],
  [1, 9, '100%', '1 / 1 question ✓'],
  [2, 6, '100%', '4 / 2 questions ✓']
]) {
  Object.assign(counts, { target, skipped });
  drawGoal();
  assert.equal(counts['--answered'], position);
  assert.equal(goalCount.textContent, caption);
}
console.log('PASS daily goal marker, singular label and over-target totals');
