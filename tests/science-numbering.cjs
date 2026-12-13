// Serve the repository as described in CONTENT-LOADING.md.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.env.JAMB_TEST_URL || 'http://127.0.0.1:8001/';
const subjects = ['physics', 'biology', 'chemistry', 'mathematics'];
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox'] });
  try {
    for (const subject of subjects) {
      const context = await browser.newContext({ viewport: {width: 390, height: 844} });
      await context.route('**/*', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
      await context.addInitScript(() => localStorage.setItem('jamb-access-v1', JSON.stringify({expires: new Date(Date.now()+86400000).toISOString()})));
      const page = await context.newPage();
      const find = s => page.locator(s);
      page.setDefaultTimeout(15000);
      for (let year = 2010; year <= 2015; year++) {
        await page.goto(base);
        await page.waitForFunction(() => navigator.serviceWorker.controller && window.JambContent?.manifest);
        if (await find('#studentName').isVisible()) {
          await find('#studentName').fill('Numbering QA');
          await find('#loginBtn').click();
        }
        for (const choice of ['single','practice']) await find('.config-btn[data-value="' + choice + '"]').evaluate(b => b.click());
        await find('#subjectSelect').selectOption(subject);
        await find('#yearSelect').selectOption(String(year));
        await find('#questionCountSelect').selectOption('all');
        await find('#startBtn').evaluate(b => b.click());
        const pills = find('#questionPills .pill');
        await pills.first().waitFor({state:'attached'});
        const count = year === 2015 ? 50 : 49;
        assert.deepEqual(await pills.allTextContents(), Array.from({length: count}, (_, i) => String(i + 1)), subject + year);
        assert.equal(await find('#questionNumberBadge').textContent(), 'Question 1 of ' + count);
        const invalid = await page.evaluate(s => QUESTION_BANK[s].filter(q => !q.administrative).filter(q => /paper type|type of question paper/i.test(q.question)).length, subject);
        assert.equal(invalid, 0);
        if (year === 2010) {
          await find('#optionsList .option-btn').first().evaluate(e => e.click());
          await page.evaluate(() => {
            const key = 'jamb-active-paper-v1';
            const old = JSON.parse(sessionStorage.getItem(key));
            old.paperStart = 2;
            old.questions.forEach(q => q.paperNumber++);
            sessionStorage.setItem(key, JSON.stringify(old));
          });
          await context.setOffline(true);
          await page.reload();
          await find('.option-btn.selected').waitFor();
          assert.equal(await pills.first().textContent(), '1');
          assert.equal(await pills.last().textContent(), '49');
          await context.setOffline(false);
        }
        await page.evaluate(() => sessionStorage.removeItem('jamb-active-paper-v1'));
      }
      console.log('PASS', subject, '2010–15, first and last positions, legacy offline session');
      await context.close();
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
