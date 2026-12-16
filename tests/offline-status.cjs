const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.env.JAMB_TEST_URL || 'http://127.0.0.1:8001/';
(async () => {
  const executablePath = process.env.CHROMIUM_PATH || (require('node:fs').existsSync(chromium.executablePath()) ? chromium.executablePath() : '/usr/bin/chromium');
  const browser = await chromium.launch({ executablePath, args: ['--no-sandbox'] });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await context.route('**/*', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
    const page = await context.newPage(); const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    async function open() {
      await page.goto(base);
      await page.waitForFunction(() => window.JambContent?.manifest && document.querySelector('#subjectSelect').options.length > 1);
      await page.evaluate(async () => {
        await navigator.serviceWorker.ready;
        if (!navigator.serviceWorker.controller) await new Promise(resolve => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }));
      });
    }
    // Exercise a candidate policy only in an isolated test context. Production
    // checkout destinations must still be verified before enforcing it.
    if (process.env.JAMB_TEST_STRICT_CSP === '1') {
      await context.route(base, async route => {
        const response = await route.fetch();
        await route.fulfill({response, headers: {...response.headers(),
          'content-security-policy': "script-src 'self' blob: https://js.paystack.co; object-src 'none'; base-uri 'self'; script-src-attr 'none'"}});
      });
    }
    await open();
    assert.equal(await page.evaluate(() => document.querySelectorAll('script:not([src])').length), 0);
    assert.equal(await page.evaluate(async () => {
      const names = await caches.keys();
      for (const name of names.filter(n => n.startsWith('jamb-app-'))) {
        if (await (await caches.open(name)).match(new URL('startup-recovery.js?v=1', document.baseURI))) return true;
      }
      return false;
    }), true, 'Startup recovery must be precached');
    assert.equal(await page.evaluate(() => {
      const meta = document.querySelector('meta[http-equiv="Content-Security-Policy"]');
      return meta?.content.includes("object-src 'none'") && meta.content.includes("base-uri 'self'");
    }), true);
    console.log('PASS external recovery script is precached and baseline CSP is present');
    const blocked = await page.evaluate(async () => {
      const button = document.createElement('button');
      let executed = false;
      let normal = false;
      const eventName = 'securitypolicyviolation';
      const violations = [];
      const listener = e => violations.push(e.effectiveDirective);
      document.addEventListener(eventName, listener);
      window.__jambCspProbe = () => { executed = true; };
      button.setAttribute('onclick', 'window.__jambCspProbe()');
      button.addEventListener('click', () => { normal = true; });
      document.body.append(button);
      try {
        button.click();
        await new Promise(resolve => setTimeout(resolve, 200));
        return { executed, normal, violation: violations.includes('script-src-attr') };
      } finally {
        button.remove();
        delete window.__jambCspProbe;
        document.removeEventListener(eventName, listener);
      }
    });
    assert.deepEqual(blocked, { executed: false, normal: true, violation: true });
    console.log('PASS CSP blocks inline event handlers while normal listeners work');
    const baseBlocked = await page.evaluate(async () => {
      const original = document.baseURI;
      const element = document.createElement('base');
      element.href = 'https://example.invalid/';
      document.head.prepend(element);
      try { return document.baseURI === original; }
      finally { element.remove(); }
    });
    assert.equal(baseBlocked, true, 'Cross-origin base URL injection must be blocked');
    console.log('PASS CSP prevents cross-origin base URL redirection');
    if (process.env.JAMB_TEST_STRICT_CSP === '1') {
      const probe = await page.evaluate(async () => {
        const violations = [];
        const listener = e => violations.push(e.effectiveDirective);
        document.addEventListener('securitypolicyviolation', listener);
        const script = document.createElement('script');
        script.textContent = 'window.__strictInlineExecuted = true';
        document.head.append(script);
        try {
          await new Promise(resolve => setTimeout(resolve, 200));
          return {executed: window.__strictInlineExecuted === true,
            blocked: violations.includes('script-src-elem')};
        } finally {
          script.remove();
          delete window.__strictInlineExecuted;
          document.removeEventListener('securitypolicyviolation', listener);
        }
      });
      assert.deepEqual(probe, {executed:false, blocked:true});
      console.log('PASS candidate strict CSP blocks injected inline scripts');
    }
    await page.locator('#subjectSelect').selectOption('mathematics');
    assert.match(await page.locator('#subjectOfflineStatus').textContent(), /downloaded and saved for offline use/);
    assert.equal(await page.evaluate(() => JambContent.isSaved('mathematics')), false);
    assert.doesNotMatch(await page.locator('#subjectSelect option[value="mathematics"]').textContent(), /Saved offline/);
    // One downloaded file is insufficient: a subject must be complete.
    await page.evaluate(async () => {
      const m = JambContent.manifest; const f = m.subjects.mathematics.scripts[0];
      const key = new URL(f, document.baseURI).href + '?content=' + m.files[f].sha256;
      await (await caches.open('jamb-content-v1')).put(key, await fetch(key));
      await JambContent.refreshSaved();
    });
    assert.equal(await page.evaluate(() => JambContent.isSaved('mathematics')), false);
    console.log('PASS empty and partial downloads are not labelled saved');
    assert(await page.evaluate(() => JambContent.run('Prepare Mathematics', () => JambContent.ensure(['mathematics']))));
    await page.waitForFunction(() => JambContent.isSaved('mathematics'));
    assert.match(await page.locator('#subjectSelect option[value="mathematics"]').textContent(), /Saved offline/);
    assert.match(await page.locator('#subjectOfflineStatus').textContent(), /all available years/);
    assert.match(await page.locator('#comboSubject1 option[value="mathematics"]').textContent(), /Saved offline/);
    await page.locator('#subjectOfflineStatus').scrollIntoViewIfNeeded();
    await page.screenshot({ path: '/tmp/jamb-saved-offline-indicator.png' });
    console.log('PASS completed subject is marked in single-subject and combo pickers');
    await context.setOffline(true); await open();
    await page.locator('#subjectSelect').selectOption('mathematics');
    assert.equal(await page.evaluate(() => JambContent.isSaved('mathematics')), true);
    assert.match(await page.locator('#subjectOfflineStatus').textContent(), /Saved offline/);
    console.log('PASS saved status survives an offline reload');
    const file = await page.evaluate(async () => {
      const m = JambContent.manifest, f = m.subjects.mathematics.images[0];
      await (await caches.open('jamb-content-v1')).delete(new URL(f, document.baseURI).href + '?content=' + m.files[f].sha256);
      await JambContent.refreshSaved();
      return f;
    });
    assert.equal(await page.evaluate(() => JambContent.isSaved('mathematics')), false);
    assert.doesNotMatch(await page.locator('#subjectSelect option[value="mathematics"]').textContent(), /Saved offline/);
    console.log('PASS missing diagram removes saved status');
    await context.setOffline(false); await open();
    assert(await page.evaluate(() => JambContent.run('Restore package', () => JambContent.ensure(['mathematics']))));
    assert.equal(await page.evaluate(() => JambContent.isSaved('mathematics')), true);
    const originalHash = await page.evaluate(file => JambContent.manifest.files[file].sha256, file);
    await page.evaluate(async file => {
      JambContent.manifest.files[file].sha256 = 'f'.repeat(64);
      await JambContent.refreshSaved();
    }, file);
    assert.equal(await page.evaluate(() => JambContent.isSaved('mathematics')), false);
    console.log('PASS stale package version is not labelled saved');
    await page.evaluate(async ({ file, originalHash }) => {
      JambContent.manifest.files[file].sha256 = originalHash;
      await JambContent.refreshSaved();
    }, { file, originalHash });
    assert.equal(await page.evaluate(() => JambContent.isSaved('mathematics')), true);
    await page.evaluate(async () => {
      for (const name of await caches.keys()) {
        if (!name.startsWith('jamb-app-')) continue;
        await (await caches.open(name)).delete(new URL('index.html', document.baseURI));
      }
      await JambContent.refreshSaved();
    });
    assert.equal(await page.evaluate(() => JambContent.isSaved('mathematics')), false);
    assert.deepEqual(errors, []);
    console.log('PASS missing app shell removes offline-readiness status');
    await context.close();
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
