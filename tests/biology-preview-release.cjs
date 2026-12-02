const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const context = vm.createContext({ window: {} });
for (const file of ['key-points-review-biology.js', 'key-points-lesson-renderer.js']) {
  vm.runInContext(read(file), context, { filename: file });
}
const { BIOLOGY_REVIEW_LESSONS: lessons, BIOLOGY_PREVIEW_FIGURES: figures } = context.window;
const quickChecks = vm.runInContext('scienceQuickCheckItems', context);
const romans = 'i ii iii iv v vi vii viii ix x'.split(' ');
assert(lessons.length > 0);
assert.equal(lessons.length % 4, 0, 'Publish complete Biology batches.');
assert.equal(new Set(lessons.map(lesson => lesson.id)).size, lessons.length);

for (const lesson of lessons) {
  assert.equal(lesson.new.body, lesson.body, lesson.id);
  assert.equal(lesson.new.title, lesson.title, lesson.id);
  const [teaching, challenges] = lesson.body.split('\n\nCHALLENGE EXAMPLES\n\n');
  assert(challenges, lesson.id);
  const examples = Array.from(lesson.body.matchAll(/^Example \(([ivxlcdm]+)\)$/gm), match => match[1]);
  assert(examples.length >= 10, lesson.id);
  assert.equal(new Set(examples).size, examples.length, lesson.id);
  assert.deepEqual(examples.slice(0, 10), romans, lesson.id);
  assert.equal((lesson.body.match(/^Solution$/gm) || []).length, examples.length, lesson.id);
  for (const section of teaching.split(/\n(?=\d+\. [A-Z])/)) {
    assert((section.match(/^Example /gm) || []).length >= 2, lesson.id);
  }
  assert.equal((challenges.match(/^Example /gm) || []).length, 2, lesson.id);
  assert.equal(quickChecks(lesson.body).length, 5, lesson.id);
  const [glossary] = lesson.body.matchAll(/^DEFINITION OF TERMS\n([\s\S]+?)\n\nQUICK UNDERSTANDING CHECK$/gm);
  assert(glossary, lesson.id + ' glossary before quick check');
  const entries = glossary[1].split('\n');
  assert(entries.length >= 6, lesson.id + ' key terms');
  for (const entry of entries) {
    assert.match(entry, /^[^\n]+ — [^\n]+\.$/, lesson.id + ' glossary entry');
    assert.equal(entry.split(' — ').length, 2, lesson.id + ' glossary separator');
  }
  assert.equal(new Set(entries.map(entry => entry.split(' — ')[0])).size, entries.length, lesson.id + ' duplicate terms');
  assert(figures[lesson.id]?.length, lesson.id + ' figure required');
  for (const { anchor, html } of figures[lesson.id]) {
    assert.equal(lesson.body.split(anchor).length, 2, lesson.id + ' figure anchor');
    assert(/role="img" aria-label="[^"]+"/.test(html), lesson.id + ' figure label');
    assert(html.includes('<figcaption>'), lesson.id + ' figure caption');
  }
}
const review = read('key-points-review-v2.html');
for (const [, body] of review.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) new vm.Script(body);
assert(review.includes('key-points-review-biology.js?v='));
assert(review.includes(`<option value="biology">Biology · Batches 1–${lessons.length / 4} (${lessons.length} lessons)</option>`));
assert(review.includes("previewSubject==='biology'"));
console.log(`Biology preview verified: ${lessons.length} lessons across ${lessons.length / 4} batches.`);
