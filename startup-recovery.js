// A broken or stale main script must not silently leave all controls dead.
    window.addEventListener('load', () => {
      setTimeout(async () => {
        if (window.__myJambMainBooted) return;
        const key = 'my-jamb-boot-recovery-security-159';
        // One automatic repair, only when online and an old service worker
        // could be intercepting fresh scripts. Never delete downloaded content.
        try {
          if (navigator.onLine && navigator.serviceWorker?.controller &&
              sessionStorage.getItem(key) !== 'attempted') {
            sessionStorage.setItem(key, 'attempted');
            const path = new URL('./', location.href).href;
            const registrations = await navigator.serviceWorker.getRegistrations();
            await Promise.all(registrations.filter(reg => reg.scope === path).map(reg => reg.unregister()));
            // Preserve payment return parameters (including mismatches) and
            // other deep-link parameters so recovery can validate them.
            const destination = new URL('index.html', path);
            destination.search = location.search;
            destination.hash = location.hash;
            destination.searchParams.set('recover', 'security-159');
            location.replace(destination.href);
            return;
          }
        } catch (err) { console.warn('App repair unavailable', err); }
        if (document.getElementById('jambStartupError')) return;
        const warning = document.createElement('div');
        warning.id = 'jambStartupError';
        warning.setAttribute('role', 'alert');
        warning.style.cssText = 'position:fixed;z-index:15000;left:12px;right:12px;bottom:90px;background:#fff7e6;color:#162744;border:2px solid #e3a638;border-radius:14px;padding:14px;font:500 14px system-ui,sans-serif;box-shadow:0 4px 18px #0003';
        warning.innerHTML = '<strong>App controls did not finish loading.</strong><p style="margin:7px 0">Your saved questions are safe. Check your connection and reload the app.</p><button type="button" id="jambStartupRetry" style="background:#122646;color:white;border:0;border-radius:8px;padding:10px 16px">Reload app</button>';
        document.body.appendChild(warning);
        warning.querySelector('button').addEventListener('click', () => location.reload());
      }, 1200);
    });
