// Dashboard-only behaviour. Student data, exams and scores stay in app.js.
(() => {
  const byId = id => document.getElementById(id);
  const rail = byId('studyRail');
  const toggle = byId('drawerToggle');
  const profile = byId('profileBtn');
  const menu = byId('profileMenu');
  const home = byId('homeScreen');
  const narrow = matchMedia('(max-width: 65rem)');

  function calendar() {
    byId('localDate').textContent = new Date().toLocaleDateString('en-GB', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    });
  }
  calendar();
  window.addEventListener('focus', calendar);

  function profileOpen(open) {
    menu.hidden = !open;
    profile.setAttribute('aria-expanded', String(open));
  }
  profile.addEventListener('click', () => profileOpen(menu.hidden));
  byId('nameLink').addEventListener('click', () => byId('studentName').focus());
  document.addEventListener('click', event => {
    if (!profile.contains(event.target)) profileOpen(false);
  });
  document.addEventListener('focusin', event => {
    if (!profile.contains(event.target) && !menu.contains(event.target)) profileOpen(false);
  });

  function drawer(open) {
    rail.classList.toggle('open', open);
    byId('deskScrim').hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    for (const part of document.querySelectorAll('.desk-header,.desk-content,.phone-tabs')) {
      part.inert = open;
    }
    if (open) {
      profileOpen(false);
      byId('drawerClose').focus();
    } else if (narrow.matches) {
      toggle.focus({ preventScroll: true });
    }
  }
  toggle.addEventListener('click', () => drawer(true));
  narrow.addEventListener('change', () => drawer(false));
  byId('deskScrim').addEventListener('click', () => drawer(false));
  rail.addEventListener('click', event => {
    if (rail.classList.contains('open') && event.target.closest('a,button')) drawer(false);
  }, true);
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (rail.classList.contains('open')) drawer(false);
    if (!menu.hidden) {
      profileOpen(false);
      profile.focus();
    }
  });

  function selectSection(id) {
    for (const tab of home.querySelectorAll('[data-section]')) {
      if (tab.dataset.section === id) tab.setAttribute('aria-current', 'location');
      else tab.removeAttribute('aria-current');
    }
  }
  for (const tab of home.querySelectorAll('[data-section]')) {
    tab.addEventListener('click', () => {
      const id = tab.dataset.section;
      selectSection(id);
      if (id === home.id) {
        window.scrollTo(0, 0);
        return;
      }
      const section = byId(id);
      section.focus({ preventScroll: true });
      section.scrollIntoView({ block: 'start' });
    });
  }
  byId('quickLessons').addEventListener('click', () => byId('jambKeyPointsBanner').click());
  new MutationObserver(() => {
    if (home.classList.contains('active')) selectSection(home.id);
    else {
      drawer(false);
      profileOpen(false);
    }
    window.scrollTo({top: 0, behavior: 'instant'});
  }).observe(home, { attributes: true, attributeFilter: ['class'] });
  // Keep keyboard focus in the active study panel. Quiz and payment
  // dialogs keep their own navigation and confirmation behaviour.
  const panels = ['jambRepeat', 'jambTricky', 'jambBooklet', 'jambTraps',
    'jambGames', 'jambKeyPoints', 'jambDash'];
  for (const name of panels) {
    const panel = byId(name + 'Modal');
    const close = byId(name + 'Close');
    const title = panel.querySelector('h2');
    title.id = name + 'Heading';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-labelledby', title.id);
    let previous;
    new MutationObserver(() => {
      if (panel.classList.contains('hidden')) {
        if (home.classList.contains('active') && document.activeElement === document.body) {
          previous?.focus({preventScroll:true});
        }
      } else if (!panel.contains(document.activeElement)) {
        previous = document.activeElement;
        close.focus({preventScroll:true});
        panel.querySelector('.jqc-card').scrollTop = 0;
      }
    }).observe(panel, {attributes:true, attributeFilter:['class']});
    panel.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !event.defaultPrevented) close.click();
      if (event.key !== 'Tab') return;
      const items = [...panel.querySelectorAll('button, a[href], select, input, summary, [tabindex="0"]')]
        .filter(item => !item.disabled && item.getClientRects().length);
      const first = items[0], last = items[items.length-1];
      if (event.shiftKey ? event.target === first : event.target === last) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    });
  }
})();
