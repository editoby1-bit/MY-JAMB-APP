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
    const now = Date.now();
    byId('localDate').textContent = new Date(now).toLocaleDateString('en-GB', {
      timeZone: 'Africa/Lagos', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'
    });
    byId('daysLeft').textContent = StudyPlan.countdown(now,
      byId('examStart').dateTime, byId('examEnd').dateTime);
    document.dispatchEvent(new Event('study-day'));
  }
  calendar();
  window.addEventListener('focus', calendar);
  setInterval(calendar, 60000);

  for (const trigger of ['examDetails', 'examCountdown']) {
    byId(trigger).addEventListener('click', () => byId('examDialog').showModal());
  }
  for (const dialog of home.querySelectorAll('dialog')) {
    dialog.querySelector('.close-dialog').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const {left, right, top, bottom} = dialog.getBoundingClientRect();
      if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dialog.close();
    });
  }

  const cards = byId('subjectCards');
  const subject = byId('subjectSelect');
  const more = byId('moreSubjects');
  const featured = ['english', 'mathematics', 'physics', 'chemistry', 'biology'];
  function highlightSubject() {
    const selected = byId('sessionTypeSelect').value === 'single' ? subject.value : '';
    for (const card of cards.children) card.classList.toggle('chosen', card.dataset.subject === selected);
  }
  function showSubjects() {
    const available = Array.from(subject.options, option => option.value).filter(Boolean);
    const recent = (cards.dataset.recent || '').split(',');
    const keys = [...new Set(['english', ...recent, ...featured, ...available])]
      .filter(key => available.includes(key));
    const focused = cards.contains(document.activeElement) ? document.activeElement.dataset.subject : '';
    cards.replaceChildren();
    for (const key of keys) {
      const count = window.JambContent?.manifest?.subjects?.[key]?.count;
      const card = document.createElement('button');
      card.dataset.subject = key;
      card.setAttribute('aria-controls', 'sessionSetup');
      card.innerHTML = '<strong></strong><small></small>' +
        '<svg class="corner" aria-hidden="true" viewBox="0 0 24 24"><path d="M5 19 19 5M6 5h13v13"/></svg>' +
        SubjectArt(key);
      card.querySelector('strong').textContent = key === 'crs' ? 'CRS' : key[0].toUpperCase() + key.slice(1);
      card.querySelector('small').textContent = count ? count.toLocaleString('en-NG') + ' questions' : 'Practise';
      card.addEventListener('click', () => configure(false, key));
      cards.append(card);
      if (focused === key) card.focus({preventScroll:true});
    }
    highlightSubject();
  }
  function configure(mock, key) {
    // Reuse the regular controls so validation, subject downloads and the
    // final Start button work identically for shortcuts and manual setup.
    const choose = value => home.querySelector('.config-btn[data-value="' + value + '"]').click();
    choose(mock ? 'combo' : 'single');
    choose(mock ? 'exam' : 'practice');
    if (mock) {
      byId('comboQCountSelect').value = 'standard';
      byId('durationSelect').value = '120';
    } else {
      byId('questionCountSelect').value = '10';
      subject.value = key || subject.value;
      subject.dispatchEvent(new Event('change'));
    }
    goToSection('sessionSetup');
  }
  byId('quickPractice').addEventListener('click', () => configure(false));
  byId('fullMock').addEventListener('click', () => configure(true));
  more.addEventListener('click', () => {
    const showAll = more.getAttribute('aria-expanded') !== 'true';
    more.setAttribute('aria-expanded', String(showAll));
    more.querySelector('span').textContent = showAll ? 'Show fewer' : 'All subjects';
    cards.classList.toggle('expanded', showAll);
  });
  byId('sessionTypeBtns').addEventListener('click', highlightSubject);
  subject.addEventListener('change', highlightSubject);
  document.addEventListener('subjects-ready', showSubjects);
  showSubjects();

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
  // Return the nav highlight to Home after the student scrolls back to the banner.
  window.addEventListener('scroll', () => {
    if (window.scrollY < 20 && home.classList.contains('active')) selectSection(home.id);
  }, {passive:true});
  function goToSection(id) {
    selectSection(id);
    if (id === home.id) {
      window.scrollTo(0, 0);
      return;
    }
    const section = byId(id);
    section.focus({ preventScroll: true });
    section.scrollIntoView({ block: 'start' });
  }
  for (const tab of home.querySelectorAll('[data-section]')) {
    tab.addEventListener('click', () => goToSection(tab.dataset.section));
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
  // Keep keyboard focus in the active study panel. Quiz dialogs keep their own controls.
  const panels = ['jambRepeat', 'jambTricky', 'jambBooklet', 'jambTraps',
    'jambGames', 'jambKeyPoints', 'jambDash', 'jambPaywall'];
  for (const name of panels) {
    const panel = byId(name === 'jambPaywall' ? name : name + 'Modal');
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
        panel.scrollTop = 0;
        panel.querySelector('.jqc-card, .jpw-card').scrollTop = 0;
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
