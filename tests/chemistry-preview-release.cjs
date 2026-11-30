// Static release checks for the shared Chemistry dataset and preview entry points.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = name => fs.readFileSync(path.resolve(__dirname, '..', name), 'utf8');
const context = { window: {} };
vm.runInNewContext(read('key-points-review-chemistry.js'), context);
const { CHEMISTRY_REVIEW_LESSONS: lessons, CHEMISTRY_PREVIEW_FIGURES: figures } = context.window;
const romans = 'i ii iii iv v vi vii viii ix x xi xii xiii xiv xv xvi xvii xviii xix xx'.split(' ');
assert(lessons.length > 0 && lessons.length % 4 === 0, 'Expected complete four-lesson batches.');
assert.equal(new Set(lessons.map(lesson => lesson.id)).size, lessons.length, 'Duplicate lesson ID.');

for (const [index, lesson] of lessons.entries()) {
  const body = lesson.new.body;
  const label = `Lesson ${index + 1} (${lesson.id})`;
  assert.equal(lesson.body, body, label);
  assert.equal(lesson.title, lesson.new.title, label);
  const examples = [...body.matchAll(/^Example \(([ivxlcdm]+)\)$/gm)].map(match => match[1]);
  assert(examples.length > 0, label);
  if (examples.length <= romans.length) assert.deepEqual(examples, romans.slice(0, examples.length), label);
  assert.equal(new Set(examples).size, examples.length, label);
  assert.equal((body.match(/^Solution$/gm) || []).length, examples.length, label);
  const [teaching, challenges] = body.split('\n\nCHALLENGE EXAMPLES\n\n');
  assert(challenges, label);
  assert.equal((challenges.match(/^Example /gm) || []).length, 2, label);
  if (index >= 16) {
    for (const section of teaching.split(/\n(?=\d+\. [A-Z])/)) {
      assert((section.match(/^Example /gm) || []).length >= 2, label);
    }
  }
  const check = body.split('QUICK UNDERSTANDING CHECK')[1];
  assert(check, label);
  assert.equal([...check.matchAll(/^\d+\.\s+(.+?)\s+Answer:\s+(.+)$/gm)].length, 5, label);
  for (const { anchor, html } of figures[lesson.id] || []) {
    assert.equal(body.split(anchor).length, 2, `${label}, figure anchor ${anchor}`);
    assert(html.includes('role="img"') && html.includes('<figcaption>'), label);
  }
}

const batchCount = lessons.length / 4;
const review = read('key-points-review-v2.html');
const dashboard = read('index.html');
const standaloneTemplate = read('chemistry-key-points-batches-1-3.html');
assert(review.includes(`Chemistry · Batches 1–${batchCount} (${lessons.length} lessons)`));
assert(review.includes(`Chemistry · Batches 1–${batchCount} · Choose a lesson`));
assert(dashboard.includes(`Batches 1–${batchCount} · Opens at Lesson ${lessons.length - 3}`));
assert(standaloneTemplate.includes('{% include_relative key-points-review-chemistry.js %}'));
console.log(`Chemistry preview verified: ${lessons.length} lessons across ${batchCount} batches.`);
