const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const base = process.env.JAMB_TEST_URL || 'http://127.0.0.1:8001/';
const { biology: manifest } = require('../content-manifest.json').subjects;
const context = vm.createContext({ window: {}, QUESTION_BANK: { biology: [] } });
for (const file of manifest.scripts) {
  vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file });
}
const bank = context.QUESTION_BANK.biology;
const paper = bank.filter(question => question.year === 2010);
const topics = context.window.TEACH_TOPICS.biology;
const preview = context.window.BIOLOGY_REVIEW_LESSONS;
assert.equal(paper.length, 49);
assert.equal(manifest.lessons, 108);
assert.equal(Object.keys(topics.of).length, bank.length);
assert.equal(Object.keys(topics.lessons).join(','), preview.map(lesson => lesson.id).join(','));
assert.deepEqual(Array.from(paper, question => question.paperQuestion), Array.from({ length: 49 }, (_, index) => index + 2));
for (const question of bank) {
  assert.equal(question.teachKey, question.id);
  assert(topics.lessons[topics.of[question.teachKey]], question.id);
  assert(context.window.TEACH_ME.biology[question.teachKey], question.id);
}

async function run() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    args: ['--no-sandbox']
  });
  try {
    const student = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    await student.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
    await student.addInitScript(() => {
      // Exercise all lessons with the app's normal full-access UI in this browser fixture.
      localStorage.setItem('jamb-access-v1', JSON.stringify({ expires: new Date(Date.now() + 86400000).toISOString() }));
    });
    const warmup = await student.newPage();
    await warmup.goto(base);
    await warmup.waitForFunction(() => navigator.serviceWorker.controller);
    const page = await student.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base);
    await warmup.close();
    await page.waitForFunction(() => window.JambContent?.manifest && document.querySelector('#subjectSelect').options.length > 1);

    const openBiology = async () => {
      await page.locator('#jambKeyPointsBanner').click();
      await page.locator('#kpSubjectSelect').selectOption('biology');
      await page.waitForFunction(() => document.querySelector('#kpTopicSelect').options.length === 109);
    };
    const selectLesson = async index => {
      await page.locator('#kpTopicSelect').selectOption(String(index));
      const lesson = page.locator('#jambKeyPointsBody details[open] .kp-science-lesson');
      await lesson.waitFor();
      return lesson;
    };
    await openBiology();
    for (const [index, expected] of preview.entries()) {
      const lesson = await selectLesson(index);
      assert.equal(await lesson.getAttribute('data-lesson'), expected.id);
      const writtenExamples = expected.body.match(/^Example \([ivxlcdm]+\)$/gm) || [];
      assert(writtenExamples.length >= 10, expected.id);
      assert.equal(await lesson.locator('.kp-worked-example').count(), writtenExamples.length, expected.id);
      assert.equal(await lesson.locator('figure').count(), context.window.BIOLOGY_PREVIEW_FIGURES[expected.id].length, expected.id);
      assert(await lesson.locator('dl dt').count() >= 6, expected.id);
    }
    const studentLesson = await selectLesson(1);
    const comparison = await student.newPage();
    comparison.on('pageerror', error => errors.push(error.message));
    await comparison.goto(base + 'key-points-review-v2.html?subject=biology&lesson=2');
    const compareLesson = comparison.locator('#newText');
    await compareLesson.locator('.kp-definition-of-terms').waitFor({ state: 'attached' });
    for (const selector of ['.kp-worked-example', '.kp-definition-of-terms', 'figure']) {
      const markup = target => target.locator(selector).evaluateAll(elements => elements.map(element => element.outerHTML));
      assert.deepEqual(await markup(studentLesson), await markup(compareLesson), selector);
    }
    for (const selector of ['.kp-example-question', '.kp-example-solution']) {
      const color = target => target.locator(selector).first().evaluate(element => getComputedStyle(element).backgroundColor);
      assert.equal(await color(studentLesson), await color(compareLesson));
    }
    await comparison.locator('#previewPracticeBtn').click();
    await comparison.locator('#practicePanel [data-answer]').first().waitFor();
    assert.match(await comparison.locator('#practicePanel').innerText(), /Biology.*Topic Past Questions/s);
    await comparison.close();
    console.log('PASS 108 lesson selectors, worked examples, diagrams, glossaries and preview parity');

    await page.locator('details[open] .kp-quick-check-btn').click();
    for (let index = 0; index < 5; index++) {
      await page.locator('#physicsReveal').click();
      await page.locator('.kp-inline-feedback').waitFor();
      await page.locator('#physicsNext').click();
    }
    await page.locator('#physicsClose').click();
    const findTopicQuestion = async question => {
      const lessonId = topics.of[question.id];
      const expected = bank.filter(item => topics.of[item.id] === lessonId);
      const prompt = page.locator('.kp-inline-question');
      for (let i = 0; i < expected.length; i++) {
        if ((await prompt.innerText()).trim() === question.question) return;
        if (i < expected.length - 1) await page.locator('[data-kp-next]').click();
      }
      assert.fail(`Mapped question missing from lesson practice: ${question.id}`);
    };
    await page.locator('details[open] .kp-practice-btn').click();
    await findTopicQuestion(paper[1]);
    await page.locator('.kp-inline-answer[data-answer="3"]').click();
    assert.match(await page.locator('.kp-inline-feedback').innerText(), /B or D/);
    await page.locator('[data-kp-next]').click();
    await selectLesson(45);
    await page.locator('details[open] .kp-practice-btn').click();
    await findTopicQuestion(paper.find(question => question.paperQuestion === 23));
    await page.locator('.kp-inline-answer').first().click();
    assert.match(await page.locator('.kp-inline-feedback').innerText(), /Attempt credited/);
    assert.equal(await page.locator('.kp-inline-answer.correct, .kp-inline-answer.wrong').count(), 0);
    console.log('PASS five reveals, dated topic practice, alternate answer and neutral credit');

    const earLessonIndex = preview.findIndex(lesson => lesson.id === 'biology-ear-skin-nose-and-tongue');
    await selectLesson(earLessonIndex);
    await page.locator('details[open] .kp-practice-btn').click();
    await findTopicQuestion(bank.find(question => question.id === 'biology-2001-q22'));
    const ear = page.locator('.kp-inline-diagram img');
    await ear.evaluate(image => image.decode());
    assert(await ear.evaluate(image => Boolean(image.parentElement.nextElementSibling?.classList.contains('kp-inline-question'))));
    await page.locator('[data-kp-back]').click();
    console.log('PASS Biology diagrams marked above appear before the live lesson practice prompt');

    await page.waitForFunction(() => JambContent.isSaved('biology'));
    await student.setOffline(true);
    await page.reload();
    await page.waitForFunction(() => window.JambContent?.manifest && JambContent.isSaved('biology'));
    await page.locator('#subjectSelect').selectOption('biology');
    await openBiology();
    await selectLesson(106);
    await page.locator('details[open] .kp-practice-btn').click();
    const graph = page.locator('.kp-inline-diagram img');
    await graph.scrollIntoViewIfNeeded();
    await graph.evaluate(image => image.decode());
    await page.locator('#jambKeyPointsClose').click();

    await page.locator('#studentName').fill('Biology release check');
    await page.locator('#loginBtn').click();
    await page.locator('.config-btn[data-group="session"][data-value="single"]').click();
    await page.locator('.config-btn[data-group="mode"][data-value="practice"]').click();
    await page.locator('#subjectSelect').selectOption('biology');
    await page.locator('#yearSelect').selectOption('2010');
    await page.locator('#questionCountSelect').selectOption('all');
    await page.locator('#startBtn').click();
    await page.locator('#optionsList .option-btn').first().waitFor();
    for (const [index, question] of paper.entries()) {
      const stem = (await page.locator('#questionText').innerText()).replace(/\s+/g, ' ').trim();
      assert.equal(stem, question.question.replace(/\s+/g, ' ').trim(), question.id);
      const answer = question.alsoAccept?.[0] ?? question.answer;
      await page.locator('#optionsList .option-btn').nth(answer).click();
      if (question.diagram) {
        const diagram = page.locator('img[src*="past-questions/img/biology-2010-"]:visible');
        await diagram.scrollIntoViewIfNeeded();
        await diagram.evaluate(image => image.decode());
      }
      if (index === 0) {
        await page.reload();
        await page.locator('#optionsList .option-btn.selected').waitFor();
        await page.waitForFunction(() => window.JambContent?.manifest && !JambContent.isLoaded('biology'));
        await page.locator('#aiExplainBtn').click();
        await page.locator('#aiResponse .ai-text').waitFor();
        assert.match(await page.locator('#aiResponse .ai-text').innerText(), /cellulose/i);
        await page.locator('details.topic-lesson summary').click();
        await page.locator('details.topic-lesson .kp-definition-of-terms').waitFor();
        await page.locator('#aiPanelClose').click();
      }
      if (index < paper.length - 1) await page.locator('#nextBtn').click();
    }
    await page.locator('#submitBtn').click();
    await page.locator('#resultScore').waitFor();
    assert.equal(await page.locator('#resultScore').textContent(), '100%');
    assert.deepEqual(errors, []);
    console.log('PASS fresh offline start, resumed Teach Me, topic diagram, and all 49 Biology 2010 questions');

    await page.goto(base);
    await page.waitForFunction(() => window.JambContent?.manifest);
    await page.locator('.config-btn[data-group="session"][data-value="single"]').click();
    await page.locator('.config-btn[data-group="mode"][data-value="practice"]').click();
    await page.locator('#subjectSelect').selectOption('biology');
    await page.locator('#yearSelect').selectOption('2001');
    await page.locator('#questionCountSelect').selectOption('all');
    await page.locator('#startBtn').click();
    const pills = page.locator('#questionPills .pill');
    const count = manifest.years['2001'];
    assert.equal(count, 49);
    await pills.filter({ hasText: /^36$/ }).click();
    assert.equal(await page.locator('#questionNumberBadge').textContent(), 'Question 36 · 35/49 available');
    await pills.last().click();
    assert.equal(await page.locator('#questionNumberBadge').textContent(), 'Question 50 · 49/49 available');
    console.log('PASS Biology 2001 badge distinguishes printed labels from positions across the numbering jump');
  } finally {
    await browser.close();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
