// Extended through 2025. Keep this entry point for existing audit commands.
// Run with the app served locally, following CONTENT-LOADING.md.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { chromium } = require('playwright');
const base = process.env.JAMB_TEST_URL || 'http://127.0.0.1:8001/';
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const manifest = JSON.parse(read('content-manifest.json')).subjects.physics;
const ctx = vm.createContext({ window: {}, QUESTION_BANK: { physics: [] } });
for (const file of manifest.scripts) vm.runInContext(read(file), ctx);
const topics = ctx.window.TEACH_TOPICS.physics;
const bank = ctx.QUESTION_BANK.physics.filter(q => q.year >= 2001 && q.year <= 2025);
const app = read('app.js');
const score = vm.runInContext('(' + app.match(/function isCorrect\(q, a\) \{[\s\S]*?\n  \}/)[0] + ')', ctx);
const groups = new Map();
assert.equal(bank.length, 1155);
for (const [index, q] of bank.entries()) {
  const year = index < 450 ? 2001 + Math.floor(index / 50) : index < 695 ? 2010 + Math.floor((index - 450) / 49) : index < 795 ? 2015 + Math.floor((index - 695) / 50) : 2017 + Math.floor((index - 795) / 40);
  const n = index < 450 ? index % 50 + 1 : index < 695 ? (index - 450) % 49 + 2 : index < 795 ? (index - 695) % 50 + 1 : (index - 795) % 40 + 1;
  assert.equal(q.id, 'physics-' + year + '-q' + n);
  assert.equal(q.year, year);
  assert.equal(q.paperQuestion, n);
  assert.equal(q.teachKey, q.id);
  const teach = ctx.window.TEACH_ME.physics[q.id];
  assert(teach, q.id);
  assert(!q.administrative);
  assert(topics.lessons[topics.of[q.id]]?.body, q.id);
  assert.equal(q.options.length, 4);
  const accepted = [q.answer, ...(q.alsoAccept || [])];
  assert(accepted.every(i => Number.isInteger(i) && q.options[i]), q.id);
  assert.equal(score(q, null), false);
  for (let i = 0; i < 4; i++) assert.equal(score(q, i), q.keyVerdict === 'noanswer' || accepted.includes(i), q.id);
  if (q.keyVerdict === 'multiple') assert(accepted.length > 1);
  if (['noanswer', 'multiple'].includes(q.keyVerdict)) assert(!teach.includes('The trap:'));
  if (q.keyVerdict === 'corrected') assert(q.answerNote && q.keyAnswer !== 'ABCD'[q.answer]);
  const group = topics.repeats[q.id];
  if (group) {
    if (!groups.has(group)) groups.set(group, new Set());
    groups.get(group).add(q.year);
  }
  if (q.diagram) assert(manifest.images.includes(q.diagram.match(/src="([^"]+)"/)[1]));
}
for (const [group, years] of groups) assert(years.size > 1, group);
assert(score(bank[77], 3) && !score(bank[77], 1));
assert(score(bank[233], 2) && score(bank[240], 3));
console.log('PASS 1155 dated records, Teach Me, lesson links, scoring and', groups.size, 'repeat groups');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox'] });
  try {
    for (const year of [0, 2001, 2002, 2003, 2004, 2005, 2006, 2007, 2008, 2009, 2010, 2011, 2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025]) {
      const context = await browser.newContext({viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true});
      await context.route('**/*', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
      // Same isolated student fixture as biology-live.cjs.
      await context.addInitScript(() => localStorage.setItem('jamb-access-v1', JSON.stringify({expires: new Date(Date.now() + 86400000).toISOString()})));
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      page.setDefaultTimeout(12000);
      const find = s => page.locator(s);
      await page.goto(base);
      await page.waitForFunction(() => navigator.serviceWorker.controller && window.JambContent?.manifest);
      await find('#studentName').fill('Physics QA');
      await find('#loginBtn').click();
      for (const choice of ['single','practice']) await find('.config-btn[data-value="' + choice + '"]').click();
      await find('#subjectSelect').selectOption('physics');
      if (!year) {
        await find('#jambTrickyBanner').click();
        for (const kind of ['none', 'multi']) {
          const count = bank.filter(q => !q.administrative && (kind === 'none' ? q.keyVerdict === 'noanswer' : q.alsoAccept?.length)).length;
          assert.match(await find('.tricky-subject[data-subject="physics"][data-kind="' + kind + '"]').innerText(), new RegExp(count + ' questions'));
        }
        await find('#jambTrickyClose').evaluate(e => e.click());
        await find('#jambTrapsBanner').click();
        await find('#trapSubjectSelect').selectOption('physics');
        await find('#jambTrapsBody .trap-text').filter({hasText: 'fluid column'}).first().waitFor({state:'attached'});
        await find('#jambTrapsClose').evaluate(e => e.click());
        await find('#jambBookletBanner').click();
        await find('#bkSubjectSelect').selectOption('physics');
        await find('#jambBookletBody .trap-q').filter({hasText:'The figure above shows forces'}).waitFor({state:'attached'});
        await find('#jambBookletClose').evaluate(e => e.click());
        console.log('PASS tricky counts, traps and corrected booklet choices');
        await find(':is(#jambKeyPointsBanner, #quickLessons):visible').click();
        await find('#kpSubjectSelect').selectOption('physics');
        await page.waitForFunction(() => document.querySelector('#kpTopicSelect').options.length >= 44);
        const lesson = topics.of['physics-2010-q49'];
        await find('#kpTopicSelect').selectOption(String(Object.keys(topics.lessons).indexOf(lesson)));
        await find('details[open] .kp-practice-btn[data-topic="' + lesson + '"]').evaluate(e => e.click());
        await find('.kp-inline-question').waitFor();
        const items = bank.filter(q => topics.of[q.id] === lesson);
        for (let i = 1; i < items.length && !(await find('.kp-inline-question').innerText()).includes('typical transistor current'); i++)
          await find('[data-kp-next]').evaluate(e => e.click());
        assert.match(await find('.kp-inline-question').innerText(), /typical transistor current/);
        await find('.kp-inline-answer[data-answer="3"]').evaluate(e => e.click());
        await find('.kp-inline-feedback').waitFor();
        console.log('PASS Key Points → transistor lesson → 2010 Q49 and feedback');
      } else {
        await find('#yearSelect').selectOption(String(year));
        await find('#questionCountSelect').selectOption('all');
        await find('#startBtn').click();
        const pills = find('#questionPills .pill');
        await pills.first().waitFor({state:'attached'});
        const visible = bank.filter(q => q.year === year && !q.administrative);
        assert.equal(await pills.count(), visible.length);
        assert.deepEqual(await pills.allTextContents(), visible.map((_, i) => String(i + 1)));
        assert.equal(await find('#questionNumberBadge').textContent(), 'Question 1 of ' + visible.length);
        const figures = bank.filter(q => q.year === year && q.diagram);
        for (const q of figures) {
          await pills.nth(visible.indexOf(q)).evaluate(e => e.click());
          const img = find('#diagramBox img');
          await img.scrollIntoViewIfNeeded();
          await img.evaluate(e => e.decode());
          assert(await img.evaluate((e, id) => e.src.includes(id + '.svg') && e.naturalWidth > 0 &&
            e.getBoundingClientRect().right <= innerWidth + 1 &&
            (id === 'physics-2021-q7'
              ? e.getBoundingClientRect().top >= document.querySelector('#questionText').getBoundingClientRect().bottom - 1
              : e.getBoundingClientRect().bottom <= document.querySelector('#questionText').getBoundingClientRect().top + 1), q.id), q.id);
        }
        assert(await page.evaluate(() => JambContent.isSaved('physics')));
        console.log('PASS', year, 'selector, saved package and', figures.length, 'figures');
        if (year === 2005 || year === 2010 || year === 2015 || year === 2020 || year === 2023) {
          await find('#optionsList .option-btn').nth(year === 2023 ? 1 : year === 2010 || year === 2020 ? 3 : 2).click();
          await context.setOffline(true);
          await page.reload();
          await find('#diagramBox img').evaluate(e => e.decode());
          assert.equal(await find('.option-btn.selected').count(), 1);
          await find('#aiExplainBtn').click();
          await find('#aiResponse .topic-lesson summary').evaluate(e => e.click());
          assert.match(await find('#aiResponse').innerText(), year === 2005 ? /arrow identifies the emitter/ : year === 2010 ? /Base current rises/ : year === 2020 ? /three quarter wavelengths/ : year === 2023 ? /resistors are in parallel/ : /cancel at X/);
          await find('#aiResponse .topic-lesson[open] .topic-body').waitFor();
          console.log('PASS offline diagram, answer, Teach Me and lesson');
        }
      }
      assert.deepEqual(errors, []);
      await context.close();
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
