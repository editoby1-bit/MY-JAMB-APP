(() => {
  // Release marker is checked by the service worker before installing this shell.
  const JAMB_SHELL_RELEASE = 'integration-164';
  // Show Working mode constants
  const SW_SUBJECTS    = ['mathematics','physics','chemistry','economics','accounting'];
  const SW_SUBJECTS_LBL = { mathematics:'Mathematics', physics:'Physics', chemistry:'Chemistry', economics:'Economics', accounting:'Accounting' };
  const SK_SW_CREDITS  = 'jamb-sw-credits-v1';
  const SW_QUARTERLY   = 20; // Show Working snaps included with a JAMB pass (server: ALLOWANCE.jamb)
  // Snaps are counted on the server, one shared balance per pass, so every
  // phone on a pass (and My Exams App, for a Student Pass) draws from the
  // same 20. The pass's secret snap token is saved here; the count below is
  // just the last balance the server reported, for display.
  const SK_SNAP_TOKEN  = 'jamb-snap-token-v1';
  const MEA_SNAP_TOKEN = 'mea-snap-token-v1';
  const SNAP_API_URL   = 'https://editoby-api.vercel.app/api/mark';
  // Same Vercel project as My Exams App — /api/verify-payment and /api/teach
  // are shared across both apps.
  const API_BASE = 'https://editoby-api.vercel.app';
  const JAMB_PENDING_CHECKOUT = 'jamb-pending-checkout-v1';
  const JAMB_CHECKOUT_PREVIEW = 'jamb-server-checkout-preview-v1';
  const bootCheckoutParams = new URLSearchParams(window.location.search);
  let checkoutBusy = false;
  let recoveryInFlight = null;
  let checkoutReconciliation = null;
  const JAMB_CHECKOUT_HISTORY = 'jamb-checkout-history-v1';

  /* ════════ PASSAGE-GROUPED QUESTIONS ════════
     Comprehension / cloze content is stored in questions.js as ONE entry:
       { passageId:'eng-2001-p2', passageTitle:'Passage II', year:2001,
         instruction:'Read the passage and answer questions 6-10',
         passage:'…', questions:[ {question, options, answer, explanation}, … ] }
     It is flattened ONCE here into ordinary questions that each carry their
     passage (+ passageId/passagePart/passageSize), so Challenge Mode,
     dashboards and history keep working on flat arrays unchanged. Only
     selection (keep a passage's questions together and in order), rendering
     (show the passage), Teach Me (send the passage) and qHash need to know.
     Existing flat questions are untouched. */
  function normalizePassageBank(bank) {
    Object.keys(bank).forEach(subject => {
      const arr = bank[subject];
      if (!Array.isArray(arr) || !arr.some(e => e && Array.isArray(e.questions))) return;
      const flat = [];
      arr.forEach((entry, gi) => {
        if (!entry || !Array.isArray(entry.questions)) { flat.push(entry); return; }
        const pid = entry.passageId || `${subject}-passage-${gi}`;
        entry.questions.forEach((q, k) => flat.push({
          ...q,
          year: q.year ?? entry.year,
          passage: entry.passage,
          passageId: pid,
          passageTitle: entry.passageTitle || 'Passage',
          passageInstruction: entry.instruction || '',
          passagePart: k + 1,
          passageSize: entry.questions.length,
        }));
      });
      bank[subject] = flat;
    });
  }
  normalizePassageBank(QUESTION_BANK);

  // Splits a flat pool into selection units: a standalone question is a unit
  // of 1; all questions sharing a passageId form one unit, in passage order.
  function toUnits(pool) {
    const units = [], byId = new Map();
    pool.forEach(q => {
      if (!q.passageId) { units.push([q]); return; }
      let u = byId.get(q.passageId);
      if (!u) { u = []; byId.set(q.passageId, u); units.push(u); }
      u.push(q);
    });
    units.forEach(u => { if (u.length > 1) u.sort((a, b) => (a.passagePart || 0) - (b.passagePart || 0)); });
    return units;
  }

  // Picks up to `count` questions from already-ordered units without ever
  // splitting a passage: a passage is only taken if all its questions fit in
  // the slots left, so the requested count is never exceeded. If nothing fits
  // at all (count smaller than every passage), the first unit is trimmed.
  function fillFromUnits(units, count) {
    const out = [];
    for (const u of units) {
      if (out.length >= count) break;
      if (out.length + u.length <= count) out.push(...u);
    }
    if (!out.length && units.length) out.push(...units[0].slice(0, count));
    return out;
  }

  // Reviewed questions with several accepted options carry `alsoAccept`.
  // Always score through this, including the app's defective-question policy.
  function isCorrect(q, a) {
    // App policy: when no offered option is correct, credit any attempt.
    if (q.keyVerdict === 'noanswer') return a !== null && a !== undefined;
    return a !== null && a !== undefined &&
      (a === q.answer || (Array.isArray(q.alsoAccept) && q.alsoAccept.includes(a)));
  }

  // Past questions whose supplied answer key we checked and found wanting
  // carry keyVerdict ('corrected' | 'multiple' | 'none'), keyAnswer (the
  // key's letter) and answerNote (why). Shown under the explanation.
  // inTeach: already inside the Teach Me panel, so no pointer back to it.
  function keyCheckHtml(q, inTeach) {
    if (!q.keyVerdict || !q.answerNote) return '';
    const L = i => String.fromCharCode(65 + i);
    const all = [q.answer, ...(q.alsoAccept || [])].sort((a, b) => a - b).map(L);
    const right = all.join(' or ');
    const both = all.length === 2 ? `${all[0]} and ${all[1]} are both` : `${all.slice(0, -1).join(', ')} and ${all[all.length - 1]} are all`;
    // Wording allows for the error being a printing mistake in the answer
    // key in circulation rather than JAMB's own.
    const head = {
      corrected: `The answer key in circulation gives <strong>${escHtml(q.keyAnswer)}</strong>. That is an error, possibly a printing mistake, so we mark the correct answer: <strong>${right}</strong>.`,
      multiple:  `More than one option is correct here, so <strong>${both}</strong> marked right. (The answer key in circulation gives <strong>${escHtml(q.keyAnswer)}</strong>.)`,
      noanswer:  q.administrative ? `<strong>Original exam instruction.</strong> This item depends on the physical booklet issued in the exam, so it has no universal answer here. Any attempted answer receives credit.` : `<strong>No correct answer.</strong> None of the four options is correct, so whatever you chose, this question is not counted against you. Here is why, and what the right answer is:`,
      none:      `None of the options is fully correct. JAMB's answer is <strong>${escHtml(q.keyAnswer)}</strong>, so that is what scores in the exam and here, but it is not fully correct. Here is why:`,
      misprint:  `The printed question has a wording or printing problem. We mark the corrected reading: <strong>${right}</strong>.`,
      debatable: `This question needs careful reading. The marked answer is <strong>${right}</strong>; the note below explains its wording and context.`,
      pending: ` <strong>Answer review pending.</strong> The supplied key gives <strong>${escHtml(q.keyAnswer)}</strong>. It is used provisionally for scoring while this question is reviewed; the explanation below identifies the uncertainty.`,
    }[q.keyVerdict];
    if (!head) return '';
    return `<div class="key-check"><div class="key-check-title">⚖️ Answer check</div>`
      + `<p>${head}</p><p>${mathHtml(q.answerNote)}</p>`
      + (q.keyVerdict === 'none' ? `<p class="key-check-tip">Exam tip: when no option is exactly right, pick the one closest to the correct meaning; that is usually JAMB's answer.</p>` : '')
      + (inTeach ? '' : `<p class="key-check-teach">Because the answers conflict, this question needs a fuller explanation. Tap Teach Me to learn more. <button type="button" class="key-check-teach-btn">🧠 Teach Me: learn more</button></p>`)
      + `</div>`;
  }

  /* ── Repeated questions ──
     JAMB re-sets many past questions, word for word or with the options
     shuffled. Questions are grouped when their text (and passage, if any)
     match and they share at least three options. Reviewed content metadata
     can also link variants testing the same fact; the group's years show how
     often JAMB has set it. Built once, on first use, from the bank itself. */
  let repeatIndex = null; // subject -> Map(teachMeKey -> group)
  function repNorm(s) { return String(s || '').toLowerCase().replace(/<[^>]+>/g, '').replace(/[^a-z0-9]/g, ''); }
  function buildRepeatIndex() {
    repeatIndex = {};
    Object.keys(QUESTION_BANK).forEach(subject => {
      const arr = QUESTION_BANK[subject];
      if (!Array.isArray(arr)) return;
      const byText = new Map();
      const groupOf = new Map();
      const reviewed = window.TEACH_TOPICS?.[subject]?.repeats || {};
      arr.forEach(q => {
        if (!q || q.administrative || !q.question || !q.year) return;
        const variant = reviewed[q.id];
        const t = variant ? 'reviewed:' + variant : repNorm(q.question) + '|' + (q.passage ? repNorm(q.passage).slice(0, 80) : '');
        const opts = new Set((q.options || []).map(repNorm));
        let list = byText.get(t);
        if (!list) { list = []; byText.set(t, list); }
        let g = list.find(g => {
          if (variant) return true;
          let n = 0; opts.forEach(o => { if (g.opts.has(o)) n++; });
          return n >= Math.min(3, opts.size);
        });
        if (!g) { g = { opts, qs: [], reviewed: !!variant }; list.push(g); }
        g.qs.push(q);
        groupOf.set(teachMeKey(q), g);
      });
      repeatIndex[subject] = groupOf;
    });
  }
  function repeatGroup(q, subject) {
    if (!repeatIndex) buildRepeatIndex();
    return repeatIndex[subject]?.get(teachMeKey(q)) || null;
  }
  function repeatYears(g) { return [...new Set(g.qs.map(x => x.year))].sort((a, b) => a - b); }
  // "set 3 times between 2018 and 2020 (2018 twice, 2020)": every printing
  // counts, and a year that printed it more than once says so.
  function repeatSummary(g) {
    const years = repeatYears(g);
    const per = y => g.qs.filter(x => x.year === y).length;
    const times = n => n === 2 ? 'twice' : n + ' times';
    const point = g.reviewed ? 'tested this point' : 'set this question';
    if (years.length === 1) return `${point} <strong>${times(g.qs.length)} in the ${years[0]} paper</strong>`;
    const list = years.map(y => per(y) > 1 ? `${y} ${times(per(y))}` : String(y)).join(', ');
    return `${point} <strong>${times(g.qs.length)} between ${years[0]} and ${years[years.length - 1]}</strong> (${list})`;
  }
  function repeatHtml(q, subject) {
    const g = repeatGroup(q, subject);
    if (!g || g.qs.length < 2) return '';
    return `<div class="repeat-note">🔁 <strong>Repeated question:</strong> JAMB has ${repeatSummary(g)}. Questions that repeat are likely to come again, so make sure you master this one.</div>`;
  }
  // One question per repeated group, shown as first set (its earliest
  // appearance), most-repeated first, then oldest first.
  function mostRepeatedPool(subject) {
    if (!repeatIndex) buildRepeatIndex();
    const groups = [...new Set(repeatIndex[subject]?.values() || [])].filter(g => g.qs.length >= 2);
    const first = g => Math.min(...g.qs.map(x => x.year));
    groups.sort((a, b) => b.qs.length - a.qs.length || first(a) - first(b));
    return groups.map(g => g.qs.reduce((best, x) => (x.year < best.year ? x : best), g.qs[0]));
  }

  function groupAwarePick(pool, count) {
    return fillFromUnits(shuffle(toUnits(pool)), count);
  }

  // The pass's snap token: its own, or a My Exams App Student Pass's (same
  // origin storage) when access comes from there.
  function snapToken() {
    if (loadPref(SK_ACCESS)?.fromExamsApp) {
      const shared=loadPref('mea-access-v1');
      return shared?.source!=='demo' && Date.parse(shared?.expires)>Date.now() ? loadPref(MEA_SNAP_TOKEN) : null;
    }
    return loadPref(SK_SNAP_TOKEN);
  }
  function setSnapPass(token, left) {
    if (token) savePref(SK_SNAP_TOKEN, token);
    if (typeof left === 'number') setSWLeft(left);
  }
  function setSWLeft(n) {
    savePref(SK_SW_CREDITS, { n: Math.max(0, n) });
    document.querySelectorAll('#swCredits').forEach(b => { b.textContent = Math.max(0, n) + ' snaps left'; });
  }
  // Last balance the server reported (0 with no pass on this phone).
  function getSWCredits() {
    if (!snapToken()) return 0;
    const d = loadPref(SK_SW_CREDITS);
    return typeof d?.n === 'number' ? d.n : SW_QUARTERLY;
  }
  // Refreshes the balance from the server (it changes when another phone on
  // the pass uses a snap or tops up). Returns the balance, or null offline.
  async function syncSWCredits() {
    const token = snapToken();
    if (!token) return 0;
    try {
      const r = await fetch(SNAP_API_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ checkSnaps: true, snapToken: token }), signal: AbortSignal.timeout(10000) });
      const d = await r.json();
      if (typeof d.snapsLeft === 'number') { setSWLeft(d.snapsLeft); return d.snapsLeft; }
    } catch {}
    return null;
  }

  const storageKeys = {
    users: 'jamb-cbt-users-v3',
    currentUser: 'jamb-cbt-current-user-v3'
  };

  // ── New feature constants — defined at top so available throughout ──
  const SK_ACCESS     = 'jamb-access-v1';
  const SK_FREE       = 'jamb-free-v1';
  const SK_TIER       = 'jamb-tier-v1';
  const SK_AI_CREDITS = 'jamb-ai-credits-v1';
  const SK_CLASS       = 'jamb-class-v1';       // { classCode, name, pin } — this device's class membership
  const SK_CLASS_ADMIN = 'jamb-class-admin-v1'; // { classCode, adminSecret, schoolName } — teacher device only
  const JAMB_FREE_LIMIT = 10;
  // My JAMB App is sold as an "until your exam" pass. Keep JAMB_PASS_UNTIL
  // in sync with the same constant in editoby-api/api/verify-payment.js,
  // which decides the days actually granted.
  const JAMB_PASS_UNTIL = '2027-04-30'; // UTME date not announced yet; it won't be later than April
  // ₦2,499, not ₦2,499: Paystack adds a flat ₦100 fee from ₦2,499 up, so
  // this nets about ₦99 more per pass.
  const JAMB_PRICE      = 249900; // ₦2,499 in kobo
  const JAMB_EA_PRICE   = 200000; // ₦2,000 in kobo, first 100 students (counted by the server)
  const passUntilLabel  = () => new Date(JAMB_PASS_UNTIL + 'T12:00:00').toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
  const AI_QUARTERLY    = 100;
  const PAYSTACK_KEY    = 'pk_live_5d12ee2a90900116dc222107e059a06214c085ff';
  // 🔑 Replace above with pk_live_ key when Paystack approves

  function savePref(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}
  function loadPref(k,d=null){try{const v=localStorage.getItem(k);return v!==null?JSON.parse(v):d;}catch(e){return d;}}
  function hasLocalJambAccess(){const d=loadPref(SK_ACCESS);if(d?.fromExamsApp){const shared=loadPref('mea-access-v1');if (shared?.source==='school'){const seat=shared.schoolSeat, member=loadPref('mea-class-v1');if(!seat?.classCode||!seat?.name||seat.classCode!==member?.classCode||seat.name!==member?.name)return false;}return shared?.source!=='demo'&&Date.parse(shared?.expires)>Date.now()&&Date.parse(d.expires)>Date.now();}return !!(d?.expires&&new Date(d.expires)>new Date());}
  function checkAccess(){
    // Test-build enforcement only. Production retains compatibility with
    // existing passes, demos and My Exams App shared access during migration.
    return SIGNED_JAMB_ACCESS_REQUIRED ? hasVerifiedJambAccess() : hasLocalJambAccess();
  }
  function getFreeUsed(){return loadPref(SK_FREE)?.n||0;}
  function getFreeUsedCount(){return loadPref(SK_FREE)?.n||0;}
  function getCurrentQuarter(){const d=new Date();return `${d.getFullYear()}-Q${Math.ceil((d.getMonth()+1)/3)}`;}
  function getAICredits(){const d=loadPref(SK_AI_CREDITS);if(!d||d.quarter!==getCurrentQuarter()){savePref(SK_AI_CREDITS,{n:AI_QUARTERLY,quarter:getCurrentQuarter()});return AI_QUARTERLY;}return d.n;}
  // Every paid user (JAMB pass, Student Pass from My Exams App, school
  // bundle, demo code) gets unlimited Teach Me: each explanation is
  // generated once and cached for everyone, so usage can't grow the API
  // bill. The credit helpers stay for the record but never block a payer.
  function isPlusUser(){ return checkAccess(); }
  function useAICredit(){if(isPlusUser())return true;const c=getAICredits();if(c<=0)return false;savePref(SK_AI_CREDITS,{n:c-1,quarter:getCurrentQuarter()});return true;}
  function refundAICredit(){if(isPlusUser())return;const c=getAICredits();savePref(SK_AI_CREDITS,{n:c+1,quarter:getCurrentQuarter()});}
  function refreshChallengeBtn(){const btn=document.getElementById('jambChallengeBtn');if(!btn)return;if(state&&state.currentUser)btn.classList.remove('hidden');else btn.classList.add('hidden');}
  function refreshUpgradeBar(){
    const bar=document.getElementById('jambUpgradeBar');
    const txt=document.getElementById('jambUpgradeText');
    const card=document.getElementById('jambUpgradeCard');
    refreshExistingPassLink();
    if(!bar)return;
    if(checkAccess()){
      bar.classList.add('hidden');
      if(card) card.classList.add('hidden');
      return;
    }
    bar.classList.remove('hidden');
    if(card) card.classList.remove('hidden');
    if(txt){
      const used=getFreeUsedCount();
      const msgs=[
        `⚡ ${used} of 10 free sessions used — unlock everything till the exams, from ₦2,000`,
        `🧠 The only JAMB app where AI explains every answer — unlimited`,
        `🏆 Subscribe to challenge friends and unlock community quiz`,
        `📅 ${10-used} free session${10-used===1?'':'s'} remaining — upgrade anytime`,
      ];
      txt.textContent=msgs[Math.floor(Date.now()/30000)%msgs.length];
    }
  }

  const el = {
    homeScreen: document.getElementById('homeScreen'),
    quizScreen: document.getElementById('quizScreen'),
    resultScreen: document.getElementById('resultScreen'),
    studentName: document.getElementById('studentName'),
    loginBtn: document.getElementById('loginBtn'),
    currentStudentBox: document.getElementById('currentStudentBox'),
    sessionTypeSelect: document.getElementById('sessionTypeSelect'),
    singleSubjectWrap: document.getElementById('singleSubjectWrap'),
    comboConfig: document.getElementById('comboConfig'),
    subjectSelect: document.getElementById('subjectSelect'),
    comboSubject1: document.getElementById('comboSubject1'),
    comboSubject2: document.getElementById('comboSubject2'),
    comboSubject3: document.getElementById('comboSubject3'),
    comboQCountSelect: document.getElementById('comboQCountSelect'),
    modeSelect: document.getElementById('modeSelect'),
    questionCountSelect: document.getElementById('questionCountSelect'),
    yearSelect: document.getElementById('yearSelect'),
    yearField: document.getElementById('yearField'),
    durationSelect: document.getElementById('durationSelect'),
    startBtn: document.getElementById('startBtn'),
    switchUserBtn: document.getElementById('switchUserBtn'),
    resetProgressBtn: document.getElementById('resetProgressBtn'),
    statSessions: document.getElementById('statSessions'),
    statAverage: document.getElementById('statAverage'),
    statBest: document.getElementById('statBest'),
    statQuestions: document.getElementById('statQuestions'),
    historyTitle: document.getElementById('historyTitle'),
    historyList: document.getElementById('historyList'),
    // Sidebar
    sidebarStudent: document.getElementById('sidebarStudent'),
    sidebarMode: document.getElementById('sidebarMode'),
    timerDisplay: document.getElementById('timerDisplay'),
    progressText: document.getElementById('progressText'),
    progressBar: document.getElementById('progressBar'),
    questionPills: document.getElementById('questionPills'),
    pillsLabel: document.getElementById('pillsLabel'),
    subjectSwitcher: document.getElementById('subjectSwitcher'),
    subjectTabs: document.getElementById('subjectTabs'),
    submitBtn: document.getElementById('submitBtn'),
    // Quiz main
    questionNumberBadge: document.getElementById('questionNumberBadge'),
    questionSubjectMeta: document.getElementById('questionSubjectMeta'),
    subjectPositionTag: document.getElementById('subjectPositionTag'),
    questionText: document.getElementById('questionText'),
    diagramBox: document.getElementById('diagramBox'),
    optionsList: document.getElementById('optionsList'),
    toggleExplanationBtn: document.getElementById('toggleExplanationBtn'),
    explanationBox: document.getElementById('explanationBox'),
    prevBtn: document.getElementById('prevBtn'),
    nextBtn: document.getElementById('nextBtn'),
    backHomeBtn: document.getElementById('backHomeBtn'),
    // Result
    resultScore: document.getElementById('resultScore'),
    resultSummary: document.getElementById('resultSummary'),
    resultBreakdown: document.getElementById('resultBreakdown'),
    subjectBreakdown: document.getElementById('subjectBreakdown'),
    subjectBreakdownList: document.getElementById('subjectBreakdownList'),
    reviewBtn: document.getElementById('reviewBtn'),
    restartBtn: document.getElementById('restartBtn')
  };

  const state = {
    users: loadUsers(),
    currentUser: loadCurrentUser(),
    currentQuestions: [],
    swAssessments: new Map(), // Session-local results; never store photos.
    answers: [],
    currentIndex: 0,
    mode: 'practice',
    subject: '',
    subjects: [],
    student: '',
    reviewMode: false,
    showReviewExplanation: false,
    timerId: null,
    timeLeft: 0,
    chosenDurationMinutes: null,
    sessionType: 'single',
    paperYear: null,
    paperLength: 0,
    paperStart: 1,
    // Subject switching data
    subjectRanges: {} // { subjectName: { start, end } }
  };

  // Keep a live paper intact when the student refreshes the same browser tab.
  // Store stable question identities as well as the question snapshots, so an
  // updated question bank cannot silently substitute another question at Q15.
  const ACTIVE_PAPER_KEY = 'jamb-active-paper-v1';
  function clearActivePaper() {
    try { sessionStorage.removeItem(ACTIVE_PAPER_KEY); } catch (_) {}
  }
  function saveActivePaper() {
    if (!state.currentQuestions.length || state.reviewMode) return;
    try {
      sessionStorage.setItem(ACTIVE_PAPER_KEY, JSON.stringify({
        student: state.currentUser, questions: state.currentQuestions,
        answers: state.answers, index: state.currentIndex,
        swCompleted: state.currentQuestions.flatMap((q,i) => state.swAssessments.has(q) ? [i] : []),
        mode: state.mode, subject: state.subject, subjects: state.subjects,
        sessionType: state.sessionType, paperYear: state.paperYear,
        paperLength: state.paperLength, paperStart: state.paperStart,
        ranges: state.subjectRanges,
        duration: state.chosenDurationMinutes,
        deadline: state.mode === 'exam' ? Date.now() + state.timeLeft * 1000 : null
      }));
    } catch (_) { /* Storage may be unavailable; exam remains usable. */ }
  }
  function restoreActivePaper() {
    let saved;
    try { saved = JSON.parse(sessionStorage.getItem(ACTIVE_PAPER_KEY) || 'null'); } catch (_) { return false; }
    if (!saved || !Array.isArray(saved.questions) || !saved.questions.length ||
        !Array.isArray(saved.answers) || saved.answers.length !== saved.questions.length ||
        !saved.student || saved.student !== state.currentUser) return false;
    if (saved.mode === 'exam' && (!Number.isFinite(saved.deadline) || saved.deadline <= Date.now())) {
      clearActivePaper();
      return false;
    }
    state.currentQuestions = saved.questions;
    state.swAssessments = new Map();
    // Restore only completion indexes, never photos or assessment content.
    for (const idx of Array.isArray(saved.swCompleted) ? saved.swCompleted : []) {
      if (Number.isInteger(idx) && idx >= 0 && idx < saved.questions.length) state.swAssessments.set(saved.questions[idx], {dismissed:true});
    }
    state.answers = saved.answers;
    state.currentIndex = Math.max(0, Math.min(saved.questions.length - 1, Number(saved.index) || 0));
    state.mode = saved.mode;
    state.subject = saved.subject;
    state.subjects = saved.subjects || [];
    state.sessionType = saved.sessionType || 'single';
    // Older saved tests predate paper numbering; recover their selected year.
    state.paperYear = Number(saved.paperYear) || (state.sessionType === 'single'
      ? (Number(String(saved.subject || '').match(/JAMB (20\d{2})/)?.[1]) || null) : null);
    state.paperLength = Number(saved.paperLength) || 0;
    // Migrate saved sessions that previously began at printed Q2, even offline.
    if (state.paperYear && Number(saved.paperStart) === 2) {
      for (const q of state.currentQuestions) {
        if (Number.isInteger(q.paperNumber) && q.paperNumber >= 2) q.paperNumber--;
      }
    }
    state.paperStart = 1;
    state.subjectRanges = saved.ranges || {};
    state.chosenDurationMinutes = saved.duration;
    state.student = saved.student;
    state.reviewMode = false;
    state.timeLeft = saved.mode === 'exam' ? Math.max(1, Math.ceil((saved.deadline - Date.now()) / 1000)) : 0;
    el.sidebarStudent.textContent = state.student;
    el.sidebarMode.textContent = state.mode === 'exam'
      ? `Exam · ${state.chosenDurationMinutes} min` : 'Practice Mode';
    const isCombo = state.sessionType === 'combo' && state.subjects.length > 1;
    el.subjectSwitcher.classList.toggle('hidden', !isCombo);
    if (isCombo) buildSubjectSwitcher();
    buildQuestionPills();
    renderQuestion();
    showScreen('quiz');
    if (state.mode === 'exam') startTimer();
    return true;
  }

  // ─────────────────────────────────────────────────
  function init() {
    // Bind essential controls first: a failure in optional home widgets must
    // never prevent student login or starting a practice session.
    bindEvents();
    // Exposed only for startup diagnostics: confirms the main controls are bound.
    window.__myJambMainBooted = true;
    const steps = [
      ['subjects', populateSubjects],
      ['student', renderCurrentUser],
      ['stats', renderStats],
      ['history', renderHistory],
      ['session UI', syncSessionTypeUi],
      ['start button', syncStartButton],
      ['home', () => showScreen('home')],
      ['saved paper', restoreActivePaper],
      ['paywall', initPaywall],
      ['AI', initAIExplain],
      ['community', initCommunityQuiz],
      ['shared session', checkForSharedSession],
      ['challenge button', refreshChallengeBtn],
      ['upgrade bar', initUpgradeBar],
      ['started challenges', checkForStartedJambChallenges],
      ['challenge reminders', checkScheduledChallengeReminders]
    ];
    for (const [name, fn] of steps) {
      try { fn(); } catch (err) { console.error('My JAMB optional startup step failed:', name, err); }
    }
    setInterval(() => {
      if (!state.currentUser) return;
      try { checkForStartedJambChallenges(); } catch (err) { console.warn(err); }
      try { checkScheduledChallengeReminders(); } catch (err) { console.warn(err); }
    }, 45000);
  }

  function populateSubjects() {
    const subjects = Object.keys(QUESTION_BANK);
    // Single subject — no default, force conscious selection
    el.subjectSelect.innerHTML =
      '<option value="" disabled>— Select Subject —</option>' +
      subjects.map(s => `<option value="${escHtml(s)}">${fmt(s)}</option>`).join('');
    // Force browser to show placeholder — must set value after innerHTML
    el.subjectSelect.value = '';

    // Combo — English is always first fixed subject, no change needed
    const combo = subjects.filter(s => s !== 'english');
    const opts = combo.map(s => `<option value="${escHtml(s)}">${fmt(s)}</option>`).join('');
    [el.comboSubject1, el.comboSubject2, el.comboSubject3].forEach(sel => { sel.innerHTML = opts; });

    if (QUESTION_BANK['mathematics']) el.comboSubject1.value = 'mathematics';
    if (QUESTION_BANK['physics'])     el.comboSubject2.value = 'physics';
    if (QUESTION_BANK['chemistry'])   el.comboSubject3.value = 'chemistry';

    const total = subjects.reduce((sum, s) => sum + (JambContent.manifest?.subjects?.[s]?.count || QUESTION_BANK[s].length), 0);
    el.statQuestions.textContent = String(total);
    // Plan cards quote the live bank size, so it never goes stale.
    document.querySelectorAll('[data-qcount]').forEach(n => { n.textContent = String(total); });
    populateYears();
    refreshSavedSubjectLabels();
  }

  function refreshSavedSubjectLabels() {
    const selectors = [el.subjectSelect, el.comboSubject1, el.comboSubject2, el.comboSubject3,
      ...['kpSubjectSelect', 'trapSubjectSelect', 'bkSubjectSelect'].map(id => document.getElementById(id))];
    for (const select of selectors) for (const option of select?.options || []) {
      if (JambContent.manifest?.subjects[option.value]) {
        option.textContent = fmt(option.value) + (JambContent.isSaved(option.value) ? ' · Saved offline' : '');
      }
    }
    let note = document.getElementById('subjectOfflineStatus');
    if (!note) {
      note = document.createElement('p');
      note.id = 'subjectOfflineStatus';
      note.className = 'subject-offline-status';
      note.setAttribute('role', 'status');
      el.subjectSelect.insertAdjacentElement('afterend', note);
    }
    const subject = el.subjectSelect.value;
    note.hidden = !subject;
    const saved = subject && JambContent.isSaved(subject);
    note.classList.toggle('is-saved', !!saved);
    note.textContent = !subject ? '' : saved
      ? '✓ Saved offline — all available years, diagrams and study notes.'
      : 'When you start practice or an exam, this subject’s content will be downloaded and saved for offline use.';
  }

  // Year picker for single-subject sessions. Lists only the years that have
  // dated past-paper questions for the chosen subject; hidden when none do.
  // "All years" keeps today's behaviour (every question, mixed).
  function populateYears() {
    if (!el.yearSelect) return;
    const pool = QUESTION_BANK[el.subjectSelect.value] || [];
    const counts = JambContent.isLoaded(el.subjectSelect.value) ? {} : { ...(JambContent.manifest?.subjects?.[el.subjectSelect.value]?.years || {}) };
    if (JambContent.isLoaded(el.subjectSelect.value)) {
      pool.filter(q => !q.administrative).forEach(q => { if (q.year) counts[q.year] = (counts[q.year] || 0) + 1; });
    } else if (el.subjectSelect.value === 'commerce') {
      // The cached manifest includes one booklet-type item in each source
      // paper 2010–2017. These are never answerable in CBT practice.
      for (let y = 2010; y <= 2017; y++) {
        if (counts[y]) counts[y] = Math.max(0, counts[y] - 1);
      }
    }
    const years = Object.keys(counts).map(Number).sort((a, b) => b - a);
    const nRep = JambContent.isLoaded(el.subjectSelect.value) ? mostRepeatedPool(el.subjectSelect.value).length : (JambContent.manifest?.subjects?.[el.subjectSelect.value]?.repeats || 0);
    el.yearSelect.innerHTML = '<option value="all">All years (mixed)</option>' +
      (nRep ? `<option value="repeated">🔁 Most repeated questions · ${nRep}</option>` : '') +
      Object.keys(TRICKY).map(k => { const n = JambContent.isLoaded(el.subjectSelect.value) ? trickyPool(el.subjectSelect.value, k).length : (JambContent.manifest?.subjects?.[el.subjectSelect.value]?.tricky?.[k] || 0);
        return n ? `<option value="tricky-${k}">${TRICKY[k].icon} ${TRICKY[k].label} · ${n}</option>` : ''; }).join('') +
      years.map(y => `<option value="${y}">JAMB ${y} · ${counts[y]} questions</option>`).join('');
    el.yearSelect.value = 'all';
    el.yearField.classList.toggle('hidden', !years.length);
  }

  function bindEvents() {
    el.loginBtn.addEventListener('click', loginStudent);
    el.studentName.addEventListener('keydown', e => { if (e.key === 'Enter') loginStudent(); });
    el.startBtn.addEventListener('click', startSession);
    el.prevBtn.addEventListener('click', () => moveQuestion(-1));
    el.nextBtn.addEventListener('click', () => moveQuestion(1));
    el.submitBtn.addEventListener('click', finishQuiz);
    el.backHomeBtn.addEventListener('click', confirmExit);
    el.reviewBtn.addEventListener('click', enterReviewMode);
    el.restartBtn.addEventListener('click', () => showScreen('home'));
    el.resetProgressBtn.addEventListener('click', resetProgress);
    el.switchUserBtn.addEventListener('click', switchUser);
    // Config button groups
    document.querySelectorAll('.config-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const group = btn.dataset.group;
        document.querySelectorAll(`.config-btn[data-group="${group}"]`).forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const hiddenId = group === 'session' ? 'sessionTypeSelect' : 'modeSelect';
        const hidden = document.getElementById(hiddenId);
        if (hidden) hidden.value = btn.dataset.value;
        if (group === 'session') syncSessionTypeUi();
        if (group === 'mode') syncDurationUi();
        syncStartButton();
      });
    });

    // SW close button
    const swCloseBtn = document.getElementById('swCloseBtn');
    if (swCloseBtn) swCloseBtn.addEventListener('click', () => {
      const panel = document.getElementById('showWorkingPanel');
      if (panel) panel.classList.add('hidden');
    });

    // Main "Snap My Working" button (it had no handler, so only the lock
    // bar's Snap button worked).
    document.getElementById('swSnapBtn')?.addEventListener('click', () => triggerSWSnap(false));
    document.getElementById('swProceedBtn')?.addEventListener('click', swProceed);
    // The chosen photo goes to handleSWFile (this was never wired either, so
    // a snapped photo was silently dropped).
    document.getElementById('swFileInput')?.addEventListener('change', handleSWFile);
    document.getElementById('swGalleryBtn')?.addEventListener('click', () => triggerSWSnap(true));
    document.getElementById('swGalleryInput')?.addEventListener('change', handleSWFile);

    // SW lock bar snap button
    const swLockSnapBtn = document.getElementById('swLockSnapBtn');
    if (swLockSnapBtn) swLockSnapBtn.addEventListener('click', () => {
      const panel = document.getElementById('showWorkingPanel');
      if (panel) panel.classList.remove('hidden');
      triggerSWSnap();
    });

    el.modeSelect.addEventListener('change', () => { syncDurationUi(); syncStartButton(); });
    el.subjectSelect.addEventListener('change', () => { populateYears(); syncStartButton(); refreshSavedSubjectLabels(); });
    el.sessionTypeSelect.addEventListener('change', syncSessionTypeUi);
    el.toggleExplanationBtn.addEventListener('click', toggleReviewExplanation);
    // New features
    const shareBtn = document.getElementById('shareResultBtn');
    if (shareBtn) shareBtn.addEventListener('click', shareJambResult);
    const challengeBtn = document.getElementById('jambChallengeBtn');
    if (challengeBtn) challengeBtn.addEventListener('click', openJambChallenge);
  }

  // ─── SESSION START ────────────────────────────────
  function loginStudent() {
    const name = normalizeName(el.studentName.value);
    if (!name) { alert('Enter a student name to continue.'); return; }
    if (!state.users[name]) state.users[name] = { history: [] };
    state.currentUser = name;
    saveUsers(state.users);
    saveCurrentUser(name);
    renderCurrentUser();
    renderStats();
    renderHistory();
    checkForStartedJambChallenges();
    checkScheduledChallengeReminders();
    void recoverServerJambCheckout();
  }

  let sessionStarting = false;
  async function startSession() {
    if (sessionStarting) return;
    sessionStarting = true;
    try {
      if (!state.currentUser) {
        loginStudent();
        if (!state.currentUser) return;
      }

      // Validate all selections with gentle popups
      const sessionType = document.getElementById('sessionTypeSelect')?.value || '';
      const mode        = document.getElementById('modeSelect')?.value || '';
      const subject     = el.subjectSelect?.value || '';

      if (!sessionType) {
        showGentlePopup('👇 Please select a Session Type first', document.getElementById('sessionTypeBtns'));
        return;
      }
      if (!mode) {
        showGentlePopup('👇 Please select a Mode first', document.getElementById('modeBtns'));
        return;
      }
      if (sessionType === 'single' && !subject) {
        showGentlePopup('👇 Please select a Subject first', el.subjectSelect);
        return;
      }

      // Paywall check
      if (!checkAccess()) {
        const used = getFreeUsed();
        if (used >= JAMB_FREE_LIMIT) {
          showPaywall('trial');
          return;
        }

      }

      const subjects = sessionType === 'combo'
        ? ['english', el.comboSubject1.value, el.comboSubject2.value, el.comboSubject3.value]
        : [subject];
      if (!await prepareContent(subjects, `Preparing ${sessionType === 'combo' ? 'your subjects' : fmt(subject)}…`)) return;

      state.sessionType = el.sessionTypeSelect.value;
      state.mode = el.modeSelect.value;
      state.reviewMode = false;
      state.showReviewExplanation = false;
      state.currentIndex = 0;
      state.student = state.currentUser;

      const selection = state.sessionType === 'combo'
        ? buildComboSession()
        : buildSingleSession();

      if (!selection || !selection.questions.length) {
        alert('No questions available for the selected setup.');
        return;
      }

      if (!checkAccess()) savePref(SK_FREE, { n: getFreeUsed() + 1 });
      state.currentQuestions = selection.questions;
      state.swAssessments = new Map();
      state.answers = new Array(state.currentQuestions.length).fill(null);
      state.subject = selection.sessionLabel;
      state.subjects = selection.subjects;
      state.subjectRanges = selection.subjectRanges || {};
      state.paperYear = selection.paperYear ?? null;
      state.paperLength = selection.paperLength || 0;
      state.paperStart = selection.paperStart || 1;
      state.chosenDurationMinutes = getChosenDurationMinutes(state.currentQuestions.length, state.mode);
      state.timeLeft = state.mode === 'exam' ? state.chosenDurationMinutes * 60 : 0;

      if (state.timerId) { clearInterval(state.timerId); state.timerId = null; }
      if (state.mode === 'exam') startTimer();
      if (state.mode === 'showworking') { showSWIntroBanner(); syncSWCredits(); }

      el.sidebarStudent.textContent = state.student;
      el.sidebarMode.textContent = state.mode === 'exam'
        ? `Exam · ${state.chosenDurationMinutes} min`
        : 'Practice Mode';

      // Show/hide subject switcher
      const isCombo = state.sessionType === 'combo' && state.subjects.length > 1;
      el.subjectSwitcher.classList.toggle('hidden', !isCombo);
      if (isCombo) buildSubjectSwitcher();

      clearActivePaper();
      buildQuestionPills();
      renderQuestion();
      showScreen('quiz');
    } finally { sessionStarting = false; }
  }

  function buildSingleSession() {
    const subject = el.subjectSelect.value;
    const yearVal = el.yearSelect ? el.yearSelect.value : 'all';
    const countValue = el.questionCountSelect.value;
    if (yearVal && yearVal.startsWith('keypoint-')) {
      const topic = yearVal.slice(9);
      const pool = keyPointPool(subject, topic);
      const n = countValue === 'all' ? pool.length : Math.min(Number(countValue), pool.length);
      const questions = groupAwarePick(pool, n).map(q => ({ ...q, sourceSubject: subject }));
      return { questions, subjects: [subject], sessionLabel: `${fmt(subject)} · Topic practice`, subjectRanges: { [subject]: { start: 0, end: questions.length - 1 } } };
    }
    if (yearVal === 'repeated') {
      // Most-repeated first, in that order: the questions JAMB sets most often.
      const rep = mostRepeatedPool(subject);
      const n = countValue === 'all' ? rep.length : Math.min(Number(countValue), rep.length);
      const questions = rep.slice(0, n).map(q => ({ ...q, sourceSubject: subject }));
      return {
        questions,
        subjects: [subject],
        sessionLabel: `${fmt(subject)} · Most repeated`,
        subjectRanges: { [subject]: { start: 0, end: questions.length - 1 } }
      };
    }
    if (yearVal === 'booklet') {
      const all = bookletPool(subject);
      const n = countValue === 'all' ? all.length : Math.min(Number(countValue), all.length);
      const questions = groupAwarePick(all, n).map(q => ({ ...q, sourceSubject: subject }));
      return {
        questions,
        subjects: [subject],
        sessionLabel: `${fmt(subject)} · Wrong answers in circulation`,
        subjectRanges: { [subject]: { start: 0, end: questions.length - 1 } }
      };
    }
    if (yearVal && yearVal.startsWith('traps-')) {
      const topic = yearVal.slice(6);
      const all = trapPool(subject, topic);
      const n = countValue === 'all' ? all.length : Math.min(Number(countValue), all.length);
      const questions = groupAwarePick(all, n).map(q => ({ ...q, sourceSubject: subject }));
      return {
        questions,
        subjects: [subject],
        sessionLabel: `${fmt(subject)} · Exam Traps`,
        subjectRanges: { [subject]: { start: 0, end: questions.length - 1 } }
      };
    }
    if (yearVal && yearVal.startsWith('tricky-')) {
      const kind = yearVal.slice(7);
      const all = trickyPool(subject, kind);
      const n = countValue === 'all' ? all.length : Math.min(Number(countValue), all.length);
      const questions = groupAwarePick(all, n).map(q => ({ ...q, sourceSubject: subject }));
      return {
        questions,
        subjects: [subject],
        sessionLabel: `${fmt(subject)} · ${TRICKY[kind].label}`,
        subjectRanges: { [subject]: { start: 0, end: questions.length - 1 } }
      };
    }
    const year = yearVal && yearVal !== 'all' ? Number(yearVal) : null;
    const pool = year ? QUESTION_BANK[subject].filter(q => Number(q.year) === year && !q.administrative) : QUESTION_BANK[subject].filter(q => !q.administrative);
    const count = countValue === 'all' ? pool.length : Math.min(Number(countValue), pool.length);
    // A whole year's paper is served in the paper's own order, like sitting
    // the real exam; any other selection is shuffled (passages kept whole).
    const picked = year
      ? fillFromUnits(toUnits(pool), count)
      : groupAwarePick(pool, count);
    // Number the academic paper before sampling. Keep printed IDs for provenance.
    const paperStart = 1;
    const positions = year ? new Map(pool.map((q, i) => [q, academicNumber(pool, i)])) : null;
    const questions = picked.map(q => ({
      ...q, sourceSubject: subject,
      ...(positions ? { paperNumber: positions.get(q) ??
          (paperStart + pool.findIndex(x => x.question === q.question)) } : {})
    }));
    return {
      questions, paperYear: year, paperLength: year ? pool.length : 0,
      paperStart,
      subjects: [subject],
      sessionLabel: year ? `${fmt(subject)} · JAMB ${year}` : fmt(subject),
      subjectRanges: { [subject]: { start: 0, end: questions.length - 1 } }
    };
  }

  function buildComboSession() {
    const chosen = [el.comboSubject1.value, el.comboSubject2.value, el.comboSubject3.value].filter(Boolean);
    const unique = [...new Set(chosen)];
    if (unique.length !== 3) {
      alert('Choose 3 different subjects for the full JAMB combination.');
      return null;
    }

    const countVal = el.comboQCountSelect ? el.comboQCountSelect.value : 'standard';
    const isStandard = countVal === 'standard';
    const engCount = isStandard ? 60 : parseInt(countVal);
    const otherCount = isStandard ? 40 : parseInt(countVal);

    const allSubjects = ['english', ...unique];
    const subjectRanges = {};
    let offset = 0;
    let allQuestions = [];

    const enPool = QUESTION_BANK.english.filter(q => !q.administrative);
    const enQs = groupAwarePick(enPool, Math.min(engCount, enPool.length)).map(q => ({ ...q, sourceSubject: 'english' }));
    subjectRanges['english'] = { start: offset, end: offset + enQs.length - 1 };
    offset += enQs.length;
    allQuestions.push(...enQs);

    unique.forEach(subject => {
      const pool = QUESTION_BANK[subject].filter(q => !q.administrative);
      const qs = groupAwarePick(pool, Math.min(otherCount, pool.length)).map(q => ({ ...q, sourceSubject: subject }));
      subjectRanges[subject] = { start: offset, end: offset + qs.length - 1 };
      offset += qs.length;
      allQuestions.push(...qs);
    });

    return {
      questions: allQuestions,
      subjects: allSubjects,
      sessionLabel: allSubjects.map(fmt).join(' + '),
      subjectRanges
    };
  }

  // ─── SUBJECT SWITCHER ─────────────────────────────
  function buildSubjectSwitcher() {
    el.subjectTabs.innerHTML = '';
    state.subjects.forEach(subject => {
      const range = state.subjectRanges[subject];
      const total = range ? (range.end - range.start + 1) : 0;
      const answered = range
        ? state.answers.slice(range.start, range.end + 1).filter(a => a !== null).length
        : 0;

      const btn = document.createElement('button');
      btn.className = 'subject-tab-btn';
      btn.dataset.subject = subject;
      btn.innerHTML = `<span>${fmt(subject)}</span><span class="subject-tab-count">${answered}/${total}</span>`;
      btn.addEventListener('click', () => jumpToSubject(subject));
      el.subjectTabs.appendChild(btn);
    });
    syncSubjectTabs();
  }

  function updateSubjectSwitcherCounts() {
    if (el.subjectSwitcher.classList.contains('hidden')) return;
    const btns = el.subjectTabs.querySelectorAll('.subject-tab-btn');
    btns.forEach(btn => {
      const subject = btn.dataset.subject;
      const range = state.subjectRanges[subject];
      if (!range) return;
      const total = range.end - range.start + 1;
      const answered = state.answers.slice(range.start, range.end + 1).filter(a => a !== null).length;
      const countEl = btn.querySelector('.subject-tab-count');
      if (countEl) countEl.textContent = `${answered}/${total}`;
    });
    syncSubjectTabs();
  }

  function jumpToSubject(subject) {
    const range = state.subjectRanges[subject];
    if (!range) return;
    state.currentIndex = range.start;
    renderQuestion();
    syncSubjectTabs();
  }

  function syncSubjectTabs() {
    const current = state.currentQuestions[state.currentIndex];
    if (!current) return;
    const currentSubject = current.sourceSubject;
    const btns = el.subjectTabs.querySelectorAll('.subject-tab-btn');
    btns.forEach(btn => {
      btn.classList.toggle('active', btn.dataset.subject === currentSubject);
    });
  }

  // ─── TIMER ────────────────────────────────────────
  function getChosenDurationMinutes(count, mode) {
    if (mode !== 'exam') return 0;
    const raw = el.durationSelect.value;
    if (raw === 'auto') return count;
    return Math.max(1, Number(raw) || count);
  }

  function startTimer() {
    updateTimerDisplay();
    state.timerId = setInterval(() => {
      state.timeLeft -= 1;
      updateTimerDisplay();
      if (state.timeLeft <= 0) {
        clearInterval(state.timerId);
        state.timerId = null;
        finishQuiz(true);
      }
    }, 1000);
  }

  function updateTimerDisplay() {
    const t = Math.max(state.timeLeft, 0);
    const m = Math.floor(t / 60);
    const s = t % 60;
    el.timerDisplay.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    el.timerDisplay.classList.toggle('urgent', state.mode === 'exam' && t < 300 && t > 0);
  }

  // ─── PILLS ────────────────────────────────────────
  // Remove the opening booklet slot, while preserving unrelated source gaps.
  function academicNumber(bank, index) {
    const printed = bank[index]?.paperQuestion;
    return Number.isInteger(printed) ? printed - (bank[0]?.paperQuestion === 2 ? 1 : 0) : index + 1;
  }

  function originalPaperNumber(idx) {
    const q = state.currentQuestions[idx];
    if (state.sessionType !== 'single' || !state.paperYear ||
        Number(q?.year) !== Number(state.paperYear)) return null;
    if (Number.isInteger(q.paperNumber) && q.paperNumber > 0) return q.paperNumber;
    const bank = (QUESTION_BANK[state.subjects?.[0]] || []).filter(item =>
      !item.administrative && Number(item.year) === Number(state.paperYear));
    const pos = bank.findIndex(item => q.id ? item.id === q.id :
      item.question === q.question && item.options?.join('|') === q.options?.join('|'));
    return pos < 0 ? null : academicNumber(bank, pos);
  }

  function buildQuestionPills() {
    el.questionPills.innerHTML = '';
    // If combo, show label; else show "Questions"
    el.pillsLabel.textContent = state.sessionType === 'combo' ? 'All Questions' : 'Questions';

    state.currentQuestions.forEach((_, idx) => {
      const btn = document.createElement('button');
      btn.className = 'pill';
      btn.textContent = String(originalPaperNumber(idx) ?? (idx + 1));
      btn.title = `Question ${originalPaperNumber(idx) ?? (idx + 1)}${state.currentQuestions[idx].sourceSubject ? ' — ' + fmt(state.currentQuestions[idx].sourceSubject) : ''}`;
      btn.addEventListener('click', () => {
        state.currentIndex = idx;
        renderQuestion();
      });
      el.questionPills.appendChild(btn);
    });
    syncPills();
  }

  function syncPills() {
    [...el.questionPills.children].forEach((pill, idx) => {
      pill.classList.toggle('current', idx === state.currentIndex);
      pill.classList.toggle('answered', state.answers[idx] !== null);
    });
  }

  // ─── RENDER QUESTION ─────────────────────────────
  function renderQuestion() {
    const q = state.currentQuestions[state.currentIndex];
    if (!state.reviewMode) saveActivePaper();
    if (!q) return;

    // Show AI explain button only in Practice mode or when reviewing past
    // results — never during a live, timed Exam Mode session, so it can't
    // be used to see the answer to a question you're being tested on.
    // Full Explain This in Practice Mode or when reviewing results; a small,
    // inert teaser during a live Exam Mode session; nothing if not logged in.
    if (!checkAccess()) hideAIButton();
    else if (state.mode === 'practice' || state.reviewMode) showAIButton();
    else showAITeaserButton();

    // Restore a completed assessment on rerender/revisit; only supported
    // questions in an active Show Working session need to be assessed.
    renderSWPanel(q);

    const printedNo = originalPaperNumber(state.currentIndex);
    const selectionSize = state.currentQuestions.length;
    const isFullSelection = state.paperYear && state.paperLength === selectionSize;
    const expectedLast = state.paperLength;
    const lastPrinted = isFullSelection ? originalPaperNumber(selectionSize - 1) : null;
    const hasNumberingGaps = isFullSelection && lastPrinted != null && lastPrinted !== expectedLast;
    el.questionNumberBadge.textContent = printedNo != null
      ? (isFullSelection && !hasNumberingGaps
        ? `Question ${printedNo} of ${expectedLast}`
        : `Question ${printedNo} · ${state.currentIndex + 1}/${selectionSize} ${hasNumberingGaps ? 'available' : 'selected'}`)
      : `Question ${state.currentIndex + 1} of ${state.currentQuestions.length}`;
    // In lesson practice, use the app's established repeat index, which
    // checks the complete loaded subject bank and handles reordered options.
    let yearsLabel = q.year ? String(q.year) : '';
    if (el.yearSelect?.value?.startsWith('keypoint-')) {
      const subject = q.sourceSubject || state.subject;
      const group = repeatGroup(q, subject);
      if (group?.qs?.length > 1) yearsLabel = repeatYears(group).join(' · ');
    }
    el.questionSubjectMeta.textContent = fmt(q.sourceSubject || state.subject) + (yearsLabel ? ' · JAMB ' + yearsLabel : '');

    // Subject position indicator (e.g. "Q6 of 40 in Physics")
    const range = state.subjectRanges[q.sourceSubject];
    if (range && el.subjectPositionTag) {
      const posInSubject = state.currentIndex - range.start + 1;
      const totalInSubject = range.end - range.start + 1;
      el.subjectPositionTag.textContent = `${posInSubject} / ${totalInSubject} in ${fmt(q.sourceSubject)}`;
      el.subjectPositionTag.classList.remove('hidden');
    } else if (el.subjectPositionTag) {
      el.subjectPositionTag.classList.add('hidden');
    }
    renderPassage(q);
    el.questionText.innerHTML = ['accounting','economics'].includes(q.sourceSubject || state.subject) ? accountingFinancialQuestionHtml(q.question) : mathHtml(q.question).replace(/\n/g, '<br>');

    const hasDiagram = Boolean(q.diagram);
    el.diagramBox.classList.toggle('hidden', !hasDiagram);
    el.diagramBox.innerHTML = hasDiagram ? ((q.sourceSubject || state.subject) === 'economics' ? economicsVectorDiagram(q.diagram) : q.diagram) : '';
    // Respect the original question's spatial reference. The markup places
    // the diagram after the question by default, but "graph above" requires
    // the diagram to precede the question. Restore default for "below".
    if (hasDiagram && /\b(?:graph|diagram|figure|chart|table|curves?|illustration)\s+(?:shown\s+|given\s+|illustrated\s+)?above\b|\babove\s+(?:graph|diagram|figure|chart|table|curves?|illustration)\b/i.test(q.question)) {
      el.questionText.parentNode.insertBefore(el.diagramBox, el.questionText);
    } else {
      el.questionText.parentNode.insertBefore(el.diagramBox, el.questionText.nextSibling);
    }

    el.optionsList.innerHTML = '';
    const selectedAnswer = state.answers[state.currentIndex];

    q.options.forEach((opt, idx) => {
      const btn = document.createElement('button');
      btn.className = 'option-btn';
      btn.innerHTML = `<strong>${String.fromCharCode(65 + idx)}.</strong> ${mathHtml(opt)}`;

      if (selectedAnswer === idx) btn.classList.add('selected');

      if ((state.reviewMode || state.mode === 'practice') && q.reviewPending) {
        if (selectedAnswer !== null && idx === q.answer) {
          btn.classList.add('key-only');
          btn.insertAdjacentHTML('beforeend', '<span class="key-only-tag">Supplied key · review pending</span>');
        }
      } else if ((state.reviewMode || state.mode === 'practice') && q.keyVerdict === 'noanswer') {
        // No option is right: mark nothing green or red, just say so.
        if (selectedAnswer !== null && idx === selectedAnswer) {
          btn.classList.add('no-answer');
          btn.insertAdjacentHTML('beforeend', '<span class="key-only-tag">No correct option · not counted against you</span>');
        }
      } else if (state.reviewMode || state.mode === 'practice') {
        if (selectedAnswer !== null) {
          if (isCorrect(q, idx)) btn.classList.add('correct');
          // No option is fully right: JAMB's key answer still scores, but is
          // marked in its own colour so it never looks like a clean answer.
          if (q.keyVerdict === 'none' && idx === q.answer) {
            btn.classList.add('key-only');
            btn.insertAdjacentHTML('beforeend', '<span class="key-only-tag">JAMB\'s answer · not fully correct</span>');
          }
          if (idx === selectedAnswer && !isCorrect(q, selectedAnswer)) btn.classList.add('wrong');
        }
      }

      btn.addEventListener('click', (e) => {
        // Show Working mode — if not yet snapped, show warning near clicked option
        if (swNeedsAssessment(q)) {
          showGentlePopup('✍️ Snap your working first to unlock answers', e.currentTarget);
          const panel = document.getElementById('showWorkingPanel');
          if (panel) panel.classList.remove('hidden');
          return;
        }
        selectAnswer(idx);
      });
      btn.disabled = state.reviewMode;
      el.optionsList.appendChild(btn);
    });

    // Apply visual lock after options are built
    if (swNeedsAssessment(q)) {
      lockOptionsUntilWorking(false);
    } else {
      lockOptionsUntilWorking(true);
    }

    // Explanation logic
    const shouldShowExpl = (
      (state.mode === 'practice' && selectedAnswer !== null) ||
      (state.reviewMode && (state.mode === 'practice' ? selectedAnswer !== null : state.showReviewExplanation))
    );

    const shouldShowToggle = state.reviewMode && state.mode === 'exam';
    el.toggleExplanationBtn.classList.toggle('hidden', !shouldShowToggle);
    el.toggleExplanationBtn.textContent = state.showReviewExplanation ? '🙈 Hide Explanation' : '💡 Show Explanation';
    el.explanationBox.classList.toggle('hidden', !shouldShowExpl);
    if (shouldShowExpl) {
      el.explanationBox.innerHTML = mathHtml(q.explanation || '') + keyCheckHtml(q) + repeatHtml(q, q.sourceSubject || state.subjects?.[0]);
      el.explanationBox.querySelector('.key-check-teach-btn')?.addEventListener('click', triggerAIExplain);
    }

    // Nav buttons — on the very first question, "Previous" has nowhere to
    // go, so it becomes the exit action instead of just being greyed out.
    el.prevBtn.disabled = false;
    el.prevBtn.textContent = state.currentIndex === 0 ? '✕ Exit' : '← Previous';
    el.nextBtn.textContent = state.currentIndex === state.currentQuestions.length - 1
      ? 'Finish ✓'
      : 'Next →';

    // Progress
    const answered = state.answers.filter(a => a !== null).length;
    el.progressText.textContent = `${answered} / ${state.currentQuestions.length}`;
    el.progressBar.style.width = `${(answered / state.currentQuestions.length) * 100}%`;

    syncPills();
    updateSubjectSwitcherCounts();
    syncSubjectTabs();
  }

  function selectAnswer(idx) {
    if (state.reviewMode || swNeedsAssessment(state.currentQuestions[state.currentIndex])) return;
    state.answers[state.currentIndex] = idx;
    renderQuestion();
  }

  function moveQuestion(step) {
    if (step > 0 && state.currentIndex === state.currentQuestions.length - 1) {
      finishQuiz(false);
      return;
    }
    if (step < 0 && state.currentIndex === 0) {
      confirmExit();
      return;
    }
    state.currentIndex = Math.max(0, Math.min(state.currentQuestions.length - 1, state.currentIndex + step));
    renderQuestion();
  }

  function toggleReviewExplanation() {
    if (!(state.reviewMode && state.mode === 'exam')) return;
    state.showReviewExplanation = !state.showReviewExplanation;
    renderQuestion();
  }

  // ─── FINISH QUIZ ─────────────────────────────────
  function finishQuiz(fromTimeout = false) {
    if (!state.currentQuestions.length) return;
    clearActivePaper();
    if (state.timerId) { clearInterval(state.timerId); state.timerId = null; }

    const correct = state.currentQuestions.reduce((sum, q, i) =>
      sum + (isCorrect(q, state.answers[i]) ? 1 : 0), 0);
    const total = state.currentQuestions.length;
    const wrong = state.answers.filter((a, i) => a !== null && !isCorrect(state.currentQuestions[i], a)).length;
    const skipped = state.answers.filter(a => a === null).length;
    const percent = Math.round((correct / total) * 100);

    if (!state.users[state.currentUser]) state.users[state.currentUser] = { history: [] };

    const result = {
      student: state.student,
      subject: state.subject,
      mode: state.mode,
      sessionType: state.sessionType,
      durationMinutes: state.chosenDurationMinutes,
      total, correct, wrong, skipped, percent,
      completedByTimeout: fromTimeout,
      date: new Date().toLocaleString()
    };

    state.users[state.currentUser].history.unshift(result);
    state.users[state.currentUser].history = state.users[state.currentUser].history.slice(0, 50);
    saveUsers(state.users);

    // Store for session sharing
    window._jambLastResult    = result;
    window._jambLastQuestions = [...state.currentQuestions];
    window._jambLastAnswers   = [...state.answers];

    // Score display + color
    el.resultScore.textContent = `${percent}%`;
    el.resultScore.style.color = percent >= 50
      ? (percent >= 70 ? 'var(--green)' : 'var(--navy)')
      : 'var(--red)';

    el.resultSummary.textContent = `${result.student} scored ${correct} out of ${total} in ${result.subject}${fromTimeout ? ' (time elapsed).' : '.'}`;
    el.resultBreakdown.innerHTML = [
      statCard('Correct', correct),
      statCard('Wrong', wrong),
      statCard('Skipped', skipped),
      statCard('Duration', result.mode === 'exam' ? `${result.durationMinutes} min` : '—')
    ].join('');

    // Per-subject breakdown for combo
    if (state.sessionType === 'combo' && Object.keys(state.subjectRanges).length > 0) {
      el.subjectBreakdown.classList.remove('hidden');
      el.subjectBreakdownList.innerHTML = state.subjects.map(subject => {
        const range = state.subjectRanges[subject];
        if (!range) return '';
        const qs = state.currentQuestions.slice(range.start, range.end + 1);
        const c = qs.reduce((sum, q, i) =>
          sum + (isCorrect(q, state.answers[range.start + i]) ? 1 : 0), 0);
        const pct = Math.round((c / qs.length) * 100);
        return `
          <div class="sbdown-row">
            <span class="sbdown-name">${fmt(subject)}</span>
            <div class="sbdown-bar-wrap">
              <div class="sbdown-bar" style="width:${pct}%"></div>
            </div>
            <span class="sbdown-score">${pct}%</span>
          </div>`;
      }).join('');
    } else {
      el.subjectBreakdown.classList.add('hidden');
    }

    renderStats();
    renderHistory();
    showScreen('result');

    // If this was a Challenge Mode attempt, report the score to the shared
    // leaderboard so the creator and anyone else with the code can see it —
    // not just whoever is on this exact device.
    const wasChallenge = !!state._challengeCode;
    if (state._challengeCode) {
      submitJambChallengeScore(state._challengeCode, state.currentUser, correct, total, percent, state.answers.slice());
    }

    // Best-effort report to the class dashboard (no-op if this device
    // hasn't joined a class). This question bank has no stable per-question
    // id, so a short hash of subject+question text stands in for one —
    // stable across sessions, which is what "missed more than once" needs.
    if (total > 0) {
      const missed = state.currentQuestions
        .map((q, i) => (state.answers[i] !== null && !isCorrect(q, state.answers[i]))
          ? qHash(q.sourceSubject || state.subject, q.passageId ? q.passageId + '|' + q.question : q.question) : null)
        .filter(Boolean);
      recordClassSession({
        subject: state.subject,
        mode: wasChallenge ? 'challenge' : 'practice',
        score: correct, total, missed,
      });
    }
  }

  // Shows the shared passage above a comprehension/cloze question. Opens
  // expanded when the student arrives at a new passage; stays as the student
  // left it (collapsed or open) while moving within the same passage.
  function renderPassage(q) {
    let box = document.getElementById('passageBox');
    if (!box) {
      box = document.createElement('details');
      box.id = 'passageBox';
      box.className = 'passage-box hidden';
      el.questionText.parentNode.insertBefore(box, el.questionText);
    }
    if (!q.passage) { box.classList.add('hidden'); box.dataset.pid = ''; return; }
    if (box.dataset.pid !== q.passageId) {
      box.dataset.pid = q.passageId;
      box.open = true;
      box.innerHTML = `<summary><span class="passage-title">${escHtml(q.passageTitle)}</span><span class="passage-part" id="passagePartTag"></span></summary>`
        + (q.passageInstruction ? `<p class="passage-instr">${escHtml(q.passageInstruction)}</p>` : '')
        + `<div class="passage-text">${escHtml(q.passage).replace(/\n/g, '<br>')}</div>`;
    }
    const tag = document.getElementById('passagePartTag');
    if (tag) tag.textContent = `Question ${q.passagePart} of ${q.passageSize} on this passage`;
    box.classList.remove('hidden');
  }

  // Short, stable hash — same subject+question text always produces the
  // same id, which is all the dashboard's "weak spot" detection needs.
  function qHash(subject, text) {
    const str = String(subject) + '|' + String(text);
    let h = 5381;
    for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
    return 'q' + (h >>> 0).toString(36);
  }

  /* ════════ SCHOOL / PARENT DASHBOARDS ════════
     A student joins a class with a class code + a 4-6 digit PIN they pick
     (stops another student claiming their name). Every completed session
     (practice, exam, or challenge) reports to /api/dashboard — best-effort,
     never blocks the student's own result screen. A parent link is a
     read-only code the student's own device generates for one child.
     Shares the same backend and API_BASE as My Exams App's version. */
  function getClassMembership() { return loadPref(SK_CLASS); }
  function saveClassMembership(m) { savePref(SK_CLASS, m); }
  function clearClassMembership() { try { localStorage.removeItem(SK_CLASS); } catch (e) {} }

  async function dashApi(action, body) {
    const res = await fetch(API_BASE + '/api/dashboard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...body }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  }

  async function recordClassSession({ subject, mode, score, total, missed }) {
    const m = getClassMembership();
    if (!m) return;
    try {
      const sessionId = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2,'0')).join('');
      const payload = { action:'record_session', classCode:m.classCode, name:m.name, pin:m.pin,
        subject, mode, score, total, missed, timestamp:Date.now(), sessionId };
      for (let attempt=0; attempt<2; attempt++) {
        try {
          const res = await fetch(API_BASE+'/api/dashboard', {
            method:'POST', headers:{'Content-Type':'application/json'},
            signal:AbortSignal.timeout(8000), body:JSON.stringify(payload)
          });
          if (res.ok || res.status < 500) return;
        } catch { /* Retry once with the same session identifier. */ }
        if (attempt===0) await new Promise(resolve=>setTimeout(resolve,1000));
      }
    } catch { /* Never block the student's result screen. */ }
  }

  let _dashTab = null; // 'student' | 'teacher' | 'parent'

  function openDashModal(tab) {
    if (tab) _dashTab = tab;
    if (!_dashTab) {
      _dashTab = getClassMembership() ? 'student' : (loadPref(SK_CLASS_ADMIN) ? 'teacher' : 'teacher');
    }
    document.getElementById('jambDashModal')?.classList.remove('hidden');
    renderDashModal();
  }
  function closeDashModal() {
    document.getElementById('jambDashModal')?.classList.add('hidden');
  }

  function renderDashModal() {
    document.querySelectorAll('#dashTabBar .dash-tab').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === _dashTab);
    });
    const body = document.getElementById('dashTabBody');
    if (_dashTab === 'teacher') renderDashTeacherTab(body);
    else if (_dashTab === 'parent') renderDashParentTab(body);
    else renderDashStudentTab(body);
  }

  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('#dashTabBar .dash-tab').forEach(btn => {
      btn.addEventListener('click', () => { _dashTab = btn.dataset.tab; renderDashModal(); });
    });
    document.getElementById('jambDashBanner')?.addEventListener('click', () => openDashModal());
    document.getElementById('jambDashClose')?.addEventListener('click', closeDashModal);
    document.getElementById('jambGamesBanner')?.addEventListener('click', openGamesHub);
    document.getElementById('jambGamesClose')?.addEventListener('click', closeGamesHub);
    document.getElementById('jambRepeatBanner')?.addEventListener('click', openRepeatHub);
    document.getElementById('jambRepeatClose')?.addEventListener('click', closeRepeatHub);
    document.getElementById('jambTrickyBanner')?.addEventListener('click', openTrickyHub);
    document.getElementById('jambTrickyClose')?.addEventListener('click', closeTrickyHub);
    document.getElementById('jambKeyPointsBanner')?.addEventListener('click', openKeyPoints);
    document.getElementById('jambTrapsBanner')?.addEventListener('click', openTraps);
    document.getElementById('jambBookletBanner')?.addEventListener('click', openBooklet);
    document.getElementById('jambBookletClose')?.addEventListener('click', closeBooklet);
    document.getElementById('jambTrapsClose')?.addEventListener('click', closeTraps);
    document.getElementById('jambKeyPointsClose')?.addEventListener('click', closeKeyPoints);
    document.getElementById('gameHistoryClose')?.addEventListener('click', closeGameHistory);
    document.getElementById('jambCommunityBanner')?.addEventListener('click', openCommunityScreen);
    document.getElementById('communityClose')?.addEventListener('click', () => document.getElementById('communityModal')?.classList.add('hidden'));
    document.getElementById('communitySubmitClose')?.addEventListener('click', () => { document.getElementById('communitySubmitModal')?.classList.add('hidden'); openCommunityScreen(); });
    document.getElementById('communityPracticeClose')?.addEventListener('click', () => { document.getElementById('communityPracticeModal')?.classList.add('hidden'); openCommunityScreen(); });
    document.getElementById('teacherDashClose')?.addEventListener('click', () => document.getElementById('teacherDashModal')?.classList.add('hidden'));
    document.getElementById('parentDashClose')?.addEventListener('click', () => document.getElementById('parentDashModal')?.classList.add('hidden'));
  });

  /* ── Student tab: join a class, or manage membership + parent link ── */
  function renderDashStudentTab(body) {
    const m = getClassMembership();
    if (m) {
      body.innerHTML = `
        <p class="jqc-sub" style="margin-bottom:.5rem;">You're in a class</p>
        <p style="font-size:.85rem; margin-bottom:1rem;">Class code <b>${escHtml(m.classCode)}</b> · joined as <b>${escHtml(m.name)}</b><br>
        <span class="jqc-sub" style="margin:0;">Your practice sessions and challenges are now shared with your teacher's class dashboard.</span></p>
        <button class="jqc-btn jqc-primary" id="genParentLinkBtn" style="width:100%;">Generate Parent Link</button>
        <div id="parentLinkOut" style="margin-top:.75rem;"></div>
        <div class="jqc-field" style="margin-top:1rem;"><input class="jqc-code-input" id="revokeParentCode" placeholder="Parent code to revoke" maxlength="10" style="width:100%;text-transform:uppercase;"></div>
        <button class="jqc-btn jqc-ghost" id="revokeParentBtn" style="width:100%;">Revoke Parent Access</button>
        <button class="jqc-btn jqc-ghost" id="leaveClassBtn" style="margin-top:1rem;">Leave Class</button>
      `;
      document.getElementById('genParentLinkBtn').addEventListener('click', async () => {
        const btn = document.getElementById('genParentLinkBtn');
        btn.disabled = true; btn.textContent = 'Generating…';
        try {
          const { parentCode } = await dashApi('link_parent', { classCode: m.classCode, name: m.name, pin: m.pin });
          document.getElementById('parentLinkOut').innerHTML = `
            <input class="jqc-code-input" readonly value="${escHtml(parentCode)}" style="width:100%;margin-bottom:.5rem;">
            <p class="jqc-sub" style="margin:0;">Share this code with your parent — they enter it under the Parent tab.</p>`;
        } catch (e) {
          showInfoToast(e.message || 'Could not generate link');
        }
        btn.disabled = false; btn.textContent = 'Generate Parent Link';
      });
      document.getElementById('revokeParentBtn').addEventListener('click', async () => {
        const btn = document.getElementById('revokeParentBtn');
        const input = document.getElementById('revokeParentCode');
        const parentCode = input.value.trim().toUpperCase();
        if (!/^P-[A-Z0-9]{8}$/.test(parentCode)) { showInfoToast('Enter a valid parent code'); return; }
        btn.disabled = true;
        try {
          if (!await showConfirmModal('Revoke access for this parent code?', 'Revoke', 'Cancel')) return;
          const current = getClassMembership();
          if (!current || current.classCode !== m.classCode || current.name !== m.name || current.pin !== m.pin || !btn.isConnected) return;
          const result = await dashApi('revoke_parent', {classCode:m.classCode,name:m.name,pin:m.pin,parentCode});
          if (result.ok !== true) throw new Error('Revocation could not be confirmed');
          if (btn.isConnected) {
            input.value = '';
            const out = document.getElementById('parentLinkOut');
            if (out?.querySelector('input')?.value === parentCode) out.textContent = '';
            showInfoToast('Parent access revoked');
          }
        } catch(e) { if (btn.isConnected) showInfoToast(e.message || 'Could not revoke access'); }
        finally { btn.disabled = false; }
      });
      document.getElementById('leaveClassBtn').addEventListener('click', () => {
        showConfirmModal('Leave this class? You can rejoin any time with the class code.', 'Leave', 'Cancel')
          .then(ok => { if (ok) { clearClassMembership(); renderDashModal(); } });
      });
      return;
    }

    body.innerHTML = `
      <p class="jqc-sub">Ask your teacher for the class code. Pick a 4-6 digit PIN — this keeps your results only yours.</p>
      <div class="jqc-form">
        <div class="jqc-field"><input class="jqc-code-input" id="joinClassCode" placeholder="Class code (e.g. C-XXXXXX)" style="text-transform:uppercase;"></div>
        <div class="jqc-field"><input class="jqc-code-input" id="joinClassName" placeholder="Your name" style="text-transform:none;" value="${state.currentUser ? escHtml(state.currentUser) : ''}"></div>
        <div class="jqc-field"><input class="jqc-code-input" id="joinClassPin" type="tel" placeholder="PIN (4-6 digits)" maxlength="6" style="text-transform:none;"></div>
      </div>
      <button class="jqc-btn jqc-primary" id="joinClassBtn" style="width:100%;margin-top:1rem;">Join Class</button>
    `;
    document.getElementById('joinClassBtn').addEventListener('click', async () => {
      const classCode = document.getElementById('joinClassCode').value.trim().toUpperCase();
      const name = document.getElementById('joinClassName').value.trim();
      const pin = document.getElementById('joinClassPin').value.trim();
      if (!classCode || !name || !/^\d{4,6}$/.test(pin)) { showInfoToast('Fill in class code, name, and a 4-6 digit PIN.'); return; }
      const btn = document.getElementById('joinClassBtn');
      btn.disabled = true; btn.textContent = 'Joining…';
      try {
        const result = await dashApi('join_class', { classCode, name, pin });
        const seat = {classCode:result.classCode || classCode,name:result.name || name};
        saveClassMembership({...seat,pin});
        if (result.entitlement) {
          const applied = applyNonpurchaseAccess({...result,...result.entitlement},'school',seat);
          showInfoToast(applied === 'applied' ? 'School pass activated.' : applied === 'preserved' ? 'Joined class. Your longer existing pass is unchanged.' : 'Joined class. School pass could not be saved; retry joining.');
        } else if (result.entitlementReview) {
          showInfoToast('Joined class. Ask your teacher or support to review your school seat.');
        } else {
          showInfoToast('Joined class!');
        }
        renderDashModal();
      } catch (e) {
        showInfoToast(e.message || 'Could not join class');
        btn.disabled = false; btn.textContent = 'Join Class';
      }
    });
  }

  /* ── Teacher tab: create a class, or log in to an existing one ── */
  function renderDashTeacherTab(body) {
    const admin = loadPref(SK_CLASS_ADMIN);
    if (admin) {
      body.innerHTML = `
        <p class="jqc-sub" style="margin-bottom:.5rem;">Logged in as admin</p>
        <p style="font-size:.85rem; margin-bottom:1rem;">${escHtml(admin.schoolName || 'Class')} · code <b>${escHtml(admin.classCode)}</b></p>
        <button class="jqc-btn jqc-primary" id="openTeacherDashBtn2" style="width:100%;margin-bottom:.5rem;">Open Teacher Dashboard</button>
        <button class="jqc-btn jqc-ghost" id="teacherLogoutBtn">Log Out / Switch Class</button>
      `;
      document.getElementById('openTeacherDashBtn2').addEventListener('click', () => openTeacherDashboard(admin.classCode, admin.adminSecret));
      document.getElementById('teacherLogoutBtn').addEventListener('click', () => {
        try { localStorage.removeItem(SK_CLASS_ADMIN); } catch (e) {}
        renderDashModal();
      });
      return;
    }

    body.innerHTML = `
      <p class="jqc-sub" style="margin-bottom:.5rem;">Sign up your school — free to get started, no card required.</p>
      <div class="jqc-form">
        <div class="jqc-field"><input class="jqc-code-input" id="newSchoolName" placeholder="School / class name" style="text-transform:none;"></div>
        <div class="jqc-field"><input class="jqc-code-input" id="newAdminPin" type="tel" placeholder="Set an admin PIN (4-6 digits)" maxlength="6" style="text-transform:none;"></div>
      </div>
      <button class="jqc-btn jqc-primary" id="createClassBtn" style="width:100%;margin-top:1rem;margin-bottom:1.25rem;">Create Class</button>
      <div id="createClassForm"></div>
      <p class="jqc-sub" style="margin-bottom:.5rem;">Already have an account?</p>
      <div class="jqc-form">
        <div class="jqc-field"><input class="jqc-code-input" id="loginClassCode" placeholder="Class code" style="text-transform:uppercase;"></div>
        <div class="jqc-field"><input class="jqc-code-input" id="loginAdminPin" type="tel" placeholder="Admin PIN" maxlength="6" style="text-transform:none;"></div>
      </div>
      <button class="jqc-btn jqc-secondary" id="teacherLoginBtn" style="width:100%;margin-top:1rem;">Log In</button>
    `;

    document.getElementById('teacherLoginBtn').addEventListener('click', async () => {
      const classCode = document.getElementById('loginClassCode').value.trim().toUpperCase();
      const adminPin = document.getElementById('loginAdminPin').value.trim();
      if (!classCode || !/^\d{4,6}$/.test(adminPin)) { showInfoToast('Enter your class code and admin PIN.'); return; }
      const btn = document.getElementById('teacherLoginBtn');
      btn.disabled = true; btn.textContent = 'Logging in…';
      try {
        const { adminSecret, schoolName } = await dashApi('admin_login', { classCode, adminPin });
        savePref(SK_CLASS_ADMIN, { classCode, adminSecret, schoolName });
        showInfoToast('Logged in!');
        openTeacherDashboard(classCode, adminSecret);
      } catch (e) {
        showInfoToast(e.message || 'Could not log in — check your class code and PIN.');
        btn.disabled = false; btn.textContent = 'Log In';
      }
    });

    document.getElementById('createClassBtn').addEventListener('click', async () => {
      const schoolName = document.getElementById('newSchoolName').value.trim();
      const adminPin = document.getElementById('newAdminPin').value.trim();
      if (!schoolName || !/^\d{4,6}$/.test(adminPin)) { showInfoToast('Enter a class name and a 4-6 digit PIN.'); return; }
      const btn = document.getElementById('createClassBtn');
      btn.disabled = true; btn.textContent = 'Creating…';
      try {
        const { classCode, adminSecret } = await dashApi('create_class', { schoolName, adminPin });
        savePref(SK_CLASS_ADMIN, { classCode, adminSecret, schoolName });
        document.getElementById('createClassForm').innerHTML = `
          <p style="font-weight:700; margin-bottom:.5rem;">Class created! Share this code with your students:</p>
          <p style="font-size:1.4rem; font-weight:700; letter-spacing:.05em; color:var(--amber,#f5a623);">${escHtml(classCode)}</p>
          <button class="jqc-btn jqc-primary" style="width:100%; margin-top:1rem;" id="openTeacherDashBtn">Open Teacher Dashboard</button>`;
        document.getElementById('openTeacherDashBtn').addEventListener('click', () => openTeacherDashboard(classCode, adminSecret));
      } catch (e) {
        showInfoToast(e.message || 'Could not create class');
        btn.disabled = false; btn.textContent = 'Create Class';
      }
    });
  }

  /* ── Parent tab: log in with a parent code ───────────────────── */
  function renderDashParentTab(body) {
    body.innerHTML = `
      <p class="jqc-sub">Enter the parent code your child shared with you.</p>
      <div class="jqc-field"><input class="jqc-code-input" id="parentTabCode" placeholder="Parent code (e.g. P-XXXXXXXX)" style="width:100%;"></div>
      <button class="jqc-btn jqc-primary" id="parentTabGoBtn" style="width:100%;margin-top:1rem;">View Progress</button>
      <p id="parentTabErr" style="color:#e57373; font-size:.8rem; margin-top:.5rem;"></p>
    `;
    document.getElementById('parentTabGoBtn').addEventListener('click', async () => {
      const code = document.getElementById('parentTabCode').value.trim().toUpperCase();
      if (!code) return;
      const btn = document.getElementById('parentTabGoBtn');
      btn.disabled = true; btn.textContent = 'Loading…';
      try {
        const data = await dashApi('get_parent_dashboard', { parentCode: code });
        closeDashModal();
        renderParentDash(data);
        document.getElementById('parentDashModal')?.classList.remove('hidden');
      } catch (e) {
        document.getElementById('parentTabErr').textContent = e.message || 'Could not load — check the code.';
        btn.disabled = false; btn.textContent = 'View Progress';
      }
    });
  }

  /* ── Teacher dashboard (class-wide view) ─────────────────────── */
  function openTeacherDashboard(classCode, adminSecret) {
    closeDashModal();
    document.getElementById('teacherDashBody').innerHTML = `<p class="jqc-sub">Loading class…</p>`;
    document.getElementById('teacherDashModal')?.classList.remove('hidden');
    dashApi('get_class_dashboard', { classCode, adminSecret }).then(renderTeacherDash).catch(e => {
      document.getElementById('teacherDashBody').innerHTML = `<p style="color:#e57373;">${escHtml(e.message || 'Could not load dashboard')}</p>`;
    });
  }
  function renderTeacherDash(data) {
    const body = document.getElementById('teacherDashBody');
    const admin = loadPref(SK_CLASS_ADMIN);
    const bundleHtml = renderBundleSection(data.bundle);
    if (!data.students.length) {
      body.innerHTML = bundleHtml + `<p class="jqc-sub">No students have joined <b>${escHtml(data.classCode)}</b> yet. Share the class code to get started.</p>`;
      wireBundleSection(data.classCode, admin?.adminSecret);
      return;
    }
    const sorted = [...data.students].sort((a, b) => (b.avgPct || 0) - (a.avgPct || 0));
    body.innerHTML = bundleHtml + `
      <p class="jqc-sub">${escHtml(data.schoolName || 'Class')} · ${data.students.length} student${data.students.length === 1 ? '' : 's'}</p>
      <div class="jqc-pending-list">
        ${sorted.map(s => `
          <div class="jqc-pending-row" style="flex-direction:column; align-items:stretch;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span class="jqc-score-name">${escHtml(s.name)}</span>
              <span class="jqc-score-val">${escHtml(s.avgPct == null ? '—' : s.avgPct + '%')}</span>
            </div>
            <p class="jqc-pending-sub">${escHtml(s.sessionCount)} session${s.sessionCount === 1 ? '' : 's'} · ${escHtml(s.practiceCount || 0)} practice · ${escHtml(s.challengeCount || 0)} challenge${(s.challengeCount || 0) === 1 ? '' : 's'}</p>
            ${renderSubjectBreakdown(s.bySubject)}
          </div>`).join('')}
      </div>
    `;
    wireBundleSection(data.classCode, admin?.adminSecret);
  }

  /* ── School Bundle purchase/status — top of the teacher dashboard ── */
  function renderBundleSection(bundle) {
    if (bundle && bundle.active) {
      const expDate = new Date(bundle.expiresAt).toLocaleDateString('en-NG');
      const tierLabel = { standard: 'Standard', branded: 'Branded', premium: 'Premium' }[bundle.tier] || bundle.tier;
      const nearExpiry = (bundle.expiresAt - Date.now()) < 30 * 24 * 60 * 60 * 1000;
      return `
        <div class="jqc-pending-row" style="flex-direction:column; align-items:stretch; border:1px solid rgba(245,166,35,.4); margin-bottom:1rem;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <span class="jqc-score-name">${escHtml(tierLabel)} Bundle — Active</span>
            <span class="jqc-pending-sub" style="margin:0;">Expires ${expDate}</span>
          </div>
          <p class="jqc-pending-sub">${escHtml(bundle.seatsUsed)} of ${escHtml(bundle.tier === 'standard' ? bundle.seatLimit : 'unlimited')} seats used · students who join get full Student Pass access automatically</p>
          ${nearExpiry ? `<button class="jqc-btn jqc-secondary" id="bundleRenewBtn" style="margin-top:.5rem;">Renew Bundle</button>` : ''}
        </div>
        <div id="bundlePickerOut"></div>
      `;
    }
    return `
      <div class="jqc-pending-row" style="flex-direction:column; align-items:stretch; margin-bottom:1rem;">
        <span class="jqc-score-name">No active school bundle</span>
        <p class="jqc-pending-sub">Activate a bundle so students who join this class get access automatically — no individual payment needed.</p>
        <button class="jqc-btn jqc-primary" id="bundleActivateBtn" style="margin-top:.5rem;">Activate School Bundle</button>
        <div id="bundlePickerOut"></div>
      </div>
    `;
  }

  function wireBundleSection(classCode, adminSecret) {
    const openPicker = () => renderBundlePicker(classCode, adminSecret);
    document.getElementById('bundleActivateBtn')?.addEventListener('click', openPicker);
    document.getElementById('bundleRenewBtn')?.addEventListener('click', openPicker);
  }

  function renderBundlePicker(classCode, adminSecret) {
    const out = document.getElementById('bundlePickerOut');
    if (!out) return;
    out.innerHTML = `
      <div style="margin-top:.75rem;">
        <div class="dash-tabs" id="bundleTierTabs">
          <button class="dash-tab active" data-tier="standard">Standard</button>
          <button class="dash-tab" data-tier="branded">Branded</button>
          <button class="dash-tab" data-tier="premium">Premium</button>
        </div>
        <div id="bundleTierBody"></div>
      </div>
    `;
    let tier = 'standard';
    const renderTierBody = () => {
      const tb = document.getElementById('bundleTierBody');
      if (tier === 'standard') {
        tb.innerHTML = `
          <p class="jqc-sub">₦2,000 per student/year · minimum 50 seats</p>
          <div class="jqc-field"><input class="jqc-code-input" id="bundleSeats" type="number" min="50" value="50" style="text-transform:none; width:100%;"></div>
          <p style="font-weight:700; margin:.5rem 0 .75rem;" id="bundlePriceOut">Total: ₦100,000</p>
        `;
        document.getElementById('bundleSeats').addEventListener('input', (e) => {
          const seats = Math.max(50, parseInt(e.target.value) || 50);
          document.getElementById('bundlePriceOut').textContent = `Total: ₦${(seats * 2000).toLocaleString('en-NG')}`;
        });
      } else if (tier === 'branded') {
        tb.innerHTML = `<p class="jqc-sub" style="margin-bottom:.75rem;">Unlimited seats, branded experience — ₦500,000/year flat.</p>`;
      } else {
        tb.innerHTML = `<p class="jqc-sub" style="margin-bottom:.75rem;">Unlimited seats, full premium tier — ₦1,000,000/year flat.</p>`;
      }
      tb.innerHTML += `<button class="jqc-btn jqc-primary" id="bundlePayBtn" style="width:100%;">Pay & Activate →</button>`;
      document.getElementById('bundlePayBtn').addEventListener('click', () => payForBundle(tier, classCode, adminSecret));
    };
    renderTierBody();
    document.querySelectorAll('#bundleTierTabs .dash-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        tier = btn.dataset.tier;
        document.querySelectorAll('#bundleTierTabs .dash-tab').forEach(b => b.classList.toggle('active', b === btn));
        renderTierBody();
      });
    });
  }

  async function payForBundle(tier, classCode, adminSecret) {
    const seats = tier === 'standard' ? Math.max(50, parseInt(document.getElementById('bundleSeats')?.value) || 50) : null;
    const amount = tier === 'standard' ? seats * 200000 : (tier === 'branded' ? 50000000 : 100000000);
    const email = await getEmailViaModal();
    if (!email) return;
    const PAYSTACK_KEY = 'pk_live_5d12ee2a90900116dc222107e059a06214c085ff';
    const handler = window.PaystackPop.setup({
      key: PAYSTACK_KEY, email, amount, currency: 'NGN',
      ref: 'JAMB-BUNDLE-' + Date.now(),
      metadata: { custom_fields: [
        { display_name: 'Bundle', variable_name: 'bundle_tier', value: tier },
        { display_name: 'Class Code', variable_name: 'class_code', value: classCode },
      ]},
      onClose() {},
      callback(response) {
        (async () => {
          const btn = document.getElementById('bundlePayBtn');
          if (btn) { btn.disabled = true; btn.textContent = 'Activating…'; }
          try {
            const result = await dashApi('activate_bundle', {
              classCode, adminSecret, tier, seats, reference: response.reference,
            });
            if (result.error) {
              alert('Payment received but activation failed: ' + result.error + '\nContact support with reference: ' + response.reference);
              return;
            }
            alert('✅ Bundle activated! Students who join this class now get automatic access.');
            openTeacherDashboard(classCode, adminSecret);
          } catch (e) {
            alert('Could not confirm activation. If you were charged, contact support with reference: ' + response.reference);
          }
        })();
      },
    });
    handler.openIframe();
  }
  function renderSubjectBreakdown(bySubject) {
    const entries = Object.entries(bySubject || {});
    if (!entries.length) return '';
    return entries.sort((a, b) => a[1].avgPct - b[1].avgPct).map(([subj, d]) => `
      <div style="display:flex; justify-content:space-between; font-size:.78rem; padding:.15rem 0; color:rgba(255,255,255,.6);">
        <span>${escHtml(subj)} ${d.weakQuestions.length ? '⚠️' : ''}</span>
        <span>${escHtml(d.avgPct)}% avg · ${escHtml(d.sessions)}x</span>
      </div>`).join('');
  }

  /* ── Parent dashboard (single-child, read-only) ──────────────── */
  function renderParentDash(data) {
    const body = document.getElementById('parentDashBody');
    body.innerHTML = `
      <p style="font-weight:700; margin-bottom:.2rem;">${escHtml(data.name)}</p>
      <p class="jqc-sub" style="margin-bottom:.5rem;">${escHtml(data.schoolName || '')}</p>
      <div style="display:flex; gap:1.5rem; margin-bottom:1rem;">
        <div><span style="font-weight:700; font-size:1.3rem;">${escHtml(data.avgPct == null ? '—' : data.avgPct + '%')}</span><br><span class="jqc-pending-sub">Average</span></div>
        <div><span style="font-weight:700; font-size:1.3rem;">${data.sessions.length}</span><br><span class="jqc-pending-sub">Sessions</span></div>
      </div>
      <p class="jqc-pending-title" style="margin-top:0;">By Subject</p>
      ${renderSubjectBreakdown(data.bySubject) || '<p class="jqc-sub">No sessions yet.</p>'}
      <p class="jqc-pending-title">Recent Sessions</p>
      <div class="jqc-pending-list">
        ${data.sessions.slice(0, 15).map(s => `
          <div class="jqc-pending-row">
            <div class="jqc-pending-info">
              <span class="jqc-score-name" style="font-weight:600;">${escHtml(s.subject)} ${s.mode === 'challenge' ? '🏆' : ''}</span>
              <p class="jqc-pending-sub">${new Date(s.at).toLocaleDateString()}</p>
            </div>
            <span class="jqc-score-val">${escHtml(s.score)}/${escHtml(s.total)}</span>
          </div>`).join('') || '<p class="jqc-sub">No sessions yet.</p>'}
      </div>
    `;
  }


  /* ════════ GAMES ════════
     Three lightweight game modes replaying the SAME existing question
     bank through a faster-paced UI loop — no new content needed. Ported
     from My Exams App's version, adapted to JAMB's modal-based UI (this
     app has no full-screen navigation for auxiliary features, only
     home/quiz/result) and its flat QUESTION_BANK[subject] array (no
     .objective/.theory split, no per-question id — neither is needed
     here). Deliberately NOT reported to class dashboards — same as the
     My Exams App version, these are for-fun practice, kept separate from
     tracked practice/exam/challenge sessions. */
  let G = null;

  function gameQuestionPool(subjectKey) {
    const arr = QUESTION_BANK[subjectKey];
    if (!Array.isArray(arr)) return [];
    // Passage-bound questions ("According to the passage…") are meaningless
    // in a fast game loop without the passage, so games skip them.
    // Questions with several accepted answers or no correct option need
    // the answer-key note to make sense, so games skip them too.
    return arr.filter(q => !q.reviewPending && Array.isArray(q.options) && q.options.length >= 2 && !q.passage
      && !q.alsoAccept && q.keyVerdict !== 'none' && q.keyVerdict !== 'noanswer');
  }

  // Memory Match needs short text to fit on a card — a subject can pass
  // the general question count but still come up short here, so both the
  // picker's eligibility check and the actual game must use this exact
  // same filter, not just gameQuestionPool.
  function memoryEligiblePool(subjectKey) {
    return gameQuestionPool(subjectKey).filter(q => q.question.length <= 70 && q.options[q.answer].length <= 22);
  }

  /* ── Most Repeated Questions hub ── */
  function openRepeatHub() {
    document.getElementById('jambRepeatModal')?.classList.remove('hidden');
    const body = document.getElementById('jambRepeatBody');
    const subjects = Object.keys(JambContent.manifest.subjects).filter(s => JambContent.manifest.subjects[s].repeats);
    body.innerHTML = subjects.map(s => `<div class="game-type-card repeat-subject" data-subject="${s}">
      <span class="gtc-icon">🔁</span><div class="gtc-body"><div class="gtc-title">${fmt(s)}</div>
      <div class="gtc-sub">${JambContent.manifest.subjects[s].repeats} repeated questions across this subject's papers</div></div></div>`).join('');
    body.querySelectorAll('.repeat-subject').forEach(c => c.addEventListener('click', () => startRepeatPractice(c.dataset.subject)));
  }
  function closeRepeatHub() { document.getElementById('jambRepeatModal')?.classList.add('hidden'); }
  async function startRepeatPractice(subject) {
    if (!await prepareContent([subject], `Preparing ${fmt(subject)}…`)) return;
    if (!mostRepeatedPool(subject).length) { showInfoToast("No repeated questions found for this subject."); return; }
    closeRepeatHub();
    document.querySelector('.config-btn[data-group="session"][data-value="single"]')?.click();
    if (!document.getElementById('modeSelect')?.value) document.querySelector('.config-btn[data-group="mode"][data-value="practice"]')?.click();
    el.subjectSelect.value = subject;
    populateYears();
    el.yearSelect.value = 'repeated';
    startSession();
  }

  /* ── JAMB's Tricky Questions ──
     Two kinds of past question JAMB students rarely get explained:
     'multi' = more than one option is correct (all are accepted);
     'none'  = no option is fully correct (JAMB's answer is marked apart). */
  const TRICKY = {
    multi: { label: 'More Than One Right Answer', icon: '✌️', sub: 'Two or more options are correct; learn why each one works.' },
    none:  { label: 'No Fully Correct Option', icon: '🚫', sub: "None of the options is fully right; see JAMB's answer and why it falls short." },
  };
  function trickyPool(subject, kind) {
    const arr = QUESTION_BANK[subject];
    if (!Array.isArray(arr)) return [];
    return arr.filter(q => !q.administrative && Array.isArray(q.options) && (kind === 'none'
      ? (q.keyVerdict === 'none' || q.keyVerdict === 'noanswer')
      : Array.isArray(q.alsoAccept) && q.alsoAccept.length && q.keyVerdict !== 'none'));
  }
  async function openTrickyHub() {
    const body = document.getElementById('jambTrickyBody');
    const subjects = Object.keys(JambContent.manifest.subjects).filter(s => Object.values(JambContent.manifest.subjects[s].tricky).some(Boolean));
    body.innerHTML = subjects.length ? Object.keys(TRICKY).map(kind => {
      const t = TRICKY[kind];
      const cards = subjects.map(s => ({ s, n: JambContent.manifest.subjects[s].tricky[kind] })).filter(x => x.n).map(x =>
        `<div class="game-type-card tricky-subject" data-subject="${x.s}" data-kind="${kind}">
          <span class="gtc-icon">${t.icon}</span>
          <div class="gtc-body"><div class="gtc-title">${fmt(x.s)}</div>
          <div class="gtc-sub">${x.n} question${x.n === 1 ? '' : 's'}</div></div>
        </div>`).join('');
      return cards ? `<h3 class="tricky-h">${t.icon} ${t.label}</h3><p class="tricky-sub">${t.sub}</p>${cards}` : '';
    }).join('') : '<p class="jqc-sub">No tricky questions yet.</p>';
    body.querySelectorAll('.tricky-subject').forEach(c => c.addEventListener('click', () => startTrickyPractice(c.dataset.subject, c.dataset.kind)));
    document.getElementById('jambTrickyModal')?.classList.remove('hidden');
  }
  function closeTrickyHub() { document.getElementById('jambTrickyModal')?.classList.add('hidden'); }
  async function startTrickyPractice(subject, kind) {
    if (!await prepareContent([subject], `Preparing ${fmt(subject)}…`)) return;
    closeTrickyHub();
    document.querySelector('.config-btn[data-group="session"][data-value="single"]')?.click();
    if (!document.getElementById('modeSelect')?.value) document.querySelector('.config-btn[data-group="mode"][data-value="practice"]')?.click();
    el.subjectSelect.value = subject;
    populateYears();
    el.yearSelect.value = 'tricky-' + kind;
    startSession();
  }

  /* ── Key Points: the topic lessons, browsable on their own ── */
  const SCIENCE_KEY_POINTS = new Set(['physics', 'chemistry', 'biology']);
  const KP_FREE_TOPICS = 3; // free users can open this many topics per subject
  function showKeyPointSubjects() {
    ++kpRenderGeneration;
    const sel = document.getElementById('kpSubjectSelect');
    const topic = document.getElementById('kpTopicSelect');
    const body = document.getElementById('jambKeyPointsBody');
    const back = document.getElementById('kpSubjectBack');
    sel.value = '';
    sel.hidden = true;
    topic.hidden = true;
    topic.disabled = true;
    topic.onchange = null;
    topic.innerHTML = '<option value="">Choose a lesson topic…</option>';
    topic.removeAttribute('aria-busy');
    if (back) back.hidden = true;
    kpSelectedRange = null;
    const dock = document.getElementById('kpSelectionDock');
    if (dock) dock.hidden = true;
    const subjects = Object.entries(JambContent.manifest.subjects).filter(([, info]) => info.lessons);
    const order = ['english','mathematics','biology','chemistry','physics','government','literature','crs','economics','accounting','commerce'];
    const symbols = {english:'Aa',mathematics:'∑',biology:'🧬',chemistry:'⚗',physics:'⚛',government:'⚖',literature:'📖',crs:'✝',economics:'↗',accounting:'▤',commerce:'◇'};
    subjects.sort(([a],[b]) => (order.includes(a)?order.indexOf(a):99)-(order.includes(b)?order.indexOf(b):99));
    body.innerHTML = '<div class="kp-library-intro"><div><small>YOUR STUDY LIBRARY</small><h3>Master one topic at a time.</h3><p>Choose a subject and start learning.</p></div><div class="kp-library-total"><strong>' + subjects.reduce((n,[,info])=>n+Number(info.lessons),0) + '</strong><span>lessons</span></div></div><div class="kp-subject-grid">' + subjects.map(([id, info]) => '<button type="button" class="kp-subject-tile" data-kp-subject="' + escHtml(id) + '"><span class="kp-tile-symbol" aria-hidden="true">' + escHtml(symbols[id] || '▧') + '</span><strong>' + escHtml(id === 'crs' ? 'CRS' : fmt(id)) + '</strong><span class="kp-tile-count">' + Number(info.lessons) + ' lessons</span></button>').join('') + '</div>';
    body.querySelectorAll('[data-kp-subject]').forEach(button => button.onclick = () => {
      sel.value = button.dataset.kpSubject;
      renderKeyPoints();
    });
  }
  async function openKeyPoints() {
    const sel = document.getElementById('kpSubjectSelect');
    const subjects = Object.keys(JambContent.manifest.subjects).filter(s => JambContent.manifest.subjects[s].lessons);
    sel.innerHTML = '<option value="">Choose a subject…</option>' + subjects.map(s => `<option value="${s}">${fmt(s)}</option>`).join('');
    sel.onchange = renderKeyPoints;
    refreshSavedSubjectLabels();
    document.getElementById('kpSubjectBack').onclick = showKeyPointSubjects;
    showKeyPointSubjects();
    document.getElementById('jambKeyPointsModal')?.classList.remove('hidden');
  }
  function closeKeyPoints() { ++kpRenderGeneration; kpSelectedRange = null; const dock = document.getElementById('kpSelectionDock'); if (dock) dock.hidden = true; document.getElementById('jambKeyPointsModal')?.classList.add('hidden'); }
  // Load the Economics visual module on demand as well as from the page shell.
  // This covers installed PWAs with an older cached index.html.
  let economicsVisualsPromise;
  function ensureEconomicsVisuals() {
    if (window.ECONOMICS_VISUALS_VERSION === 'inline-v6' && typeof window.renderEconomicsGraphs === 'function') return Promise.resolve(true);
    if (!economicsVisualsPromise) {
      economicsVisualsPromise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = './key-points-economics-graphs.js?v=inline-v6';
        script.onload = () => typeof window.renderEconomicsGraphs === 'function'
          ? resolve(true) : reject(new Error('Economics diagrams module did not initialise'));
        script.onerror = () => reject(new Error('Economics diagrams could not be downloaded'));
        document.head.appendChild(script);
      }).catch(err => { economicsVisualsPromise = null; throw err; });
    }
    return economicsVisualsPromise;
  }

  // Commerce diagrams use the same in-lesson placement engine as the preview.
  let commerceVisualsPromise;
  function ensureCommerceVisuals() {
    if (typeof window.renderCommerceDiagrams === 'function') return Promise.resolve(true);
    if (!commerceVisualsPromise) {
      commerceVisualsPromise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = './key-points-commerce-diagrams.js?v=live-8926a9b';
        script.onload = () => typeof window.renderCommerceDiagrams === 'function'
          ? resolve(true) : reject(new Error('Commerce diagrams did not initialise'));
        script.onerror = () => reject(new Error('Commerce diagrams could not be downloaded'));
        document.head.appendChild(script);
      }).catch(error => { commerceVisualsPromise = null; throw error; });
    }
    return commerceVisualsPromise;
  }

  const accountingLessonDiagrams={"control-accounts":"<div class=\"acct-diagram\"><h3>Sales ledger control account — movement</h3><svg viewBox=\"0 0 660 190\" role=\"img\" aria-label=\"Opening debtors 180000 plus credit sales 420000 less receipts 310000 less returns 24000 less discounts 6000 less bad debts 10000 equals closing debtors 250000.\"><g font-family=\"system-ui\" text-anchor=\"middle\" fill=\"#14243d\"><rect x=\"8\" y=\"10\" width=\"644\" height=\"46\" rx=\"9\" fill=\"#e4f1ff\"/><text x=\"330\" y=\"40\" font-size=\"19\">Opening ₦180,000 + Credit sales ₦420,000</text><rect x=\"8\" y=\"70\" width=\"644\" height=\"46\" rx=\"9\" fill=\"#fff2df\"/><text x=\"330\" y=\"100\" font-size=\"18\">− Receipts ₦310,000 − Returns ₦24,000</text><rect x=\"8\" y=\"130\" width=\"644\" height=\"46\" rx=\"9\" fill=\"#e5f6e9\"/><text x=\"330\" y=\"160\" font-size=\"18\">− Discounts ₦6,000 − Bad debts ₦10,000 = ₦250,000</text></g></svg></div>","incomplete-records":"<div class=\"acct-diagram\"><h3>Profit from changes in capital</h3><svg viewBox=\"0 0 660 160\" role=\"img\" aria-label=\"Closing capital 520000 plus drawings 65000 minus extra capital 40000 minus opening capital 350000 equals profit 195000.\"><rect x=\"8\" y=\"12\" width=\"644\" height=\"128\" rx=\"12\" fill=\"#e4f1ff\"/><g font-family=\"system-ui\" text-anchor=\"middle\" fill=\"#14243d\"><text x=\"330\" y=\"48\" font-size=\"20\" font-weight=\"700\">Profit = Closing capital + Drawings</text><text x=\"330\" y=\"79\" font-size=\"20\" font-weight=\"700\">− Additional capital − Opening capital</text><text x=\"330\" y=\"115\" font-size=\"20\">₦520,000 + ₦65,000 − ₦40,000 − ₦350,000 = ₦195,000</text></g></svg></div>","stock-valuation":"<div class=\"acct-diagram\"><h3>Inventory valuation — FIFO vs weighted average</h3><svg viewBox=\"0 0 660 174\" role=\"img\" aria-label=\"80 units remaining; FIFO value 20800 naira; weighted average value 18400 naira.\"><g font-family=\"system-ui\" fill=\"#14243d\" text-anchor=\"middle\"><rect x=\"10\" y=\"12\" width=\"310\" height=\"145\" rx=\"12\" fill=\"#e4f1ff\"/><rect x=\"340\" y=\"12\" width=\"310\" height=\"145\" rx=\"12\" fill=\"#e5f6e9\"/><text x=\"165\" y=\"49\" font-size=\"21\" font-weight=\"700\">FIFO</text><text x=\"165\" y=\"87\" font-size=\"19\">80 × ₦260</text><text x=\"165\" y=\"127\" font-size=\"25\" font-weight=\"700\">₦20,800</text><text x=\"495\" y=\"49\" font-size=\"21\" font-weight=\"700\">Weighted average</text><text x=\"495\" y=\"87\" font-size=\"19\">80 × ₦230</text><text x=\"495\" y=\"127\" font-size=\"25\" font-weight=\"700\">₦18,400</text></g></svg></div>","manufacturing":"<div class=\"acct-diagram\"><h3>Manufacturing cost flow</h3><svg viewBox=\"0 0 660 200\" role=\"img\" aria-label=\"Materials consumed 260000 plus direct wages 180000 plus direct expenses 20000 equals prime cost 460000, plus factory overhead 140000, plus opening work in progress 35000, minus closing work in progress 25000, equals production cost 610000.\"><g font-family=\"system-ui\" text-anchor=\"middle\" fill=\"#14243d\"><rect x=\"8\" y=\"10\" width=\"644\" height=\"42\" rx=\"8\" fill=\"#e4f1ff\"/><text x=\"330\" y=\"38\" font-size=\"18\">Materials ₦260k + Labour ₦180k + Direct expenses ₦20k</text><text x=\"330\" y=\"78\" font-size=\"19\" font-weight=\"700\">↓ Prime cost = ₦460,000</text><rect x=\"8\" y=\"91\" width=\"644\" height=\"42\" rx=\"8\" fill=\"#fff2df\"/><text x=\"330\" y=\"119\" font-size=\"18\">+ Factory overhead ₦140k + Opening WIP ₦35k − Closing WIP ₦25k</text><rect x=\"8\" y=\"145\" width=\"644\" height=\"42\" rx=\"8\" fill=\"#e5f6e9\"/><text x=\"330\" y=\"173\" font-size=\"20\" font-weight=\"700\">Cost of production = ₦610,000</text></g></svg></div>","not-for-profit":"<div class=\"acct-diagram\"><h3>Club subscriptions: cash is not the same as income</h3><svg viewBox=\"0 0 660 164\" role=\"img\" aria-label=\"Cash received 260000 plus closing owing 25000 minus opening owing 18000 plus opening advance 12000 minus closing advance 20000 equals subscription income 259000.\"><g font-family=\"system-ui\" text-anchor=\"middle\" fill=\"#14243d\"><rect x=\"8\" y=\"10\" width=\"644\" height=\"144\" rx=\"10\" fill=\"#e4f1ff\"/><text x=\"330\" y=\"42\" font-size=\"18\">Cash received ₦260,000</text><text x=\"330\" y=\"72\" font-size=\"17\">+ Closing owing ₦25k − Opening owing ₦18k</text><text x=\"330\" y=\"102\" font-size=\"17\">+ Opening advance ₦12k − Closing advance ₦20k</text><text x=\"330\" y=\"135\" font-size=\"22\" font-weight=\"700\">Income earned = ₦259,000</text></g></svg></div>","partnership":"<div class=\"acct-diagram\"><h3>Partnership residual profit — 3:2</h3><svg viewBox=\"0 0 660 178\" role=\"img\" aria-label=\"Residual profit 405000 divided 3 to 2: Amina 243000 and Bassey 162000.\"><g font-family=\"system-ui\" fill=\"#14243d\" text-anchor=\"middle\"><rect x=\"8\" y=\"10\" width=\"644\" height=\"48\" rx=\"9\" fill=\"#e4f1ff\"/><text x=\"330\" y=\"41\" font-size=\"20\" font-weight=\"700\">Residual profit = ₦405,000</text><rect x=\"8\" y=\"76\" width=\"379\" height=\"86\" rx=\"9\" fill=\"#e5f6e9\"/><rect x=\"401\" y=\"76\" width=\"251\" height=\"86\" rx=\"9\" fill=\"#fff2df\"/><text x=\"197\" y=\"112\" font-size=\"19\">Amina · 3/5</text><text x=\"197\" y=\"144\" font-size=\"23\" font-weight=\"700\">₦243,000</text><text x=\"526\" y=\"112\" font-size=\"19\">Bassey · 2/5</text><text x=\"526\" y=\"144\" font-size=\"23\" font-weight=\"700\">₦162,000</text></g></svg></div>","companies":"<div class=\"acct-diagram\"><h3>Shares issued above nominal value</h3><svg viewBox=\"0 0 660 170\" role=\"img\" aria-label=\"50 thousand shares issued at 3 naira produce 150000 cash, split into share capital 100000 and share premium 50000.\"><g font-family=\"system-ui\" fill=\"#14243d\" text-anchor=\"middle\"><rect x=\"8\" y=\"12\" width=\"644\" height=\"52\" rx=\"9\" fill=\"#e4f1ff\"/><text x=\"330\" y=\"46\" font-size=\"20\" font-weight=\"700\">50,000 shares × ₦3 = ₦150,000 received</text><rect x=\"8\" y=\"83\" width=\"415\" height=\"70\" rx=\"9\" fill=\"#e5f6e9\"/><rect x=\"438\" y=\"83\" width=\"214\" height=\"70\" rx=\"9\" fill=\"#fff2df\"/><text x=\"215\" y=\"111\" font-size=\"17\">Share capital</text><text x=\"215\" y=\"138\" font-size=\"22\" font-weight=\"700\">₦100,000</text><text x=\"545\" y=\"111\" font-size=\"17\">Premium</text><text x=\"545\" y=\"138\" font-size=\"22\" font-weight=\"700\">₦50,000</text></g></svg></div>","interpretation":"<div class=\"acct-diagram\"><h3>Same profit, different percentages</h3><svg viewBox=\"0 0 660 174\" role=\"img\" aria-label=\"Cost 240000, sales 300000, gross profit 60000; mark-up 25 percent on cost, margin 20 percent on sales.\"><g font-family=\"system-ui\" text-anchor=\"middle\" fill=\"#14243d\"><rect x=\"8\" y=\"10\" width=\"644\" height=\"44\" rx=\"9\" fill=\"#e4f1ff\"/><text x=\"330\" y=\"38\" font-size=\"18\">Cost ₦240,000 → Sales ₦300,000 → Profit ₦60,000</text><rect x=\"8\" y=\"73\" width=\"310\" height=\"88\" rx=\"9\" fill=\"#e5f6e9\"/><rect x=\"342\" y=\"73\" width=\"310\" height=\"88\" rx=\"9\" fill=\"#fff2df\"/><text x=\"163\" y=\"108\" font-size=\"18\">Mark-up (on COST)</text><text x=\"163\" y=\"142\" font-size=\"25\" font-weight=\"700\">25%</text><text x=\"497\" y=\"108\" font-size=\"18\">Margin (on SALES)</text><text x=\"497\" y=\"142\" font-size=\"25\" font-weight=\"700\">20%</text></g></svg></div>","cash-book":"<div class=\"acct-diagram\"><h3>Cash book — two sides</h3><svg viewBox=\"0 0 660 160\" role=\"img\" aria-label=\"Cash book: debit receipts on left, credit payments on right.\"><rect x=\"8\" y=\"8\" width=\"314\" height=\"140\" rx=\"10\" fill=\"#e4f1ff\" stroke=\"#245387\"/><rect x=\"338\" y=\"8\" width=\"314\" height=\"140\" rx=\"10\" fill=\"#fff2df\" stroke=\"#b77725\"/><g font-family=\"system-ui\" fill=\"#14243d\" text-anchor=\"middle\"><text x=\"165\" y=\"44\" font-size=\"21\" font-weight=\"700\">DEBIT — RECEIPTS</text><text x=\"165\" y=\"82\" font-size=\"17\">Cash / bank coming IN</text><text x=\"165\" y=\"115\" font-size=\"16\">Discount allowed</text><text x=\"495\" y=\"44\" font-size=\"21\" font-weight=\"700\">CREDIT — PAYMENTS</text><text x=\"495\" y=\"82\" font-size=\"17\">Cash / bank going OUT</text><text x=\"495\" y=\"115\" font-size=\"16\">Discount received</text></g></svg><p>A contra transfer from cash to bank appears on opposite sides of the cash and bank columns.</p></div>","bank-reconciliation":"<div class=\"acct-diagram\"><h3>Reconciliation: timing differences</h3><svg viewBox=\"0 0 660 200\" role=\"img\" aria-label=\"Adjusted cash book 97000 plus unpresented cheque 18000 minus uncredited deposit 11000 equals bank statement 104000.\"><g font-family=\"system-ui\" fill=\"#14243d\" text-anchor=\"middle\"><rect x=\"12\" y=\"12\" width=\"636\" height=\"44\" rx=\"8\" fill=\"#e4f1ff\"/><text x=\"330\" y=\"41\" font-size=\"20\" font-weight=\"700\">Updated cash book: ₦97,000</text><rect x=\"12\" y=\"72\" width=\"306\" height=\"48\" rx=\"8\" fill=\"#e5f6e9\"/><text x=\"165\" y=\"102\" font-size=\"18\">+ Unpresented ₦18,000</text><rect x=\"342\" y=\"72\" width=\"306\" height=\"48\" rx=\"8\" fill=\"#fff2df\"/><text x=\"495\" y=\"102\" font-size=\"18\">− Uncredited ₦11,000</text><rect x=\"12\" y=\"137\" width=\"636\" height=\"49\" rx=\"8\" fill=\"#f0eaff\"/><text x=\"330\" y=\"168\" font-size=\"20\" font-weight=\"700\">Bank statement: ₦104,000</text></g></svg></div>","trial-balance-errors":"<div class=\"acct-diagram\"><h3>Trial balance — debit equals credit</h3><svg viewBox=\"0 0 660 175\" role=\"img\" aria-label=\"Trial balance debit 400000 equals credit 400000; equality does not prove absence of errors.\"><rect x=\"10\" y=\"10\" width=\"310\" height=\"105\" rx=\"9\" fill=\"#e4f1ff\"/><rect x=\"340\" y=\"10\" width=\"310\" height=\"105\" rx=\"9\" fill=\"#e5f6e9\"/><g font-family=\"system-ui\" fill=\"#14243d\" text-anchor=\"middle\"><text x=\"165\" y=\"49\" font-size=\"21\">Debit total</text><text x=\"165\" y=\"88\" font-size=\"27\" font-weight=\"700\">₦400,000</text><text x=\"495\" y=\"49\" font-size=\"21\">Credit total</text><text x=\"495\" y=\"88\" font-size=\"27\" font-weight=\"700\">₦400,000</text><text x=\"330\" y=\"153\" font-size=\"17\">Equal totals ≠ error-free accounts</text></g></svg></div>","final-accounts":"<div class=\"acct-diagram\"><h3>Trading account calculation</h3><svg viewBox=\"0 0 660 190\" role=\"img\" aria-label=\"Net sales 830000 minus cost of sales 500000 equals gross profit 330000.\"><g font-family=\"system-ui\" text-anchor=\"middle\" fill=\"#14243d\"><rect x=\"8\" y=\"25\" width=\"200\" height=\"102\" rx=\"10\" fill=\"#e4f1ff\"/><rect x=\"230\" y=\"25\" width=\"200\" height=\"102\" rx=\"10\" fill=\"#fff2df\"/><rect x=\"452\" y=\"25\" width=\"200\" height=\"102\" rx=\"10\" fill=\"#e5f6e9\"/><text x=\"108\" y=\"62\" font-size=\"18\">Net sales</text><text x=\"108\" y=\"98\" font-size=\"23\" font-weight=\"700\">₦830,000</text><text x=\"330\" y=\"62\" font-size=\"18\">Cost of sales</text><text x=\"330\" y=\"98\" font-size=\"23\" font-weight=\"700\">₦500,000</text><text x=\"552\" y=\"62\" font-size=\"18\">Gross profit</text><text x=\"552\" y=\"98\" font-size=\"23\" font-weight=\"700\">₦330,000</text><text x=\"218\" y=\"83\" font-size=\"23\">−</text><text x=\"441\" y=\"83\" font-size=\"23\">=</text><text x=\"330\" y=\"163\" font-size=\"17\">Gross profit is not the same as net profit</text></g></svg></div>","nature-concepts":"<div class=\"acct-diagram\"><h3>How the accounting equation stays balanced</h3><svg viewBox=\"0 0 680 210\" role=\"img\" aria-label=\"Assets equal liabilities plus owner's equity. Example: 700000 naira assets equal 200000 naira liabilities plus 500000 naira capital.\"><rect x=\"12\" y=\"35\" width=\"190\" height=\"112\" rx=\"12\" fill=\"#e4f1ff\" stroke=\"#245387\" stroke-width=\"2\"/><rect x=\"297\" y=\"35\" width=\"175\" height=\"112\" rx=\"12\" fill=\"#f0eaff\" stroke=\"#7151a4\" stroke-width=\"2\"/><rect x=\"493\" y=\"35\" width=\"175\" height=\"112\" rx=\"12\" fill=\"#e5f6e9\" stroke=\"#25805b\" stroke-width=\"2\"/><g font-family=\"system-ui\" text-anchor=\"middle\" fill=\"#14243d\"><text x=\"107\" y=\"72\" font-size=\"21\" font-weight=\"700\">Assets</text><text x=\"107\" y=\"109\" font-size=\"22\">₦700,000</text><text x=\"384\" y=\"72\" font-size=\"19\" font-weight=\"700\">Liabilities</text><text x=\"384\" y=\"109\" font-size=\"21\">₦200,000</text><text x=\"580\" y=\"72\" font-size=\"19\" font-weight=\"700\">Capital</text><text x=\"580\" y=\"109\" font-size=\"21\">₦500,000</text><text x=\"250\" y=\"102\" font-size=\"34\">=</text><text x=\"482\" y=\"102\" font-size=\"30\">+</text><text x=\"340\" y=\"189\" font-size=\"17\">Assets = Liabilities + Owner's equity</text></g></svg><p>Worked example: a ₦500,000 owner contribution and a ₦200,000 loan create ₦700,000 in assets. A loan is a liability, not income.</p></div>","source-documents":"<div class=\"acct-diagram\"><h3>Follow a credit sale from evidence to accounts</h3><svg viewBox=\"0 0 700 180\" role=\"img\" aria-label=\"Invoice leads to sales day book, then to ledger, then to trial balance.\"><g font-family=\"system-ui\" text-anchor=\"middle\" font-size=\"17\" font-weight=\"650\"><rect x=\"8\" y=\"35\" width=\"145\" height=\"70\" rx=\"10\" fill=\"#e4f1ff\" stroke=\"#245387\" stroke-width=\"2\"/><rect x=\"187\" y=\"35\" width=\"145\" height=\"70\" rx=\"10\" fill=\"#e5f6e9\" stroke=\"#25805b\" stroke-width=\"2\"/><rect x=\"366\" y=\"35\" width=\"145\" height=\"70\" rx=\"10\" fill=\"#fff2df\" stroke=\"#b77725\" stroke-width=\"2\"/><rect x=\"545\" y=\"35\" width=\"145\" height=\"70\" rx=\"10\" fill=\"#f0eaff\" stroke=\"#7151a4\" stroke-width=\"2\"/><g fill=\"#14243d\"><text x=\"80\" y=\"77\">Invoice</text><text x=\"259\" y=\"66\">Sales day</text><text x=\"259\" y=\"87\">book</text><text x=\"438\" y=\"77\">Ledger</text><text x=\"617\" y=\"66\">Trial</text><text x=\"617\" y=\"87\">balance</text><text x=\"170\" y=\"77\">→</text><text x=\"349\" y=\"77\">→</text><text x=\"528\" y=\"77\">→</text></g></g><text x=\"350\" y=\"148\" text-anchor=\"middle\" font-size=\"16\" fill=\"#14243d\" font-family=\"system-ui\">Credit sale of goods — not a cash sale or equipment purchase</text></svg><p>The document proves the transaction; the day book records it chronologically; the ledger classifies it; the trial balance lists ledger balances.</p></div>","double-entry":"<div class=\"acct-diagram\"><h3>Debit and credit — two sides of one transaction</h3><svg viewBox=\"0 0 680 235\" role=\"img\" aria-label=\"Credit sale of 70000 naira: debit customer's account 70000 naira, credit sales account 70000 naira.\"><g font-family=\"system-ui\" fill=\"#14243d\"><text x=\"340\" y=\"27\" text-anchor=\"middle\" font-size=\"19\" font-weight=\"700\">Goods sold on credit: ₦70,000</text><rect x=\"15\" y=\"49\" width=\"310\" height=\"130\" rx=\"12\" fill=\"#e4f1ff\" stroke=\"#245387\" stroke-width=\"2\"/><rect x=\"355\" y=\"49\" width=\"310\" height=\"130\" rx=\"12\" fill=\"#e5f6e9\" stroke=\"#25805b\" stroke-width=\"2\"/><text x=\"170\" y=\"84\" text-anchor=\"middle\" font-size=\"21\" font-weight=\"700\">DEBIT</text><text x=\"510\" y=\"84\" text-anchor=\"middle\" font-size=\"21\" font-weight=\"700\">CREDIT</text><text x=\"170\" y=\"118\" text-anchor=\"middle\" font-size=\"18\">Customer (receivable)</text><text x=\"510\" y=\"118\" text-anchor=\"middle\" font-size=\"18\">Sales (revenue)</text><text x=\"170\" y=\"153\" text-anchor=\"middle\" font-size=\"22\">₦70,000</text><text x=\"510\" y=\"153\" text-anchor=\"middle\" font-size=\"22\">₦70,000</text><text x=\"340\" y=\"212\" text-anchor=\"middle\" font-size=\"17\">Total debits = total credits</text></g></svg><p>Because the customer owes the business, the receivable increases (debit). Sales revenue increases (credit). Receiving payment later is a separate entry.</p></div>"};
  const accountingDiagramAnchors={"nature-concepts":"WORKED EXAMPLE — BUILD THE EQUATION","source-documents":"3. THE ACCOUNTING CYCLE","double-entry":"3. SIX WORKED TRANSACTIONS","cash-book":"WORKED EXAMPLE — RECORD FIVE TRANSACTIONS","bank-reconciliation":"WORKED EXAMPLE — ADJUST THEN RECONCILE","trial-balance-errors":"WORKED EXAMPLE — SIMPLE TRIAL BALANCE","final-accounts":"WORKED EXAMPLE — COMPLETE TRADING ACCOUNT","control-accounts":"WORKED EXAMPLE — FIND CLOSING DEBTORS","incomplete-records":"WORKED EXAMPLE — CAPITAL COMPARISON","stock-valuation":"WORKED EXAMPLE — FIFO VERSUS WEIGHTED AVERAGE","manufacturing":"WORKED EXAMPLE — COMPLETE MANUFACTURING ACCOUNT","not-for-profit":"WORKED EXAMPLE — SUBSCRIPTION INCOME","partnership":"WORKED EXAMPLE — APPROPRIATING PROFIT","companies":"WORKED EXAMPLE — ISSUE OF SHARES AT PREMIUM","interpretation":"WORKED EXAMPLE — MARGIN VERSUS MARK-UP"};
  function accountingLessonHtml(id, body) {
    const figure=accountingLessonDiagrams[id], anchor=accountingDiagramAnchors[id];
    const at=figure&&anchor?body.indexOf(anchor):-1;
    if(at<0)return fuText(body);
    return fuText(body.slice(0,at))+'<div class="kp-inline-diagram" style="overflow-x:auto;max-width:100%;margin:12px 0">'+figure+'</div>'+fuText(body.slice(at));
  }
  // English preview-equivalent worked-example cards, without changing the question bank.
  function englishLessonHtml(body) {
    const text=String(body||'');
    const pattern=/(?:^|\n)(Example\s*\([ivxlcdm]+\)[^\n]*\n)([\s\S]*?)(?=\nExample\s*\([ivxlcdm]+\)|\n\s*\n|$)/gi;
    let output='',last=0,match;
    while((match=pattern.exec(text))){
      const start=match.index+(text[match.index]==='\n'?1:0);
      const block=match[2],answer=/(?:^|\n)(?:Answer|Solution)\s*:\s*/i.exec(block);
      if(!answer)continue;
      const split=answer.index,answerStart=split+answer[0].length;
      output+=fuText(text.slice(last,start));
      output+='<section class="kp-english-example"><div class="kp-english-question"><strong>'+escHtml(match[1].trim())+'</strong>'+fuText(block.slice(0,split).trim())+'</div><div class="kp-english-answer"><strong>Answer</strong>'+fuText(block.slice(answerStart).trim())+'</div></section>';
      last=pattern.lastIndex;
    }
    return output+fuText(text.slice(last));
  }
  function startEnglishUnderstandingCheck(topic) {
    const items=window.TEACH_TOPICS?.english?.understandingChecks?.[topic];
    if(!Array.isArray(items)||items.length!==5){showInfoToast('This understanding check is unavailable. Please refresh.');return;}
    const button=[...document.querySelectorAll('#jambKeyPointsBody .kp-quick-check-btn')].find(b=>b.dataset.topic===topic);
    const wrap=button?.closest('.kp-practice-wrap');if(!wrap)return;
    document.querySelectorAll('#jambKeyPointsBody .kp-inline-practice').forEach(n=>n.remove());
    const panel=document.createElement('section');panel.className='kp-inline-practice';panel.setAttribute('aria-live','polite');
    wrap.insertAdjacentElement('afterend',panel);
    let index=0;const answers={};
    function draw(){
      const item=items[index],chosen=answers[index],answered=chosen!==undefined;
      const options=item.options.map((option,i)=>'<button type="button" class="kp-english-choice" data-english-choice="'+i+'" '+(answered?'disabled':'')+' aria-pressed="'+(chosen===i)+'">'+String.fromCharCode(65+i)+'. '+escHtml(option)+(answered&&i===item.answerIndex?' ✓':'')+'</button>').join('');
      panel.innerHTML='<h3>✨ Quick Understanding Check · English</h3><p>Question '+(index+1)+' of 5</p><p class="kp-english-quiz-question">'+escHtml(item.question)+'</p><div class="kp-english-choices">'+options+'</div>'+
        (answered?'<p class="kp-english-quiz-answer"><strong>'+(chosen===item.answerIndex?'Correct!':'Correct answer: '+String.fromCharCode(65+item.answerIndex))+ '</strong> '+escHtml(item.explanation)+'</p>':'')+
        '<div class="kp-english-quiz-controls"><button type="button" data-english-next '+(!answered?'disabled':'')+'>'+(index===4?'Start again':'Next question')+'</button><button type="button" data-english-close>Close</button></div>';
      panel.querySelectorAll('[data-english-choice]').forEach(btn=>btn.onclick=()=>{answers[index]=Number(btn.dataset.englishChoice);draw()});
      panel.querySelector('[data-english-next]').onclick=()=>{if(index===4){index=0;Object.keys(answers).forEach(k=>delete answers[k])}else index++;draw()};
      panel.querySelector('[data-english-close]').onclick=()=>panel.remove();
    }
    draw();panel.scrollIntoView({behavior:'smooth',block:'nearest'});
  }

  let kpRenderGeneration = 0;
  let kpPreparation;
  async function renderKeyPoints() {
    const generation = ++kpRenderGeneration;
    const subject = document.getElementById('kpSubjectSelect').value;
    if (!subject) { showKeyPointSubjects(); return; }
    document.getElementById('kpSubjectBack').hidden = false;
    const topicPicker = document.getElementById('kpTopicSelect');
    topicPicker.hidden = false;
    // Immediately discard stale lesson options before any asynchronous loading.
    if (topicPicker) {
      topicPicker.disabled = true;
      topicPicker.onchange = null;
      topicPicker.innerHTML = '<option value="">Loading ' + escHtml(fmt(subject || 'subject')) + ' lessons…</option>';
      topicPicker.setAttribute('aria-busy', 'true');
    }
    document.getElementById('jambKeyPointsBody').textContent = 'Preparing ' + fmt(subject || 'subject') + ' lessons…';
    if (!subject) return;
    // The shared content loader prepares one package at a time.
    if (kpPreparation) await kpPreparation;
    if (generation !== kpRenderGeneration) return;
    kpPreparation = prepareContent([subject], `Preparing ${fmt(subject)}…`);
    const ready = await kpPreparation.finally(() => { kpPreparation = null; });
    if (generation !== kpRenderGeneration || document.getElementById('kpSubjectSelect').value !== subject) return;
    if (!ready) {
      if (topicPicker) topicPicker.innerHTML = '<option value="">Lessons unavailable — choose a subject to retry</option>';
      return;
    }
    const t = window.TEACH_TOPICS?.[subject];
    const body = document.getElementById('jambKeyPointsBody');
    if (!t) { body.innerHTML = '<p class="jqc-sub">No lessons for this subject yet.</p>'; if (topicPicker) topicPicker.innerHTML = '<option value="">No lessons available</option>'; return; }
    const science = SCIENCE_KEY_POINTS.has(subject);
    // Count only usable, loaded past questions, including new-year repeats.
    const counts = {};
    (QUESTION_BANK[subject] || []).forEach(q => {
      if ((science && !q.year) || q.reviewPending || !Array.isArray(q.options) || q.options.length < 2) return;
      const id = mappedKeyPointTopic(subject, q);
      if (id && t.lessons[id]) counts[id] = (counts[id] || 0) + 1;
    });
    // Preserve the syllabus / author-defined teaching sequence.
    const mathPreviewOrder = ["number-bases","fractions-decimals","commercial","indices","logarithms","surds","sets","algebra","equations","quadratics","variation","inequalities","sequences","binary-operations","matrices","geometry","mensuration","loci","coordinate","trigonometry","differentiation","applications-differentiation","integration","representation-data","measures-location","measures-dispersion","statistics","permutations","probability"];
    const ids = subject === 'mathematics' ? [...mathPreviewOrder.filter(id => t.lessons?.[id]), ...Object.keys(t.lessons || {}).filter(id => !mathPreviewOrder.includes(id))] : Object.keys(t.lessons || {});
    const paid = checkAccess();
    body.innerHTML = ids.map((id, i) => {
      const L = t.lessons[id];
      const n = counts[id] || 0;
      const meta = n ? `<span class="kp-count">${n} past question${n === 1 ? '' : 's'}</span>` : '';
      if (!paid && i >= KP_FREE_TOPICS) {
        return `<div class="kp-topic kp-locked" data-locked="1"><span>🔒 ${escHtml(L.title)}</span>${meta}</div>`;
      }
      return `<details class="kp-topic"><summary>${escHtml(L.title)} ${meta}</summary><div class="topic-body"><div class="kp-lesson-content" data-lesson="${escHtml(id)}">${science ? "" : subject === "accounting" ? accountingLessonHtml(id, L.body) : subject === "mathematics" ? mathTopicHtml(L.body, id) : subject === "english" ? englishLessonHtml(L.body) : fuText(L.body)}</div><div class="kp-practice-wrap"><button type="button" class="kp-quick-check-btn" data-topic="${escHtml(id)}">✨ Test Your Knowledge · 5 Questions</button><button type="button" class="kp-practice-btn" data-topic="${escHtml(id)}">📝 Practice JAMB Past Questions on This Topic →</button>${n ? `<p class="kp-practice-note">${n} mapped past question${n === 1 ? "" : "s"} available</p>` : `<p class="kp-practice-note">${science ? "Verified JAMB past questions are pending." : "Tap to check available questions for this lesson"}</p>`}</div></div></details>`;
    }).join('') + (paid ? '' : `<p class="kp-unlock">Unlock all ${ids.length} topics with Full Access. <button type="button" class="kp-unlock-btn">Upgrade →</button></p>`);
    const topicSelect = document.getElementById('kpTopicSelect');
    if (topicSelect) {
      topicSelect.innerHTML = '<option value="">Choose a lesson topic…</option>' + ids.map((id, i) => '<option value="' + i + '">' + (i + 1) + '. ' + escHtml(t.lessons[id].title) + (subject === 'mathematics' ? ' · ✓ Revised' : '') + (paid || i < KP_FREE_TOPICS ? '' : ' 🔒') + '</option>').join('');
      topicSelect.disabled = false;
      topicSelect.removeAttribute('aria-busy');
      topicSelect.onchange = () => {
        const index = Number(topicSelect.value);
        if (topicSelect.value === '') return;
        if (!paid && index >= KP_FREE_TOPICS) { showPaywall('premium'); topicSelect.value = ''; return; }
        const details = body.querySelectorAll('details.kp-topic')[index];
        if (!details) return;
        body.querySelectorAll('details.kp-topic').forEach(item => { if (item !== details) item.open = false; });
        details.open = true;
        details.scrollIntoView({ behavior: 'smooth', block: 'start' });
      };
    }
    const openTopics = [...body.querySelectorAll('details.kp-topic')];
    openTopics.forEach((details, i) => {
      details.addEventListener('toggle', () => {
        if (!details.open) return;
        if (topicSelect) topicSelect.value = String(i);
        if (!science) return;
        const root = details.querySelector('.kp-lesson-content');
        if (root.dataset.scienceReady) return;
        const id = root.dataset.lesson;
        renderScienceLesson(root, subject, id, t.lessons[id].body, { hideQuickCheck: true });
        root.classList.add('kp-science-lesson');
        root.dataset.scienceReady = 'true';
        kpPaintHighlights(root, subject, id);
      });
      const nav = document.createElement('div');
      nav.className = 'kp-lesson-nav';
      if (i > 0) {
        const previous = document.createElement('button'); previous.type = 'button'; previous.textContent = '← Previous lesson';
        previous.onclick = () => { const prev = openTopics[i - 1]; details.open = false; prev.open = true; if (topicSelect) topicSelect.value = String(i - 1); prev.scrollIntoView({behavior:'smooth',block:'start'}); };
        nav.appendChild(previous);
      }
      if (i < openTopics.length - 1) {
        const next = document.createElement('button'); next.type = 'button'; next.textContent = 'Next lesson →';
        next.onclick = () => { const following = openTopics[i + 1]; details.open = false; following.open = true; if (topicSelect) topicSelect.value = String(i + 1); following.scrollIntoView({behavior:'smooth',block:'start'}); };
        nav.appendChild(next);
      } else if (!paid && ids.length > openTopics.length) {
        const next = document.createElement('button'); next.type = 'button'; next.textContent = 'Unlock next lessons →'; next.onclick = () => showPaywall('premium'); nav.appendChild(next);
      }
      details.querySelector('.topic-body')?.appendChild(nav);
    });
    body.querySelectorAll('[data-locked], .kp-unlock-btn').forEach(n => n.addEventListener('click', () => { closeKeyPoints(); showPaywall('premium'); }));
    body.querySelectorAll('.kp-practice-btn').forEach(btn => btn.addEventListener('click', () => startKeyPointPractice(subject, btn.dataset.topic)));
    body.querySelectorAll('.kp-quick-check-btn').forEach(btn => btn.addEventListener('click', () => subject === 'english' ? startEnglishUnderstandingCheck(btn.dataset.topic) : startKeyPointPractice(subject, btn.dataset.topic, 'quick')));
    if (subject === 'economics') {
      // Build diagrams only when a lesson is opened. Rendering every lesson at
      // once was unnecessarily expensive on low-memory mobile browsers.
      body.querySelectorAll('details.kp-topic').forEach(details => {
        const root = details.querySelector('.kp-lesson-content');
        if (!root) return;
        const host = document.createElement('section');
        host.className = 'kp-economics-visuals';
        host.setAttribute('aria-label', 'Economics lesson diagrams and worked tables');
        root.parentNode.insertBefore(host, root);
        let finished = false;
        let inFlight = false;
        async function draw() {
          if (!details.open || finished || inFlight) return;
          inFlight = true;
          host.textContent = 'Preparing lesson diagrams…';
          try {
            await ensureEconomicsVisuals();
            if (!details.isConnected || !details.open) return;
            host.replaceChildren();
            window.renderEconomicsGraphs(root.dataset.lesson, { host, lesson: root, inline: true });
            finished = true;
            if (!host.children.length) host.textContent = 'This lesson has no separate diagrams.';
          } catch (err) {
            host.textContent = 'Diagrams could not load: ' + err.message + '. Tap here to retry.';
            host.setAttribute('role', 'status');
            host.onclick = () => { host.onclick = null; draw(); };
            console.warn('Economics diagrams:', root.dataset.lesson, err);
          } finally { inFlight = false; }
        }
        details.addEventListener('toggle', draw);
        if (details.open) draw();
      });
    }
    if (subject === 'commerce') {
      body.querySelectorAll('details.kp-topic').forEach(details => {
        const root = details.querySelector('.kp-lesson-content');
        if (!root) return;
        let completed = false;
        let pending = false;
        async function draw() {
          if (!details.open || completed || pending) return;
          pending = true;
          try {
            await ensureCommerceVisuals();
            if (!details.isConnected || !details.open) return;
            window.renderCommerceDiagrams(root.dataset.lesson, { lesson: root });
            completed = true;
          } catch (error) {
            const notice = document.createElement('p');
            notice.className = 'kp-diagram-missing';
            notice.textContent = 'Commerce diagrams could not load. Tap here to retry.';
            notice.onclick = () => { notice.remove(); draw(); };
            root.appendChild(notice);
          } finally { pending = false; }
        }
        details.addEventListener('toggle', draw);
        if (details.open) draw();
      });
    }
    if (subject === 'accounting') {
      const accountingDiagrams={"control-accounts":"<div class=\"acct-diagram\"><h3>Sales ledger control account — movement</h3><svg viewBox=\"0 0 660 190\" role=\"img\" aria-label=\"Opening debtors 180000 plus credit sales 420000 less receipts 310000 less returns 24000 less discounts 6000 less bad debts 10000 equals closing debtors 250000.\"><g font-family=\"system-ui\" text-anchor=\"middle\" fill=\"#14243d\"><rect x=\"8\" y=\"10\" width=\"644\" height=\"46\" rx=\"9\" fill=\"#e4f1ff\"/><text x=\"330\" y=\"40\" font-size=\"19\">Opening ₦180,000 + Credit sales ₦420,000</text><rect x=\"8\" y=\"70\" width=\"644\" height=\"46\" rx=\"9\" fill=\"#fff2df\"/><text x=\"330\" y=\"100\" font-size=\"18\">− Receipts ₦310,000 − Returns ₦24,000</text><rect x=\"8\" y=\"130\" width=\"644\" height=\"46\" rx=\"9\" fill=\"#e5f6e9\"/><text x=\"330\" y=\"160\" font-size=\"18\">− Discounts ₦6,000 − Bad debts ₦10,000 = ₦250,000</text></g></svg></div>","incomplete-records":"<div class=\"acct-diagram\"><h3>Profit from changes in capital</h3><svg viewBox=\"0 0 660 160\" role=\"img\" aria-label=\"Closing capital 520000 plus drawings 65000 minus extra capital 40000 minus opening capital 350000 equals profit 195000.\"><rect x=\"8\" y=\"12\" width=\"644\" height=\"128\" rx=\"12\" fill=\"#e4f1ff\"/><g font-family=\"system-ui\" text-anchor=\"middle\" fill=\"#14243d\"><text x=\"330\" y=\"48\" font-size=\"20\" font-weight=\"700\">Profit = Closing capital + Drawings</text><text x=\"330\" y=\"79\" font-size=\"20\" font-weight=\"700\">− Additional capital − Opening capital</text><text x=\"330\" y=\"115\" font-size=\"20\">₦520,000 + ₦65,000 − ₦40,000 − ₦350,000 = ₦195,000</text></g></svg></div>","stock-valuation":"<div class=\"acct-diagram\"><h3>Inventory valuation — FIFO vs weighted average</h3><svg viewBox=\"0 0 660 174\" role=\"img\" aria-label=\"80 units remaining; FIFO value 20800 naira; weighted average value 18400 naira.\"><g font-family=\"system-ui\" fill=\"#14243d\" text-anchor=\"middle\"><rect x=\"10\" y=\"12\" width=\"310\" height=\"145\" rx=\"12\" fill=\"#e4f1ff\"/><rect x=\"340\" y=\"12\" width=\"310\" height=\"145\" rx=\"12\" fill=\"#e5f6e9\"/><text x=\"165\" y=\"49\" font-size=\"21\" font-weight=\"700\">FIFO</text><text x=\"165\" y=\"87\" font-size=\"19\">80 × ₦260</text><text x=\"165\" y=\"127\" font-size=\"25\" font-weight=\"700\">₦20,800</text><text x=\"495\" y=\"49\" font-size=\"21\" font-weight=\"700\">Weighted average</text><text x=\"495\" y=\"87\" font-size=\"19\">80 × ₦230</text><text x=\"495\" y=\"127\" font-size=\"25\" font-weight=\"700\">₦18,400</text></g></svg></div>","manufacturing":"<div class=\"acct-diagram\"><h3>Manufacturing cost flow</h3><svg viewBox=\"0 0 660 200\" role=\"img\" aria-label=\"Materials consumed 260000 plus direct wages 180000 plus direct expenses 20000 equals prime cost 460000, plus factory overhead 140000, plus opening work in progress 35000, minus closing work in progress 25000, equals production cost 610000.\"><g font-family=\"system-ui\" text-anchor=\"middle\" fill=\"#14243d\"><rect x=\"8\" y=\"10\" width=\"644\" height=\"42\" rx=\"8\" fill=\"#e4f1ff\"/><text x=\"330\" y=\"38\" font-size=\"18\">Materials ₦260k + Labour ₦180k + Direct expenses ₦20k</text><text x=\"330\" y=\"78\" font-size=\"19\" font-weight=\"700\">↓ Prime cost = ₦460,000</text><rect x=\"8\" y=\"91\" width=\"644\" height=\"42\" rx=\"8\" fill=\"#fff2df\"/><text x=\"330\" y=\"119\" font-size=\"18\">+ Factory overhead ₦140k + Opening WIP ₦35k − Closing WIP ₦25k</text><rect x=\"8\" y=\"145\" width=\"644\" height=\"42\" rx=\"8\" fill=\"#e5f6e9\"/><text x=\"330\" y=\"173\" font-size=\"20\" font-weight=\"700\">Cost of production = ₦610,000</text></g></svg></div>","not-for-profit":"<div class=\"acct-diagram\"><h3>Club subscriptions: cash is not the same as income</h3><svg viewBox=\"0 0 660 164\" role=\"img\" aria-label=\"Cash received 260000 plus closing owing 25000 minus opening owing 18000 plus opening advance 12000 minus closing advance 20000 equals subscription income 259000.\"><g font-family=\"system-ui\" text-anchor=\"middle\" fill=\"#14243d\"><rect x=\"8\" y=\"10\" width=\"644\" height=\"144\" rx=\"10\" fill=\"#e4f1ff\"/><text x=\"330\" y=\"42\" font-size=\"18\">Cash received ₦260,000</text><text x=\"330\" y=\"72\" font-size=\"17\">+ Closing owing ₦25k − Opening owing ₦18k</text><text x=\"330\" y=\"102\" font-size=\"17\">+ Opening advance ₦12k − Closing advance ₦20k</text><text x=\"330\" y=\"135\" font-size=\"22\" font-weight=\"700\">Income earned = ₦259,000</text></g></svg></div>","partnership":"<div class=\"acct-diagram\"><h3>Partnership residual profit — 3:2</h3><svg viewBox=\"0 0 660 178\" role=\"img\" aria-label=\"Residual profit 405000 divided 3 to 2: Amina 243000 and Bassey 162000.\"><g font-family=\"system-ui\" fill=\"#14243d\" text-anchor=\"middle\"><rect x=\"8\" y=\"10\" width=\"644\" height=\"48\" rx=\"9\" fill=\"#e4f1ff\"/><text x=\"330\" y=\"41\" font-size=\"20\" font-weight=\"700\">Residual profit = ₦405,000</text><rect x=\"8\" y=\"76\" width=\"379\" height=\"86\" rx=\"9\" fill=\"#e5f6e9\"/><rect x=\"401\" y=\"76\" width=\"251\" height=\"86\" rx=\"9\" fill=\"#fff2df\"/><text x=\"197\" y=\"112\" font-size=\"19\">Amina · 3/5</text><text x=\"197\" y=\"144\" font-size=\"23\" font-weight=\"700\">₦243,000</text><text x=\"526\" y=\"112\" font-size=\"19\">Bassey · 2/5</text><text x=\"526\" y=\"144\" font-size=\"23\" font-weight=\"700\">₦162,000</text></g></svg></div>","companies":"<div class=\"acct-diagram\"><h3>Shares issued above nominal value</h3><svg viewBox=\"0 0 660 170\" role=\"img\" aria-label=\"50 thousand shares issued at 3 naira produce 150000 cash, split into share capital 100000 and share premium 50000.\"><g font-family=\"system-ui\" fill=\"#14243d\" text-anchor=\"middle\"><rect x=\"8\" y=\"12\" width=\"644\" height=\"52\" rx=\"9\" fill=\"#e4f1ff\"/><text x=\"330\" y=\"46\" font-size=\"20\" font-weight=\"700\">50,000 shares × ₦3 = ₦150,000 received</text><rect x=\"8\" y=\"83\" width=\"415\" height=\"70\" rx=\"9\" fill=\"#e5f6e9\"/><rect x=\"438\" y=\"83\" width=\"214\" height=\"70\" rx=\"9\" fill=\"#fff2df\"/><text x=\"215\" y=\"111\" font-size=\"17\">Share capital</text><text x=\"215\" y=\"138\" font-size=\"22\" font-weight=\"700\">₦100,000</text><text x=\"545\" y=\"111\" font-size=\"17\">Premium</text><text x=\"545\" y=\"138\" font-size=\"22\" font-weight=\"700\">₦50,000</text></g></svg></div>","interpretation":"<div class=\"acct-diagram\"><h3>Same profit, different percentages</h3><svg viewBox=\"0 0 660 174\" role=\"img\" aria-label=\"Cost 240000, sales 300000, gross profit 60000; mark-up 25 percent on cost, margin 20 percent on sales.\"><g font-family=\"system-ui\" text-anchor=\"middle\" fill=\"#14243d\"><rect x=\"8\" y=\"10\" width=\"644\" height=\"44\" rx=\"9\" fill=\"#e4f1ff\"/><text x=\"330\" y=\"38\" font-size=\"18\">Cost ₦240,000 → Sales ₦300,000 → Profit ₦60,000</text><rect x=\"8\" y=\"73\" width=\"310\" height=\"88\" rx=\"9\" fill=\"#e5f6e9\"/><rect x=\"342\" y=\"73\" width=\"310\" height=\"88\" rx=\"9\" fill=\"#fff2df\"/><text x=\"163\" y=\"108\" font-size=\"18\">Mark-up (on COST)</text><text x=\"163\" y=\"142\" font-size=\"25\" font-weight=\"700\">25%</text><text x=\"497\" y=\"108\" font-size=\"18\">Margin (on SALES)</text><text x=\"497\" y=\"142\" font-size=\"25\" font-weight=\"700\">20%</text></g></svg></div>","cash-book":"<div class=\"acct-diagram\"><h3>Cash book — two sides</h3><svg viewBox=\"0 0 660 160\" role=\"img\" aria-label=\"Cash book: debit receipts on left, credit payments on right.\"><rect x=\"8\" y=\"8\" width=\"314\" height=\"140\" rx=\"10\" fill=\"#e4f1ff\" stroke=\"#245387\"/><rect x=\"338\" y=\"8\" width=\"314\" height=\"140\" rx=\"10\" fill=\"#fff2df\" stroke=\"#b77725\"/><g font-family=\"system-ui\" fill=\"#14243d\" text-anchor=\"middle\"><text x=\"165\" y=\"44\" font-size=\"21\" font-weight=\"700\">DEBIT — RECEIPTS</text><text x=\"165\" y=\"82\" font-size=\"17\">Cash / bank coming IN</text><text x=\"165\" y=\"115\" font-size=\"16\">Discount allowed</text><text x=\"495\" y=\"44\" font-size=\"21\" font-weight=\"700\">CREDIT — PAYMENTS</text><text x=\"495\" y=\"82\" font-size=\"17\">Cash / bank going OUT</text><text x=\"495\" y=\"115\" font-size=\"16\">Discount received</text></g></svg><p>A contra transfer from cash to bank appears on opposite sides of the cash and bank columns.</p></div>","bank-reconciliation":"<div class=\"acct-diagram\"><h3>Reconciliation: timing differences</h3><svg viewBox=\"0 0 660 200\" role=\"img\" aria-label=\"Adjusted cash book 97000 plus unpresented cheque 18000 minus uncredited deposit 11000 equals bank statement 104000.\"><g font-family=\"system-ui\" fill=\"#14243d\" text-anchor=\"middle\"><rect x=\"12\" y=\"12\" width=\"636\" height=\"44\" rx=\"8\" fill=\"#e4f1ff\"/><text x=\"330\" y=\"41\" font-size=\"20\" font-weight=\"700\">Updated cash book: ₦97,000</text><rect x=\"12\" y=\"72\" width=\"306\" height=\"48\" rx=\"8\" fill=\"#e5f6e9\"/><text x=\"165\" y=\"102\" font-size=\"18\">+ Unpresented ₦18,000</text><rect x=\"342\" y=\"72\" width=\"306\" height=\"48\" rx=\"8\" fill=\"#fff2df\"/><text x=\"495\" y=\"102\" font-size=\"18\">− Uncredited ₦11,000</text><rect x=\"12\" y=\"137\" width=\"636\" height=\"49\" rx=\"8\" fill=\"#f0eaff\"/><text x=\"330\" y=\"168\" font-size=\"20\" font-weight=\"700\">Bank statement: ₦104,000</text></g></svg></div>","trial-balance-errors":"<div class=\"acct-diagram\"><h3>Trial balance — debit equals credit</h3><svg viewBox=\"0 0 660 175\" role=\"img\" aria-label=\"Trial balance debit 400000 equals credit 400000; equality does not prove absence of errors.\"><rect x=\"10\" y=\"10\" width=\"310\" height=\"105\" rx=\"9\" fill=\"#e4f1ff\"/><rect x=\"340\" y=\"10\" width=\"310\" height=\"105\" rx=\"9\" fill=\"#e5f6e9\"/><g font-family=\"system-ui\" fill=\"#14243d\" text-anchor=\"middle\"><text x=\"165\" y=\"49\" font-size=\"21\">Debit total</text><text x=\"165\" y=\"88\" font-size=\"27\" font-weight=\"700\">₦400,000</text><text x=\"495\" y=\"49\" font-size=\"21\">Credit total</text><text x=\"495\" y=\"88\" font-size=\"27\" font-weight=\"700\">₦400,000</text><text x=\"330\" y=\"153\" font-size=\"17\">Equal totals ≠ error-free accounts</text></g></svg></div>","final-accounts":"<div class=\"acct-diagram\"><h3>Trading account calculation</h3><svg viewBox=\"0 0 660 190\" role=\"img\" aria-label=\"Net sales 830000 minus cost of sales 500000 equals gross profit 330000.\"><g font-family=\"system-ui\" text-anchor=\"middle\" fill=\"#14243d\"><rect x=\"8\" y=\"25\" width=\"200\" height=\"102\" rx=\"10\" fill=\"#e4f1ff\"/><rect x=\"230\" y=\"25\" width=\"200\" height=\"102\" rx=\"10\" fill=\"#fff2df\"/><rect x=\"452\" y=\"25\" width=\"200\" height=\"102\" rx=\"10\" fill=\"#e5f6e9\"/><text x=\"108\" y=\"62\" font-size=\"18\">Net sales</text><text x=\"108\" y=\"98\" font-size=\"23\" font-weight=\"700\">₦830,000</text><text x=\"330\" y=\"62\" font-size=\"18\">Cost of sales</text><text x=\"330\" y=\"98\" font-size=\"23\" font-weight=\"700\">₦500,000</text><text x=\"552\" y=\"62\" font-size=\"18\">Gross profit</text><text x=\"552\" y=\"98\" font-size=\"23\" font-weight=\"700\">₦330,000</text><text x=\"218\" y=\"83\" font-size=\"23\">−</text><text x=\"441\" y=\"83\" font-size=\"23\">=</text><text x=\"330\" y=\"163\" font-size=\"17\">Gross profit is not the same as net profit</text></g></svg></div>","nature-concepts":"<div class=\"acct-diagram\"><h3>How the accounting equation stays balanced</h3><svg viewBox=\"0 0 680 210\" role=\"img\" aria-label=\"Assets equal liabilities plus owner's equity. Example: 700000 naira assets equal 200000 naira liabilities plus 500000 naira capital.\"><rect x=\"12\" y=\"35\" width=\"190\" height=\"112\" rx=\"12\" fill=\"#e4f1ff\" stroke=\"#245387\" stroke-width=\"2\"/><rect x=\"297\" y=\"35\" width=\"175\" height=\"112\" rx=\"12\" fill=\"#f0eaff\" stroke=\"#7151a4\" stroke-width=\"2\"/><rect x=\"493\" y=\"35\" width=\"175\" height=\"112\" rx=\"12\" fill=\"#e5f6e9\" stroke=\"#25805b\" stroke-width=\"2\"/><g font-family=\"system-ui\" text-anchor=\"middle\" fill=\"#14243d\"><text x=\"107\" y=\"72\" font-size=\"21\" font-weight=\"700\">Assets</text><text x=\"107\" y=\"109\" font-size=\"22\">₦700,000</text><text x=\"384\" y=\"72\" font-size=\"19\" font-weight=\"700\">Liabilities</text><text x=\"384\" y=\"109\" font-size=\"21\">₦200,000</text><text x=\"580\" y=\"72\" font-size=\"19\" font-weight=\"700\">Capital</text><text x=\"580\" y=\"109\" font-size=\"21\">₦500,000</text><text x=\"250\" y=\"102\" font-size=\"34\">=</text><text x=\"482\" y=\"102\" font-size=\"30\">+</text><text x=\"340\" y=\"189\" font-size=\"17\">Assets = Liabilities + Owner's equity</text></g></svg><p>Worked example: a ₦500,000 owner contribution and a ₦200,000 loan create ₦700,000 in assets. A loan is a liability, not income.</p></div>","source-documents":"<div class=\"acct-diagram\"><h3>Follow a credit sale from evidence to accounts</h3><svg viewBox=\"0 0 700 180\" role=\"img\" aria-label=\"Invoice leads to sales day book, then to ledger, then to trial balance.\"><g font-family=\"system-ui\" text-anchor=\"middle\" font-size=\"17\" font-weight=\"650\"><rect x=\"8\" y=\"35\" width=\"145\" height=\"70\" rx=\"10\" fill=\"#e4f1ff\" stroke=\"#245387\" stroke-width=\"2\"/><rect x=\"187\" y=\"35\" width=\"145\" height=\"70\" rx=\"10\" fill=\"#e5f6e9\" stroke=\"#25805b\" stroke-width=\"2\"/><rect x=\"366\" y=\"35\" width=\"145\" height=\"70\" rx=\"10\" fill=\"#fff2df\" stroke=\"#b77725\" stroke-width=\"2\"/><rect x=\"545\" y=\"35\" width=\"145\" height=\"70\" rx=\"10\" fill=\"#f0eaff\" stroke=\"#7151a4\" stroke-width=\"2\"/><g fill=\"#14243d\"><text x=\"80\" y=\"77\">Invoice</text><text x=\"259\" y=\"66\">Sales day</text><text x=\"259\" y=\"87\">book</text><text x=\"438\" y=\"77\">Ledger</text><text x=\"617\" y=\"66\">Trial</text><text x=\"617\" y=\"87\">balance</text><text x=\"170\" y=\"77\">→</text><text x=\"349\" y=\"77\">→</text><text x=\"528\" y=\"77\">→</text></g></g><text x=\"350\" y=\"148\" text-anchor=\"middle\" font-size=\"16\" fill=\"#14243d\" font-family=\"system-ui\">Credit sale of goods — not a cash sale or equipment purchase</text></svg><p>The document proves the transaction; the day book records it chronologically; the ledger classifies it; the trial balance lists ledger balances.</p></div>","double-entry":"<div class=\"acct-diagram\"><h3>Debit and credit — two sides of one transaction</h3><svg viewBox=\"0 0 680 235\" role=\"img\" aria-label=\"Credit sale of 70000 naira: debit customer's account 70000 naira, credit sales account 70000 naira.\"><g font-family=\"system-ui\" fill=\"#14243d\"><text x=\"340\" y=\"27\" text-anchor=\"middle\" font-size=\"19\" font-weight=\"700\">Goods sold on credit: ₦70,000</text><rect x=\"15\" y=\"49\" width=\"310\" height=\"130\" rx=\"12\" fill=\"#e4f1ff\" stroke=\"#245387\" stroke-width=\"2\"/><rect x=\"355\" y=\"49\" width=\"310\" height=\"130\" rx=\"12\" fill=\"#e5f6e9\" stroke=\"#25805b\" stroke-width=\"2\"/><text x=\"170\" y=\"84\" text-anchor=\"middle\" font-size=\"21\" font-weight=\"700\">DEBIT</text><text x=\"510\" y=\"84\" text-anchor=\"middle\" font-size=\"21\" font-weight=\"700\">CREDIT</text><text x=\"170\" y=\"118\" text-anchor=\"middle\" font-size=\"18\">Customer (receivable)</text><text x=\"510\" y=\"118\" text-anchor=\"middle\" font-size=\"18\">Sales (revenue)</text><text x=\"170\" y=\"153\" text-anchor=\"middle\" font-size=\"22\">₦70,000</text><text x=\"510\" y=\"153\" text-anchor=\"middle\" font-size=\"22\">₦70,000</text><text x=\"340\" y=\"212\" text-anchor=\"middle\" font-size=\"17\">Total debits = total credits</text></g></svg><p>Because the customer owes the business, the receivable increases (debit). Sales revenue increases (credit). Receiving payment later is a separate entry.</p></div>"};
      const accountingAnchors={"nature-concepts":"WORKED EXAMPLE — BUILD THE EQUATION","source-documents":"3. THE ACCOUNTING CYCLE","double-entry":"3. SIX WORKED TRANSACTIONS","cash-book":"WORKED EXAMPLE — RECORD FIVE TRANSACTIONS","bank-reconciliation":"WORKED EXAMPLE — ADJUST THEN RECONCILE","trial-balance-errors":"WORKED EXAMPLE — SIMPLE TRIAL BALANCE","final-accounts":"WORKED EXAMPLE — COMPLETE TRADING ACCOUNT","control-accounts":"WORKED EXAMPLE — FIND CLOSING DEBTORS","incomplete-records":"WORKED EXAMPLE — CAPITAL COMPARISON","stock-valuation":"WORKED EXAMPLE — FIFO VERSUS WEIGHTED AVERAGE","manufacturing":"WORKED EXAMPLE — COMPLETE MANUFACTURING ACCOUNT","not-for-profit":"WORKED EXAMPLE — SUBSCRIPTION INCOME","partnership":"WORKED EXAMPLE — APPROPRIATING PROFIT","companies":"WORKED EXAMPLE — ISSUE OF SHARES AT PREMIUM","interpretation":"WORKED EXAMPLE — MARGIN VERSUS MARK-UP"};
      body.querySelectorAll('details.kp-topic').forEach(details => {
        const root=details.querySelector('.kp-lesson-content');
        if(!root || !accountingDiagrams[root.dataset.lesson])return;
        let drawn=false;
        const draw=()=>{
          if(drawn || !details.open)return;
          drawn=true;
          const anchor=accountingAnchors[root.dataset.lesson];
          const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
          let node,placed=false;
          while((node=walker.nextNode())){
            const index=node.textContent.indexOf(anchor);
            if(index<0)continue;
            const trailing=node.splitText(index);
            const figure=document.createElement('div');
            figure.className='kp-accounting-visual';
            figure.innerHTML=accountingDiagrams[root.dataset.lesson];
            trailing.parentNode.insertBefore(figure,trailing);
            placed=true;break;
          }
          if(!placed){const figure=document.createElement('div');figure.className='kp-accounting-visual';figure.innerHTML=accountingDiagrams[root.dataset.lesson];root.appendChild(figure)}
        };
        details.addEventListener('toggle',draw);
        if(details.open)draw();
      });
    }
    initLessonHighlights(subject, body);
    if(subject==='economics') {
      body.querySelectorAll('.kp-lesson-content').forEach(root=>{
        root.dataset.originalLessonText=t.lessons[root.dataset.lesson]?.body||'';
      });
    }
  }


  // Offline-first personal highlights. Account names are device-local identities;
  // cloud sync is deliberately not claimed without a verified authenticated API.
  const KP_HIGHLIGHT_PREFIX = 'myjamb-highlights-v1:';
  function kpHighlightStorageKey() {
    return KP_HIGHLIGHT_PREFIX + (loadCurrentUser() || 'guest');
  }
  function kpLoadHighlights() {
    try {
      const data = JSON.parse(localStorage.getItem(kpHighlightStorageKey()) || '[]');
      return Array.isArray(data) ? data.filter(x => x && x.id && x.subject && x.topic && x.quote) : [];
    } catch (_) { return []; }
  }
  function kpSaveHighlights(items) {
    try { localStorage.setItem(kpHighlightStorageKey(), JSON.stringify(items)); return true; }
    catch (_) { showInfoToast('Unable to save highlight on this device. Check available storage.'); return false; }
  }
  function kpTextNodes(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    let n;
    while ((n = walker.nextNode())) nodes.push(n);
    return nodes;
  }
  function kpOffsetOf(root, node, offset) {
    let total = 0;
    for (const textNode of kpTextNodes(root)) {
      if (textNode === node) return total + offset;
      total += textNode.textContent.length;
    }
    return -1;
  }
  function kpRangeForOffsets(root, start, end) {
    const nodes = kpTextNodes(root);
    let total = 0, begin = null, finish = null;
    for (const node of nodes) {
      const next = total + node.textContent.length;
      if (!begin && start >= total && start < next) begin = { node, offset: start - total };
      if (end > total && end <= next) { finish = { node, offset: end - total }; break; }
      total = next;
    }
    if (!begin || !finish) return null;
    const range = document.createRange();
    range.setStart(begin.node, begin.offset);
    range.setEnd(finish.node, finish.offset);
    return range;
  }
  function kpPaintHighlights(root, subject, topic) {
    const saved = kpLoadHighlights().filter(x => x.subject === subject && x.topic === topic);
    // Rebuild from the original lesson HTML to keep offsets stable.
    if (!root.dataset.baseHtml) root.dataset.baseHtml = root.innerHTML;
    root.innerHTML = root.dataset.baseHtml;
    const text = root.textContent;
    const valid = saved.filter(x => text.slice(x.start, x.end) === x.quote);
    // Reverse order ensures earlier offsets are unchanged by inserted markup.
    valid.sort((a, b) => b.start - a.start).forEach(x => {
      const range = kpRangeForOffsets(root, x.start, x.end);
      if (!range) return;
      const mark = document.createElement('mark');
      mark.className = 'kp-user-highlight';
      mark.title = 'Saved for revision';
      mark.dataset.highlightId = x.id;
      try { range.surroundContents(mark); }
      catch (_) { /* Cross-element selections are saved but not visually wrapped. */ }
    });
    // Highlight repaint restores original lesson HTML. Restore inline diagrams
    // in an already-open Economics lesson without changing highlight offsets.
    if(subject==='economics' && root.closest('details')?.open && typeof window.renderEconomicsGraphs==='function'){
      const host=root.parentNode.querySelector('.kp-economics-visuals');
      if(host){host.replaceChildren();window.renderEconomicsGraphs(topic,{host,lesson:root,inline:true});}
    }
  }
  let kpSelectedRange = null;
  function kpUpdateSelectionDock() {
    const dock = document.getElementById('kpSelectionDock');
    const modal = document.getElementById('jambKeyPointsModal');
    if (!dock || !modal || modal.classList.contains('hidden')) { if (dock) dock.hidden = true; return; }
    const selection = window.getSelection();
    const range = selection && !selection.isCollapsed && selection.rangeCount ? selection.getRangeAt(0) : null;
    const root = range?.startContainer?.parentElement?.closest?.('.kp-lesson-content');
    if (range && root && root.contains(range.endContainer) && range.toString().trim()) {
      kpSelectedRange = range.cloneRange();
      dock.hidden = false;
    } else if (!kpSelectedRange) dock.hidden = true;
    if (!dock.hidden) document.querySelector('#jambKeyPointsModal .kp-highlight-onboarding')?.remove();
  }
  document.addEventListener('selectionchange', kpUpdateSelectionDock);
  document.getElementById('kpSelectionSave')?.addEventListener('pointerdown', event => event.preventDefault());
  document.getElementById('kpSelectionSave')?.addEventListener('click', () => {
    if (kpSelectedRange) {
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(kpSelectedRange);
    }
    document.querySelector('#jambKeyPointsBody [data-kp-highlight]')?.click();
    kpSelectedRange = null;
    document.getElementById('kpSelectionDock').hidden = true;
  });
  document.getElementById('kpSelectionDismiss')?.addEventListener('click', () => {
    kpSelectedRange = null;
    window.getSelection()?.removeAllRanges();
    document.getElementById('kpSelectionDock').hidden = true;
  });
  function initLessonHighlights(subject, body) {
    const toolbar = document.createElement('div');
    toolbar.className = 'kp-highlight-toolbar';
    toolbar.innerHTML = '<span>Select a passage in a lesson, then tap Highlight.</span>' +
      '<button type="button" data-kp-highlight>🖍 Highlight selection</button>' +
      '<button type="button" data-kp-library>📚 My Highlights</button>';
    body.prepend(toolbar);
    const lessonRoots = [...body.querySelectorAll('.kp-lesson-content')];
    // Show the walkthrough beside the actual controls, only when a lesson is opened.
    const hintKey = 'myjamb-highlight-selection-tip-v1';
    let hintShown = false;
    try { hintShown = !!localStorage.getItem(hintKey); } catch (_) {}
    // Introduce highlighting as soon as a lesson is expanded, not only when
    // the bottom-of-lesson controls happen to intersect the viewport.
    function showHighlightBubble(controls, replay = false) {
      if ((!replay && hintShown) || document.querySelector('#jambKeyPointsModal .kp-highlight-bubble')) return;
      const card = document.querySelector('#jambKeyPointsModal .kp-card');
      if (!card) return;
      const bubble = document.createElement('div');
      bubble.className = 'kp-highlight-bubble kp-highlight-onboarding';
      bubble.setAttribute('role', 'status');
      bubble.innerHTML = '<strong>✨ Save important passages</strong>' +
        '<span>Press and hold text in a lesson to select it, then tap <b>Highlight</b>. ' +
        'Your highlights are saved for later revision in <b>My Highlights</b> on this device.</span>' +
        '<button type="button" aria-label="Dismiss highlighting tip">×</button>';
      card.appendChild(bubble);
      hintShown = true;
      try { localStorage.setItem(hintKey, '1'); } catch (_) {}
      let timer;
      const dismiss = () => { window.clearTimeout(timer); bubble.remove(); };
      bubble.querySelector('button').addEventListener('click', dismiss);
      timer = window.setTimeout(dismiss, 7000);
    }
    function watchHighlightControls(controls, details) {
      const onOpen = () => {
        if (!details.open || hintShown) return;
        // The toolbar sits above the lesson, where it can be discovered on open.
        showHighlightBubble(toolbar);
      };
      details.addEventListener('toggle', onOpen);
      if (details.open) onOpen();
    }
    // Also expose controls INSIDE every open lesson: students may be scrolled
    // far below the subject-level toolbar when selecting a passage.
    lessonRoots.forEach(root => {
      const controls = document.createElement('div');
      controls.className = 'kp-highlight-inline-controls';
      controls.innerHTML = '<span>🖍 Select text above to save it for revision</span>' +
        '<button type="button" data-kp-inline-highlight>Highlight selected text</button>' +
        '<button type="button" data-kp-inline-library>My Highlights</button>';
      root.insertAdjacentElement('afterend', controls);
      const replay = document.createElement('button');
      replay.type = 'button';
      replay.className = 'kp-highlight-help';
      replay.textContent = 'ⓘ How to highlight';
      replay.addEventListener('click', () => { showHighlightBubble(toolbar, true); });
      controls.append(replay);
      const details = root.closest('details');
      if (details) watchHighlightControls(controls, details);
      controls.querySelector('[data-kp-inline-highlight]').addEventListener('mousedown', e => e.preventDefault());
      controls.querySelector('[data-kp-inline-highlight]').addEventListener('click', () =>
        toolbar.querySelector('[data-kp-highlight]').click());
      controls.querySelector('[data-kp-inline-library]').addEventListener('click', () => {
        toolbar.querySelector('[data-kp-library]').click();
        toolbar.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
    lessonRoots.forEach(root => kpPaintHighlights(root, subject, root.dataset.lesson));
    // Pointer down prevents the button from collapsing the text selection.
    toolbar.querySelector('[data-kp-highlight]').addEventListener('mousedown', e => e.preventDefault());
    toolbar.querySelector('[data-kp-highlight]').addEventListener('click', () => {
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed || !selection.rangeCount) {
        showInfoToast('Select text in a lesson first, then tap Highlight.'); return;
      }
      const range = selection.getRangeAt(0);
      const root = lessonRoots.find(node => node.contains(range.startContainer) && node.contains(range.endContainer));
      if (!root) { showInfoToast('Select text inside one lesson only.'); return; }
      const quote = selection.toString();
      if (!quote.trim() || quote.length > 2000) {
        showInfoToast('Select a passage of up to 2,000 characters.'); return;
      }
      // Reconstruct offsets against the original text, not the current marked DOM.
      const start = kpOffsetOf(root, range.startContainer, range.startOffset);
      const end = kpOffsetOf(root, range.endContainer, range.endOffset);
      if (start < 0 || end <= start) { showInfoToast('Please select plain lesson text.'); return; }
      const all = kpLoadHighlights();
      const topic = root.dataset.lesson;
      if (all.some(x => x.subject === subject && x.topic === topic && x.start === start && x.end === end)) {
        showInfoToast('This passage is already highlighted.'); return;
      }
      const item = { id: 'h-' + Date.now() + '-' + Math.random().toString(36).slice(2, 9),
        subject, topic, start, end, quote: root.textContent.slice(start, end), createdAt: Date.now() };
      if (!kpSaveHighlights([...all, item])) return;
      selection.removeAllRanges();
      kpSelectedRange = null;
      document.getElementById('kpSelectionDock').hidden = true;
      kpPaintHighlights(root, subject, topic);
      showInfoToast('Saved to My Highlights on this device.');
    });
    toolbar.querySelector('[data-kp-library]').addEventListener('click', () => {
      body.querySelector('.kp-highlight-library')?.remove();
      const panel = document.createElement('section');
      panel.className = 'kp-highlight-library';
      const items = kpLoadHighlights();
      panel.innerHTML = '<h3>📚 My Highlights</h3><p>Saved on this device. Cloud sync is not yet enabled.</p>' +
        (items.length ? items.map(x =>
          '<div class="kp-highlight-item"><strong>' + escHtml(fmt(x.subject)) + ' · ' +
          escHtml(window.TEACH_TOPICS?.[x.subject]?.lessons?.[x.topic]?.title || x.topic) +
          '</strong><blockquote>' + escHtml(x.quote) + '</blockquote>' +
          '<button type="button" data-kp-jump="' + escHtml(x.id) + '">Open lesson</button> ' +
          '<button type="button" data-kp-remove="' + escHtml(x.id) + '">Remove</button></div>'
        ).join('') : '<p>No highlights yet. Select lesson text to get started.</p>');
      toolbar.insertAdjacentElement('afterend', panel);
      panel.querySelectorAll('[data-kp-remove]').forEach(button => button.onclick = () => {
        const id = button.dataset.kpRemove;
        if (!kpSaveHighlights(kpLoadHighlights().filter(x => x.id !== id))) return;
        lessonRoots.forEach(root => kpPaintHighlights(root, subject, root.dataset.lesson));
        toolbar.querySelector('[data-kp-library]').click();
      });
      panel.querySelectorAll('[data-kp-jump]').forEach(button => button.onclick = () => {
        const item = kpLoadHighlights().find(x => x.id === button.dataset.kpJump);
        if (!item) return;
        if (item.subject !== subject) {
          const select = document.getElementById('kpSubjectSelect');
          select.value = item.subject;
          renderKeyPoints().then(() => {
            const target = document.querySelector('#jambKeyPointsBody .kp-lesson-content[data-lesson="' + CSS.escape(item.topic) + '"]');
            target?.closest('details')?.setAttribute('open', '');
            target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          });
          return;
        }
        const root = lessonRoots.find(node => node.dataset.lesson === item.topic);
        root?.closest('details')?.setAttribute('open', '');
        root?.querySelector('[data-highlight-id="' + item.id + '"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    });
  }

  // Reuse the existing practice session and its answer/explanation flow.
  // New paper years are included automatically when they carry a verified
  // lesson ID or repeat a previously mapped question. Unseen questions must
  // be classified by the content importer; never silently guess their topic.
  const kpTopicIndexCache = new Map();
  function mappedKeyPointTopic(subject, q) {
    const topicData = window.TEACH_TOPICS?.[subject];
    if (!topicData || !q) return null;
    const explicit = topicData.of?.[teachMeKey(q)] || q.lessonId || q.topicId;
    if (explicit && topicData.lessons?.[explicit]) return explicit;
    const bank = QUESTION_BANK[subject] || [];
    const cache = kpTopicIndexCache.get(subject);
    if (!cache || cache.bank !== bank || cache.size !== bank.length || cache.mapping !== topicData.of) {
      const signatures = new Map();
      const normalize = v => String(v || '').toLowerCase().replace(/<[^>]*>/g, '').replace(/[^a-z0-9]/g, '');
      for (const item of bank) {
        const id = topicData.of?.[teachMeKey(item)] || item.lessonId || item.topicId;
        if (!id || !topicData.lessons?.[id] || !item.question || !Array.isArray(item.options)) continue;
        const signature = normalize(item.question) + '|' + normalize(item.passage || '');
        if (!signatures.has(signature)) signatures.set(signature, []);
        signatures.get(signature).push({ id, choices: new Set(item.options.map(normalize)) });
      }
      kpTopicIndexCache.set(subject, { bank, size: bank.length, mapping: topicData.of, signatures });
    }
    const normalize = v => String(v || '').toLowerCase().replace(/<[^>]*>/g, '').replace(/[^a-z0-9]/g, '');
    const signature = normalize(q.question) + '|' + normalize(q.passage || '');
    const choices = new Set((q.options || []).map(normalize));
    const matches = (kpTopicIndexCache.get(subject).signatures.get(signature) || []).filter(item => {
      let common = 0;
      choices.forEach(choice => { if (item.choices.has(choice)) common++; });
      return common >= Math.min(3, choices.size);
    });
    const ids = [...new Set(matches.map(item => item.id))];
    return ids.length === 1 ? ids[0] : null;
  }
  function keyPointPool(subject, topic) {
    return (QUESTION_BANK[subject] || []).filter(q => !q.administrative && !q.reviewPending && Array.isArray(q.options) && q.options.length >= 2 && mappedKeyPointTopic(subject, q) === topic);
  }
  // Independent Scripture-grounded CRS checks: five per lesson, separate from past papers.
  function startCrsUnderstandingCheck(topic) {
    const items = window.CRS_UNDERSTANDING_QUIZZES?.[topic];
    if (!Array.isArray(items) || items.length !== 5) {
      showInfoToast('This lesson’s understanding check is unavailable. Please refresh the app.');
      return;
    }
    const button = [...document.querySelectorAll('#jambKeyPointsBody .kp-quick-check-btn')].find(n => n.dataset.topic === topic);
    const wrap = button?.closest('.kp-practice-wrap');
    if (!wrap) return;
    document.querySelectorAll('#jambKeyPointsBody .kp-inline-practice').forEach(n => n.remove());
    const panel = document.createElement('section');
    panel.className = 'kp-inline-practice';
    panel.setAttribute('aria-live', 'polite');
    wrap.insertAdjacentElement('afterend', panel);
    const state = {index:0, answers:{}};
    const render = () => {
      if (!panel.isConnected) return;
      const q = items[state.index], chosen = state.answers[state.index], answered = chosen !== undefined;
      const mcq = Array.isArray(q.options);
      const title = window.TEACH_TOPICS?.crs?.lessons?.[topic]?.title || 'CRS lesson';
      panel.innerHTML = '<h3>✨ Quick Understanding Check · CRS</h3>' +
        '<p class="kp-inline-meta">' + escHtml(title) + ' · Question ' + (state.index+1) + ' of 5</p>' +
        '<div class="kp-inline-question">' + escHtml(q.question) + '</div>' +
        (mcq ? q.options.map((option,i)=>'<button type="button" class="kp-inline-answer'+
          (answered && i===q.correctIndex?' correct':answered && i===chosen?' wrong':'')+
          '" data-crs-option="'+i+'"'+(answered?' disabled':'')+'>'+String.fromCharCode(65+i)+'. '+escHtml(option)+'</button>').join('') :
          '<button type="button" data-crs-reveal>Reveal explanation after thinking</button>') +
        (answered?'<div class="kp-inline-feedback"><strong>'+(mcq?(chosen===q.correctIndex?'✓ Correct':'Review the correct answer'):'Explanation')+
          '</strong><p>'+escHtml(q.explanation)+'</p></div>':'') +
        '<div class="kp-inline-nav"><button type="button" data-crs-back>'+(state.index?'← Previous':'← Close')+
          '</button><button type="button" data-crs-next>'+(state.index===4?'Finish':'Next →')+'</button></div>';
      panel.querySelectorAll('[data-crs-option]').forEach(b=>b.onclick=()=>{state.answers[state.index]=Number(b.dataset.crsOption);render()});
      const reveal=panel.querySelector('[data-crs-reveal]');
      if(reveal)reveal.onclick=()=>{state.answers[state.index]='reviewed';render()};
      panel.querySelector('[data-crs-back]').onclick=()=>{if(state.index){state.index--;render()}else panel.remove()};
      panel.querySelector('[data-crs-next]').onclick=()=>{
        if(state.index<4){state.index++;render();return}
        const mcqTotal=items.filter(x=>Array.isArray(x.options)).length;
        const correct=items.filter((x,i)=>Array.isArray(x.options)&&state.answers[i]===x.correctIndex).length;
        panel.innerHTML='<h3>Understanding check complete</h3><p>Reviewed '+Object.keys(state.answers).length+
          ' of 5 questions. Multiple-choice score: '+correct+' of '+mcqTotal+
          '. Compare your written answers with the explanations.</p><button type="button" data-crs-close>Return to lesson</button>';
        panel.querySelector('[data-crs-close]').onclick=()=>panel.remove();
      };
    };
    render();
    panel.scrollIntoView({behavior:'smooth',block:'nearest'});
  }
  // Literature checks come from each approved lesson, not unrelated past papers.
  function startLiteratureUnderstandingCheck(topic) {
    const lesson = window.TEACH_TOPICS?.literature?.lessons?.[topic];
    const body = lesson?.body || '';
    const at = body.lastIndexOf('QUICK UNDERSTANDING CHECK');
    const lines = at < 0 ? [] : body.slice(at).split('\n').slice(1);
    const items = [];
    for (const raw of lines) {
      const line = raw.trim();
      const match = line.match(/^\d+\.\s+(.+?)\s+Answer:\s+(.+)$/);
      if (match) items.push({question:match[1],answer:match[2]});
      else if (items.length && (/^[A-Z][A-Z ]{5,}$/.test(line) || line.startsWith('PRACTICE CONNECTION') || line.startsWith('EXAM CONNECTION'))) break;
      if (items.length === 5) break;
    }
    if (!items.length) { showInfoToast('This lesson’s understanding check is unavailable.'); return; }
    const btn = [...document.querySelectorAll('#jambKeyPointsBody .kp-quick-check-btn')].find(n => n.dataset.topic === topic);
    const wrap = btn?.closest('.kp-practice-wrap');
    if (!wrap) return;
    document.querySelectorAll('#jambKeyPointsBody .kp-inline-practice').forEach(n => n.remove());
    const panel = document.createElement('section');
    panel.className = 'kp-inline-practice';
    panel.setAttribute('aria-live','polite');
    wrap.insertAdjacentElement('afterend',panel);
    let index = 0;
    const revealed = new Set();
    function render() {
      const item=items[index];
      panel.innerHTML='<h3>✨ Literature · Quick Understanding Check</h3><p class="kp-inline-meta">'+escHtml(lesson.title)+' · Question '+(index+1)+' of '+items.length+'</p>'+
        '<div class="kp-inline-question">'+escHtml(item.question)+'</div>'+
        (revealed.has(index)?'<div class="kp-inline-feedback"><strong>Answer</strong><p>'+escHtml(item.answer)+'</p></div>':'<button type="button" class="kp-literature-reveal" data-lit-reveal><span aria-hidden="true">✨</span> Reveal Answer <span class="kp-literature-reveal-hint">after thinking</span></button>')+
        '<div class="kp-inline-nav"><button type="button" data-lit-back>'+(index?'← Previous':'← Close')+'</button><button type="button" data-lit-next>'+(index===items.length-1?'Finish':'Next →')+'</button></div>';
      const reveal=panel.querySelector('[data-lit-reveal]');
      if(reveal)reveal.onclick=()=>{revealed.add(index);render()};
      panel.querySelector('[data-lit-back]').onclick=()=>{if(index){index--;render()}else panel.remove()};
      panel.querySelector('[data-lit-next]').onclick=()=>{if(index<items.length-1){index++;render()}else{panel.innerHTML='<h3>Understanding check complete</h3><p>Reviewed '+revealed.size+' of '+items.length+' answers. Return to the lesson to revisit any difficult concepts.</p><button type="button" data-lit-close>Return to lesson</button>';panel.querySelector('[data-lit-close]').onclick=()=>panel.remove()}};
    }
    render();
    panel.scrollIntoView({behavior:'smooth',block:'nearest'});
  }
  // Keep topic practice inside the lesson modal, like the approved review UI.
  let kpPractice = null;
  function startKeyPointPractice(subject, topic, mode = 'past') {
    if (subject === 'crs' && mode === 'quick') { startCrsUnderstandingCheck(topic); return; }
    if (subject === 'literature' && mode === 'quick') { startLiteratureUnderstandingCheck(topic); return; }
    const science = SCIENCE_KEY_POINTS.has(subject);
    if (science && mode === 'quick') {
      const lesson = window.TEACH_TOPICS[subject].lessons[topic];
      const items = scienceQuickCheckItems(lesson.body);
      const root = [...document.querySelectorAll('#jambKeyPointsBody .kp-lesson-content')].find(node => node.dataset.lesson === topic);
      const wrap = root?.nextElementSibling;
      if (!wrap || !items.length) return;
      document.querySelectorAll('#jambKeyPointsBody .kp-inline-practice').forEach(node => node.remove());
      const panel = document.createElement('section');
      panel.className = 'kp-inline-practice';
      panel.setAttribute('aria-live', 'polite');
      wrap.after(panel);
      renderScienceUnderstandingCheck(panel, fmt(subject), items, () => panel.remove());
      panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
    }
    const allQuestions = keyPointPool(subject, topic).filter(q => !science || q.year);
    const questions = mode === 'quick' ? allQuestions.slice(0, 5) : allQuestions;
    if (!questions.length) { showInfoToast('No mapped past questions are available for this lesson yet.'); return; }
    const btn = [...document.querySelectorAll('#jambKeyPointsBody .kp-practice-btn, #jambKeyPointsBody .kp-quick-check-btn')]
      .find(node => node.dataset.topic === topic && node.classList.contains(mode === 'quick' ? 'kp-quick-check-btn' : 'kp-practice-btn'));
    if (!btn) return;
    const wrap = btn.closest('.kp-practice-wrap');
    if (!wrap) return;
    document.querySelectorAll('#jambKeyPointsBody .kp-inline-practice').forEach(node => node.remove());
    const panel = document.createElement('section');
    panel.className = 'kp-inline-practice';
    panel.setAttribute('aria-live', 'polite');
    wrap.insertAdjacentElement('afterend', panel);
    kpPractice = { subject, topic, mode, questions, index: 0, answers: {}, panel };
    renderKeyPointPractice();
    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  
  // Vector replacements for Economics figures, keyed by the original exam image ID.
  // Only diagrams with sufficient information in the question and explanation are redrawn.
  const economicsVectorSpecs={"2001-q7":["utility"],"2002-q5":["mrs"],"2002-q23":["trade"],"2002-q34":["excess"],"2003-q5":["ppc"],"2003-q6":["ppc"],"2004-q7":["monopoly"],"2004-q35":["indiff","L"],"2004-q44":["both"],"2004-q45":["supplyshift"],"2004-q46":["supplyshift"],"2005-q2":["flow"],"2006-q22":["ceiling"],"2006-q43":["indiff","K"],"2006-q44":["indiff","P"],"2007-q22":["monocomp"],"2008-q19":["surplus"],"2008-q23":["cost"],"2008-q44":["population"],"2009-q4":["pie2009"],"2009-q5":["pie2009"],"2011-q20":["indiff","S"],"2011-q23":["atc"],"2011-q34":["gap"],"2012-q5":["pieoil"],"2012-q13":["indiff","K"],"2012-q50":["wage"],"2013-q10":["vertical"],"2013-q13":["indiff","S"],"2013-q23":["costlines"],"2013-q24":["profit"],"2014-q5":["pieservices"],"2014-q7":["demandshift"],"2014-q11":["indiff","K"],"2016-q11":["floor"],"2016-q14":["ceiling"],"2016-q37":["unitary"],"2017-q14":["movement"],"2019-q11":["profit"],"2019-q12":["profit"],"2019-q14":["indiff","S"],"2019-q36":["costlines"],"2020-q10":["demandshift"],"2020-q25":["pieservices"],"2020-q33":["indiff","K"],"2020-q35":["pieoil"]};
  function economicsVectorDiagram(html) {
    const match=String(html||'').match(/economics-(\d{4}-q\d+)\.png/i);
    if(!match || !economicsVectorSpecs[match[1]])return html;

    const sourceMatchedEconomics = {"2002-q5":"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 620 400\" role=\"img\" style=\"display:block;width:100%;max-width:620px;height:auto;background:#fff;border:1px solid #d9e2ed;border-radius:12px\" aria-label=\"Original-paper matched Economics diagram\"><path d=\"M80 30V340H570\" fill=\"none\" stroke=\"#23364c\" stroke-width=\"3\"/><path d=\"m73 43 7 -13 7 13M557 333l13 7 -13 7\" stroke=\"#23364c\" fill=\"none\" stroke-width=\"2\"/><text x=\"12\" y=\"27\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">Good Y</text><text x=\"476\" y=\"376\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">Good X</text><text x=\"63\" y=\"361\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">O</text><path d=\"M127 42 C136 117 197 178 278 210 S410 263 531 278\" stroke=\"#176a94\" stroke-width=\"4\" fill=\"none\"/><path d=\"M80 132H205V340M80 184H263V340\" stroke=\"#526377\" stroke-width=\"2.5\" fill=\"none\"/><path d=\"M205 132V340M263 184V340\" stroke=\"#526377\" stroke-width=\"2\" fill=\"none\"/><text x=\"39\" y=\"137\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">18</text><text x=\"39\" y=\"188\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">15</text><text x=\"194\" y=\"362\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">2</text><text x=\"253\" y=\"362\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">4</text><text x=\"198\" y=\"121\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">S</text><text x=\"263\" y=\"173\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">T</text></svg>","2002-q23":"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 620 400\" role=\"img\" style=\"display:block;width:100%;max-width:620px;height:auto;background:#fff;border:1px solid #d9e2ed;border-radius:12px\" aria-label=\"Original-paper matched Economics diagram\"><g transform=\"translate(0 0)\"><path d=\"M75 42V300H290\" fill=\"none\" stroke=\"#23364c\" stroke-width=\"3\"/><path d=\"m68 55 7 -13 7 13M277 293l13 7 -13 7\" stroke=\"#23364c\" fill=\"none\" stroke-width=\"2\"/><path d=\"M75 75L245 300\" fill=\"none\" stroke=\"#23364c\" stroke-width=\"3\"/><text x=\"27\" y=\"26\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">Cocoa</text><text x=\"27\" y=\"47\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">Tonnes</text><text x=\"39\" y=\"80\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">20</text><text x=\"242\" y=\"322\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">5</text><text x=\"127\" y=\"365\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"15\">Cotton (Tonnes)</text><text x=\"139\" y=\"95\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">Ghana</text></g><g transform=\"translate(315 0)\"><path d=\"M75 42V300H290\" fill=\"none\" stroke=\"#23364c\" stroke-width=\"3\"/><path d=\"m68 55 7 -13 7 13M277 293l13 7 -13 7\" stroke=\"#23364c\" fill=\"none\" stroke-width=\"2\"/><path d=\"M75 75L245 300\" fill=\"none\" stroke=\"#23364c\" stroke-width=\"3\"/><text x=\"27\" y=\"26\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">Cocoa</text><text x=\"27\" y=\"47\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">Tonnes</text><text x=\"39\" y=\"80\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">60</text><text x=\"232\" y=\"322\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">30</text><text x=\"115\" y=\"365\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"15\">Cotton (Tonnes)</text><text x=\"137\" y=\"95\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">Nigeria</text></g></svg>","2002-q34":"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 620 400\" role=\"img\" style=\"display:block;width:100%;max-width:620px;height:auto;background:#fff;border:1px solid #d9e2ed;border-radius:12px\" aria-label=\"Original-paper matched Economics diagram\"><path d=\"M80 38V340H565\" fill=\"none\" stroke=\"#23364c\" stroke-width=\"3\"/><path d=\"m73 51 7 -13 7 13M552 333l13 7 -13 7\" stroke=\"#23364c\" fill=\"none\" stroke-width=\"2\"/><text x=\"22\" y=\"29\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">P (₦)</text><text x=\"560\" y=\"372\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">Q</text><text x=\"62\" y=\"360\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">O</text><text x=\"44\" y=\"297\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">60</text><path d=\"M112 75C115 140 177 195 243 208S346 231 488 244\" fill=\"none\" stroke=\"#263b52\" stroke-width=\"4\"/><path d=\"M112 75C109 151 148 194 243 208S372 167 426 73\" fill=\"none\" stroke=\"#263b52\" stroke-width=\"4\" transform=\"translate(0 0)\"/><path d=\"M80 291H455M185 291V340M245 291V340M310 291V340\" stroke=\"#526377\" stroke-width=\"2\" fill=\"none\"/><text x=\"165\" y=\"363\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">100</text><text x=\"226\" y=\"363\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">200</text><text x=\"291\" y=\"363\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">300</text><text x=\"104\" y=\"66\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">D</text><text x=\"426\" y=\"70\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">S</text></svg>","2008-q19":"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 620 400\" role=\"img\" style=\"display:block;width:100%;max-width:620px;height:auto;background:#fff;border:1px solid #d9e2ed;border-radius:12px\" aria-label=\"Original-paper matched Economics diagram\"><path d=\"M80 38V340H565\" fill=\"none\" stroke=\"#23364c\" stroke-width=\"3\"/><path d=\"m73 51 7 -13 7 13M552 333l13 7 -13 7\" stroke=\"#23364c\" fill=\"none\" stroke-width=\"2\"/><text x=\"25\" y=\"40\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">P</text><text x=\"568\" y=\"371\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">Q</text><text x=\"62\" y=\"360\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">O</text><path d=\"M128 70C135 164 207 239 366 271\" fill=\"none\" stroke=\"#263b52\" stroke-width=\"4\"/><path d=\"M151 303C255 266 337 190 362 70\" fill=\"none\" stroke=\"#263b52\" stroke-width=\"4\"/><path d=\"M80 160H330V340M176 160V340M330 160V340\" stroke=\"#526377\" stroke-width=\"2\" fill=\"none\"/><text x=\"108\" y=\"61\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">D</text><text x=\"368\" y=\"61\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">S</text><text x=\"167\" y=\"365\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">20</text><text x=\"236\" y=\"365\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">30</text><text x=\"319\" y=\"365\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">40</text><text x=\"75\" y=\"365\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">10</text><text x=\"45\" y=\"163\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">P</text></svg>","2008-q23":"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 620 400\" role=\"img\" style=\"display:block;width:100%;max-width:620px;height:auto;background:#fff;border:1px solid #d9e2ed;border-radius:12px\" aria-label=\"Original-paper matched Economics diagram\"><path d=\"M80 38V340H570\" fill=\"none\" stroke=\"#23364c\" stroke-width=\"3\"/><path d=\"m73 51 7 -13 7 13M557 333l13 7 -13 7\" stroke=\"#23364c\" fill=\"none\" stroke-width=\"2\"/><text x=\"18\" y=\"29\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">Y</text><text x=\"13\" y=\"54\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"15\">(Cost in naira)</text><text x=\"485\" y=\"378\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"17\">Output (kg)</text><text x=\"65\" y=\"361\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">O</text><path d=\"M114 88C122 175 223 205 402 214\" stroke=\"#263b52\" stroke-width=\"3.5\" fill=\"none\"/><path d=\"M144 83C153 148 216 174 398 181\" stroke=\"#263b52\" stroke-width=\"3.5\" fill=\"none\"/><path d=\"M176 83C187 136 222 162 281 161C328 158 363 128 414 92\" stroke=\"#263b52\" stroke-width=\"3.5\" fill=\"none\"/><path d=\"M205 82C214 122 252 143 293 140C332 137 365 108 417 80\" stroke=\"#263b52\" stroke-width=\"3.5\" fill=\"none\"/><text x=\"416\" y=\"86\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">MC</text><text x=\"416\" y=\"120\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">AC</text><text x=\"416\" y=\"184\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">AVC</text><text x=\"416\" y=\"220\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">AFC</text><text x=\"287\" y=\"155\" fill=\"#23364c\" font-family=\"Arial,sans-serif\" font-size=\"18\">M</text></svg>","2008-q44":"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 620 400\" role=\"img\" aria-label=\"Economics source-paper diagram\" style=\"display:block;width:100%;max-width:620px;height:auto;background:white;border:1px solid #d9e2ed;border-radius:12px\"><path d=\"M100 34V320H560\" stroke=\"#263b52\" stroke-width=\"3\" fill=\"none\"/><path d=\"M93 47l7 -13 7 13M547 313l13 7 -13 7\" stroke=\"#263b52\" stroke-width=\"2\" fill=\"none\"/><path d=\"M145 320A140 140 0 0 1 285 180L285 320Z\" fill=\"#263b52\" opacity=\".85\"/><path d=\"M145 320A140 140 0 0 1 285 180A140 140 0 0 1 425 320\" stroke=\"#263b52\" stroke-width=\"4\" fill=\"none\"/><path d=\"M285 180V320\" stroke=\"#263b52\" stroke-width=\"3\"/><text x=\"12\" y=\"45\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">Output</text><text x=\"12\" y=\"67\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">per head</text><text x=\"290\" y=\"354\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">Population</text></svg>","2011-q20":"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 620 400\" role=\"img\" aria-label=\"Economics source-paper diagram\" style=\"display:block;width:100%;max-width:620px;height:auto;background:white;border:1px solid #d9e2ed;border-radius:12px\"><path d=\"M85 34V338H560\" stroke=\"#263b52\" stroke-width=\"3\" fill=\"none\"/><path d=\"M78 47l7 -13 7 13M547 331l13 7 -13 7\" stroke=\"#263b52\" stroke-width=\"2\" fill=\"none\"/><path d=\"M100 84L425 315\" stroke=\"#263b52\" stroke-width=\"3\" fill=\"none\"/><path d=\"M100 84C120 185 195 259 425 315\" stroke=\"#263b52\" stroke-width=\"3\" fill=\"none\"/><path d=\"M130 48C155 164 238 225 520 248\" stroke=\"#263b52\" stroke-width=\"3\" fill=\"none\"/><path d=\"M174 44C193 139 278 198 520 222\" stroke=\"#263b52\" stroke-width=\"3\" fill=\"none\"/><text x=\"102\" y=\"77\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">U</text><text x=\"433\" y=\"315\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">T</text><text x=\"225\" y=\"191\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">S</text><text x=\"265\" y=\"164\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">R</text><text x=\"425\" y=\"330\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">I</text><text x=\"523\" y=\"253\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">II</text><text x=\"523\" y=\"226\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">III</text><text x=\"66\" y=\"357\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">O</text><text x=\"564\" y=\"357\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">Q</text><text x=\"64\" y=\"28\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">P</text></svg>","2011-q23":"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 620 400\" role=\"img\" aria-label=\"Economics source-paper diagram\" style=\"display:block;width:100%;max-width:620px;height:auto;background:white;border:1px solid #d9e2ed;border-radius:12px\"><path d=\"M100 34V336H560\" stroke=\"#263b52\" stroke-width=\"3\" fill=\"none\"/><path d=\"M93 47l7 -13 7 13M547 329l13 7 -13 7\" stroke=\"#263b52\" stroke-width=\"2\" fill=\"none\"/><text x=\"18\" y=\"26\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">Price (₦)</text><text x=\"480\" y=\"374\" font-family=\"Arial,sans-serif\" font-size=\"16\" fill=\"#263b52\">Qty (units)</text><text x=\"81\" y=\"359\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">O</text><path d=\"M105 83C160 150 200 204 255 213C314 210 348 134 382 43\" stroke=\"#263b52\" stroke-width=\"3.5\" fill=\"none\"/><path d=\"M151 91C177 172 222 201 263 194C311 183 342 126 363 61\" stroke=\"#263b52\" stroke-width=\"3.5\" fill=\"none\"/><path d=\"M169 99C189 178 236 213 274 204C329 192 361 149 419 97\" stroke=\"#263b52\" stroke-width=\"3.5\" fill=\"none\"/><path d=\"M134 85C162 146 193 181 240 185C301 182 368 172 475 161\" stroke=\"#263b52\" stroke-width=\"3.5\" fill=\"none\"/><path d=\"M100 153H253M100 179H238M100 210H217M217 210V336M238 179V336M253 153V336M323 168V336\" stroke=\"#687584\" stroke-width=\"2\" stroke-dasharray=\"6 5\" fill=\"none\"/><text x=\"62\" y=\"159\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">18</text><text x=\"62\" y=\"185\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">15</text><text x=\"62\" y=\"216\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">10</text><text x=\"206\" y=\"360\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">10</text><text x=\"229\" y=\"360\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">20</text><text x=\"248\" y=\"360\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">25</text><text x=\"315\" y=\"360\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">40</text><text x=\"386\" y=\"47\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">MC</text><text x=\"365\" y=\"66\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">ATC</text><text x=\"421\" y=\"100\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">AVC</text><text x=\"480\" y=\"165\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">AFC</text></svg>","2011-q34":"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 620 400\" role=\"img\" aria-label=\"Economics source-paper diagram\" style=\"display:block;width:100%;max-width:620px;height:auto;background:white;border:1px solid #d9e2ed;border-radius:12px\"><path d=\"M110 34V335H560\" stroke=\"#263b52\" stroke-width=\"3\" fill=\"none\"/><path d=\"M103 47l7 -13 7 13M547 328l13 7 -13 7\" stroke=\"#263b52\" stroke-width=\"2\" fill=\"none\"/><text x=\"35\" y=\"45\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">AS</text><text x=\"38\" y=\"67\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">AD</text><text x=\"36\" y=\"94\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">AD</text><text x=\"565\" y=\"364\" font-family=\"Arial,sans-serif\" font-size=\"16\" fill=\"#263b52\">Income</text><text x=\"89\" y=\"357\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">O</text><path d=\"M110 335L490 65\" stroke=\"#263b52\" stroke-width=\"4\" fill=\"none\"/><path d=\"M110 195L480 195\" stroke=\"#263b52\" stroke-width=\"3\" fill=\"none\"/><path d=\"M110 187L480 187\" stroke=\"#263b52\" stroke-width=\"2\" fill=\"none\"/><path d=\"M305 191V335\" stroke=\"#263b52\" stroke-width=\"2\" fill=\"none\"/><text x=\"289\" y=\"181\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">E</text><text x=\"310\" y=\"355\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">Y</text><text x=\"265\" y=\"216\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">X</text><text x=\"340\" y=\"177\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">K</text><text x=\"490\" y=\"68\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">AS</text><text x=\"482\" y=\"197\" font-family=\"Arial,sans-serif\" font-size=\"18\" fill=\"#263b52\">AD</text></svg>","2012-q5":"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 620 400\" role=\"img\" aria-label=\"2012 Economics original-sector pie chart\" style=\"display:block;width:100%;max-width:620px;height:auto;background:white;border:1px solid #d9e2ed;border-radius:12px\"><path d=\"M310 190L310 55A135 135 0 0 1 356.1727193489653 316.8585038060976Z\" fill=\"#e4eef5\" stroke=\"#263b52\" stroke-width=\"2\"/><path d=\"M310 190L356.1727193489653 316.8585038060976A135 135 0 0 1 242.50000000000003 306.9134295108992Z\" fill=\"#eee4f2\" stroke=\"#263b52\" stroke-width=\"2\"/><path d=\"M310 190L242.50000000000003 306.9134295108992A135 135 0 0 1 193.08657048910078 122.50000000000004Z\" fill=\"#f7ead5\" stroke=\"#263b52\" stroke-width=\"2\"/><path d=\"M310 190L193.08657048910078 122.50000000000004A135 135 0 0 1 310 55Z\" fill=\"#e5f0e9\" stroke=\"#263b52\" stroke-width=\"2\"/><text x=\"318\" y=\"125\" font-family=\"Arial,sans-serif\" font-size=\"15\" fill=\"#263b52\">Oil sector</text><text x=\"324\" y=\"147\" font-family=\"Arial,sans-serif\" font-size=\"15\" fill=\"#263b52\">160°</text><text x=\"399\" y=\"209\" font-family=\"Arial,sans-serif\" font-size=\"15\" fill=\"#263b52\">Manufacturing</text><text x=\"411\" y=\"228\" font-family=\"Arial,sans-serif\" font-size=\"15\" fill=\"#263b52\">50°</text><text x=\"326\" y=\"274\" font-family=\"Arial,sans-serif\" font-size=\"15\" fill=\"#263b52\">Mining sector</text><text x=\"341\" y=\"295\" font-family=\"Arial,sans-serif\" font-size=\"15\" fill=\"#263b52\">90°</text><text x=\"177\" y=\"221\" font-family=\"Arial,sans-serif\" font-size=\"15\" fill=\"#263b52\">Agriculture</text><text x=\"197\" y=\"243\" font-family=\"Arial,sans-serif\" font-size=\"15\" fill=\"#263b52\">60°</text></svg>","2012-q13":"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 620 400\" role=\"img\" aria-label=\"JAMB source-aligned economics diagram\" style=\"display:block;width:100%;max-width:620px;height:auto;background:white;border:1px solid #d9e2ed;border-radius:12px\"><path d=\"M94 35V332H563\" fill=\"none\" stroke=\"#263b52\" stroke-width=\"3\" stroke-linecap=\"round\"/><path d=\"M94 55L385 332\" fill=\"none\" stroke=\"#263b52\" stroke-width=\"3\" stroke-linecap=\"round\"/><path d=\"M113 55C116 156 202 239 370 251C411 254 441 252 473 243\" fill=\"none\" stroke=\"#263b52\" stroke-width=\"3\" stroke-linecap=\"round\"/><path d=\"M164 48C155 146 221 212 323 234C376 247 424 247 470 239\" fill=\"none\" stroke=\"#263b52\" stroke-width=\"3\" stroke-linecap=\"round\"/><text x=\"75\" y=\"29\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">Y</text><text x=\"566\" y=\"352\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">X</text><text x=\"74\" y=\"352\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">O</text><text x=\"117\" y=\"100\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">N</text><text x=\"266\" y=\"205\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">K</text><text x=\"449\" y=\"245\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">M</text><text x=\"151\" y=\"267\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">P</text><circle cx=\"266\" cy=\"205\" r=\"4\" fill=\"#263b52\"/><circle cx=\"449\" cy=\"245\" r=\"4\" fill=\"#263b52\"/></svg>","2012-q50":"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 620 400\" role=\"img\" aria-label=\"JAMB source-aligned economics diagram\" style=\"display:block;width:100%;max-width:620px;height:auto;background:white;border:1px solid #d9e2ed;border-radius:12px\"><path d=\"M95 38V330H560\" fill=\"none\" stroke=\"#263b52\" stroke-width=\"3\" stroke-linecap=\"round\"/><path d=\"M95 207H327\" fill=\"none\" stroke=\"#263b52\" stroke-width=\"3\" stroke-linecap=\"round\"/><path d=\"M327 207V330\" fill=\"none\" stroke=\"#263b52\" stroke-width=\"3\" stroke-linecap=\"round\"/><path d=\"M223 70C249 139 278 205 327 207C379 210 416 235 477 225\" fill=\"none\" stroke=\"#263b52\" stroke-width=\"3\" stroke-linecap=\"round\"/><path d=\"M174 240C256 239 296 229 327 207C367 179 391 109 415 64\" fill=\"none\" stroke=\"#263b52\" stroke-width=\"3\" stroke-linecap=\"round\"/><text x=\"72\" y=\"212\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">W</text><text x=\"74\" y=\"350\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">O</text><text x=\"524\" y=\"351\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">Labour</text><text x=\"214\" y=\"63\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">D</text><text x=\"413\" y=\"60\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">S</text><text x=\"477\" y=\"232\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">D</text><text x=\"171\" y=\"259\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">S</text></svg>","2014-q7":"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 620 400\" role=\"img\" aria-label=\"JAMB source-aligned economics diagram\" style=\"display:block;width:100%;max-width:620px;height:auto;background:white;border:1px solid #d9e2ed;border-radius:12px\"><path d=\"M90 36V334H565\" fill=\"none\" stroke=\"#263b52\" stroke-width=\"3\" stroke-linecap=\"round\"/><path d=\"M146 307L480 53\" fill=\"none\" stroke=\"#263b52\" stroke-width=\"3\" stroke-linecap=\"round\"/><path d=\"M140 100L337 268\" fill=\"none\" stroke=\"#263b52\" stroke-width=\"3\" stroke-linecap=\"round\"/><path d=\"M215 48L487 270\" fill=\"none\" stroke=\"#263b52\" stroke-width=\"3\" stroke-linecap=\"round\"/><path d=\"M90 162H337M90 234H234M234 234V334M337 162V334\" fill=\"none\" stroke=\"#263b52\" stroke-width=\"2.8\" stroke-linecap=\"round\"/><text x=\"57\" y=\"166\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">P₁</text><text x=\"57\" y=\"239\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">P₀</text><text x=\"224\" y=\"354\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">Q₀</text><text x=\"326\" y=\"354\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">Q₁</text><text x=\"476\" y=\"49\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">S</text><text x=\"207\" y=\"42\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">D₁</text><text x=\"130\" y=\"92\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">D₀</text><text x=\"338\" y=\"276\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">D₀</text><text x=\"488\" y=\"277\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">D₁</text><text x=\"70\" y=\"355\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">O</text><text x=\"524\" y=\"376\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">Quantity</text><text x=\"31\" y=\"27\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">Price</text></svg>","2014-q5":"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 620 400\" role=\"img\" aria-label=\"Reconstructed original JAMB Economics diagram\" style=\"display:block;width:100%;max-width:620px;height:auto;background:white;border:1px solid #d9e2ed;border-radius:12px\"><path d=\"M310 190L310 53A137 137 0 0 1 420.8353282293678 270.5265795640688Z\" fill=\"#e5eef6\" stroke=\"#263b52\" stroke-width=\"2.5\"/><path d=\"M310 190L420.8353282293678 270.5265795640688A137 137 0 0 1 267.6646717706322 320.294742732436Z\" fill=\"#f7e9d1\" stroke=\"#263b52\" stroke-width=\"2.5\"/><path d=\"M310 190L267.6646717706322 320.294742732436A137 137 0 0 1 199.1646717706322 109.47342043593119Z\" fill=\"#e3f1e9\" stroke=\"#263b52\" stroke-width=\"2.5\"/><path d=\"M310 190L199.1646717706322 109.47342043593119A137 137 0 0 1 310 53Z\" fill=\"#eee5f3\" stroke=\"#263b52\" stroke-width=\"2.5\"/><text x=\"225\" y=\"120\" font-family=\"Arial,sans-serif\" font-size=\"15\" fill=\"#263b52\">Mining</text><text x=\"235\" y=\"141\" font-family=\"Arial,sans-serif\" font-size=\"15\" fill=\"#263b52\">126°</text><text x=\"358\" y=\"145\" font-family=\"Arial,sans-serif\" font-size=\"15\" fill=\"#263b52\">Agric</text><text x=\"361\" y=\"164\" font-family=\"Arial,sans-serif\" font-size=\"15\" fill=\"#263b52\">72°</text><text x=\"330\" y=\"270\" font-family=\"Arial,sans-serif\" font-size=\"13\" fill=\"#263b52\">Manufacturing</text><text x=\"354\" y=\"288\" font-family=\"Arial,sans-serif\" font-size=\"13\" fill=\"#263b52\">108°</text><text x=\"196\" y=\"253\" font-family=\"Arial,sans-serif\" font-size=\"15\" fill=\"#263b52\">Services</text></svg>","2014-q11":"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 620 400\" role=\"img\" aria-label=\"JAMB source-aligned economics diagram\" style=\"display:block;width:100%;max-width:620px;height:auto;background:white;border:1px solid #d9e2ed;border-radius:12px\"><path d=\"M91 38V332H568\" fill=\"none\" stroke=\"#263b52\" stroke-width=\"3\" stroke-linecap=\"round\"/><path d=\"M91 84L254 332\" fill=\"none\" stroke=\"#263b52\" stroke-width=\"3\" stroke-linecap=\"round\"/><path d=\"M91 84L511 332\" fill=\"none\" stroke=\"#263b52\" stroke-width=\"3\" stroke-linecap=\"round\"/><path d=\"M167 100C147 168 165 229 230 239C260 244 284 236 300 221\" fill=\"none\" stroke=\"#263b52\" stroke-width=\"3\" stroke-linecap=\"round\"/><path d=\"M216 63C189 131 213 183 284 203C324 218 348 213 366 194\" fill=\"none\" stroke=\"#263b52\" stroke-width=\"3\" stroke-linecap=\"round\"/><path d=\"M297 40C264 117 296 157 367 178C405 188 439 181 457 161\" fill=\"none\" stroke=\"#263b52\" stroke-width=\"3\" stroke-linecap=\"round\"/><path d=\"M400 35C365 101 391 140 457 152C499 161 527 146 545 129\" fill=\"none\" stroke=\"#263b52\" stroke-width=\"3\" stroke-linecap=\"round\"/><circle cx=\"160\" cy=\"188\" r=\"4\" fill=\"#263b52\"/><circle cx=\"203\" cy=\"253\" r=\"4\" fill=\"#263b52\"/><circle cx=\"286\" cy=\"199\" r=\"4\" fill=\"#263b52\"/><circle cx=\"420\" cy=\"139\" r=\"4\" fill=\"#263b52\"/><text x=\"140\" y=\"182\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">J</text><text x=\"191\" y=\"275\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">M</text><text x=\"291\" y=\"193\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">K</text><text x=\"428\" y=\"129\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">L</text><text x=\"301\" y=\"234\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">U₂</text><text x=\"367\" y=\"211\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">U₃</text><text x=\"455\" y=\"183\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">U₄</text><text x=\"539\" y=\"147\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">U₅</text><text x=\"220\" y=\"255\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">U₁</text><text x=\"74\" y=\"354\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">O</text><text x=\"573\" y=\"352\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">Good X</text><text x=\"32\" y=\"28\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">Good Y</text><text x=\"243\" y=\"356\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">X₁</text><text x=\"501\" y=\"356\" font-size=\"18\" font-family=\"Arial,sans-serif\" fill=\"#263b52\">X₂</text></svg>"};
    if(sourceMatchedEconomics[match[1]])return sourceMatchedEconomics[match[1]];
    const [type,point]=economicsVectorSpecs[match[1]];
    const line=(d,color='#176b94',width=4)=>'<path d="'+d+'" fill="none" stroke="'+color+'" stroke-width="'+width+'" stroke-linecap="round"/>';
    const label=(x,y,t)=>'<text x="'+x+'" y="'+y+'" font-family="Arial,sans-serif" font-size="18" fill="#263b52">'+t+'</text>';
    const axes=line('M76 32V330H562','#263b52',3)+(type==='ppc'?label(5,25,'Consumer goods')+label(413,363,'Producer goods'):label(12,26,'Price / Y')+label(455,363,'Quantity / X'));
    const S=line('M120 288L495 70'),D=line('M120 70L495 288');
    let body='',extra='',legend='';
    if(type==='utility')body=line('M90 300Q290 40 485 155')+label(390,115,'M (maximum TU)')+label(225,56,'Total utility');
    if(type==='mrs')body=line('M120 80Q155 230 500 292')+label(120,85,'S (2,18)')+label(245,216,'T (4,15)')+label(118,342,'X')+label(35,100,'Y');
    if(type==='trade')body=line('M92 75L245 318')+line('M342 75L540 318','#c27c26')+label(100,60,'Ghana: cocoa 20, cotton 5')+label(345,60,'Nigeria: cocoa 60, cotton 30');
    if(type==='excess'||type==='surplus'||type==='ceiling'||type==='floor'||type==='wage'){body=S+D+label(497,70,'S')+label(500,294,'D')+label(293,185,'E');let y=type==='floor'||type==='surplus'?136:type==='wage'?183:255;body+=line('M76 '+y+'H537','#cb842c',3)+label(80,y-10,type==='floor'?'P₂':type==='ceiling'?'P₁':type==='wage'?'OW':type==='excess'?'₦60':'Controlled price');if(type==='excess')body+=label(133,350,'Qs = 100')+label(385,350,'Qd = 300');if(type==='surplus')body+=label(126,350,'Qd = 20')+label(386,350,'Qs = 40');if(type==='ceiling')body+=label(120,350,'Q₁')+label(300,350,'Q₂')+label(490,350,'Q₃');}
    if(type==='ppc')body=line('M80 88L145 88C250 88 345 135 402 216C439 269 457 305 468 330')+label(143,76,'V')+label(281,143,'Y')+label(469,318,'W')+label(208,260,'X')+label(480,206,'Z')+label(185,42,'Production possibility curve');
    if(type==='monopoly'||type==='profit'){body=line('M115 92L482 287')+line('M115 130L440 308','#c27c26')+line('M110 290Q280 40 493 155','#4b9579')+label(492,286,'AR')+label(438,320,'MR')+label(495,153,'MC')+line('M300 200V330','#8b96a5',2)+label(280,352,type==='monopoly'?'Q₂':'Output')+label(301,197,'C');}
    // The 2019 source question explicitly names the revenue rectangle GHOB.
    // Show the source point names without spelling out which rectangle is revenue.
    // 2019 Q11–Q12: reconstructed from the user-provided original 2019 scan.
    // Keep both questions on the same source figure; no generic AR/MC graph.
    if(type==='profit' && (match[1]==='2019-q11'||match[1]==='2019-q12')){
      // Source-specific 2019 Q11/Q12: shared diagram, four price levels,
      // two output guides, descending D/MR and two upward-turning cost curves.
      body=line('M90 35V330H562','#263b52',3)
        +line('M90 82L490 275','#263b52',3)
        +line('M90 82L330 305','#ad4d51',3)
        +line('M90 82C145 142 174 239 280 238C328 236 380 142 465 58','#176b94',4)
        +line('M90 82C145 123 207 234 280 238C335 244 389 196 477 133','#4b9579',4)
        +line('M90 150H245','#8b96a5',2)
        +line('M90 178H245','#8b96a5',2)
        +line('M90 207H245','#8b96a5',2)
        +line('M90 238H280','#8b96a5',2)
        +line('M245 150V330','#8b96a5',2)
        +line('M280 238V330','#8b96a5',2)
        +label(66,345,'O')+label(64,155,'B')
        +label(64,183,'C')+label(64,212,'E')+label(64,243,'J')
        +label(236,352,'H')+label(273,352,'S')
        +label(248,147,'G')+label(249,176,'F')
        +label(249,205,'Q')+label(495,277,'D')
        +label(335,309,'MR')
        +label(10,25,'Cost/revenue (₦)')
        +label(484,365,'Output');
    }
    // Traced from the original 2013 paper's two graphs (Q23, Q24–25).
    if(match[1]==='2013-q23'){
      // Reconstructed from 2013 PaqPapers original, page 3:
      // T horizontal at fixed-cost intercept N; R begins at N and curves
      // upwards, while M begins at O and intersects T before rising.
      body=line('M100 330V50','#263b52',3)+line('M100 330H555','#263b52',3)
        +line('M100 235H430','#263b52',3)
        +line('M100 235C155 182 202 203 235 120C248 91 259 74 276 63','#176b94',4)
        +line('M100 330C148 281 190 260 216 235C242 211 257 180 276 151','#cb842c',4)
        +label(62,51,'Cost')+label(70,240,'N')+label(280,64,'R')
        +label(280,153,'M')+label(436,241,'T')+label(85,350,'O')
        +label(456,360,'Output');
    }
    if(match[1]==='2013-q24'){
      body=line('M92 35V330H560','#263b52',3)
        +line('M92 125C165 143 230 162 500 230','#263b52',3)
        +line('M92 125L405 303','#ad4d51',3)
        +line('M92 125C168 202 225 246 290 242C360 237 420 154 470 110','#176b94',4)
        +line('M92 125C170 150 225 230 290 245C335 257 380 195 525 145','#4b9579',4)
        +line('M92 172H265','#8b96a5',2)+line('M92 191H265','#8b96a5',2)
        +line('M92 232H315','#8b96a5',2)+line('M265 172V330','#8b96a5',2)
        +line('M315 232V330','#8b96a5',2)+line('M92 151H265','#8b96a5',2)
        +label(65,346,'O')+label(258,352,'B')+label(308,352,'S')
        +label(270,166,'G')+label(67,176,'H')+label(67,195,'E')
        +label(67,235,'J')+label(275,192,'F')+label(319,235,'C')
        +label(492,234,'D')+label(408,299,'MR')
        +label(12,26,'Cost/revenue (₦)')+label(470,365,'Output');
    }
    if(type==='indiff'){body=line('M115 80Q125 235 340 305')+line('M175 53Q185 200 450 290','#cb842c')+line('M240 43Q250 185 520 275','#729b86')+line('M95 70L500 310','#ad4d51',3)+label(344,305,'I₁')+label(452,289,'I₂')+label(522,275,'I₃')+label(290,220,point||'K')+label(95,63,'S')+label(500,329,'T');if(point==='K')body+=label(245,270,'M');if(point==='S')body+=label(255,270,'U');}
    // Year-specific 2011 Q20: point S is the budget-line tangency on II.
    // This is a semantic reconstruction; original scan geometry awaits comparison.
    if(match[1]==='2011-q20'){
      body=line('M76 330H562','#263b52',3)+line('M76 330V32','#263b52',3)
        +line('M116 75L500 315','#ad4d51',3)
        +line('M105 135Q180 270 340 308','#176b94',3)
        +line('M165 65Q195 218 450 280','#cb842c',3)
        +line('M250 45Q275 155 525 236','#729b86',3)
        +'<circle cx="260" cy="165" r="5" fill="#263b52"/>'
        +label(273,163,'S')+label(344,309,'I')
        +label(455,283,'II')+label(528,240,'III')
        +label(155,233,'U')+label(355,290,'T')
        +label(371,92,'R')+label(10,27,'Input Y')
        +label(470,365,'Input X');
    }
    // 2019 Q14: separate graph traced from the original paper supplied by the user.
    // Budget line from U to T; S is the tangency on curve II, R is on III.
    if(match[1]==='2019-q14'){
      // Source-specific 2019 Q14: budget line U-S-T tangent to curve II at S.
      // S=(225,205) lies exactly on U(110,90) -> T(350,330).
      // R lies on the unattainable curve III, not on the budget line.
      body=line('M85 34V330H560','#263b52',3)
        +line('M110 90L350 330','#263b52',3)
        +line('M118 100C123 220 225 312 350 330','#176b94',3)
        +line('M170 55C170 130 190 170 225 205C260 240 310 267 400 277','#cb842c',3)
        +line('M285 50C285 130 315 165 355 185C390 218 445 230 500 235','#729b86',3)
        +'<circle cx="225" cy="205" r="4" fill="#263b52"/>'
        +'<circle cx="355" cy="185" r="4" fill="#263b52"/>'
        +label(111,84,'U')+label(203,198,'S')
        +label(335,178,'R')+label(355,331,'T')
        +label(357,319,'I')+label(405,278,'II')
        +label(504,239,'III')+label(62,40,'P')
        +label(557,350,'Q')+label(65,348,'O');
    }
    if(type==='both'||type==='supplyshift'||type==='demandshift'||type==='movement'||type==='complement'){body=type==='demandshift'||type==='complement'?D+line('M225 70L562 263','#cb842c'):S+line('M210 288L562 75','#cb842c');body+=label(500,68,type==='demandshift'||type==='complement'?'D₀':'S₁')+label(552,67,type==='demandshift'||type==='complement'?'D₁':'S₂');if(type==='both')body+=D+line('M225 70L562 263','#cb842c');if(type==='movement')body+=label(200,238,'M')+label(350,165,'T')+label(50,238,'P₁')+label(50,165,'P₂');if(type==='supplyshift')body+=label(250,210,'T')+label(340,210,'N');}
    if(type==='monocomp')body=D+line('M120 85L390 308','#cb842c')+label(490,292,'W (AR)')+label(390,320,'M (MR)');
    if(type==='cost'||type==='atc')body=line('M125 95Q305 365 495 100')+line('M145 45Q285 330 520 80','#cb842c')+label(495,110,'AC / ATC')+label(525,80,'MC')+label(302,256,'M')+(type==='atc'?label(295,349,'20 units')+label(26,265,'₦15'):'');
    if(type==='population')body=line('M100 303Q295 45 500 305')+label(290,80,'Maximum output per head')+label(115,315,'Underpopulation')+label(305,315,'Optimum');
    if(type==='gap')body=S+D+label(185,157,'X')+label(415,255,'K')+label(297,188,'E')+label(500,70,'AS')+label(500,290,'AD');
    if(type==='vertical')body=line('M310 60V330')+label(320,80,'D')+label(305,355,'OQ');
    if(type==='unitary')body=line('M76 330L530 50')+label(535,51,'S');
    if(type==='costlines')body=line('M76 32V330H562','#263b52',3)+line('M80 235H520')+line('M80 235L490 60','#cb842c')+line('M80 330L490 150','#4b9579')+label(522,238,match[1]==='2019-q36'?'E':'T')+label(493,58,match[1]==='2019-q36'?'F':'R')+label(494,153,'M')+label(12,24,'Cost (₦)')+label(470,378,'Output');
    if(type==='elastic')body=line('M80 275L520 180')+label(525,182,'S');
    if(type==='flow')body='<rect x="110" y="125" width="150" height="75" rx="12" fill="#e6f2f8" stroke="#176b94" stroke-width="2"/><rect x="360" y="125" width="150" height="75" rx="12" fill="#fff2dd" stroke="#cb842c" stroke-width="2"/>'+label(129,169,'Households')+label(408,169,'Firms')+line('M265 144H350','#cb842c')+line('M355 185H265')+label(268,128,'K: spending →')+label(260,218,'← goods/services');
    if(type.startsWith('pie')){const parts=type==='pieoil'?((match[1]==='2012-q5'||match[1]==='2020-q35')?[['Oil',160],['Agriculture',90],['Manufacturing',80],['Mining',30]]:[['Oil',160],['Agriculture',90],['Manufacturing',80],['Other',30]]):type==='pieservices'?((match[1]==='2014-q5'||match[1]==='2020-q25')?[['Mining',126],['Agriculture',72],['Manufacturing',108],['Services',54]]:[['Agriculture',126],['Oil',72],['Manufacturing',108],['Services',54]]):[['Oil',120],['Transport',60],['Remaining sectors',180]];const colors=['#397ba5','#e4a347','#6ca68b','#b78db5'];let a=-Math.PI/2;body='';for(let i=0;i<parts.length;i++){const [name,deg]=parts[i],b=a+deg*Math.PI/180,x1=315+125*Math.cos(a),y1=180+125*Math.sin(a),x2=315+125*Math.cos(b),y2=180+125*Math.sin(b);body+='<path d="M315 180L'+x1+' '+y1+'A125 125 0 '+(deg>180?1:0)+' 1 '+x2+' '+y2+'Z" fill="'+colors[i]+'" stroke="white" stroke-width="3"/>'+'<circle cx="'+(82+(i%2)*255)+'" cy="'+(334+Math.floor(i/2)*27)+'" r="7" fill="'+colors[i]+'"/>'+label(95+(i%2)*255,340+Math.floor(i/2)*27,((name==='Services'&&(match[1]==='2014-q5'||match[1]==='2020-q25'))||(name==='Manufacturing'&&(match[1]==='2012-q5'||match[1]==='2020-q35'))?name:name+': '+deg+'°'));a=b;}extra='';}
    if(!body)return html;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 620 400" role="img" aria-label="Clean Economics diagram for '+match[1]+'" style="display:block;width:100%;max-width:620px;height:auto;background:white;border:1px solid #d9e2ed;border-radius:12px">'+(type.startsWith('pie')?'':(type==='costlines'||match[1]==='2013-q23'||match[1]==='2013-q24'||match[1]==='2011-q20'||match[1]==='2019-q11'||match[1]==='2019-q12'||match[1]==='2019-q14'?'':axes))+body+extra+'</svg>';
  }
function accountingFinancialQuestionHtml(value) {
    const lines=String(value||'').split(/\r?\n/);
    const out=[];let rows=[];
    const flush=()=>{
      if(!rows.length)return;
      const width=Math.max(...rows.map(row=>row.length));
      out.push('<div class="accounting-financial-table-scroll" style="max-width:100%;overflow-x:auto;margin:12px 0"><table style="width:100%;min-width:'+Math.max(300,width*100)+'px;border-collapse:collapse;font-size:.94em;font-variant-numeric:tabular-nums"><tbody>'+
        rows.map((cells,i)=>'<tr>'+Array.from({length:width},(_,j)=>'<'+(i===0?'th':'td')+' style="padding:9px 10px;border-bottom:1px solid #d9e0e9;text-align:'+(j?'right':'left')+';'+(i===0?'background:#eaf1fa;':'')+'">'+escHtml(cells[j]||'')+'</'+(i===0?'th':'td')+'>').join('')+'</tr>').join('')+'</tbody></table></div>');
      rows=[];
    };
    for(const line of lines){
      const t=line.trim();
      const isColumns=/\s\.{2,}\s/.test(t)||t.includes(' | ');
      if(isColumns){
        const cells=t.includes('|')?t.split(/\s*\|\s*/).flatMap(part=>part.split(/\s+\.{2,}\s+/)).map(x=>x.trim()):t.split(/\s+\.{2,}\s+/).map(x=>x.trim());
        if(cells.length>=2&&cells.length<=9){rows.push(cells);continue;}
      }
      flush();
      out.push(t?'<div style="white-space:pre-wrap;overflow-wrap:anywhere">'+escHtml(line)+'</div>':'<div style="height:8px"></div>');
    }
    flush();
    return out.join('');
  }
  function keyPointQuestionHtml(value) {
    const lines = String(value || '').split('\n');
    const heading = lines.findIndex(line => /price/i.test(line) && /quantity/i.test(line) && line.includes('...'));
    if (heading >= 0) {
      const rows = [];
      let end = heading + 1;
      for (; end < lines.length; end++) {
        const parts = lines[end].trim().split(/\s*\.{2,}\s*/);
        if (parts.length !== 2 || !parts.every(part => /^[₦]?[-+]?\d[\d,.]*$/.test(part))) break;
        rows.push(parts);
      }
      if (rows.length >= 2) {
        const titles = lines[heading].split(/\s*\.{2,}\s*/);
        return escHtml(lines.slice(0, heading).join(' ')) +
          '<div class="kp-inline-diagram kp-inline-table"><table><thead><tr><th>' +
          escHtml(titles[0]) + '</th><th>' + escHtml(titles[1] || 'Quantity') +
          '</th></tr></thead><tbody>' +
          rows.map(row => '<tr><td>' + escHtml(row[0]) + '</td><td>' + escHtml(row[1]) + '</td></tr>').join('') +
          '</tbody></table></div>' +
          escHtml(lines.slice(end).join(' '));
      }
    }
    return escHtml(value).replace(/\n/g, '<br>');
  }
  function renderKeyPointPractice() {
    const p = kpPractice;
    if (!p || !p.panel.isConnected) return;
    const q = p.questions[p.index];
    const selected = p.answers[p.index];
    const answered = selected !== undefined;
    const accepted = [q.answer, ...(Array.isArray(q.alsoAccept) ? q.alsoAccept : [])];
    const noAnswer = q.keyVerdict === 'noanswer';
    const correct = noAnswer || accepted.includes(selected);
    const score = Object.entries(p.answers).filter(([index, answer]) => {
      const item = p.questions[Number(index)];
      return item.keyVerdict === 'noanswer' || item.answer === answer ||
        (Array.isArray(item.alsoAccept) && item.alsoAccept.includes(answer));
    }).length;
    const years = new Set();
    const group = repeatGroup(q, p.subject);
    if (group?.qs?.length) repeatYears(group).forEach(y => { if (/^(19|20)\\d{2}$/.test(String(y))) years.add(Number(y)); });
    if (/^(19|20)\\d{2}$/.test(String(q.year))) years.add(Number(q.year));
    const yearText = [...years].sort((a,b) => a-b).join(' · ');
    const title = window.TEACH_TOPICS?.[p.subject]?.lessons?.[p.topic]?.title || 'Topic';
    const questionHtml = '<div class="kp-inline-question">' + (['accounting','economics'].includes(p.subject) ? accountingFinancialQuestionHtml(q.question) : keyPointQuestionHtml(q.question)) + '</div>';
    const diagramHtml = (q.diagram ? '<div class="kp-inline-diagram" role="group" aria-label="Diagram for this past question">' +
        (/percentage for children is equivalent to/i.test(q.question) && p.subject === 'economics'
          ? '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320" role="img" aria-label="Pie chart showing children 40 percent, women 35 percent, men 25 percent"><circle cx="160" cy="160" r="145" fill="#fff" stroke="#24344a" stroke-width="2"/><path d="M160 160 L160 15 A145 145 0 0 1 245.23 277.31 Z" fill="#d9ebff" stroke="#24344a" stroke-width="2"/><path d="M160 160 L245.23 277.31 A145 145 0 0 1 15 160 Z" fill="#f9e8d5" stroke="#24344a" stroke-width="2"/><path d="M160 160 L15 160 A145 145 0 0 1 160 15 Z" fill="#e0f2e6" stroke="#24344a" stroke-width="2"/><g font-family="Arial,sans-serif" font-size="16" font-weight="bold" text-anchor="middle" fill="#14263c"><text x="205" y="84">Children</text><text x="205" y="106">40%</text><text x="97" y="217">Women</text><text x="97" y="239">35%</text><text x="246" y="188">Men</text><text x="246" y="210">25%</text></g></svg>'
          : (p.subject === 'economics' ? economicsVectorDiagram(q.diagram) : q.diagram)) + '</div>' : '');
    const questionWithDiagram = p.subject === 'biology' && /\b(?:diagram|table) above\b/i.test(q.question)
      ? diagramHtml + questionHtml : questionHtml + diagramHtml;
    p.panel.innerHTML =
      '<h3>' + (p.mode === 'quick' ? '✨ Test Your Knowledge' : '📝 ' + escHtml(fmt(p.subject)) + ' · Topic Past Questions') + '</h3>' +
      '<p class="kp-inline-meta">' + escHtml(title) + ' · Question ' + (p.index + 1) + ' of ' +
      p.questions.length + ' · ' + Object.keys(p.answers).length + ' answered · ' + score + ' correct</p>' +
      (yearText ? '<span class="kp-inline-year">JAMB ' + escHtml(yearText) + '</span>' : '') +
      questionWithDiagram +
      q.options.map((option, i) => '<button type="button" class="kp-inline-answer' +
        (answered && !noAnswer && accepted.includes(i) ? ' correct' : answered && !noAnswer && selected === i ? ' wrong' : '') +
        '" data-answer="' + i + '"' + (answered ? ' disabled' : '') + '>' +
        String.fromCharCode(65 + i) + '. ' + escHtml(option) + '</button>').join('') +
      (answered ? '<div class="kp-inline-feedback"><strong>' + (noAnswer ? 'Attempt credited' : correct ? '✓ Correct' : '✗ Not correct') +
        '</strong><p>Answer: ' + (q.keyVerdict === 'noanswer' ? 'Question reviewed; attempted answer receives credit' :
          accepted.map(i => String.fromCharCode(65 + i)).join(' or ')) +
        '</p><p>' + escHtml(q.explanation || q.answerNote || 'Review the correct answer above.') + '</p></div>' : '') +
      '<div class="kp-inline-nav"><button type="button" data-kp-back>' +
      (p.index ? '← Previous' : '← Close practice') + '</button><button type="button" data-kp-next>' +
      (p.index === p.questions.length - 1 ? 'Finish' : 'Next →') + '</button></div>';
    p.panel.querySelectorAll('[data-answer]').forEach(button => button.onclick = () => {
      p.answers[p.index] = Number(button.dataset.answer);
      renderKeyPointPractice();
    });
    p.panel.querySelector('[data-kp-back]').onclick = () => {
      if (p.index) { p.index--; renderKeyPointPractice(); }
      else { p.panel.remove(); kpPractice = null; }
    };
    p.panel.querySelector('[data-kp-next]').onclick = () => {
      if (p.index < p.questions.length - 1) { p.index++; renderKeyPointPractice(); }
      else {
        p.panel.innerHTML = '<h3>Practice summary</h3><p>Answered ' +
          Object.keys(p.answers).length + ' of ' + p.questions.length +
          ' questions · ' + score + ' correct.</p>' +
          '<button type="button" data-kp-close>Return to lesson</button>';
        p.panel.querySelector('[data-kp-close]').onclick = () => { p.panel.remove(); kpPractice = null; };
      }
    };
  }

  /* ── Exam Traps: the genuinely tempting wrong options, by topic ──
     Built from the "The trap:" sentence of each Teach Me (written only
     where a wrong option is really close to the answer). The same trap from
     a repeated question is shown once, with how often it was set. */
  const TRAP_RE = /The trap:\s*([\s\S]*?)(?=\s*(?:Memory tip|Step \d+:|$))/;
  const trapCache = {};
  function trapIndex(subject) {
    if (trapCache[subject]) return trapCache[subject];
    const T = window.TEACH_ME?.[subject] || {};
    const of = window.TEACH_TOPICS?.[subject]?.of || {};
    const byTopic = {};
    (QUESTION_BANK[subject] || []).forEach(q => {
      if (q.reviewPending) return;
      if (!Array.isArray(q.options)) return;
      const k = teachMeKey(q);
      const m = (T[k] || '').match(TRAP_RE);
      if (!m) return;
      const topic = of[k] || 'other';
      const list = byTopic[topic] = byTopic[topic] || new Map();
      const g = list.get(m[1]) || { text: m[1], qs: [] };
      g.qs.push(q); list.set(m[1], g);
    });
    return (trapCache[subject] = byTopic);
  }
  async function openTraps() {
    const sel = document.getElementById('trapSubjectSelect');
    const subjects = Object.keys(JambContent.manifest.subjects).filter(s => JambContent.manifest.subjects[s].traps);
    sel.innerHTML = subjects.map(s => `<option value="${s}">${fmt(s)}</option>`).join('');
    if (subjects.includes(el.subjectSelect?.value)) sel.value = el.subjectSelect.value;
    sel.onchange = renderTraps;
    refreshSavedSubjectLabels();
    renderTraps();
    document.getElementById('jambTrapsModal')?.classList.remove('hidden');
  }
  function closeTraps() { document.getElementById('jambTrapsModal')?.classList.add('hidden'); }
  async function renderTraps() {
    const subject = document.getElementById('trapSubjectSelect').value;
    document.getElementById('jambTrapsBody').textContent = 'Choose a subject to prepare its saved study content.';
    if (!subject || !await prepareContent([subject], `Preparing ${fmt(subject)}…`)) return;
    if (document.getElementById('trapSubjectSelect').value !== subject) return renderTraps();
    const body = document.getElementById('jambTrapsBody');
    const idx = trapIndex(subject);
    const lessons = window.TEACH_TOPICS?.[subject]?.lessons || {};
    const ids = Object.keys(idx).sort((a, b) => idx[b].size - idx[a].size);
    if (!ids.length) { body.innerHTML = '<p class="jqc-sub">No traps for this subject yet.</p>'; return; }
    const paid = checkAccess();
    body.innerHTML = ids.map((id, i) => {
      const title = escHtml(lessons[id]?.title || 'Other');
      const n = idx[id].size;
      const meta = `<span class="kp-count">${n} trap${n === 1 ? '' : 's'}</span>`;
      if (!paid && i >= KP_FREE_TOPICS) return `<div class="kp-topic kp-locked" data-locked="1"><span>🔒 ${title}</span>${meta}</div>`;
      const items = [...idx[id].values()].map(g => {
        const q = g.qs[0];
        const years = [...new Set(g.qs.map(x => x.year).filter(Boolean))].sort();
        return `<li class="trap-item"><div class="trap-q">${mathHtml(q.question.length > 140 ? q.question.slice(0, 140) + '…' : q.question)}</div>`
          + `<div class="trap-opts">${q.options.map((o, j) => `<span${isCorrect(q, j) ? ' class="trap-right"' : ''}>${String.fromCharCode(65 + j)}. ${mathHtml(o)}</span>`).join('')}</div>`
          + `<div class="trap-text">⚠️ ${mathHtml(g.text)}</div>`
          + (years.length ? `<div class="trap-years">JAMB ${years.join(', ')}</div>` : '') + `</li>`;
      }).join('');
      return `<details class="kp-topic"><summary>${title} ${meta}</summary><div class="topic-body"><ul class="trap-list">${items}</ul>`
        + `<button type="button" class="trap-practise" data-topic="${id}">Practise these ${n} question${n === 1 ? '' : 's'} →</button></div></details>`;
    }).join('') + (paid ? '' : `<p class="kp-unlock">Unlock all ${ids.length} topics with Full Access. <button type="button" class="kp-unlock-btn">Upgrade →</button></p>`);
    body.querySelectorAll('[data-locked], .kp-unlock-btn').forEach(n => n.addEventListener('click', () => { closeTraps(); showPaywall('premium'); }));
    body.querySelectorAll('.trap-practise').forEach(b => b.addEventListener('click', () => startTrapPractice(subject, b.dataset.topic)));
  }
  function trapPool(subject, topic) {
    return [...(trapIndex(subject)[topic]?.values() || [])].map(g => g.qs[g.qs.length - 1]);
  }
  function startTrapPractice(subject, topic) {
    closeTraps();
    document.querySelector('.config-btn[data-group="session"][data-value="single"]')?.click();
    if (!document.getElementById('modeSelect')?.value) document.querySelector('.config-btn[data-group="mode"][data-value="practice"]')?.click();
    el.subjectSelect.value = subject;
    populateYears();
    const title = window.TEACH_TOPICS?.[subject]?.lessons?.[topic]?.title || 'Exam Traps';
    el.yearSelect.insertAdjacentHTML('beforeend', `<option value="traps-${topic}">⚠️ Exam Traps: ${escHtml(title)}</option>`);
    el.yearSelect.value = 'traps-' + topic;
    if (el.questionCountSelect) el.questionCountSelect.value = 'all';
    startSession();
  }

  /* ── Wrong Answers in Circulation ──
     Past questions whose answer, as printed in popular booklets and websites,
     is wrong. Students who see the booklet answer may think we are wrong, so
     this section shows both, with the reason. Sources: q.bookletKey/
     q.bookletNote, debatable 'corrected' verdicts, and window.BOOKLET_ERRORS
     (subject -> teachMeKey -> {k: booklet letter, note}). Free for everyone. */
  function bookletEntry(q, subject) {
    if (!Array.isArray(q.options)) return null;
    const ext = window.BOOKLET_ERRORS?.[subject]?.[teachMeKey(q)];
    if (ext) return { k: ext.k, note: ext.note || q.answerNote || '' };
    if (q.bookletKey) return { k: q.bookletKey, note: q.bookletNote || '' };
    if (q.keyVerdict === 'corrected' && q.keyAnswer) return { k: q.keyAnswer, note: q.answerNote || '' };
    return null;
  }
  function bookletPool(subject) {
    return (QUESTION_BANK[subject] || []).filter(q => bookletEntry(q, subject));
  }
  async function openBooklet() {
    const sel = document.getElementById('bkSubjectSelect');
    const subjects = Object.keys(JambContent.manifest.subjects).filter(s => Object.keys(JambContent.manifest.subjects[s].years).length);
    sel.innerHTML = subjects.map(s => `<option value="${s}">${fmt(s)}</option>`).join('');
    if (subjects.includes(el.subjectSelect?.value)) sel.value = el.subjectSelect.value;
    sel.onchange = renderBooklet;
    refreshSavedSubjectLabels();
    renderBooklet();
    document.getElementById('jambBookletModal')?.classList.remove('hidden');
  }
  function closeBooklet() { document.getElementById('jambBookletModal')?.classList.add('hidden'); }
  async function renderBooklet() {
    const subject = document.getElementById('bkSubjectSelect').value;
    document.getElementById('jambBookletBody').textContent = 'Choose a subject to prepare its saved study content.';
    if (!subject || !await prepareContent([subject], `Preparing ${fmt(subject)}…`)) return;
    if (document.getElementById('bkSubjectSelect').value !== subject) return renderBooklet();
    const body = document.getElementById('jambBookletBody');
    const pool = bookletPool(subject);
    if (!pool.length) { body.innerHTML = '<p class="jqc-sub">None found for this subject yet.</p>'; return; }
    const byYear = {};
    pool.forEach(q => { (byYear[q.year || 'Other'] = byYear[q.year || 'Other'] || []).push(q); });
    const L = i => String.fromCharCode(65 + i);
    body.innerHTML = Object.keys(byYear).sort().map(y => {
      const items = byYear[y].map(q => {
        const e = bookletEntry(q, subject);
        const bi = e.k.charCodeAt(0) - 65;
        const noCorrect = q.keyVerdict === 'none' || q.keyVerdict === 'noanswer';
        // Credit for attempting a defective item is not factual correctness.
        const opts = q.options.map((o, j) => `<span class="${!noCorrect && isCorrect(q, j) ? 'bk-right' : j === bi ? 'bk-wrong' : ''}">${L(j)}. ${mathHtml(o)}</span>`).join('');
        const reviewed = noCorrect ? '<strong>No fully correct option</strong>' : `Correct: <b class="bk-right">${[q.answer, ...(q.alsoAccept || [])].map(L).join(' or ')}</b>`;
        return `<li class="trap-item"><div class="trap-q">${mathHtml(q.question.length > 160 ? q.question.slice(0, 160) + '…' : q.question)}</div>`
          + `<div class="trap-opts">${opts}</div>`
          + `<div class="bk-verdict">Booklet answer: <b class="bk-wrong">${escHtml(e.k)}</b> · ${reviewed}</div>`
          + (e.note ? `<div class="bk-note">${mathHtml(e.note)}</div>` : '') + `</li>`;
      }).join('');
      return `<details class="kp-topic"><summary>JAMB ${escHtml(String(y))} <span class="kp-count">${byYear[y].length} wrong in booklets</span></summary><div class="topic-body"><ul class="trap-list">${items}</ul></div></details>`;
    }).join('') + `<button type="button" class="trap-practise bk-practise">Practise all ${pool.length} →</button>`;
    body.querySelector('.bk-practise').addEventListener('click', () => startBookletPractice(subject));
  }
  function startBookletPractice(subject) {
    closeBooklet();
    document.querySelector('.config-btn[data-group="session"][data-value="single"]')?.click();
    if (!document.getElementById('modeSelect')?.value) document.querySelector('.config-btn[data-group="mode"][data-value="practice"]')?.click();
    el.subjectSelect.value = subject;
    populateYears();
    el.yearSelect.insertAdjacentHTML('beforeend', '<option value="booklet">❌ Wrong answers in circulation</option>');
    el.yearSelect.value = 'booklet';
    if (el.questionCountSelect) el.questionCountSelect.value = 'all';
    startSession();
  }

  async function openGamesHub() {
    document.getElementById('jambGamesModal')?.classList.remove('hidden');
    renderGamesHub();
  }
  function closeGamesHub() {
    document.getElementById('jambGamesModal')?.classList.add('hidden');
  }

  function renderGamesHub() {
    const body = document.getElementById('jambGamesBody');
    body.innerHTML = `
      <div class="game-type-card" data-game="speed">
        <span class="gtc-icon">⚡</span>
        <div class="gtc-body"><div class="gtc-title">Speed Round</div><div class="gtc-sub">12 questions, 8 seconds each</div></div>
      </div>
      <div class="game-type-card" data-game="tf">
        <span class="gtc-icon">✅</span>
        <div class="gtc-body"><div class="gtc-title">True or False</div><div class="gtc-sub">Quick-fire judgment calls, 6 seconds each</div></div>
      </div>
      <div class="game-type-card" data-game="memory">
        <span class="gtc-icon">🧠</span>
        <div class="gtc-body"><div class="gtc-title">Memory Match</div><div class="gtc-sub">Match each question to its correct answer</div></div>
      </div>
      <div class="game-type-card" data-game="sequence">
        <span class="gtc-icon">🔢</span>
        <div class="gtc-body"><div class="gtc-title">Sequence</div><div class="gtc-sub">60 seconds — spot the pattern, pick what comes next</div></div>
      </div>
      <div class="game-type-card" data-game="equation">
        <span class="gtc-icon">🧩</span>
        <div class="gtc-body"><div class="gtc-title">Equation Builder</div><div class="gtc-sub">60 seconds — solve for x, watch for common-mistake decoys</div></div>
      </div>
      <div class="game-type-card" data-game="recent">
        <span class="gtc-icon">🕹</span>
        <div class="gtc-body"><div class="gtc-title">Recent Games</div><div class="gtc-sub">Your last 5 games on this device</div></div>
      </div>
      <div id="gamesSubjectPicker"></div>
    `;
    document.querySelectorAll('#jambGamesBody .game-type-card').forEach(card => {
      card.addEventListener('click', () => {
        const g = card.dataset.game;
        try {
          if (g === 'sequence' || g === 'equation') startMathGame(g);
          else if (g === 'recent') openGameHistory();
          else renderGamesSubjectPicker(g);
        } catch (e) {
          console.error(e);
        }
      });
    });
  }

  function renderGamesSubjectPicker(gameType) {
    const minNeeded = gameType === 'memory' ? 8 : 12;
    const out = document.getElementById('gamesSubjectPicker');
    const options = Object.keys(QUESTION_BANK)
      .map(key => ({ key, count: JambContent.manifest.subjects[key][gameType === 'memory' ? 'memoryCount' : 'gameCount'] }))
      .filter(s => s.count >= minNeeded);
    if (!options.length) {
      out.innerHTML = `<p class="jqc-sub" style="margin-top:1rem;">Not enough questions yet for this game.</p>`;
      out.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    out.innerHTML = `
      <p style="font-weight:700; margin:1rem 0 .25rem; color:white;">Pick a subject</p>
      <div class="game-subject-grid">
        ${options.map(s => `
          <button class="game-subject-btn" data-subject="${s.key}">
            ${fmt(s.key)}
            <span class="game-subject-count">${s.count} questions</span>
          </button>`).join('')}
      </div>
    `;
    document.querySelectorAll('#gamesSubjectPicker .game-subject-btn').forEach(btn => {
      btn.addEventListener('click', () => startGame(gameType, btn.dataset.subject));
    });
    out.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function startGame(gameType, subjectKey) {
    if (!await prepareContent([subjectKey], `Preparing ${fmt(subjectKey)}…`)) return;
    closeGamesHub();
    if (gameType === 'speed') startSpeedRound(subjectKey);
    else if (gameType === 'tf') startTrueFalse(subjectKey);
    else if (gameType === 'memory') startMemoryMatch(subjectKey);
  }

  function shuffleArr(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function exitGameConfirm(reopenHub) {
    if (G && G.active && !confirm('Leave this game? Your progress will be lost.')) return;
    if (G) G.active = false;
    clearGameTimer();
    ['speedRoundModal', 'trueFalseModal', 'memoryMatchModal', 'mathGameModal'].forEach(id => document.getElementById(id)?.classList.add('hidden'));
    if (reopenHub) openGamesHub();
  }

  function clearGameTimer() {
    if (G && G.timerHandle) { clearInterval(G.timerHandle); G.timerHandle = null; }
  }

  function runGameTimer(seconds, fillEl, onExpire) {
    clearGameTimer();
    const start = Date.now();
    const durationMs = seconds * 1000;
    G.timerHandle = setInterval(() => {
      const elapsed = Date.now() - start;
      const pct = Math.max(0, 100 - (elapsed / durationMs) * 100);
      if (fillEl) {
        fillEl.style.width = pct + '%';
        fillEl.classList.toggle('urgent', pct < 30);
      }
      if (elapsed >= durationMs) {
        clearGameTimer();
        onExpire();
      }
    }, 100);
  }

  /* ── Speed Round ── */
  function startSpeedRound(subjectKey) {
    const pool = shuffleArr(gameQuestionPool(subjectKey)).slice(0, 12);
    G = { type: 'speed', subject: subjectKey, questions: pool, idx: 0, score: 0, active: true, timerHandle: null };
    document.getElementById('speedRoundModal')?.classList.remove('hidden');
    renderSpeedRoundQ();
  }

  function renderSpeedRoundQ() {
    const body = document.getElementById('speedRoundBody');
    const q = G.questions[G.idx];
    const total = G.questions.length;
    body.innerHTML = `
      <button class="jqc-ghost" id="speedExitBtn" style="margin-bottom:.5rem;">✕ Exit</button>
      <div class="game-progress"><span>⚡ Speed Round · Q${G.idx + 1}/${total}</span><span class="game-score-live">Score: ${G.score}</span></div>
      <div class="game-timer-bar"><div class="game-timer-fill" id="speedTimerFill" style="width:100%;"></div></div>
      <p class="game-question">${escHtml(q.question)}</p>
      <div id="speedOptions">
        ${q.options.map((opt, i) => `<button class="game-option-btn" data-i="${i}">${escHtml(opt)}</button>`).join('')}
      </div>
    `;
    document.getElementById('speedExitBtn').addEventListener('click', () => exitGameConfirm(true));
    document.querySelectorAll('#speedOptions .game-option-btn').forEach(btn => {
      btn.addEventListener('click', () => answerSpeedRound(parseInt(btn.dataset.i)));
    });
    runGameTimer(8, document.getElementById('speedTimerFill'), () => answerSpeedRound(null));
  }

  function answerSpeedRound(choiceIdx) {
    if (!G || !G.active) return;
    clearGameTimer();
    const q = G.questions[G.idx];
    if (choiceIdx === q.answer) G.score++;
    document.querySelectorAll('#speedOptions .game-option-btn').forEach((btn, i) => {
      btn.disabled = true;
      if (i === q.answer) btn.classList.add('correct');
      else if (i === choiceIdx) btn.classList.add('wrong');
    });
    setTimeout(() => {
      G.idx++;
      if (G.idx >= G.questions.length) finishGame('speedRoundModal');
      else renderSpeedRoundQ();
    }, 600);
  }

  /* ── True or False ── */
  function startTrueFalse(subjectKey) {
    const pool = shuffleArr(gameQuestionPool(subjectKey)).slice(0, 12);
    const rounds = pool.map(q => {
      const showCorrect = Math.random() < 0.5;
      let statementIdx;
      if (showCorrect) statementIdx = q.answer;
      else {
        const wrongIndices = q.options.map((_, i) => i).filter(i => i !== q.answer);
        statementIdx = wrongIndices[Math.floor(Math.random() * wrongIndices.length)];
      }
      return { q, statementIdx, isTrue: statementIdx === q.answer };
    });
    G = { type: 'tf', subject: subjectKey, rounds, idx: 0, score: 0, active: true, timerHandle: null };
    document.getElementById('trueFalseModal')?.classList.remove('hidden');
    renderTrueFalseQ();
  }

  function renderTrueFalseQ() {
    const body = document.getElementById('trueFalseBody');
    const r = G.rounds[G.idx];
    const total = G.rounds.length;
    body.innerHTML = `
      <button class="jqc-ghost" id="tfExitBtn" style="margin-bottom:.5rem;">✕ Exit</button>
      <div class="game-progress"><span>✅ True or False · Q${G.idx + 1}/${total}</span><span class="game-score-live">Score: ${G.score}</span></div>
      <div class="game-timer-bar"><div class="game-timer-fill" id="tfTimerFill" style="width:100%;"></div></div>
      <div class="tf-statement" id="tfStatement">${escHtml(r.q.question)} — <b>${escHtml(r.q.options[r.statementIdx])}</b></div>
      <div class="tf-btn-row">
        <button class="tf-btn true-btn" id="tfTrueBtn">TRUE</button>
        <button class="tf-btn false-btn" id="tfFalseBtn">FALSE</button>
      </div>
    `;
    document.getElementById('tfExitBtn').addEventListener('click', () => exitGameConfirm(true));
    document.getElementById('tfTrueBtn').addEventListener('click', () => answerTrueFalse(true));
    document.getElementById('tfFalseBtn').addEventListener('click', () => answerTrueFalse(false));
    runGameTimer(6, document.getElementById('tfTimerFill'), () => answerTrueFalse(null));
  }

  function answerTrueFalse(choice) {
    if (!G || !G.active) return;
    clearGameTimer();
    const r = G.rounds[G.idx];
    if (choice === r.isTrue) G.score++;
    document.getElementById('tfTrueBtn').disabled = true;
    document.getElementById('tfFalseBtn').disabled = true;
    document.getElementById('tfStatement').classList.add(r.isTrue ? 'correct' : 'wrong');
    setTimeout(() => {
      G.idx++;
      if (G.idx >= G.rounds.length) finishGame('trueFalseModal');
      else renderTrueFalseQ();
    }, 600);
  }

  /* ── Memory Match ── */
  function startMemoryMatch(subjectKey) {
    const pool = memoryEligiblePool(subjectKey);
    const shuffled = shuffleArr(pool).slice(0, 8);
    const cards = [];
    shuffled.forEach((q, pairIdx) => {
      cards.push({ pairIdx, side: 'q', text: q.question, matched: false });
      cards.push({ pairIdx, side: 'a', text: q.options[q.answer], matched: false });
    });
    G = {
      type: 'memory', subject: subjectKey, cards: shuffleArr(cards),
      flipped: [], moves: 0, matchedCount: 0, totalPairs: shuffled.length,
      active: true, startTime: Date.now(),
    };
    document.getElementById('memoryMatchModal')?.classList.remove('hidden');
    renderMemoryMatch();
  }

  function renderMemoryMatch() {
    const body = document.getElementById('memoryMatchBody');
    body.innerHTML = `
      <button class="jqc-ghost" id="memoryExitBtn" style="margin-bottom:.5rem;">✕ Exit</button>
      <div class="memory-stats"><span>🧠 Memory Match</span><span>Moves: ${G.moves} · Pairs: ${G.matchedCount}/${G.totalPairs}</span></div>
      <div class="memory-grid" id="memoryGrid">
        ${G.cards.map((c, i) => `<div class="memory-card hidden-face" data-i="${i}"><div class="memory-card-inner">?</div></div>`).join('')}
      </div>
    `;
    document.getElementById('memoryExitBtn').addEventListener('click', () => exitGameConfirm(true));
    document.querySelectorAll('#memoryGrid .memory-card').forEach(el => {
      el.addEventListener('click', () => flipMemoryCard(parseInt(el.dataset.i)));
    });
  }

  function flipMemoryCard(i) {
    if (!G || !G.active) return;
    const card = G.cards[i];
    if (card.matched || G.flipped.includes(i) || G.flipped.length >= 2) return;
    const el = document.querySelector(`#memoryGrid .memory-card[data-i="${i}"]`);
    el.classList.remove('hidden-face');
    el.classList.add('flipped');
    el.querySelector('.memory-card-inner').textContent = card.text;
    G.flipped.push(i);
    if (G.flipped.length === 2) {
      G.moves++;
      const [i1, i2] = G.flipped;
      const c1 = G.cards[i1], c2 = G.cards[i2];
      if (c1.pairIdx === c2.pairIdx && c1.side !== c2.side) {
        c1.matched = true; c2.matched = true;
        G.matchedCount++;
        [i1, i2].forEach(idx => {
          const cel = document.querySelector(`#memoryGrid .memory-card[data-i="${idx}"]`);
          cel.classList.remove('flipped');
          cel.classList.add('matched');
        });
        G.flipped = [];
        const statsEl = document.querySelector('.memory-stats span:last-child');
        if (statsEl) statsEl.textContent = `Moves: ${G.moves} · Pairs: ${G.matchedCount}/${G.totalPairs}`;
        if (G.matchedCount >= G.totalPairs) setTimeout(() => finishGame('memoryMatchModal'), 500);
      } else {
        setTimeout(() => {
          [i1, i2].forEach(idx => {
            const cel = document.querySelector(`#memoryGrid .memory-card[data-i="${idx}"]`);
            if (cel) { cel.classList.remove('flipped'); cel.classList.add('hidden-face'); cel.querySelector('.memory-card-inner').textContent = '?'; }
          });
          G.flipped = [];
          const statsEl = document.querySelector('.memory-stats span:last-child');
          if (statsEl) statsEl.textContent = `Moves: ${G.moves} · Pairs: ${G.matchedCount}/${G.totalPairs}`;
        }, 800);
      }
    }
  }

  /* ── Sequence & Equation Builder (procedural — no subject bank needed) ── */
  function generateSequenceItem(usedQuestions) {
    const types = ['arithmetic', 'geometric', 'squares', 'fibonacci'];
    let seq, answer, questionText;
    let attempts = 0;
    do {
      attempts++;
      const type = types[Math.floor(Math.random() * types.length)];
      if (type === 'arithmetic') {
        const start = 1 + Math.floor(Math.random() * 20);
        const step = 2 + Math.floor(Math.random() * 8);
        seq = [0, 1, 2, 3, 4].map(i => start + i * step);
      } else if (type === 'geometric') {
        const start = 1 + Math.floor(Math.random() * 5);
        const ratio = Math.random() < 0.5 ? 2 : 3;
        seq = [0, 1, 2, 3, 4].map(i => start * Math.pow(ratio, i));
      } else if (type === 'squares') {
        const startN = 1 + Math.floor(Math.random() * 6);
        seq = [0, 1, 2, 3, 4].map(i => Math.pow(startN + i, 2));
      } else {
        let a = 1 + Math.floor(Math.random() * 5), b = 1 + Math.floor(Math.random() * 5);
        seq = [a, b];
        for (let i = 2; i < 5; i++) seq.push(seq[i - 1] + seq[i - 2]);
      }
      answer = seq[4];
      questionText = seq.slice(0, 4).join(', ') + ', ?';
    } while (usedQuestions.has(questionText) && attempts < 10);
    usedQuestions.add(questionText);

    const distractors = new Set();
    let guardCount = 0;
    while (distractors.size < 3 && guardCount < 30) {
      guardCount++;
      const magnitude = Math.max(2, Math.round(Math.abs(answer) * 0.2)) || 3;
      const delta = (Math.floor(Math.random() * magnitude * 2) - magnitude) || (Math.random() < 0.5 ? 1 : -1);
      const wrong = answer + delta;
      if (wrong !== answer && wrong > 0 && !distractors.has(wrong)) distractors.add(wrong);
    }
    let fallback = answer + 1;
    while (distractors.size < 3) { if (fallback !== answer && !distractors.has(fallback)) distractors.add(fallback); fallback++; }

    const options = shuffleArr([answer, ...Array.from(distractors)]);
    return { id: 'seq-' + questionText, question: questionText, options: options.map(String), answer: options.indexOf(answer) };
  }

  function generateEquationItem(usedQuestions) {
    let a, b, x, questionText, answer;
    let attempts = 0;
    do {
      attempts++;
      const form = Math.floor(Math.random() * 3);
      x = 1 + Math.floor(Math.random() * 12);
      if (form === 0) { // ax + b = c
        a = 2 + Math.floor(Math.random() * 9);
        b = Math.floor(Math.random() * 20) - 10;
        const c = a * x + b;
        questionText = `${a}x ${b >= 0 ? '+ ' + b : '- ' + Math.abs(b)} = ${c}`;
      } else if (form === 1) { // ax - b = c
        a = 2 + Math.floor(Math.random() * 9);
        b = 1 + Math.floor(Math.random() * 15);
        const c = a * x - b;
        questionText = `${a}x - ${b} = ${c}`;
      } else { // x/a + b = c
        a = 2 + Math.floor(Math.random() * 6);
        x = a * (1 + Math.floor(Math.random() * 10));
        b = Math.floor(Math.random() * 10) - 5;
        const c = x / a + b;
        questionText = `x/${a} ${b >= 0 ? '+ ' + b : '- ' + Math.abs(b)} = ${c}`;
      }
      answer = x;
    } while (usedQuestions.has(questionText) && attempts < 10);
    usedQuestions.add(questionText);

    const decoySet = new Set([answer + 1, answer - 1, -answer, answer + (a || 2)].filter(v => v !== answer && v > -50));
    let fallback = answer + 2;
    while (decoySet.size < 3) { if (fallback !== answer && !decoySet.has(fallback)) decoySet.add(fallback); fallback++; }
    const options = shuffleArr([answer, ...Array.from(decoySet).slice(0, 3)]);
    return { id: 'eq-' + questionText, question: `Solve: ${questionText}`, options: options.map(String), answer: options.indexOf(answer) };
  }

  function startMathGame(kind) {
    closeGamesHub();
    G = { type: kind, subject: null, usedQuestions: new Set(), queue: [], idx: 0, score: 0, streak: 0, bestStreak: 0, correct: 0, attempted: 0, active: true, timerHandle: null };
    document.getElementById('mathGameModal')?.classList.remove('hidden');
    renderMathGameShell();
    renderMathGameQ();
    runGameTimer(60, document.getElementById('mathGameTimerFill'), () => { if (G && G.active) finishGame('mathGameModal'); });
  }

  function renderMathGameShell() {
    const body = document.getElementById('mathGameBody');
    body.innerHTML = `
      <button class="jqc-ghost" id="mathGameExitBtn" style="margin-bottom:.5rem;">✕ Exit</button>
      <div class="game-progress"><span id="mathGameTitle"></span><span class="game-score-live" id="mathGameScoreLive">Score: 0</span></div>
      <div class="game-timer-bar"><div class="game-timer-fill" id="mathGameTimerFill" style="width:100%;"></div></div>
      <div id="mathGameQArea"></div>
    `;
    document.getElementById('mathGameExitBtn').addEventListener('click', () => exitGameConfirm(true));
  }

  function renderMathGameQ() {
    if (G.idx >= G.queue.length) {
      const gen = G.type === 'sequence' ? generateSequenceItem : generateEquationItem;
      G.queue.push(gen(G.usedQuestions));
    }
    const q = G.queue[G.idx];
    const titleBase = G.type === 'sequence' ? '🔢 Sequence' : '🧩 Equation Builder';
    document.getElementById('mathGameTitle').textContent = titleBase + (G.streak >= 3 ? ` · 🔥 ${G.streak} streak` : '');
    document.getElementById('mathGameScoreLive').textContent = `Score: ${G.score}`;
    const area = document.getElementById('mathGameQArea');
    area.innerHTML = `
      <p class="game-question">${escHtml(q.question)}</p>
      <div id="mathGameOptions">
        ${q.options.map((opt, i) => `<button class="game-option-btn" data-i="${i}">${escHtml(opt)}</button>`).join('')}
      </div>
    `;
    document.querySelectorAll('#mathGameOptions .game-option-btn').forEach(btn => {
      btn.addEventListener('click', () => answerMathGame(parseInt(btn.dataset.i)));
    });
  }

  function answerMathGame(choiceIdx) {
    if (!G || !G.active) return;
    const q = G.queue[G.idx];
    const correct = choiceIdx === q.answer;
    G.attempted++;
    if (correct) {
      G.streak++;
      G.bestStreak = Math.max(G.bestStreak, G.streak);
      G.correct++;
      const mult = G.streak >= 5 ? 3 : G.streak >= 3 ? 2 : 1;
      G.score += 10 * mult;
    } else {
      G.streak = 0;
    }
    document.querySelectorAll('#mathGameOptions .game-option-btn').forEach((btn, i) => {
      btn.disabled = true;
      if (i === q.answer) btn.classList.add('correct');
      else if (i === choiceIdx) btn.classList.add('wrong');
    });
    setTimeout(() => {
      if (!G || !G.active) return;
      G.idx++;
      renderMathGameQ();
    }, 600);
  }

  /* ── Recent Games (local history — solo games only for now; multiplayer
     rows will slot in here once Last Man Standing ships) ── */
  const GAME_HISTORY_KEY = 'jambGameHistory';
  const GAME_HISTORY_MAX = 5;
  const GAME_NAMES = { speed: 'Speed Round', tf: 'True or False', memory: 'Memory Match', sequence: 'Sequence', equation: 'Equation Builder' };

  function pushGameHistory(entry) {
    let history = loadPref(GAME_HISTORY_KEY, []);
    history.unshift(entry);
    history = history.slice(0, GAME_HISTORY_MAX);
    savePref(GAME_HISTORY_KEY, history);
  }

  function openGameHistory() {
    closeGamesHub();
    document.getElementById('gameHistoryModal')?.classList.remove('hidden');
    renderGameHistory();
  }

  function closeGameHistory() {
    document.getElementById('gameHistoryModal')?.classList.add('hidden');
  }

  function renderGameHistory() {
    const body = document.getElementById('gameHistoryBody');
    const history = loadPref(GAME_HISTORY_KEY, []);
    body.innerHTML = history.length === 0
      ? `<p style="color:var(--text-muted); font-size:.85rem; margin-top:1rem;">No games yet — jump into one from Games!</p>`
      : history.map(h => {
          const when = new Date(h.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
          const subjLabel = h.subject ? fmt(h.subject) : 'Mixed';
          return `
            <div style="padding:.7rem .9rem; background:var(--cream-dark); border-radius:var(--radius); margin-bottom:.5rem;">
              <div style="display:flex; justify-content:space-between; font-weight:700; font-size:.85rem;">
                <span>${escHtml(GAME_NAMES[h.kind] || h.kind)}</span><span style="font-weight:400; color:var(--text-muted); font-size:.75rem;">${when}</span>
              </div>
              <div style="font-size:.78rem; color:var(--text-muted); margin-top:.15rem;">${escHtml(subjLabel)}</div>
              <div style="font-size:.82rem; margin-top:.25rem;">${escHtml(h.summary)} · ${escHtml(h.detail)}</div>
            </div>`;
        }).join('');
  }

  /* ── Shared results — rendered inline into whichever modal was playing ── */
  function finishGame(modalId) {
    if (!G) return;
    G.active = false;
    clearGameTimer();
    const bodyId = modalId === 'speedRoundModal' ? 'speedRoundBody' : modalId === 'trueFalseModal' ? 'trueFalseBody' : modalId === 'mathGameModal' ? 'mathGameBody' : 'memoryMatchBody';
    const body = document.getElementById(bodyId);
    const subjName = G.subject ? fmt(G.subject) : 'Mixed';
    let scoreLine, labelLine, histEntry;
    if (G.type === 'speed') {
      scoreLine = `${G.score}/${G.questions.length}`;
      labelLine = `Speed Round · ${escHtml(subjName)}`;
      histEntry = { kind: 'speed', at: Date.now(), subject: G.subject, summary: scoreLine, detail: `${Math.round(G.score / G.questions.length * 100)}% accuracy` };
    } else if (G.type === 'tf') {
      scoreLine = `${G.score}/${G.rounds.length}`;
      labelLine = `True or False · ${escHtml(subjName)}`;
      histEntry = { kind: 'tf', at: Date.now(), subject: G.subject, summary: scoreLine, detail: `${Math.round(G.score / G.rounds.length * 100)}% accuracy` };
    } else if (G.type === 'memory') {
      const seconds = Math.round((Date.now() - G.startTime) / 1000);
      scoreLine = `${G.moves} moves`;
      labelLine = `Memory Match · ${escHtml(subjName)} · ${seconds}s`;
      histEntry = { kind: 'memory', at: Date.now(), subject: G.subject, summary: scoreLine, detail: `${seconds}s` };
    } else {
      const gameLabel = G.type === 'sequence' ? 'Sequence' : 'Equation Builder';
      scoreLine = `${G.score} pts`;
      labelLine = `${gameLabel} · ${G.correct}/${G.attempted} correct${G.bestStreak >= 3 ? ' · best streak ' + G.bestStreak : ''}`;
      histEntry = { kind: G.type, at: Date.now(), subject: null, summary: scoreLine, detail: `${G.correct}/${G.attempted} correct${G.bestStreak >= 3 ? ' · best streak ' + G.bestStreak : ''}` };
    }
    pushGameHistory(histEntry);
    body.innerHTML = `
      <div style="font-size:2.2rem; text-align:center;">🎮</div>
      <div class="game-result-score">${scoreLine}</div>
      <div class="game-result-label">${labelLine}</div>
      <div class="game-result-actions">
        <button class="jqc-btn jqc-primary" id="gamePlayAgainBtn">Play Again</button>
        <button class="jqc-btn jqc-secondary" id="gameChangeBtn">Change Game</button>
        <button class="jqc-ghost" id="gameCloseBtn" style="text-align:center;">Close</button>
      </div>
    `;
    document.getElementById('gamePlayAgainBtn').addEventListener('click', () => G.subject ? startGame(G.type, G.subject) : startMathGame(G.type));
    document.getElementById('gameChangeBtn').addEventListener('click', () => {
      document.getElementById(modalId)?.classList.add('hidden');
      openGamesHub();
    });
    document.getElementById('gameCloseBtn').addEventListener('click', () => {
      document.getElementById(modalId)?.classList.add('hidden');
    });
  }

  /* ════════════════════════════════════════════════════════════
     COMMUNITY QUESTIONS / CONTRIBUTOR PORTAL
     Talks to /api/contribute on the same shared editoby-api backend
     Challenge Mode and School & Class use. Community Questions are a
     separate pool from the official past-question bank — contributor
     content never touches QUESTION_BANK.
     ════════════════════════════════════════════════════════════ */
  const CONTRIBUTOR_KEY = 'jambContributor';
  let CP = null; // Community Questions practice session state

  async function contribApi(action, body) {
    const res = await fetch(API_BASE + '/api/contribute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...body }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  }

  function getContributor() { return loadPref(CONTRIBUTOR_KEY); }
  function saveContributor(c) { savePref(CONTRIBUTOR_KEY, c); }

  function openCommunityScreen() {
    document.getElementById('communitySubmitModal')?.classList.add('hidden');
    document.getElementById('communityPracticeModal')?.classList.add('hidden');
    document.getElementById('communityModal')?.classList.remove('hidden');
    renderCommunityHub();
  }

  async function renderCommunityHub() {
    const body = document.getElementById('communityBody');
    let c = getContributor();
    body.innerHTML = `<p class="jqc-sub">Loading…</p>`;

    if (c && c.id && c.contributorSecret) {
      try {
        const r = await contribApi('contributor_status', { id: c.id, contributorSecret: c.contributorSecret });
        c = { ...c, status: r.status, acceptedCount: r.acceptedCount, flaggedCount: r.flaggedCount, rejectedCount: r.rejectedCount };
        saveContributor(c);
      } catch (e) { /* keep showing last-known status */ }
    }

    if (!c) { renderCommunityApplyForm(body); return; }
    if (c.status === 'pending') {
      body.innerHTML = `<div class="jqc-icon">✍️</div><h2 class="jqc-title">Community</h2><p class="jqc-sub">Your application to become a contributor is under review. Check back soon!</p>`;
      return;
    }
    if (c.status === 'rejected') {
      body.innerHTML = `<div class="jqc-icon">✍️</div><h2 class="jqc-title">Community</h2><p class="jqc-sub">Your contributor application wasn't approved this time.</p>`;
      return;
    }
    body.innerHTML = `
      <div class="jqc-icon">✍️</div>
      <h2 class="jqc-title">Community</h2>
      <p class="jqc-sub" style="margin-bottom:1rem;">You're an approved contributor. ${c.acceptedCount || 0} accepted${c.flaggedCount ? ` · ${c.flaggedCount} under review` : ''}${c.rejectedCount ? ` · ${c.rejectedCount} rejected` : ''}.</p>
      <div class="game-type-card" id="communitySubmitCard">
        <span class="gtc-icon">📝</span>
        <div class="gtc-body"><div class="gtc-title">Submit a question or explanation</div><div class="gtc-sub">Add a new question, or explain one for other students.</div></div>
      </div>
      <div class="game-type-card" id="communityPracticeCard">
        <span class="gtc-icon">🌍</span>
        <div class="gtc-body"><div class="gtc-title">Practice Community Questions</div><div class="gtc-sub">Try questions other students have contributed.</div></div>
      </div>
    `;
    document.getElementById('communitySubmitCard').addEventListener('click', openCommunitySubmit);
    document.getElementById('communityPracticeCard').addEventListener('click', openCommunityPractice);
  }

  function renderCommunityApplyForm(body) {
    body.innerHTML = `
      <div class="jqc-icon">✍️</div>
      <h2 class="jqc-title">Become a Contributor</h2>
      <p class="jqc-sub" style="margin-bottom:1rem;">Submit past questions or explanations to help other students. Applications are reviewed before you can start.</p>
      <input type="text" id="commApplyName" class="text-input" placeholder="Your full name" style="width:100%; margin-bottom:.6rem;">
      <input type="text" id="commApplyContact" class="text-input" placeholder="Phone or email" style="width:100%; margin-bottom:.6rem;">
      <button class="jqc-btn jqc-primary" id="commApplyBtn" style="width:100%;">Apply to Contribute</button>
      <p style="margin-top:1rem; font-size:.8rem;"><a href="#" id="commRecoverLink">Already applied on another device?</a></p>
      <div id="commApplyError" style="color:var(--red); font-size:.82rem; margin-top:.5rem;"></div>
    `;
    document.getElementById('commApplyBtn').addEventListener('click', async () => {
      const name = document.getElementById('commApplyName').value.trim();
      const contact = document.getElementById('commApplyContact').value.trim();
      const errEl = document.getElementById('commApplyError');
      errEl.textContent = '';
      if (!name || !contact) { errEl.textContent = 'Please fill in both fields.'; return; }
      try {
        const r = await contribApi('apply_contributor', { name, contact, app: 'jamb' });
        saveContributor({ id: r.id, contributorSecret: r.contributorSecret, status: r.status });
        renderCommunityHub();
      } catch (e) {
        errEl.textContent = e.message || 'Something went wrong — please try again.';
      }
    });
    document.getElementById('commRecoverLink').addEventListener('click', (ev) => {
      ev.preventDefault();
      renderCommunityRecoverForm(body);
    });
  }

  function renderCommunityRecoverForm(body) {
    body.innerHTML = `
      <h2 class="jqc-title">Find Your Application</h2>
      <p class="jqc-sub" style="margin-bottom:1rem;">Enter the phone or email you applied with, to restore your contributor account on this device.</p>
      <input type="text" id="commRecoverContact" class="text-input" placeholder="Phone or email" style="width:100%; margin-bottom:.6rem;">
      <button class="jqc-btn jqc-primary" id="commRecoverBtn" style="width:100%;">Find My Account</button>
      <p style="margin-top:1rem; font-size:.8rem;"><a href="#" id="commBackToApplyLink">← Back to apply</a></p>
      <div id="commRecoverError" style="color:var(--red); font-size:.82rem; margin-top:.5rem;"></div>
    `;
    document.getElementById('commRecoverBtn').addEventListener('click', async () => {
      const contact = document.getElementById('commRecoverContact').value.trim();
      const errEl = document.getElementById('commRecoverError');
      errEl.textContent = '';
      if (!contact) { errEl.textContent = 'Please enter a phone or email.'; return; }
      try {
        const r = await contribApi('contributor_recover', { contact });
        saveContributor({ id: r.id, contributorSecret: r.contributorSecret, status: r.status });
        renderCommunityHub();
      } catch (e) {
        errEl.textContent = e.message || 'No application found for that contact.';
      }
    });
    document.getElementById('commBackToApplyLink').addEventListener('click', (ev) => {
      ev.preventDefault();
      renderCommunityApplyForm(body);
    });
  }

  function openCommunitySubmit() {
    document.getElementById('communityModal')?.classList.add('hidden');
    document.getElementById('communitySubmitModal')?.classList.remove('hidden');
    renderCommunitySubmitForm();
  }

  function renderCommunitySubmitForm() {
    const body = document.getElementById('communitySubmitBody');
    const subjectOptions = Object.keys(QUESTION_BANK).map(key => `<option value="${key}">${fmt(key)}</option>`).join('');
    body.innerHTML = `
      <h2 class="jqc-title" style="margin-bottom:1rem;">Submit to Community</h2>
      <div style="display:flex; gap:.5rem; margin-bottom:1rem;">
        <button class="exam-pill comm-type-btn active" data-type="question" style="flex:1;">New Question</button>
        <button class="exam-pill comm-type-btn" data-type="explanation" style="flex:1;">Explain a Question</button>
      </div>
      <label style="font-size:.8rem; color:var(--text-muted);">Subject</label>
      <select id="commSubject" class="select-input" style="width:100%; margin-bottom:.6rem;">${subjectOptions}</select>
      <div id="commFormFields"></div>
      <div id="commSubmitError" style="color:var(--red); font-size:.82rem; margin:.5rem 0;"></div>
      <button class="jqc-btn jqc-primary" id="commSubmitBtn" style="width:100%; margin-top:.5rem;">Submit</button>
      <div id="commSubmitResult" style="margin-top:1rem;"></div>
    `;
    let currentType = 'question';
    function renderFields() {
      const wrap = document.getElementById('commFormFields');
      if (currentType === 'question') {
        wrap.innerHTML = `
          <textarea id="commQText" class="text-input" placeholder="Question text" rows="2" style="width:100%; margin-bottom:.6rem;"></textarea>
          ${[0,1,2,3].map(i => `<input type="text" class="text-input comm-opt" data-i="${i}" placeholder="Option ${String.fromCharCode(65+i)}" style="width:100%; margin-bottom:.4rem;">`).join('')}
          <label style="font-size:.8rem; color:var(--text-muted);">Correct answer</label>
          <select id="commAnswerIdx" class="select-input" style="width:100%; margin-bottom:.6rem;">
            <option value="0">A</option><option value="1">B</option><option value="2">C</option><option value="3">D</option>
          </select>
        `;
      } else {
        wrap.innerHTML = `
          <textarea id="commQuestionText" class="text-input" placeholder="Paste or type the question you're explaining" rows="2" style="width:100%; margin-bottom:.6rem;"></textarea>
          <textarea id="commExplanation" class="text-input" placeholder="Your explanation" rows="4" style="width:100%; margin-bottom:.6rem;"></textarea>
        `;
      }
    }
    renderFields();
    document.querySelectorAll('.comm-type-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.comm-type-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentType = btn.dataset.type;
        document.getElementById('commSubmitResult').innerHTML = '';
        renderFields();
      });
    });
    document.getElementById('commSubmitBtn').addEventListener('click', async () => {
      const errEl = document.getElementById('commSubmitError');
      const resultEl = document.getElementById('commSubmitResult');
      errEl.textContent = '';
      resultEl.innerHTML = '';
      const c = getContributor();
      if (!c || c.status !== 'approved') { errEl.textContent = 'You need to be an approved contributor to submit.'; return; }
      const subject = document.getElementById('commSubject').value;
      let payload, type = currentType;
      if (type === 'question') {
        const question = document.getElementById('commQText').value.trim();
        const options = [...document.querySelectorAll('.comm-opt')].map(inp => inp.value.trim());
        const answer = parseInt(document.getElementById('commAnswerIdx').value, 10);
        if (!question) { errEl.textContent = 'Question text is required.'; return; }
        if (options.some(o => !o)) { errEl.textContent = 'All 4 options are required.'; return; }
        payload = { question, options, answer };
      } else {
        const questionText = document.getElementById('commQuestionText').value.trim();
        const explanation = document.getElementById('commExplanation').value.trim();
        if (!questionText || !explanation) { errEl.textContent = 'Both fields are required.'; return; }
        payload = { questionText, explanation };
      }
      document.getElementById('commSubmitBtn').disabled = true;
      document.getElementById('commSubmitBtn').textContent = 'Submitting…';
      try {
        const r = await contribApi('submit_content', { contributorId: c.id, contributorSecret: c.contributorSecret, app: 'jamb', type, subject, payload });
        if (r.status === 'live') {
          resultEl.innerHTML = `<p style="color:var(--green); font-weight:600;">✓ Published! Other students can now see this.</p>`;
        } else {
          resultEl.innerHTML = `<p style="color:var(--amber); font-weight:600;">Submitted — a human will take a quick look before it goes live${r.aiReason ? ` (${escHtml(r.aiReason)})` : ''}.</p>`;
        }
      } catch (e) {
        errEl.textContent = e.message || 'Something went wrong — please try again.';
      }
      document.getElementById('commSubmitBtn').disabled = false;
      document.getElementById('commSubmitBtn').textContent = 'Submit';
    });
  }

  function openCommunityPractice() {
    document.getElementById('communityModal')?.classList.add('hidden');
    document.getElementById('communityPracticeModal')?.classList.remove('hidden');
    renderCommunitySubjectPicker();
  }

  function renderCommunitySubjectPicker() {
    const body = document.getElementById('communityPracticeBody');
    const subjectOptions = Object.keys(QUESTION_BANK).map(key => `<button class="game-subject-btn" data-subject="${escHtml(key)}">${escHtml(fmt(key))}</button>`).join('');
    body.innerHTML = `
      <h2 class="jqc-title" style="margin-bottom:1rem;">Practice Community Questions</h2>
      <div class="game-subject-grid">${subjectOptions}</div>
    `;
    document.querySelectorAll('#communityPracticeBody .game-subject-btn').forEach(btn => {
      btn.addEventListener('click', () => startCommunityPractice(btn.dataset.subject));
    });
  }

  async function startCommunityPractice(subject) {
    const body = document.getElementById('communityPracticeBody');
    body.innerHTML = `<p class="jqc-sub">Loading…</p>`;
    let items;
    try {
      const r = await contribApi('get_community_questions', { app: 'jamb', subject });
      items = (Array.isArray(r.items) ? r.items : []).filter(it => {
        const p = it?.payload;
        return it?.type === 'question' && typeof p?.question === 'string' &&
          p.question.trim().length > 0 && p.question.length <= 20000 &&
          Array.isArray(p.options) && p.options.length === 4 &&
          p.options.every(opt => typeof opt === 'string' && opt.trim().length > 0 && opt.length <= 10000) &&
          Number.isInteger(p.answer) && p.answer >= 0 && p.answer < p.options.length;
      });
    } catch (e) {
      body.innerHTML = `<p style="color:var(--red); font-size:.85rem;">Couldn't load — please try again.</p>`;
      return;
    }
    if (!items.length) {
      body.innerHTML = `<p class="jqc-sub">No community questions yet for ${escHtml(fmt(subject))}. Be the first to contribute one!</p>`;
      return;
    }
    CP = { subject, items: shuffleArr(items), idx: 0, score: 0 };
    renderCommunityPracticeQ();
  }

  function renderCommunityPracticeQ() {
    const body = document.getElementById('communityPracticeBody');
    if (CP.idx >= CP.items.length) {
      body.innerHTML = `
        <h2 class="jqc-title">Done!</h2>
        <p style="font-size:1.1rem; margin-bottom:1rem;">You got ${CP.score}/${CP.items.length} correct.</p>
        <button class="jqc-btn jqc-primary" id="commPracticeAgainBtn">Practice Another Subject</button>
      `;
      document.getElementById('commPracticeAgainBtn').addEventListener('click', renderCommunitySubjectPicker);
      return;
    }
    const q = CP.items[CP.idx];
    body.innerHTML = `
      <div class="game-progress"><span>Question ${CP.idx + 1}/${CP.items.length}</span><span class="game-score-live">Score: ${CP.score}</span></div>
      <p class="game-question">${escHtml(q.payload.question)}</p>
      <div id="commPracticeOptions">
        ${q.payload.options.map((opt, i) => `<button class="game-option-btn" data-i="${i}">${escHtml(opt)}</button>`).join('')}
      </div>
    `;
    document.querySelectorAll('#commPracticeOptions .game-option-btn').forEach(btn => {
      btn.addEventListener('click', () => answerCommunityPractice(parseInt(btn.dataset.i)));
    });
  }

  function answerCommunityPractice(choiceIdx) {
    const q = CP.items[CP.idx];
    const correct = choiceIdx === q.payload.answer;
    if (correct) CP.score++;
    document.querySelectorAll('#commPracticeOptions .game-option-btn').forEach((btn, i) => {
      btn.disabled = true;
      if (i === q.payload.answer) btn.classList.add('correct');
      else if (i === choiceIdx) btn.classList.add('wrong');
    });
    setTimeout(() => { CP.idx++; renderCommunityPracticeQ(); }, 700);
  }

  async function submitJambChallengeScore(code, student, score, total, pct, answers) {
    // Update the local copy too — this is what lets the creator's own
    // device recognize "you've already completed this" without a network
    // round trip, and keeps it correct even if the submit call below fails.
    const challenges = loadPref(QC_STORE, {});
    if (challenges[code]) {
      challenges[code].scores = challenges[code].scores || {};
      challenges[code].scores[student] = { score, total, pct, completedAt: Date.now() };
      if (Array.isArray(answers)) challenges[code].answers = answers; // kept so a failed submit can be retried
      savePref(QC_STORE, challenges);
    }
    refreshJambChallengeBadgeState();
    if (!Array.isArray(answers)) return;
    const payload = JSON.stringify({ action: 'submit', code, student, participantToken: challengeCredentials(code, student).participantToken, answers });
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch(API_BASE + '/api/challenge', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
          signal: AbortSignal.timeout(8000),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok) {
          renderJambLeaderboard(code, mergeScores(data.scores, code));
          return;
        }
        if (res.status !== 409 || data.alreadyCompleted) break;
        if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 250 * (attempt + 1) + Math.random() * 200));
      } catch (err) {
        break; // local answers remain available for leaderboard recovery
      }
    }
    showInfoToast('Your result is saved on this device. Open the leaderboard to retry syncing.');
  }

  // Server scores plus any this device recorded that the server lacks (e.g.
  // a submit that failed offline), so a result never vanishes from the list.
  function mergeScores(serverScores, code) {
    const local = loadPref(QC_STORE, {})[code]?.scores || {};
    return Object.assign(Object.create(null), local, serverScores || {});
  }

  function renderJambLeaderboard(code, scores) {
    const list = document.getElementById('jambLeaderboardList');
    if (!list) return;
    const entries = Object.entries(scores || {}).filter(([name,s]) => name && !Object.hasOwn(Object.prototype,name) && name !== 'prototype' && s && Number.isSafeInteger(s.score) && Number.isSafeInteger(s.total) && s.total > 0 && s.score >= 0 && s.score <= s.total && Number.isFinite(s.pct) && s.pct >= 0 && s.pct <= 100).sort((a, b) => b[1].pct - a[1].pct);
    list.innerHTML = entries.map(([name, s], i) => `
      <div class="jqc-score-row ${name === state.currentUser ? 'jqc-score-me' : ''}">
        <span class="jqc-rank">${i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : '#' + (i+1)}</span>
        <span class="jqc-score-name">${escHtml(name)}${name === state.currentUser ? ' (you)' : ''}</span>
        <span class="jqc-score-val">${s.score}/${s.total} · ${s.pct}%</span>
      </div>
    `).join('') || '<p class="jqc-sub">No scores yet — share the code with a friend!</p>';
    document.getElementById('jambCodeDisplay') && (document.getElementById('jambCodeDisplay').textContent = code);
    showJQCPanel('jambQcLeaderboard');
    document.getElementById('jambQuizModal')?.classList.remove('hidden');
  }

  function enterReviewMode() {
    state.reviewMode = true;
    state.currentIndex = 0;
    state.showReviewExplanation = state.mode === 'practice';
    showScreen('quiz');
    renderQuestion();
  }

  /* ════════ CUSTOM CONFIRM MODAL (replaces native browser confirm()) ════════ */
  function showConfirmModal(message, confirmLabel = 'Yes', cancelLabel = 'Cancel') {
    return new Promise((resolve) => {
      let overlay = document.getElementById('confirmModalOverlay');
      if (overlay) overlay.remove();

      overlay = document.createElement('div');
      overlay.id = 'confirmModalOverlay';
      overlay.style.cssText = `
        position:fixed; inset:0; background:rgba(5,10,20,.72);
        display:flex; align-items:center; justify-content:center;
        z-index:10000; padding:1rem; font-family:var(--sans,sans-serif);
      `;
      overlay.innerHTML = `
        <div style="background:#0a1628; border:1.5px solid var(--gold,#d4af37); border-radius:14px;
                    padding:1.75rem 1.5rem; max-width:340px; width:100%; box-shadow:0 10px 40px rgba(0,0,0,.5);">
          <p style="margin:0 0 1.1rem; color:#fff; font-size:.95rem; line-height:1.5;">${escHtml(message)}</p>
          <div style="display:flex; gap:.6rem;">
            <button id="confirmModalCancel" style="flex:1; padding:.65rem; border-radius:9px; border:1.5px solid #26344a;
                    background:transparent; color:#fff; font-weight:600; font-size:.85rem;">${escHtml(cancelLabel)}</button>
            <button id="confirmModalOk" style="flex:1; padding:.65rem; border-radius:9px; border:none;
                    background:var(--gold,#d4af37); color:#0a1628; font-weight:700; font-size:.85rem;">${escHtml(confirmLabel)}</button>
          </div>
        </div>
      `;
      document.body.appendChild(overlay);

      const cleanup = (val) => { overlay.remove(); resolve(val); };
      document.getElementById('confirmModalCancel').addEventListener('click', () => cleanup(false));
      document.getElementById('confirmModalOk').addEventListener('click', () => cleanup(true));
      overlay.addEventListener('click', (e) => { if (e.target === overlay) cleanup(false); });
    });
  }

  async function confirmExit() {
    const leave = await showConfirmModal('Exit this session? Your progress will be lost.', 'Exit', 'Stay');
    if (leave) {
      clearActivePaper();
      if (state.timerId) { clearInterval(state.timerId); state.timerId = null; }
      showScreen('home');
    }
  }

  async function switchUser() {
    if (state.timerId) {
      const ok = await showConfirmModal('Switch student? Current session will close.', 'Switch', 'Cancel');
      if (!ok) return;
      clearInterval(state.timerId); state.timerId = null;
      showScreen('home');
    }
    clearActivePaper();
    state.currentUser = '';
    saveCurrentUser('');
    renderCurrentUser();
    renderStats();
    renderHistory();
    el.studentName.value = '';
    el.studentName.focus();
  }

  // ─── SCREEN + SYNC ────────────────────────────────
  function showScreen(name) {
    el.homeScreen.classList.toggle('active', name === 'home');
    el.quizScreen.classList.toggle('active', name === 'quiz');
    el.resultScreen.classList.toggle('active', name === 'result');
    if (name !== 'quiz') hideAIButton();
    if (name === 'home') refreshChallengeBtn();

    // Hash-based back-button support — mirrors My Exams App's approach so
    // the phone/browser back button doesn't just yank the student out of
    // an in-progress session with no warning.
    const checkoutQuery = new URLSearchParams();
    const currentQuery = new URLSearchParams(window.location.search);
    for (const key of ['jambCheckoutReturn','reference','trxref']) {
      for (const value of currentQuery.getAll(key)) checkoutQuery.append(key, value);
    }
    const path = window.location.pathname + (checkoutQuery.size ? '?' + checkoutQuery.toString() : '');
    history.pushState(null, '', path + (name === 'quiz' || name === 'result' ? '#' + name : ''));
  }

  // Double-back-to-exit — first back press shows a toast, second confirms exit.
  let _backLastPress = 0;
  let _backToastTimer = null;

  function showBackWarningToast() {
    let toast = document.getElementById('jambBackWarningToast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'jambBackWarningToast';
      toast.style.cssText = `
        position:fixed; bottom:5rem; left:50%; transform:translateX(-50%);
        background:#0a1628; color:white; border:1.5px solid var(--gold,#d4af37);
        border-radius:10px; padding:.75rem 1.25rem;
        font-family:var(--sans,sans-serif); font-size:.82rem; font-weight:500;
        text-align:center; z-index:9999; max-width:320px; width:calc(100% - 2rem);
        box-shadow:0 4px 20px rgba(0,0,0,.4); line-height:1.5;
      `;
      document.body.appendChild(toast);
    }
    toast.innerHTML = '⚠️ <strong>Press back again to exit session.</strong><br>Use the on-screen buttons to navigate questions.';
    toast.style.display = 'block';
    clearTimeout(_backToastTimer);
    _backToastTimer = setTimeout(() => { toast.style.display = 'none'; }, 3000);
  }

  window.addEventListener('hashchange', () => {
    // Back from the explainer: close it and stay on the question.
    if (_aiPanelBackSkip) { _aiPanelBackSkip = false; return; }
    const aiPanel = document.getElementById('aiPanel');
    if (aiPanel && !aiPanel.classList.contains('hidden') && window.location.hash !== '#explain') {
      aiPanel.classList.add('hidden');
      return;
    }
    // Challenge modal open — back button navigates its panels instead of
    // whatever the quiz-exit logic below would otherwise do.
    const modalEl = document.getElementById('jambQuizModal');
    if (modalEl && !modalEl.classList.contains('hidden')) {
      if (_jambModalPanelHistory.length > 0) {
        window.location.hash = 'jamb-challenge'; // stay armed for another back press
        const prev = _jambModalPanelHistory.pop();
        showJQCPanel(prev, true);
      } else {
        clearInterval(_waitingRoomTimer);
        clearInterval(_waitingRoomCountdownTicker);
        modalEl.classList.add('hidden');
        history.replaceState(null, '', window.location.pathname);
      }
      return;
    }

    const quizActive   = el.quizScreen?.classList.contains('active');
    const resultActive = el.resultScreen?.classList.contains('active');
    if (!quizActive && !resultActive) return;

    // Immediately restore the hash so the back button stays "armed"
    if (quizActive)   window.location.hash = 'quiz';
    if (resultActive) window.location.hash = 'result';

    if (resultActive) {
      showScreen('home');
      return;
    }

    const now = Date.now();
    if (now - _backLastPress < 3000) {
      _backLastPress = 0;
      const toast = document.getElementById('jambBackWarningToast');
      if (toast) toast.style.display = 'none';
      confirmExit();
    } else {
      _backLastPress = now;
      showBackWarningToast();
    }
  });

  function syncDurationUi() {
    const mode = el.modeSelect.value;
    el.durationSelect.disabled = mode !== 'exam';
    // Show working mode — show subject restriction note
    const swNote = document.getElementById('swSubjectsNote');
    if (swNote) {
      if (mode === 'showworking') {
        swNote.textContent = '⚠️ Show Working is available for: Mathematics, Physics, Chemistry, Economics only.';
        swNote.style.display = 'block';
      } else {
        swNote.style.display = 'none';
      }
    }
  }

  function syncStartButton() {
    const mode    = document.getElementById('modeSelect')?.value || '';
    const session = document.getElementById('sessionTypeSelect')?.value || '';
    const subject = el.subjectSelect?.value || '';
    const needsSubject = session === 'single' && !subject;

    // Never disable — always clickable so popup can guide the user
    el.startBtn.disabled = false;

    if (!session && !mode) {
      el.startBtn.textContent = 'Choose Session Type & Mode →';
    } else if (!session) {
      el.startBtn.textContent = 'Choose Session Type →';
    } else if (!mode) {
      el.startBtn.textContent = 'Choose a Mode →';
    } else if (needsSubject) {
      el.startBtn.textContent = 'Choose a Subject →';
    } else {
      el.startBtn.textContent = mode === 'exam' ? 'Start Exam' : mode === 'showworking' ? 'Start Show Working ✍️' : 'Start Practice';
    }
  }

  function syncSessionTypeUi() {
    const isCombo = el.sessionTypeSelect.value === 'combo';
    el.singleSubjectWrap.classList.toggle('hidden', isCombo);
    el.comboConfig.classList.toggle('hidden', !isCombo);
    syncDurationUi();
  }

  // ─── RENDER UI ────────────────────────────────────
  function renderCurrentUser() {
    if (state.currentUser) {
      el.currentStudentBox.textContent = `✓ Logged in as: ${state.currentUser}`;
      el.currentStudentBox.className = 'student-pill logged-in';
      el.studentName.value = state.currentUser;
      el.historyTitle.textContent = state.currentUser;
    } else {
      el.currentStudentBox.textContent = 'No student logged in';
      el.currentStudentBox.className = 'student-pill';
      el.historyTitle.textContent = 'No student selected';
    }
    syncDurationUi();
    refreshUpgradeBar();
    refreshChallengeBtn();
  }

  function renderStats() {
    const history = getCurrentHistory();
    const sessions = history.length;
    const avg = sessions ? Math.round(history.reduce((s, h) => s + h.percent, 0) / sessions) : null;
    const best = sessions ? Math.max(...history.map(h => h.percent)) : null;
    el.statSessions.textContent = String(sessions);
    el.statAverage.textContent = avg !== null ? `${avg}%` : '—';
    el.statBest.textContent = best !== null ? `${best}%` : '—';
  }

  function renderHistory() {
    const history = getCurrentHistory();
    if (!state.currentUser) {
      el.historyList.className = 'history-list empty-state';
      el.historyList.textContent = 'Login with a student name to view history.';
      return;
    }
    if (!history.length) {
      el.historyList.className = 'history-list empty-state';
      el.historyList.textContent = 'No practice history yet. Start your first session!';
      return;
    }
    el.historyList.className = 'history-list';
    el.historyList.innerHTML = history.map(item => `
      <div class="history-item">
        <div>
          <strong>${escHtml(item.subject)}</strong><br>
          <span class="muted">${escHtml(item.date)}</span>
        </div>
        <div><strong>${item.percent}%</strong><br><span class="muted">Score</span></div>
        <div><strong>${item.correct}/${item.total}</strong><br><span class="muted">Correct</span></div>
        <div><strong>${item.mode === 'exam' ? 'Exam' : 'Practice'}</strong><br><span class="muted">Mode</span></div>
        <div><strong>${item.mode === 'exam' ? (item.durationMinutes || '—') + ' min' : '—'}</strong><br><span class="muted">Time</span></div>
      </div>
    `).join('');
  }

  function getCurrentHistory() {
    if (!state.currentUser || !state.users[state.currentUser]) return [];
    return state.users[state.currentUser].history || [];
  }

  async function resetProgress() {
    if (!state.currentUser) { alert('Login with a student name first.'); return; }
    const ok = await showConfirmModal(`Erase all saved results for "${state.currentUser}" on this device?`, 'Erase', 'Cancel');
    if (!ok) return;
    if (!state.users[state.currentUser]) state.users[state.currentUser] = { history: [] };
    state.users[state.currentUser].history = [];
    saveUsers(state.users);
    renderStats();
    renderHistory();
  }

  // ─── STORAGE ─────────────────────────────────────
  function loadUsers() {
    try { return JSON.parse(localStorage.getItem(storageKeys.users) || '{}'); }
    catch { return {}; }
  }

  function saveUsers(v) { localStorage.setItem(storageKeys.users, JSON.stringify(v)); }
  function loadCurrentUser() { return localStorage.getItem(storageKeys.currentUser) || ''; }
  function saveCurrentUser(v) { localStorage.setItem(storageKeys.currentUser, v); }

  // ─── UTILS ───────────────────────────────────────
  function statCard(label, value) {
    return `<div class="stat-box"><span>${escHtml(label)}</span><strong>${escHtml(String(value))}</strong></div>`;
  }

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function fmt(val) {
    return String(val).split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  }

  function normalizeName(val) { return String(val).replace(/\s+/g, ' ').trim(); }

  // Maths notation in question text: x^{2} → superscript, a_{n} → subscript.
  // Escapes first, so it is safe for any text.
  function mathHtml(s) {
    // The preview renders [[frac:numerator|denominator]] as a stacked fraction.
    // Match that exact notation in the live app rather than showing raw tokens.
    return escHtml(s)
      .replace(/\[\[frac:([^|\]]+)\|([^\]]+)\]\]/g, (_, top, bottom) =>
        '<span class="math-stacked-fraction" aria-label="' + top + ' divided by ' + bottom + '"><span>' + top + '</span><span>' + bottom + '</span></span>')
      .replace(/\^\{([^{}]*)\}/g, '<sup>$1</sup>')
      .replace(/_\{([^{}]*)\}/g, '<sub>$1</sub>');
  }
  function escHtml(text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  /* ════════════════════════════════════════════════════
     PAYWALL + ACCESS CONTROL
  ════════════════════════════════════════════════════ */

  // snap: { snapToken, snapsLeft } from the server, when the pass has one.
  function grantAccess(days, tier, reference, snap) {
    const exp = new Date();
    exp.setDate(exp.getDate() + days);
    if (reference && tier === 'jamb' && Number.isFinite(Date.parse(snap?.expires)) && Date.parse(snap.expires) > Date.now()) exp.setTime(Date.parse(snap.expires));
    savePref(SK_ACCESS, { expires: exp.toISOString(), start: reference && Number.isFinite(Date.parse(snap?.paidAt)) ? Date.parse(snap.paidAt) : Date.now() });
    if (snap?.snapToken) setSnapPass(snap.snapToken, snap.snapsLeft);
    savePref(SK_TIER, tier || 'jamb');
    document.getElementById('jambPaywall')?.classList.add('hidden');
    refreshChallengeBtn();
    const until = exp.toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
    alert(`✅ Access granted until ${until}! Welcome to My JAMB App.` + (reference
      ? `\n\nYour payment reference: ${reference}\nKeep it (it's also in your Paystack receipt email). With it you can restore your pass on another phone.`
      : ''));
  }


  function showPaywall(reason) {
    const badge = document.getElementById('jambPaywallBadge');
    if (badge) badge.textContent = reason === 'trial' ? 'FREE TRIAL COMPLETE' : 'PREMIUM FEATURE';
    document.getElementById('jambPaywall')?.classList.remove('hidden');
    updateJambPriceUi();
  }

  // Asks the server how many of the first-100 ₦2,000 spots are taken (and
  // whether this email holds one). null if the server can't be reached.
  async function fetchJambEarlyStatus(email) {
    try {
      const res = await fetch(API_BASE + '/api/verify-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ earlyAdopterStatus: true, app: 'jamb', email: email || '' })
      });
      const d = await res.json();
      return res.ok && typeof d.sold === 'number' ? d : null;
    } catch { return null; }
  }

  // Paywall price: ₦2,000 while early spots remain, else ₦2,499. If the
  // server can't be reached the offer is hidden rather than guessed.
  async function updateJambPriceUi() {
    const ea = await fetchJambEarlyStatus();
    const left = ea ? Math.max(0, ea.cap - ea.sold) : 0;
    const amountEl = document.querySelector('#jambPaywall .jpw-amount');
    const eaEl = document.getElementById('jambEaLine');
    const btn = document.getElementById('jambPayBtn');
    const periodEl = document.getElementById('jambPassPeriod');
    if (periodEl) periodEl.textContent = `Full access till the exams (ends ${passUntilLabel()})`;
    if (left > 0) {
      if (amountEl) amountEl.innerHTML = '₦2,000 <s class="jpw-was">₦2,499</s>';
      if (eaEl) { eaEl.textContent = `🔥 Early access: first 100 students pay ₦2,000 — ${left} spot${left === 1 ? '' : 's'} left`; eaEl.classList.remove('hidden'); }
      if (btn) btn.textContent = 'Get Early Access — ₦2,000 →';
    } else {
      if (amountEl) amountEl.textContent = '₦2,499';
      if (eaEl) eaEl.classList.add('hidden');
      if (btn) btn.textContent = 'Get Access — ₦2,499 →';
    }
    if (btn && loadPref(JAMB_PENDING_CHECKOUT)) btn.textContent = 'Check previous payment →';
  }

  // Staged server validation: advisory only until legacy and offline migration
  // is complete. Never revoke access on a network or deployment failure.
  // The verification key must be pinned in the shipped application, never
  // accepted from the credential response. Empty until deployment provisioning.
  const PASS_PUBLIC_KEY_JWK = null;
  const SIGNED_JAMB_ACCESS_REQUIRED = false;
  let verifiedOfflinePass = null;
  let passStatusGeneration = 0;

  function samePaidPass(a,b) {
    if (!a || !b || a.app !== b.app || typeof a.snapToken !== 'string' || a.snapToken !== b.snapToken) return false;
    if (a.app === 'school') return typeof a.classCode === 'string' && typeof a.name === 'string' && a.classCode === b.classCode && a.name === b.name;
    if (a.app === 'demo') return typeof a.demoCredential === 'string' && a.demoCredential === b.demoCredential;
    return ['jamb','mea'].includes(a.app) && typeof a.email === 'string' && a.email === b.email;
  }

  function hasVerifiedJambAccess() {
    const cached = verifiedOfflinePass;
    const current = teachPassForApi();
    const now = Math.floor(Date.now()/1000);
    return !!(PASS_PUBLIC_KEY_JWK && cached && samePaidPass(cached.credentials,current) &&
      cached.token === loadPref('jamb-offline-pass-v1') && cached.claims.iat <= now+60 &&
      cached.claims.exp > now && cached.claims.offlineUntil > now);
  }

  async function verifyOfflinePass(token, publicKey = PASS_PUBLIC_KEY_JWK, credentials = teachPassForApi()) {
    if (!publicKey || typeof token !== 'string' || token.length > 4096) return null;
    try {
      const parts = token.split('.');
      if (parts.length !== 3 || parts.some(p => !/^[A-Za-z0-9_-]+$/.test(p))) return null;
      const decode = p => Uint8Array.from(atob(p.replace(/-/g,'+').replace(/_/g,'/')), c => c.charCodeAt(0));
      const header = JSON.parse(new TextDecoder().decode(decode(parts[0])));
      if (header.alg !== 'ES256' || header.kid !== 'pass-v1' || header.typ !== 'JWT') return null;
      const key = await crypto.subtle.importKey('jwk', publicKey, {name:'ECDSA',namedCurve:'P-256'}, false, ['verify']);
      const signature = decode(parts[2]);
      if (signature.length !== 64 || !await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'}, key, signature, new TextEncoder().encode(parts[0]+'.'+parts[1]))) return null;
      const claims = JSON.parse(new TextDecoder().decode(decode(parts[1])));
      const now = Math.floor(Date.now()/1000);
      const tierAllowed = claims.aud==='jamb' ? claims.tier==='jamb' : ['mea','school'].includes(claims.aud) ? ['plus','student'].includes(claims.tier) : claims.aud==='demo' && claims.scope==='jamb' && ['jamb','plus'].includes(claims.tier);
      if (claims.iss !== 'editoby-api' || claims.aud !== credentials?.app || !tierAllowed || !Number.isSafeInteger(claims.exp) || !Number.isSafeInteger(claims.iat) || claims.iat > now + 60 || claims.exp <= now || claims.exp <= claims.iat) return null;
      if (!credentials || typeof credentials.snapToken !== 'string' ||
          !/^[A-Za-z0-9_-]{20,64}$/.test(credentials.snapToken) || !/^[a-f0-9]{64}$/.test(claims.sub || '') ||
          !Number.isSafeInteger(claims.offlineUntil) || claims.offlineUntil <= now ||
          claims.offlineUntil > claims.exp || claims.offlineUntil <= claims.iat || claims.offlineUntil-claims.iat > 7*86400) return null;
      let identity;
      if (credentials.app==='school') {
        if (typeof credentials.classCode!=='string'||!/^[A-Z0-9-]{4,20}$/.test(credentials.classCode)||typeof credentials.name!=='string'||!credentials.name||credentials.name.length>40||credentials.name.trim()!==credentials.name) return null;
        identity=['school',credentials.classCode,credentials.name,credentials.snapToken];
      } else if (credentials.app==='demo') {
        if (typeof credentials.demoCredential!=='string'||!/^[a-f0-9]{64}$/.test(credentials.demoCredential)) return null;
        identity=['demo','jamb',credentials.demoCredential,credentials.snapToken];
      } else {
        if (typeof credentials.email!=='string'||!credentials.email.trim()||credentials.email.length>254) return null;
        identity=[credentials.app,credentials.email.trim().toLowerCase(),credentials.snapToken];
      }
      const binding = new TextEncoder().encode(JSON.stringify(identity));
      const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',binding)), b=>b.toString(16).padStart(2,'0')).join('');
      if (digest !== claims.sub) return null;
      return claims;
    } catch { return null; }
  }

  function existingPaidPassCandidate() {
    const access = loadPref(SK_ACCESS);
    if (['school','demo'].includes(access?.source) || (access?.fromExamsApp && ['school','demo'].includes(loadPref('mea-access-v1')?.source))) return null;
    const app = access?.fromExamsApp || access?.source==='mea-restored' ? 'mea' : 'jamb';
    const token = snapToken();
    return typeof token === 'string' && /^[A-Za-z0-9_-]{20,64}$/.test(token) ? {app,snapToken:token} : null;
  }

  function paidPassForApi() {
    const candidate = existingPaidPassCandidate();
    const shared=candidate?.app==='mea' && loadPref(SK_ACCESS)?.fromExamsApp ? loadPref('mea-paid-pass-credentials-v1') : null;
    const credentials = shared?.app==='mea' && shared.snapToken===candidate?.snapToken ? shared : loadPref('jamb-paid-pass-credentials-v1');
    const app = credentials?.app ?? 'jamb'; // existing JAMB records have no app field
    if (!candidate || candidate.app !== app || candidate.snapToken !== credentials?.snapToken ||
        typeof credentials?.email !== 'string' || !credentials.email.trim()) return undefined;
    return { app, email: credentials.email, snapToken: credentials.snapToken };
  }

  function teachPassForApi() {
    const paid = paidPassForApi();
    if (paid) return paid;
    const access = loadPref(SK_ACCESS);
    const token = snapToken();
    if (access?.fromExamsApp) {
      const shared=loadPref('mea-access-v1'), seat=shared?.schoolSeat, member=loadPref('mea-class-v1');
      if (shared?.source==='school' && seat?.classCode && seat?.name && seat.classCode===member?.classCode && seat.name===member?.name && token)
        return {app:'school',classCode:seat.classCode,name:seat.name,snapToken:token};
      return undefined;
    }
    if (access?.source === 'demo') {
      const demo = loadPref('jamb-demo-entitlement-v1');
      if (demo?.snapToken === token && /^[a-f0-9]{64}$/.test(demo.credential || '') && Date.parse(demo.expires) > Date.now()) {
        return {app:'demo',demoCredential:demo.credential,snapToken:token};
      }
      return undefined;
    }
    if (access?.source==='mea-restored') return undefined;
    const membership = access?.schoolSeat || loadPref(SK_CLASS);
    if (membership?.classCode && membership?.name && token && !access?.fromExamsApp) {
      return {app:'school',classCode:membership.classCode,name:membership.name,snapToken:token};
    }
    return undefined;
  }

  let existingPassLinkBusy = false;
  function refreshExistingPassLink() {
    const btn = document.getElementById('jambLinkExistingPassBtn');
    if (!btn) return;
    const candidate = existingPaidPassCandidate();
    const credentials = paidPassForApi();
    const status = loadPref('jamb-paid-pass-status-v1');
    btn.classList.toggle('hidden',!candidate || (!!credentials && status?.active !== false));
  }

  // Re-use the device's existing opaque SNAP credential with the payment
  // email. This calls pass-status only: no new grant, charge or restore slot.
  async function linkExistingPaidPass(email, candidate, profile) {
    const stillCurrent = () => {
      const current = existingPaidPassCandidate();
      return state.currentUser === profile && current?.app === candidate?.app && current?.snapToken === candidate?.snapToken &&
        !loadPref(JAMB_PENDING_CHECKOUT);
    };
    if (!candidate || typeof email !== 'string' || !email.trim() || email.length > 254 || !stillCurrent()) return false;
    const normalizedEmail = email.trim().toLowerCase();
    const response = await fetch(API_BASE+'/api/pass-status',{
      method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',signal:AbortSignal.timeout(8000),
      body:JSON.stringify({app:candidate.app,email:normalizedEmail,snapToken:candidate.snapToken})
    });
    const status = await response.json();
    if (!response.ok || status.active !== true || !stillCurrent() ||
        !(candidate.app === 'jamb' ? status.tier === 'jamb' : ['plus','student'].includes(status.tier)) ||
        !Number.isFinite(Date.parse(status.expires)) || Date.parse(status.expires) <= Date.now()) return false;
    const prior = loadPref(SK_ACCESS);
    const start = Number.isFinite(Date.parse(status.paidAt)) ? Date.parse(status.paidAt) : prior?.start || Date.now();
    rememberPaidPass(normalizedEmail,candidate.snapToken,candidate.app);
    const credentials = paidPassForApi();
    if (!samePaidPass(credentials,{app:candidate.app,email:normalizedEmail,snapToken:candidate.snapToken})) return false;
    savePref(SK_TIER,candidate.app === 'mea' ? status.tier : 'jamb');
    savePref(SK_ACCESS,{expires:status.expires,start,...(candidate.app === 'mea' ? (prior?.fromExamsApp ? {fromExamsApp:true} : {source:'mea-restored'}) : {})});
    if (loadPref(SK_ACCESS)?.expires !== status.expires) return false;
    refreshUpgradeBar();
    return true;
  }

  async function handleExistingPassLink() {
    if (existingPassLinkBusy || manualRestoreBusy || checkoutBusy || loadPref(JAMB_PENDING_CHECKOUT)) return;
    const candidate = existingPaidPassCandidate();
    if (!candidate) return;
    existingPassLinkBusy = true;
    const profile = state.currentUser;
    try {
      const email = await getEmailViaModal(true);
      if (!email) return;
      if (await linkExistingPaidPass(email,candidate,profile)) showInfoToast('Existing purchase verified. No payment or restoration used.');
      else alert('Could not verify this purchase. Your current access has not been cancelled. Check the payment email, use Restore with your receipt, or contact support.');
    } catch { alert('Could not verify right now. Your current access has not been cancelled. Try again when online.'); }
    finally { existingPassLinkBusy = false; refreshExistingPassLink(); }
  }

  async function restoreCachedPaidPass() {
    const credentials = teachPassForApi(), token = loadPref('jamb-offline-pass-v1'), generation = passStatusGeneration;
    const claims = await verifyOfflinePass(token,PASS_PUBLIC_KEY_JWK,credentials);
    if (generation !== passStatusGeneration || !samePaidPass(credentials,teachPassForApi()) || token !== loadPref('jamb-offline-pass-v1')) return;
    verifiedOfflinePass = claims ? {credentials,token,claims} : null;
    if (SIGNED_JAMB_ACCESS_REQUIRED) refreshUpgradeBar();
  }

  async function refreshPaidPassStatus() {
    const credentials = teachPassForApi();
    if (!credentials) return;
    const generation = ++passStatusGeneration;
    const stillCurrent = () => generation === passStatusGeneration && samePaidPass(credentials,teachPassForApi());
    try {
      const response = await fetch(API_BASE + '/api/pass-status', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        cache: 'no-store', signal: AbortSignal.timeout(8000),
        body: JSON.stringify(credentials)
      });
      if (!response.ok && response.status !== 401) return;
      const status = await response.json();
      if (!stillCurrent() || typeof status.active !== 'boolean' || (!response.ok && status.active)) return;
      const claims = status.active ? await verifyOfflinePass(status.credential,PASS_PUBLIC_KEY_JWK,credentials) : null;
      if (!stillCurrent()) return;
      if (['jamb','mea'].includes(credentials.app)) savePref('jamb-paid-pass-status-v1', {active:status.active,expires:status.active?status.expires:null,checkedAt:Date.now()});
      if (claims && Number.isFinite(Date.parse(status.expires)) && claims.exp === Math.floor(Date.parse(status.expires)/1000)) {
        savePref('jamb-offline-pass-v1', status.credential);
        if (loadPref('jamb-offline-pass-v1') === status.credential) verifiedOfflinePass = {credentials,token:status.credential,claims};
      } else if (!status.active || PASS_PUBLIC_KEY_JWK) {
        verifiedOfflinePass = null;
        savePref('jamb-offline-pass-v1', null);
      }
      refreshExistingPassLink();
      if (SIGNED_JAMB_ACCESS_REQUIRED) refreshUpgradeBar();
    } catch { /* Keep already validated, unexpired offline credentials on network failure. */ }
  }

  function rememberPaidPass(email, snapToken, app = 'jamb') {
    if (typeof email !== 'string' || !email.trim() || typeof snapToken !== 'string' || !snapToken) return;
    const normalizedEmail = email.trim().toLowerCase();
    const previous = loadPref('jamb-paid-pass-credentials-v1');
    if (previous?.email !== normalizedEmail || previous?.snapToken !== snapToken || (previous?.app ?? 'jamb') !== app) {
      verifiedOfflinePass = null;
      passStatusGeneration++;
      savePref('jamb-offline-pass-v1', null);
      savePref('jamb-paid-pass-status-v1', null);
    }
    savePref('jamb-paid-pass-credentials-v1', { email: normalizedEmail, snapToken, app });
    void refreshPaidPassStatus();
  }

  function initPaywall() {
    window.addEventListener('online', () => { grantJambFromExamsApp(); void refreshPaidPassStatus(); });
    window.addEventListener('storage', event => {
      if (['mea-access-v1','mea-snap-token-v1','mea-paid-pass-credentials-v1','mea-class-v1'].includes(event.key)) {
        grantJambFromExamsApp(); refreshExistingPassLink(); void refreshPaidPassStatus();
      }
    });
    document.getElementById('jambLinkExistingPassBtn')?.addEventListener('click', handleExistingPassLink);
    document.getElementById('jambPaywallClose')?.addEventListener('click', () => {
      document.getElementById('jambPaywall')?.classList.add('hidden');
    });
    document.getElementById('jambPayBtn')?.addEventListener('click', handleJambPayment);
    document.getElementById('jambRedeemBtn')?.addEventListener('click', redeemJambCode);
    document.getElementById('jambRestoreBtn')?.addEventListener('click', openRestoreModal);
    // Check for shared access from My Exams App
    const examsAccess = loadPref('mea-access-v1');
    if (examsAccess?.expires && new Date(examsAccess.expires) > new Date()) {
      // Student Pass on Exams App grants JAMB access
      grantJambFromExamsApp();
    }
    refreshExistingPassLink();
    void restoreCachedPaidPass().then(refreshPaidPassStatus);
    // Recovery remains available even if preview checkout is switched off.
    void recoverServerJambCheckout();
    window.addEventListener('online', () => { void recoverServerJambCheckout(); });
    // Check URL for shared session
    const params = new URLSearchParams(window.location.search);
    if (params.get('session')) checkForSharedSession();
  }

  function grantJambFromExamsApp() {
    const examsAccess = loadPref('mea-access-v1');
    if (examsAccess?.source==='demo' || !Number.isFinite(Date.parse(examsAccess?.expires)) || Date.parse(examsAccess.expires) <= Date.now()) return;
    const mine = loadPref(SK_ACCESS);
    // Do not overwrite a still-active locally held pass with a different token.
    if (!mine?.fromExamsApp && Date.parse(mine?.expires)>Date.now() && (loadPref(SK_SNAP_TOKEN) || Date.parse(mine.expires)>=Date.parse(examsAccess.expires))) return;
    savePref(SK_ACCESS, { expires: examsAccess.expires, fromExamsApp: true,
      start: examsAccess.start || (mine?.fromExamsApp ? mine.start : undefined) || Date.now() });
    refreshChallengeBtn();
  }

  /* ════════ EMAIL MODAL (replaces native prompt() for payment email) ════════ */
  function getEmailViaModal(existingPurchase = false) {
    return new Promise((resolve) => {
      let overlay = document.getElementById('emailModalOverlay');
      if (overlay) overlay.remove();

      overlay = document.createElement('div');
      overlay.id = 'emailModalOverlay';
      overlay.style.cssText = `
        position:fixed; inset:0; background:rgba(5,10,20,.72);
        display:flex; align-items:center; justify-content:center;
        z-index:10000; padding:1rem; font-family:var(--sans,sans-serif);
      `;
      overlay.innerHTML = `
        <div style="background:#0a1628; border:1.5px solid var(--gold,#d4af37); border-radius:14px;
                    padding:1.75rem 1.5rem; max-width:340px; width:100%; box-shadow:0 10px 40px rgba(0,0,0,.5);">
          <h3 style="margin:0 0 .5rem; color:#fff; font-size:1.05rem; font-weight:700;">Enter your email</h3>
          <p style="margin:0 0 1rem; color:var(--text-dim,#9aa5b1); font-size:.85rem; line-height:1.4;">
            ${existingPurchase ? 'Enter the email used to pay. This checks your existing purchase without charging you.' : "We'll send your payment receipt here."}
          </p>
          <input id="emailModalInput" type="email" inputmode="email" autocomplete="email" placeholder="you@example.com"
                 style="width:100%; box-sizing:border-box; padding:.7rem .85rem; border-radius:9px;
                        border:1.5px solid #26344a; background:#0d1b2a; color:#fff; font-size:.95rem; outline:none;" />
          <p id="emailModalError" style="display:none; color:var(--red,#e55); font-size:.78rem; margin:.4rem 0 0;">
            Please enter a valid email address.
          </p>
          <div style="display:flex; gap:.6rem; margin-top:1.1rem;">
            <button id="emailModalCancel" style="flex:1; padding:.65rem; border-radius:9px; border:1.5px solid #26344a;
                    background:transparent; color:#fff; font-weight:600; font-size:.85rem;">Cancel</button>
            <button id="emailModalContinue" style="flex:1; padding:.65rem; border-radius:9px; border:none;
                    background:var(--gold,#d4af37); color:#0a1628; font-weight:700; font-size:.85rem;">Continue</button>
          </div>
        </div>
      `;
      document.body.appendChild(overlay);

      const input = document.getElementById('emailModalInput');
      const errEl = document.getElementById('emailModalError');
      const cleanup = (val) => { overlay.remove(); resolve(val); };

      input.focus();
      document.getElementById('emailModalCancel').addEventListener('click', () => cleanup(null));
      overlay.addEventListener('click', (e) => { if (e.target === overlay) cleanup(null); });
      const submit = () => {
        const val = (input.value || '').trim();
        if (!val.includes('@') || !val.includes('.')) { errEl.style.display = 'block'; return; }
        cleanup(val);
      };
      document.getElementById('emailModalContinue').addEventListener('click', submit);
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    });
  }

  let manualRestoreBusy=false;

  async function restoreReceiptPass(app,email,reference,profile,stillOpen) {
    if (!['jamb','mea'].includes(app) || typeof email!=='string' || email.length>254 ||
        !email.includes('@') || !/^[A-Za-z0-9.=-]{1,128}$/.test(reference)) throw Error('Enter the payment email and valid receipt reference.');
    if (manualRestoreBusy || checkoutBusy || existingPassLinkBusy || loadPref(JAMB_PENDING_CHECKOUT)) throw Error('Resolve the pending payment before restoring.');
    const current=()=>stillOpen() && state.currentUser===profile && !loadPref(JAMB_PENDING_CHECKOUT);
    const prior=loadPref(SK_ACCESS), existing=existingPaidPassCandidate();
    if (!current()) throw Error('Restore was cancelled or the profile changed.');
    if (Date.parse(prior?.expires)>Date.now() && existing && existing.app!==app) throw Error('A different paid pass is already active. Keep it, or ask support to switch passes safely.');
    manualRestoreBusy=true;
    try {
      email=email.trim().toLowerCase();
      const restoreKey='jamb-restore-retry-v1', prev=loadPref(restoreKey);
      const identity=JSON.stringify([app,email,reference]);
      let retry=prev;
      if (prev?.identity!==identity || !/^[a-f0-9]{64}$/.test(prev?.id||'') ||
          !Number.isFinite(prev.createdAt) || Date.now()<prev.createdAt || Date.now()-prev.createdAt>=540000) {
        retry={identity,id:Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join(''),createdAt:Date.now()};
        savePref(restoreKey,retry);
      }
      if (loadPref(restoreKey)?.id!==retry.id || !current()) throw Error('Unable to save the restoration request. No request was sent.');
      const r=await fetch(API_BASE+'/api/verify-payment',{signal:AbortSignal.timeout(20000),method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({restore:true,app,email,reference,restoreId:retry.id})});
      const d=await r.json();
      if(!r.ok || d.restored!==true) throw Error(typeof d.error==='string'?d.error:'Could not restore the pass.');
      if(d.app!==app || !(app==='jamb'?d.tier==='jamb':['student','plus'].includes(d.tier)) ||
        !Number.isFinite(Date.parse(d.paidAt)) || Date.parse(d.paidAt)>=Date.parse(d.expires) || !(Date.parse(d.expires)>Date.now()) ||
        !/^[A-Za-z0-9_-]{20,64}$/.test(d.snapToken||'') || !Number.isSafeInteger(d.snapsLeft) || d.snapsLeft<0 || !current()) throw Error('Incomplete or mismatched restoration. Keep the receipt and retry.');
      const statusResponse=await fetch(API_BASE+'/api/pass-status',{signal:AbortSignal.timeout(8000),method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({app,email,snapToken:d.snapToken})});
      const status=await statusResponse.json();
      if(!statusResponse.ok || status.active!==true || status.tier!==d.tier || status.expires!==d.expires || !current()) throw Error('The pass could not be authenticated. Keep the receipt and retry.');
      // Do not mutate stale storage if another tab has changed the active pass.
      if(JSON.stringify(loadPref(SK_ACCESS))!==JSON.stringify(prior)) throw Error('The active pass changed; check it before retrying.');
      const keys=[SK_ACCESS,SK_TIER,SK_SNAP_TOKEN,SK_SW_CREDITS,'jamb-paid-pass-credentials-v1'];
      const before=keys.map(k=>loadPref(k));
      const access={expires:d.expires,start:Date.parse(d.paidAt),...(app==='mea'?{source:'mea-restored'}:{})};
      const creds={app,email,snapToken:d.snapToken};
      const after=[access,d.tier,d.snapToken,{n:d.snapsLeft},creds];
      keys.forEach((k,i)=>savePref(k,after[i]));
      if(keys.some((k,i)=>JSON.stringify(loadPref(k))!==JSON.stringify(after[i]))) {
        keys.forEach((k,i)=>savePref(k,before[i]));
        throw Error('Unable to save access on this device. Retry with the same receipt.');
      }
      verifiedOfflinePass=null;passStatusGeneration++;
      savePref('jamb-offline-pass-v1',null);savePref('jamb-paid-pass-status-v1',null);
      savePref(restoreKey,null);
      void refreshPaidPassStatus();
      return d;
    } finally { manualRestoreBusy=false; }
  }

  // Restore a pass on another phone: the email it was paid with plus the
  // reference from the Paystack receipt email (see verify-payment.js).
  function openRestoreModal() {
    if (manualRestoreBusy || checkoutBusy || existingPassLinkBusy || loadPref(JAMB_PENDING_CHECKOUT)) { showInfoToast('Resolve the pending payment before restoring.'); return; }
    document.getElementById('restoreModalOverlay')?.remove();
    const overlay = document.createElement('div');
    overlay.id = 'restoreModalOverlay';
    overlay.style.cssText = `position:fixed; inset:0; background:rgba(5,10,20,.72); display:flex; align-items:center;
      justify-content:center; z-index:10000; padding:1rem; font-family:var(--sans,sans-serif);`;
    const field = 'width:100%; box-sizing:border-box; padding:.7rem .85rem; border-radius:9px; border:1.5px solid #26344a; background:#0d1b2a; color:#fff; font-size:.95rem; outline:none; margin-top:.5rem;';
    overlay.innerHTML = `
      <div style="background:#0a1628; border:1.5px solid var(--gold,#d4af37); border-radius:14px; padding:1.75rem 1.5rem;
                  max-width:360px; width:100%; box-shadow:0 10px 40px rgba(0,0,0,.5);">
        <h3 style="margin:0 0 .5rem; color:#fff; font-size:1.05rem; font-weight:700;">Restore your pass</h3>
        <p style="margin:0 0 .4rem; color:var(--text-dim,#9aa5b1); font-size:.85rem; line-height:1.45;">
          Paid on another phone, or a parent paid? Enter the email used to pay and the
          <strong>reference</strong> from the Paystack receipt email.
        </p>
        <label for="restoreApp" style="color:#fff;font-size:.85rem;">Which pass did you buy?</label>
        <select id="restoreApp" style="${field}"><option value="jamb">Better Scores / JAMB Pass</option><option value="mea">My Exams App Student Pass</option></select>
        <p style="color:var(--text-dim,#9aa5b1);font-size:.8rem;">Restoring uses an existing device restoration slot, not a new purchase.</p>
        <input id="restoreEmail" type="email" inputmode="email" autocomplete="email" placeholder="Email used to pay" style="${field}" />
        <input id="restoreRef" type="text" autocomplete="off" placeholder="Reference, e.g. JAMB-1730000000000" style="${field}" />
        <p id="restoreMsg" style="display:none; color:var(--red,#e55); font-size:.8rem; margin:.5rem 0 0; line-height:1.4;"></p>
        <div style="display:flex; gap:.6rem; margin-top:1.1rem;">
          <button id="restoreCancel" style="flex:1; padding:.65rem; border-radius:9px; border:1.5px solid #26344a; background:transparent; color:#fff; font-weight:600; font-size:.85rem;">Cancel</button>
          <button id="restoreGo" style="flex:1; padding:.65rem; border-radius:9px; border:none; background:var(--gold,#d4af37); color:#0a1628; font-weight:700; font-size:.85rem;">Restore</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    const msg = overlay.querySelector('#restoreMsg');
    const go = overlay.querySelector('#restoreGo');
    const close = () => overlay.remove();
    overlay.querySelector('#restoreCancel').addEventListener('click', close);
    overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
    go.addEventListener('click', async () => {
      const app=overlay.querySelector('#restoreApp').value;
      const email=overlay.querySelector('#restoreEmail').value.trim();
      const reference=overlay.querySelector('#restoreRef').value.trim();
      const profile=state.currentUser;
      const fail=t=>{msg.textContent=t;msg.style.display='block';go.disabled=false;go.textContent='Restore';};
      if (go.disabled) return;
      go.disabled=true;go.textContent='Checking…';
      try {
        const d=await withJambCheckoutLock(()=>restoreReceiptPass(app,email,reference,profile,()=>overlay.isConnected));
        if (!d) throw Error('Another payment or restoration is in progress. Retry shortly.');
        close();
        document.getElementById('jambPaywall')?.classList.add('hidden');
        refreshChallengeBtn();refreshUpgradeBar();
        alert('Pass restored on this phone. Access until '+new Date(d.expires).toLocaleDateString('en-NG')+'.');
      } catch (e) { fail(e.message || 'Could not restore. Keep your receipt and retry.'); }
    });
  }

  // Explicit opt-in on a test device only. The backend has a separate switch.
  function serverJambCheckoutEnabled() {
    return loadPref(JAMB_CHECKOUT_PREVIEW, false) === true;
  }

  function validCheckoutUrl(value) {
    const url = new URL(value);
    if (url.origin !== 'https://checkout.paystack.com' || url.username || url.password) throw new Error('Invalid checkout URL');
    return url;
  }

  async function startServerJambCheckout(email, plan, profile) {
    if (loadPref(JAMB_PENDING_CHECKOUT) || state.currentUser !== profile) throw new Error('Checkout already pending or profile changed');
    const response = await fetch(API_BASE + '/api/jamb-checkout', {
      method: 'POST', headers: {'Content-Type':'application/json'},
      cache: 'no-store', signal: AbortSignal.timeout(20000),
      body: JSON.stringify({email, plan})
    });
    const data = await response.json();
    if (!response.ok) throw new Error('Checkout unavailable');
    const url = validCheckoutUrl(data.authorizationUrl);
    if (!/^JAMB-S-[a-f0-9]{48}$/.test(data.reference) || typeof data.recoverySecret !== 'string' || !/^[a-f0-9]{64}$/.test(data.recoverySecret)) throw new Error('Invalid checkout response');
    if (state.currentUser !== profile || loadPref(JAMB_PENDING_CHECKOUT)) throw new Error('Checkout state changed');
    const pending = {email, profile, reference:data.reference, recoverySecret:data.recoverySecret, authorizationUrl:url.href, createdAt:Date.now()};
    savePref(JAMB_PENDING_CHECKOUT, pending);
    if (JSON.stringify(loadPref(JAMB_PENDING_CHECKOUT)) !== JSON.stringify(pending)) throw new Error('Could not save checkout');
    window.location.assign(url.href);
  }

  // Cross-tab exclusion on supported browsers. Preview purchases require this
  // lock; recovery still has a same-tab guard on older browsers.
  function withJambCheckoutLock(fn) {
    if (!navigator.locks?.request) return fn();
    return navigator.locks.request('jamb-checkout-v1', {ifAvailable:true}, lock => lock ? fn() : false);
  }

  function recoverServerJambCheckout() {
    if (recoveryInFlight) return recoveryInFlight;
    checkoutReconciliation = null;
    if (!loadPref(JAMB_PENDING_CHECKOUT)) return Promise.resolve(false);
    recoveryInFlight = Promise.resolve().then(() => withJambCheckoutLock(recoverPendingJambCheckout))
      .catch(() => false).finally(() => { recoveryInFlight = null; });
    return recoveryInFlight;
  }

  async function recoverPendingJambCheckout() {
    checkoutReconciliation = null;
    const pending = loadPref(JAMB_PENDING_CHECKOUT);
    if (!pending || !/^JAMB-S-[a-f0-9]{48}$/.test(pending.reference) ||
        typeof pending.email !== 'string' || !pending.email || typeof pending.profile !== 'string' ||
        pending.profile !== state.currentUser) return false;
    const profile = state.currentUser;
    const params = new URLSearchParams(window.location.search);
    const returned = [...bootCheckoutParams.getAll('reference'), ...bootCheckoutParams.getAll('trxref'),
      ...params.getAll('reference'), ...params.getAll('trxref')];
    if (returned.some(ref => ref !== pending.reference)) return false;
    const stillCurrent = () => {
      const latest = loadPref(JAMB_PENDING_CHECKOUT);
      return state.currentUser === profile && latest?.reference === pending.reference &&
        latest.email === pending.email && latest.profile === profile && latest.recoverySecret === pending.recoverySecret;
    };
    const request = body => fetch(API_BASE + '/api/verify-payment', {
      method:'POST', headers:{'Content-Type':'application/json'},
      cache:'no-store', signal:AbortSignal.timeout(20000), body:JSON.stringify(body)
    });
    try {
      const protectedCheckout = Object.hasOwn(pending,'recoverySecret');
      if (protectedCheckout && (typeof pending.recoverySecret !== 'string' || !/^[a-f0-9]{64}$/.test(pending.recoverySecret))) return false;
      const response = await request({reference:pending.reference, ...(protectedCheckout ? {recoverySecret:pending.recoverySecret} : {})});
      const data = await response.json();
      if (!stillCurrent()) return false;
      let pass;
      if (response.ok && data.verified === true && data.tier === 'jamb') {
        // Both first verification and idempotent recovery return the exact
        // committed server timestamps. Never recreate a pass from client time.
        pass = data;
      } else if (!protectedCheckout && response.ok && data.verified === false && typeof data.error === 'string' && data.error.startsWith('This payment reference has already been used')) {
        // Only replay acknowledgement needs restore. Unpaid or ambiguous
        // responses stay pending; never spend restore slots on unpaid attempts.
        const restoreId = /^[a-f0-9]{64}$/.test(pending.restoreId || '') ? pending.restoreId :
          Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2,'0')).join('');
        savePref(JAMB_PENDING_CHECKOUT, {...pending, restoreId});
        if (!stillCurrent() || loadPref(JAMB_PENDING_CHECKOUT)?.restoreId !== restoreId) return false;
        const restored = await request({restore:true, app:'jamb', email:pending.email, reference:pending.reference, restoreId});
        pass = await restored.json();
        if (!restored.ok || pass.restored !== true || pass.tier !== 'jamb') return false;
      } else {
        if (data.verified === false) {
          const confirmed = response.ok && protectedCheckout && data.paymentState === 'unpaid' && ['failed','abandoned'].includes(data.providerState);
          const status = confirmed ? data.providerState : data.paymentState === 'pending' && response.ok ? 'pending' : data.paymentState === 'review' ? 'review' : 'unknown';
          checkoutReconciliation = {reference:pending.reference, profile, status, checkedAt:Date.now()};
        }
        return false;
      }
      if (!stillCurrent() || !Number.isFinite(Date.parse(pass.paidAt)) || Date.parse(pass.paidAt) >= Date.parse(pass.expires) || !Number.isFinite(Date.parse(pass.expires)) || Date.parse(pass.expires) <= Date.now() ||
          typeof pass.snapToken !== 'string' || !pass.snapToken) return false;
      setSnapPass(pass.snapToken, pass.snapsLeft);
      rememberPaidPass(pending.email, pass.snapToken);
      const credentials = loadPref('jamb-paid-pass-credentials-v1');
      if (loadPref(SK_SNAP_TOKEN) !== pass.snapToken || credentials?.email !== pending.email ||
          credentials?.snapToken !== pass.snapToken || !stillCurrent()) return false;
      savePref(SK_TIER, 'jamb');
      if (loadPref(SK_TIER) !== 'jamb') return false;
      savePref(SK_ACCESS, {expires:pass.expires, start:Date.parse(pass.paidAt)});
      if (!hasLocalJambAccess() || loadPref(SK_ACCESS)?.expires !== pass.expires || !stillCurrent()) return false;
      void refreshPaidPassStatus();
      savePref(JAMB_PENDING_CHECKOUT, null);
      if (loadPref(JAMB_PENDING_CHECKOUT)) return false;
      clearJambCheckoutReturn();
      document.getElementById('jambPaywall')?.classList.add('hidden');
      refreshChallengeBtn();
      refreshUpgradeBar();
      showInfoToast('Payment confirmed. Your JAMB pass is active.');
      return true;
    } catch { return false; }
  }

  function clearJambCheckoutReturn() {
    const clean = new URL(window.location.href);
    for (const key of ['jambCheckoutReturn','reference','trxref']) {
      clean.searchParams.delete(key);
      bootCheckoutParams.delete(key);
    }
    window.history.replaceState(null, '', clean.href);
  }

  // Explicitly close a verified failed checkout only after the student
  // confirms no debit. Keep its reference and date for receipt/support.
  // Never automatically discard pending, reversed or ambiguous payments.
  async function closeFailedJambCheckout(pending, result) {
    if (!navigator.locks?.request || result?.status !== 'failed') return false;
    return withJambCheckoutLock(async () => {
      const latest = loadPref(JAMB_PENDING_CHECKOUT);
      if (checkoutReconciliation !== result || Date.now()-result.checkedAt > 30000 ||
          latest?.reference !== pending.reference || latest?.recoverySecret !== pending.recoverySecret ||
          latest.profile !== state.currentUser || result.profile !== state.currentUser) return false;
      const history = loadPref(JAMB_CHECKOUT_HISTORY, []);
      if (!Array.isArray(history) || history.length >= 50) return false;
      // No recovery secret, hosted authorization URL or pass token in history.
      const entry = {reference:latest.reference, createdAt:latest.createdAt, closedAt:Date.now(), status:'failed'};
      const next = history.some(item => item?.reference === entry.reference) ? history : [...history,entry];
      savePref(JAMB_CHECKOUT_HISTORY,next);
      if (JSON.stringify(loadPref(JAMB_CHECKOUT_HISTORY)) !== JSON.stringify(next)) return false;
      savePref(JAMB_PENDING_CHECKOUT,null);
      if (loadPref(JAMB_PENDING_CHECKOUT)) return false;
      checkoutReconciliation = null;
      clearJambCheckoutReturn();
      alert('Failed checkout closed. Keep this reference in case a debit appears: '+entry.reference+'\nContact support before paying again if you see a debit.');
      void updateJambPriceUi();
      return true;
    });
  }

  async function handleJambPayment() {
    if (checkoutBusy || existingPassLinkBusy || manualRestoreBusy) return;
    checkoutBusy = true;
    try {
      if (loadPref(JAMB_PENDING_CHECKOUT)) {
        if (!await recoverServerJambCheckout()) {
          const pending = loadPref(JAMB_PENDING_CHECKOUT);
          const result = checkoutReconciliation;
          const owns = pending?.profile === state.currentUser && result?.profile === state.currentUser && result?.reference === pending?.reference;
          const ref = pending?.profile === state.currentUser && /^JAMB-S-[a-f0-9]{48}$/.test(pending?.reference) ? '\nReference: '+pending.reference : '';
          if (owns && ['failed','abandoned'].includes(result.status)) {
            if (serverJambCheckoutEnabled() && navigator.locks?.request && pending.authorizationUrl &&
                confirm('Paystack has not confirmed this payment. If you were debited, choose Cancel. Otherwise resume the same checkout?')) {
              const resumed = await withJambCheckoutLock(async () => {
                const latest = loadPref(JAMB_PENDING_CHECKOUT);
                if (checkoutReconciliation !== result || Date.now()-result.checkedAt > 30000 ||
                    latest?.reference !== pending.reference || latest.recoverySecret !== pending.recoverySecret || latest.profile !== state.currentUser) return false;
                window.location.assign(validCheckoutUrl(latest.authorizationUrl).href);
                return true;
              });
              if (resumed) return;
            } else if (result.status === 'failed' && confirm('Only if you were NOT debited: close this failed attempt and retain its reference? You can start a new checkout on your next tap. If unsure, choose Cancel.')) {
              if (await closeFailedJambCheckout(pending,result)) return;
            }
          }
          if (owns && result.status === 'pending') alert('Your payment is still processing. Do not pay again. Check this payment later.'+ref);
          else if (owns && result.status === 'review') alert('This payment needs review. Do not pay again. Keep your receipt and contact support.'+ref);
          else alert('A previous checkout is unresolved. If you were charged, do not pay again. Retry when online or use Restore with your receipt email and reference. Contact support if it remains unresolved.'+ref);
        }
        return;
      }
      const profile = state.currentUser;
      const email = (await getEmailViaModal())?.trim().toLowerCase();
      if (!email || state.currentUser !== profile) return;
      const ea = await fetchJambEarlyStatus(email);
      if (state.currentUser !== profile || loadPref(JAMB_PENDING_CHECKOUT)) return;
      const isEA = !!ea && (ea.member || ea.sold < ea.cap);
      if (serverJambCheckoutEnabled()) {
        if (!navigator.locks?.request) throw new Error('Preview checkout requires browser locking');
        const started = await withJambCheckoutLock(async () => {
          await startServerJambCheckout(email, isEA ? 'early' : 'standard', profile);
          return true;
        });
        if (!started) throw new Error('Checkout already in progress');
        return;
      }
      await openLegacyJambCheckout(email, isEA, profile);
    } catch {
      alert('Checkout could not be opened. If you were charged, do not pay again. Use Restore or contact support.');
    } finally {
      checkoutBusy = false;
    }
  }

  function openLegacyJambCheckout(email, isEA, profile) {
    return new Promise((resolve, reject) => {
        let callbackStarted = false;
        const amount = isEA ? JAMB_EA_PRICE : JAMB_PRICE;
    
        const handler = window.PaystackPop.setup({
          key: PAYSTACK_KEY,
          email, amount,
          currency: 'NGN',
          ref: 'JAMB-' + Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2,'0')).join(''),
          metadata: { custom_fields: [
            { display_name: 'Plan', variable_name: 'plan', value: `My JAMB App — until ${passUntilLabel()}${isEA ? ' (early access)' : ''}` },
            { display_name: 'App',  variable_name: 'app',  value: 'My JAMB App' },
          ]},
          onClose() { if (!callbackStarted) resolve(); },
          callback(response) {
            if (callbackStarted) return;
            callbackStarted = true;
            (async () => {
              const res = await fetch(API_BASE + '/api/verify-payment', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: AbortSignal.timeout(20000),
                body: JSON.stringify({ reference: response.reference })
              }).catch(() => null);
              const data = res ? await res.json().catch(() => ({})) : {};
              if (!res || !res.ok || !data.verified) {
                alert('We could not confirm this payment yet. If you were charged, do not pay again. Use Restore with your payment email and receipt reference, or contact support: ' + response.reference);
                return;
              }
              if (state.currentUser !== profile) {
                alert('Payment confirmed. Return to your original profile and use Restore with your receipt.');
                return;
              }
              grantAccess(data.days || 90, data.tier || 'jamb', response.reference, data);
              rememberPaidPass(email, data.snapToken);
            })().catch(reject).finally(resolve);
          }
        });
        handler.openIframe();
    });
  }

  // Access codes for testers are checked on the server (they used to be
  // listed here, readable by anyone who viewed the page source).
  // Apply exact server-issued non-purchase expiry without extending it on
  // repeat redemption/rejoin or overwriting a longer existing entitlement.
  function applyNonpurchaseAccess(grant, source, identity) {
    if (!['school','demo'].includes(source) || !Number.isFinite(Date.parse(grant?.expires)) ||
        Date.parse(grant.expires) <= Date.now() || !/^[A-Za-z0-9_-]{20,64}$/.test(grant.snapToken || '') ||
        !Number.isSafeInteger(grant.snapsLeft) || grant.snapsLeft < 0 ||
        !(source === 'school' ? ['student','plus'].includes(grant.tier) && identity?.classCode && identity?.name :
          ['jamb','plus'].includes(grant.tier) && /^[a-f0-9]{64}$/.test(identity || ''))) return false;
    const prev = loadPref(SK_ACCESS), previousToken=loadPref(SK_SNAP_TOKEN);
    const sameSchool = source === 'school' && prev?.source === 'school' && prev.schoolSeat?.classCode === identity.classCode &&
      prev.schoolSeat?.name === identity.name && previousToken === grant.snapToken;
    if (!sameSchool && Date.parse(prev?.expires) >= Date.parse(grant.expires)) return 'preserved';
    const keys=[SK_ACCESS,SK_TIER,SK_SNAP_TOKEN,SK_SW_CREDITS,'jamb-demo-entitlement-v1'];
    const before=keys.map(k=>[k,loadPref(k)]);
    const rollback=()=>{for(const [k,value] of before)savePref(k,value);return false;};
    if(source==='demo'){
      const demo={credential:identity,snapToken:grant.snapToken,expires:grant.expires};
      savePref('jamb-demo-entitlement-v1',demo);
      if(JSON.stringify(loadPref('jamb-demo-entitlement-v1'))!==JSON.stringify(demo))return rollback();
    }
    setSnapPass(grant.snapToken,grant.snapsLeft);
    if(loadPref(SK_SNAP_TOKEN)!==grant.snapToken)return rollback();
    savePref(SK_TIER,grant.tier);
    if(loadPref(SK_TIER)!==grant.tier)return rollback();
    const access={expires:grant.expires,start:sameSchool?prev.start||Date.now():Date.parse(grant.issuedAt)||Date.now(),source,
      ...(source==='school'?{schoolSeat:{classCode:identity.classCode,name:identity.name}}:{})};
    savePref(SK_ACCESS,access);
    if(JSON.stringify(loadPref(SK_ACCESS))!==JSON.stringify(access))return rollback();
    document.getElementById('jambPaywall')?.classList.add('hidden');
    refreshChallengeBtn();
    refreshUpgradeBar();
    void refreshPaidPassStatus();
    return 'applied';
  }

  async function redeemJambCode() {
    const input = document.getElementById('jambCodeInput');
    const code = (input?.value || '').trim().toUpperCase();
    if (!code || checkoutBusy || manualRestoreBusy || loadPref(JAMB_PENDING_CHECKOUT)) return;
    const btn = document.getElementById('jambRedeemBtn');
    if (btn) { btn.disabled = true; btn.textContent = 'Checking…'; }
    try {
      const profile=state.currentUser;
      const key='jamb-demo-redemption-pending-v1';
      let credential=loadPref(key);
      if (!/^[a-f0-9]{64}$/.test(credential || '')) {
        credential=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
        savePref(key,credential);
        if(loadPref(key)!==credential)throw new Error('Could not store redemption credential');
      }
      const r = await fetch(API_BASE + '/api/verify-payment', { method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',
        signal:AbortSignal.timeout(20000),body:JSON.stringify({redeemCode:true,code,app:'jamb',demoCredential:credential}) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok || d.demoEntitlement!==true) { alert(d.error || 'Could not verify the demo code. Retry on the updated service.'); return; }
      if (state.currentUser!==profile || loadPref(key)!==credential || loadPref(JAMB_PENDING_CHECKOUT)) return;
      const result=applyNonpurchaseAccess(d,'demo',credential);
      if (!result) { alert('Demo pass could not be saved. Retry the same code.'); return; }
      savePref(key,null);
      showInfoToast(result==='preserved'?'Your longer existing access is unchanged.':'Demo pass activated.');
    } catch {
      alert('Could not verify the code. Retry the same code when online.');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = 'Redeem'; }
    }
  }

  /* ════════════════════════════════════════════════════
     AI EXPLANATIONS
  ════════════════════════════════════════════════════ */

  function updateAICreditsBadge() {
    const badge = document.getElementById('aiCreditsBadge');
    if (!badge) return;
    if (isPlusUser()) { badge.textContent = 'Unlimited'; badge.style.color = '#27ae60'; return; }
    const c = getAICredits();
    badge.textContent = `${c} credit${c===1?'':'s'} left`;
    badge.style.color = c < 10 ? '#e74c3c' : '#27ae60';
  }

  /* ════════ INFO TOAST (replaces native alert() for simple notices) ════════ */
  function showInfoToast(message) {
    let toast = document.getElementById('jambInfoToast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'jambInfoToast';
      toast.style.cssText = `
        position:fixed; bottom:5rem; left:50%; transform:translateX(-50%);
        background:#0a1628; color:white; border:1.5px solid var(--gold,#d4af37);
        border-radius:10px; padding:.75rem 1.25rem;
        font-family:var(--sans,sans-serif); font-size:.82rem; font-weight:500;
        text-align:center; z-index:9999; max-width:320px; width:calc(100% - 2rem);
        box-shadow:0 4px 20px rgba(0,0,0,.4); line-height:1.5;
      `;
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.style.display = 'block';
    clearTimeout(toast._hideTimer);
    toast._hideTimer = setTimeout(() => { toast.style.display = 'none'; }, 3500);
  }

  function initAIExplain() {
    document.getElementById('aiPanelClose')?.addEventListener('click', closeAIPanel);
    document.getElementById('aiExplainBtn')?.addEventListener('click', triggerAIExplain);
    document.getElementById('aiExplainTeaserBtn')?.addEventListener('click', () => {
      showInfoToast('Explanations are only available in Practice Mode or when reviewing your results.');
    });
  }

  function showAIButton() {
    if (!checkAccess()) return;
    document.getElementById('aiExplainBtn')?.classList.remove('hidden');
    document.getElementById('aiExplainTeaserBtn')?.classList.add('hidden');
  }

  // Shown only during a live Exam Mode session — small and deliberately
  // inert, just tells the student when the real explain feature becomes
  // available rather than pretending the feature doesn't exist at all.
  function showAITeaserButton() {
    if (!checkAccess()) return;
    document.getElementById('aiExplainBtn')?.classList.add('hidden');
    document.getElementById('aiExplainTeaserBtn')?.classList.remove('hidden');
  }

  // The explainer gets its own history entry, so the phone's back button
  // closes it and leaves the student on the question.
  let _aiPanelBackSkip = false;
  function openAIPanel() {
    const p = document.getElementById('aiPanel');
    if (!p || !p.classList.contains('hidden')) return;
    p.classList.remove('hidden');
    if (window.location.hash !== '#explain') history.pushState(null, '', window.location.pathname + '#explain');
  }
  function closeAIPanel() {
    const p = document.getElementById('aiPanel');
    if (!p || p.classList.contains('hidden')) return;
    p.classList.add('hidden');
    if (window.location.hash === '#explain') { _aiPanelBackSkip = true; history.back(); }
  }
  function hideAIButton() {
    document.getElementById('aiExplainBtn')?.classList.add('hidden');
    document.getElementById('aiExplainTeaserBtn')?.classList.add('hidden');
  }

  // Key for explanations written in advance (teach/<subject>.js). Options
  // are part of it because some questions share the same wording.
  function teachMeKey(q) {
    return q.teachKey || (q.passageId || '') + '|' + q.question + '|' + q.options.join('|');
  }

  async function triggerAIExplain() {
    if (!checkAccess()) { showPaywall('feature'); return; }
    if (!(state.mode === 'practice' || state.reviewMode)) {
      showInfoToast('Explanations are only available in Practice Mode or when reviewing your results.');
      return;
    }
    const q = state.currentQuestions[state.currentIndex];
    if (!q) return;
    // Already-fetched explanations stay viewable even at 0 credits.
    const alreadyCached = !!getCachedTeach(teachCacheKey(q.sourceSubject || state.subject, q));
    const credits = getAICredits();
    if (credits <= 0 && !alreadyCached && !isPlusUser()) {
      alert(`You've used all ${AI_QUARTERLY} AI explanation credits for this quarter.\n\nTop up: ₦500 = 50 more explanations.`);
      return;
    }

    const loading = document.getElementById('aiLoading');
    const response = document.getElementById('aiResponse');
    openAIPanel();
    loading?.classList.remove('hidden');
    response?.classList.add('hidden');
    updateAICreditsBadge();

    const correctOpt = q.options[q.answer];
    const studentAns = state.answers[state.currentIndex];
    const studentOpt = studentAns !== null && studentAns !== undefined ? q.options[studentAns] : null;
    const wasCorrect = isCorrect(q, studentAns);
    const subject = q.sourceSubject || state.subject;
    const L = i => String.fromCharCode(65 + i);
    const right = [q.answer, ...(q.alsoAccept || [])].sort((a, b) => a - b).map(L).join(' or ');

    // The student-specific line lives OUTSIDE the explanation, so one
    // explanation per question can be reused for every student.
    const keyOnly = q.keyVerdict === 'none';
    const youLine = q.keyVerdict === 'noanswer'
      ? `<div class="ai-you">${studentOpt === null ? "You didn't answer this one." : `You chose <strong>${L(studentAns)}</strong>.`} None of the options is correct, so this question has no answer.</div>`
      : studentOpt === null
      ? `<div class="ai-you">You didn't answer this one. ${keyOnly ? `JAMB's answer is <strong>${right}</strong> (no option is fully correct).` : `The answer is <strong>${right}</strong>.`}</div>`
      : wasCorrect
        ? `<div class="ai-you ai-you-right">You chose <strong>${L(studentAns)}</strong> — ${keyOnly ? "JAMB's answer ✓ (but no option is fully correct)" : 'correct ✓'}</div>`
        : `<div class="ai-you ai-you-wrong">You chose <strong>${L(studentAns)}</strong>. ${keyOnly ? `JAMB's answer is <strong>${right}</strong>, though no option is fully correct.` : `The answer is <strong>${right}</strong>.`}</div>`;
    const show = text => {
      loading?.classList.add('hidden');
      if (response) {
        response.innerHTML = `<div class="ai-q-recap"><strong>${mathHtml(q.question.substring(0,80))}${q.question.length>80?'…':''}</strong></div>${youLine}<div class="ai-text">${mathHtml(text).replace(/\n/g,'<br/>')}</div>${keyCheckHtml(q, true)}${repeatHtml(q, subject)}${teachExtrasHtml(q, subject)}`;
        response.classList.remove('hidden');
        wireTeachExtras(response, q, subject);
      }
      updateAICreditsBadge();
    };

    // Layer 0: written in advance and shipped with the app (teach/<subject>.js)
    // — instant, offline, free.
    const teachKey = teachMeKey(q);
    // A restored paper can render from its saved question snapshots before
    // the subject package has executed in the new page.
    if (!window.TEACH_ME?.[subject]?.[teachKey] && !JambContent.isLoaded(subject)) {
      await JambContent.ensure([subject]).catch(() => {});
      if (document.getElementById('aiPanel')?.classList.contains('hidden')) return;
    }
    const written = window.TEACH_ME?.[subject]?.[teachKey];
    if (written) { show(written); return; }

    // Layer 1: this device already fetched it — show instantly, no credit,
    // no network. (Layer 2, shared across ALL students, is the server-side
    // Redis cache in /api/teach keyed on the `teach` fields sent below.)
    const cacheKey = teachCacheKey(subject, q);
    const local = getCachedTeach(cacheKey);
    if (local) { show(local); return; }

    // Student-agnostic on purpose (see youLine above): explains the right
    // answer AND every wrong option, so it serves whoever picked anything.
    const prompt = `You are a JAMB/UTME exam tutor helping Nigerian students prepare.
${q.passage ? `\nThis question is based on the following ${q.passageTitle || 'passage'}:\n---\n${q.passage}\n---\n` : ''}
Question: ${q.question}
Options: ${q.options.map((o,i)=>L(i)+'. '+o).join(' | ')}
Correct answer: ${L(q.answer)}. ${correctOpt}

Give a clear, concise explanation in 3-5 sentences:
1. Why the correct answer is right${q.passage ? ' — point to what in the passage supports it' : ''}
2. Briefly, why each other option is wrong (the trap in each)
3. A memory tip or key principle to remember for JAMB

Use plain English. Be encouraging. Keep it brief — students are studying under pressure.`;

    try {
      if (!useAICredit()) {
        loading?.classList.add('hidden');
        alert('No AI credits remaining this quarter.');
        panel?.classList.add('hidden');
        return;
      }
      const res = await fetch(API_BASE + '/api/teach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // `prompt` keeps today's /api/teach working unchanged. `teach` lets
        // the updated backend build the prompt itself and cache by content.
        body: JSON.stringify({
          prompt,
          paidPass: teachPassForApi(),
          teach: { app: 'jamb', v: 1, subject, question: q.question, options: q.options,
                   answer: q.answer, passage: q.passage || null, passageTitle: q.passageTitle || null,
                   alsoAccept: q.alsoAccept || null, note: q.keyVerdict ? (q.answerNote || null) : null }
        })
      });
      const data = await res.json().catch(() => ({}));
      const text = data.text || data.content?.map(c=>c.text||'').join('') || '';
      if (!res.ok || !text) throw new Error('empty');
      putCachedTeach(cacheKey, text);
      show(text);
    } catch(err) {
      refundAICredit(); // the student got nothing — don't charge them
      loading?.classList.add('hidden');
      if (response) {
        response.innerHTML = '<p style="color:#e74c3c">Could not reach AI. Check your connection and try again.</p>';
        response.classList.remove('hidden');
      }
      updateAICreditsBadge();
    }
  }

  /* ── Under Teach Me: the topic lesson and up to 3 follow-up questions ── */
  // Where students go when 3 follow-ups weren't enough. Leave a field blank
  // to hide that option.
  const SUPPORT_CONTACT = { whatsapp: '', email: 'myexamsapp@gmail.com' }; // whatsapp: digits only, e.g. '2348012345678'
  const FOLLOWUPS_PER_QUESTION = 3;
  const SK_FOLLOWUPS = 'jamb-followups-v1';
  const fuHistory = {}; // this visit's conversation per question

  function topicLessonFor(q, subject) {
    const t = window.TEACH_TOPICS?.[subject];
    const id = t?.of?.[teachMeKey(q)];
    return id && t.lessons?.[id] ? t.lessons[id] : null;
  }
  function followUpsLeft(key) {
    const m = loadPref(SK_FOLLOWUPS, {}) || {};
    return typeof m[key] === 'number' ? m[key] : FOLLOWUPS_PER_QUESTION;
  }
  function setFollowUpsLeft(key, n) {
    const m = loadPref(SK_FOLLOWUPS, {}) || {};
    m[key] = Math.max(0, n);
    const keys = Object.keys(m);
    if (keys.length > 300) keys.slice(0, keys.length - 300).forEach(k => delete m[k]);
    savePref(SK_FOLLOWUPS, m);
  }
  function fuText(text) {
    return mathHtml(text).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br/>');
  }
  function mathTopicHtml(body, lessonId) {
    const target = document.createElement('div');
    if (typeof window.renderSharedMathematicsLesson !== 'function') {
      throw new Error('Shared Mathematics lesson renderer did not load');
    }
    window.renderSharedMathematicsLesson(target, String(body || ''), lessonId || '', window.MATHEMATICS_LIVE_DIAGRAMS || {});
    return target.innerHTML;
  }

  function teachExtrasHtml(q, subject) {
    const lesson = topicLessonFor(q, subject);
    let lessonHtml = '';
    if (lesson) {
      if (subject === 'biology') {
        const lessonRoot = document.createElement('div');
        lessonRoot.className = 'kp-science-lesson';
        renderScienceLesson(lessonRoot, subject, mappedKeyPointTopic(subject, q), lesson.body);
        lessonHtml = lessonRoot.outerHTML;
      } else {
        lessonHtml = subject === 'mathematics' ? mathTopicHtml(lesson.body, lesson.id) : fuText(lesson.body);
      }
    }
    const key = qHash(subject, teachMeKey(q));
    const left = followUpsLeft(key);
    const past = (fuHistory[key] || []).map(h =>
      `<div class="fu-q">${escHtml(h.q)}</div><div class="fu-a">${fuText(h.a)}</div>`).join('');
    return `${lesson ? `<details class="topic-lesson"><summary>📘 Click here to learn the topic: ${escHtml(lesson.title)}</summary><div class="topic-body">${lessonHtml}</div></details>` : ''}
      <div class="fu-box" data-key="${key}">
        <div class="fu-thread">${past}</div>
        <div class="fu-ask ${left > 0 ? '' : 'hidden'}">
          <div class="fu-label">Still confused? Ask a follow-up <span class="fu-left">(${left} left for this question)</span></div>
          <div class="fu-row">
            <input type="text" class="fu-input" maxlength="300" placeholder="e.g. Why is C wrong?" />
            <button class="fu-send" type="button">Ask</button>
          </div>
          <div class="fu-status"></div>
        </div>
        <div class="fu-done ${left > 0 ? 'hidden' : ''}">${closeLoopHtml(q, !!lesson)}</div>
      </div>`;
  }

  // After the 3 follow-ups: point the student somewhere useful instead of a dead end.
  function closeLoopHtml(q, hasLesson) {
    const msg = `Hi, I need help with this JAMB question: "${q.question.substring(0, 200)}"`;
    const opts = [];
    if (hasLesson) opts.push(`<button class="fu-opt fu-open-lesson" type="button">📘 Read the full topic lesson</button>`);
    opts.push(`<button class="fu-opt fu-next" type="button">➡️ Try the next question and come back to this one later</button>`);
    if (SUPPORT_CONTACT.whatsapp) opts.push(`<a class="fu-opt" target="_blank" rel="noopener" href="https://wa.me/${encodeURIComponent(SUPPORT_CONTACT.whatsapp)}?text=${encodeURIComponent(msg)}">💬 Ask a tutor on WhatsApp</a>`);
    if (SUPPORT_CONTACT.email) opts.push(`<a class="fu-opt" href="mailto:${encodeURIComponent(SUPPORT_CONTACT.email)}?subject=${encodeURIComponent('Help with a JAMB question')}&body=${encodeURIComponent(msg)}">✉️ Email us privately</a>`);
    return `<div class="fu-done-title">You've used your 3 follow-ups for this question.</div>
      <div class="fu-done-sub">Here's what to do next. A teacher or study partner can help too.</div>${opts.join('')}`;
  }

  function wireTeachExtras(root, q, subject) {
    const box = root.querySelector('.fu-box');
    if (!box) return;
    const key = box.dataset.key;
    const input = box.querySelector('.fu-input');
    const send = box.querySelector('.fu-send');
    const status = box.querySelector('.fu-status');
    const openLesson = () => {
      const d = root.querySelector('.topic-lesson');
      if (d) { d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    };
    box.querySelector('.fu-open-lesson')?.addEventListener('click', openLesson);
    box.querySelector('.fu-next')?.addEventListener('click', () => {
      closeAIPanel();
      // On the last question "Next" would finish the session, so just close.
      if (state.currentIndex < state.currentQuestions.length - 1) document.getElementById('nextBtn')?.click();
    });
    const finish = () => {
      box.querySelector('.fu-ask')?.classList.add('hidden');
      box.querySelector('.fu-done')?.classList.remove('hidden');
    };
    const ask = async () => {
      const text = (input.value || '').trim();
      if (!text) return;
      const token = snapToken();
      if (!token) { status.textContent = 'Follow-ups come with a paid pass. If you paid on another phone, use Restore access.'; return; }
      if (!navigator.onLine) { status.textContent = "You're offline. Follow-ups need internet — the topic lesson above works offline."; return; }
      send.disabled = true; input.disabled = true;
      status.textContent = 'Thinking…';
      const hist = fuHistory[key] || [];
      try {
        const res = await fetch(API_BASE + '/api/teach', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            followUp: true, snapToken: token, ask: text, history: hist.slice(-2),
            paidPass: teachPassForApi(),
            teach: { app: 'jamb', v: 1, subject, question: q.question, options: q.options,
                     answer: q.answer, passage: q.passage || null, passageTitle: q.passageTitle || null,
                     alsoAccept: q.alsoAccept || null, note: q.keyVerdict ? (q.answerNote || null) : null }
          })
        });
        const data = await res.json().catch(() => ({}));
        if (typeof data.left === 'number') setFollowUpsLeft(key, data.left);
        if (data.text) {
          hist.push({ q: text, a: data.text });
          fuHistory[key] = hist;
          box.querySelector('.fu-thread').insertAdjacentHTML('beforeend',
            `<div class="fu-q">${escHtml(text)}</div><div class="fu-a">${fuText(data.text)}</div>`);
          input.value = '';
          status.textContent = '';
        } else if (data.code === 'FOLLOWUP_LIMIT') {
          setFollowUpsLeft(key, 0);
        } else {
          status.textContent = data.code === 'NOT_READY'
            ? 'Follow-up questions are switched on soon. For now, read the topic lesson above.'
            : (data.error || 'Could not answer right now. Your follow-up was not used.');
        }
      } catch (e) {
        status.textContent = 'Could not reach the tutor. Check your connection — your follow-up was not used.';
      }
      send.disabled = false; input.disabled = false;
      const left = followUpsLeft(key);
      box.querySelector('.fu-left').textContent = `(${left} left for this question)`;
      if (left <= 0) finish();
    };
    send?.addEventListener('click', ask);
    input?.addEventListener('keydown', e => { if (e.key === 'Enter') ask(); });
  }

  const SK_TEACH_CACHE = 'jamb-teach-cache-v1';
  const TEACH_CACHE_CAP = 200; // ~600 chars each → well under localStorage limits
  function teachCacheKey(subject, q) {
    return qHash(subject, JSON.stringify([q.passageId || '', q.question, q.options, q.answer]));
  }
  function getCachedTeach(key) {
    const c = loadPref(SK_TEACH_CACHE, {});
    return c && c[key] ? c[key].t : null;
  }
  function putCachedTeach(key, text) {
    const c = loadPref(SK_TEACH_CACHE, {}) || {};
    c[key] = { t: text, at: Date.now() };
    const keys = Object.keys(c);
    if (keys.length > TEACH_CACHE_CAP) {
      keys.sort((a, b) => c[a].at - c[b].at).slice(0, keys.length - TEACH_CACHE_CAP).forEach(k => delete c[k]);
    }
    savePref(SK_TEACH_CACHE, c);
  }

  /* ════════════════════════════════════════════════════
     COMMUNITY QUIZ
  ════════════════════════════════════════════════════ */
  const QC_STORE = 'jamb-challenges-v1';
  let _currentChallengeCode = null;
  let _pendingChallenge = null;   // challenge object waiting to start (sync-start mode)
  let _waitingRoomTimer = null;   // poll interval handle
  let _waitingRoomCountdownTicker = null; // 1s display-only countdown ticker
  let _isWaitingRoomCreator = false;
  const WAITING_ROOM_TIMEOUT_MS = 2 * 60 * 1000; // auto-start 2 min after first "ready"

  function initCommunityQuiz() {
    const modal = document.getElementById('jambQuizModal');
    document.getElementById('jambQcClose')?.addEventListener('click', () => {
      modal?.classList.add('hidden');
      _jambModalPanelHistory = [];
      if (window.location.hash === '#jamb-challenge') history.replaceState(null, '', window.location.pathname);
    });
    modal?.addEventListener('click', e => {
      if (e.target !== modal) return;
      modal?.classList.add('hidden');
      _jambModalPanelHistory = [];
      if (window.location.hash === '#jamb-challenge') history.replaceState(null, '', window.location.pathname);
    });
    document.getElementById('jambQcCreate')?.addEventListener('click', () => showJQCPanel('jambQcCreate2'));
    document.getElementById('jambQcBack')?.addEventListener('click', () => showJQCPanel('jambQcHome'));
    document.getElementById('jambShare2Back')?.addEventListener('click', () => { showJQCPanel('jambQcHome'); renderJambPendingChallenges(); });
    document.getElementById('jambWaitingBack')?.addEventListener('click', () => {
      clearInterval(_waitingRoomTimer);
      clearInterval(_waitingRoomCountdownTicker);
      showJQCPanel('jambQcHome');
      renderJambPendingChallenges();
      refreshJambChallengeBadgeState();
    });
    document.getElementById('jambQcJoin')?.addEventListener('click', () => {
      document.getElementById('jambJoinRow')?.classList.toggle('hidden');
    });
    document.getElementById('jambJoinConfirm')?.addEventListener('click', joinJambChallenge);
    document.getElementById('jambQcGenerate')?.addEventListener('click', generateJambChallenge);
    document.getElementById('jambQcShareLink')?.addEventListener('click', shareJambChallengeLink);
    document.getElementById('jambQcStartOwn')?.addEventListener('click', () => startJambChallengeAttempt());
    document.getElementById('jambQcNew')?.addEventListener('click', () => showJQCPanel('jambQcCreate2'));
    document.getElementById('jambQcDone')?.addEventListener('click', () => {
      clearInterval(_waitingRoomTimer);
      clearInterval(_waitingRoomCountdownTicker);
      modal?.classList.add('hidden');
      _jambModalPanelHistory = [];
      if (window.location.hash === '#jamb-challenge') history.replaceState(null, '', window.location.pathname);
    });
    document.getElementById('jambReadyBtn')?.addEventListener('click', markJambReady);
    document.getElementById('jambForceStartBtn')?.addEventListener('click', forceStartJambChallenge);
    document.getElementById('jambEndChallengeBtn')?.addEventListener('click', endJambChallengeFromWaitingRoom);

    // Toggle the scheduled-time picker when that start mode is chosen
    document.querySelectorAll('input[name="jambSyncMode"]').forEach(radio => {
      radio.addEventListener('change', () => {
        document.getElementById('jambScheduledTimeWrap')?.classList.toggle('hidden', radio.value !== 'scheduled' || !radio.checked);
      });
    });
    document.getElementById('jambConfirmScheduledTime')?.addEventListener('click', () => {
      const input = document.getElementById('jambScheduledTime');
      const confirmEl = document.getElementById('jambScheduledTimeConfirmed');
      input?.blur(); // closes the native date/time picker on desktop browsers
      if (input?.value && confirmEl) {
        const d = new Date(input.value);
        confirmEl.textContent = Number.isNaN(d.getTime())
          ? ''
          : `✅ Set for ${d.toLocaleDateString(undefined, { month:'short', day:'numeric' })} at ${d.toLocaleTimeString(undefined, { hour:'numeric', minute:'2-digit' })}`;
        confirmEl.classList.toggle('hidden', !confirmEl.textContent);
      }
    });

    // Populate subject checkboxes (multi-select)
    const subjectsWrap = document.getElementById('jambQcSubjects');
    if (subjectsWrap) Object.keys(QUESTION_BANK).forEach(s => {
      const label = document.createElement('label');
      label.className = 'jqc-subject-check';
      label.innerHTML = `<input type="checkbox" value="${s}"/> <span>${fmt(s)}</span>`;
      const input = label.querySelector('input');
      input.addEventListener('change', () => label.classList.toggle('checked', input.checked));
      subjectsWrap.appendChild(label);
    });

    // Check URL for challenge code
    const params = new URLSearchParams(window.location.search);
    const code = params.get('challenge');
    if (code) {
      history.replaceState(null,'',window.location.pathname);
      openJambChallenge();
      document.getElementById('jambJoinCode').value = code;
      joinJambChallenge();
    }
  }

  const _jambPanelOrder = ['jambQcHome','jambQcCreate2','jambQcShare2','jambQcLeaderboard','jambQcWaitingRoom'];
  let _jambCurrentPanel = 'jambQcHome';
  let _jambModalPanelHistory = [];

  function showJQCPanel(id, fromBack = false) {
    if (!fromBack && id !== _jambCurrentPanel) {
      if (id === 'jambQcHome') {
        _jambModalPanelHistory = []; // Home is the root — nothing further back
      } else {
        _jambModalPanelHistory.push(_jambCurrentPanel);
      }
    }
    _jambCurrentPanel = id;
    _jambPanelOrder.forEach(p => {
      document.getElementById(p)?.classList.toggle('hidden', p !== id);
    });
  }

  function refreshJambChallengeBadgeState() {
    const all = loadPref(QC_STORE, {});
    const needsAttention = Object.values(all).some(c => {
      if (c.ended) return false;
      if (!c.syncMode || c.syncMode === 'anytime') return false; // no "started" moment to alert about
      const completed = c.scores && c.scores[state.currentUser];
      return c.startedAt && !completed;
    });
    setJambChallengeBadge(needsAttention);
  }

  function openJambChallenge() {
    if (!checkAccess()) { showPaywall('feature'); return; }
    if (!state.currentUser) { alert('Please log in first.'); return; }
    _jambModalPanelHistory = [];
    showJQCPanel('jambQcHome');
    document.getElementById('jambQuizModal')?.classList.remove('hidden');
    // Push a hash entry so the hardware/gesture back button can be caught
    // and used to navigate panels within the modal, instead of just
    // falling through to whatever the browser's default back does.
    history.pushState(null, '', window.location.pathname + '#jamb-challenge');
    renderJambPendingChallenges();
    checkForStartedJambChallenges().then(() => { renderJambPendingChallenges(); refreshJambChallengeBadgeState(); });
  }

  // Instead of yanking the student straight into the quiz the moment a
  // scheduled/ready challenge starts (jarring if they're doing something
  // else), show a small dismissible notice with the choice to join now or
  // later. "Later" leaves a badge on the Challenge button as a reminder.
  function showChallengeStartedNotice(code, challenge, startedAt) {
    let card = document.getElementById('jambStartedNotice');
    if (card) card.remove();
    playChallengeBeep();

    card = document.createElement('div');
    card.id = 'jambStartedNotice';
    card.style.cssText = `
      position:fixed; bottom:1.25rem; left:50%; transform:translateX(-50%);
      background:#0a1628; border:1.5px solid var(--gold,#d4af37); border-radius:14px;
      padding:1.1rem 1.25rem; max-width:340px; width:calc(100% - 2rem);
      box-shadow:0 10px 40px rgba(0,0,0,.5); z-index:10001; font-family:var(--sans,sans-serif);
      text-align:center; position:fixed;
    `;
    card.innerHTML = `
      <button id="jambStartedClose" style="position:absolute; top:.6rem; right:.7rem; background:none; border:none;
              color:rgba(255,255,255,.5); font-size:1.1rem; cursor:pointer; line-height:1;">✕</button>
      <p style="margin:0 0 .7rem; color:#fff; font-size:.9rem; font-weight:600;">🎉 Your challenge has started!</p>
      <button id="jambStartedNow" style="width:100%; padding:.65rem; border-radius:9px; border:none; margin-bottom:.6rem;
              background:var(--gold,#d4af37); color:#0a1628; font-weight:700; font-size:.85rem;">Join Now</button>
      <p style="margin:0 0 .4rem; color:rgba(255,255,255,.5); font-size:.72rem;">Or remind me again in:</p>
      <div style="display:flex; gap:.4rem; margin-bottom:.6rem;">
        <button class="jamb-snooze-opt" data-min="5" style="flex:1; padding:.5rem; border-radius:8px; border:1px solid #26344a; background:transparent; color:#fff; font-size:.75rem;">5 min</button>
        <button class="jamb-snooze-opt" data-min="15" style="flex:1; padding:.5rem; border-radius:8px; border:1px solid #26344a; background:transparent; color:#fff; font-size:.75rem;">15 min</button>
        <button class="jamb-snooze-opt" data-min="30" style="flex:1; padding:.5rem; border-radius:8px; border:1px solid #26344a; background:transparent; color:#fff; font-size:.75rem;">30 min</button>
      </div>
      <button id="jambStartedDecline" style="width:100%; padding:.4rem; border-radius:8px; border:none;
              background:transparent; color:rgba(255,255,255,.4); font-size:.72rem; text-decoration:underline; cursor:pointer;">Decline — I won't be joining this one</button>
    `;
    document.body.appendChild(card);

    document.getElementById('jambStartedClose').addEventListener('click', () => {
      card.remove();
      const challenges = loadPref(QC_STORE, {});
      if (challenges[code]) { challenges[code].startedAt = startedAt; savePref(QC_STORE, challenges); }
      setJambChallengeBadge(true); // still findable via the badge + pending list, just not re-popped automatically
    });
    document.getElementById('jambStartedDecline').addEventListener('click', async () => {
      card.remove();
      try {
        await fetch(API_BASE + '/api/challenge', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'remove_participant', code, student: state.currentUser }),
        });
      } catch (err) { /* still remove locally even if this fails */ }
      const challenges = loadPref(QC_STORE, {});
      delete challenges[code];
      savePref(QC_STORE, challenges);
      refreshJambChallengeBadgeState();
      renderJambPendingChallenges();
    });
    document.getElementById('jambStartedNow').addEventListener('click', () => {
      card.remove();
      document.getElementById('jambQuizModal')?.classList.add('hidden');
      startJambChallengeAttempt(challenge, startedAt);
    });
    card.querySelectorAll('.jamb-snooze-opt').forEach(btn => {
      btn.addEventListener('click', () => {
        const minutes = parseInt(btn.dataset.min, 10);
        card.remove();
        const challenges = loadPref(QC_STORE, {});
        if (challenges[code]) { challenges[code].startedAt = startedAt; savePref(QC_STORE, challenges); }
        setJambChallengeBadge(true);
        setTimeout(() => {
          const latest = loadPref(QC_STORE, {})[code];
          if (latest && !latest.ended && !(latest.scores && latest.scores[state.currentUser])) {
            showChallengeStartedNotice(code, challenge, startedAt);
          }
        }, minutes * 60000);
      });
    });
  }

  function playChallengeBeep() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain); gain.connect(ctx.destination);
      osc.type = 'sine'; osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.start(); osc.stop(ctx.currentTime + 0.35);
    } catch (err) { /* audio not available — badge/card still show visually */ }
  }

  function setJambChallengeBadge(show) {
    document.getElementById('jambChallengeBadge')?.classList.toggle('hidden', !show);
  }

  // Checked on app load and whenever the Challenge modal opens — quietly
  // (no interrupting popup) flags the button if something the student
  // owns or joined has started without them actively watching for it.
  // Shows a one-time-per-day reminder toast for a scheduled challenge
  // that's coming up within the next 2 days — a gentle heads-up, not a
  // repeat every single time the app opens.
  const JAMB_REMINDED_STORE = 'jamb-challenge-reminded-v1';
  function checkScheduledChallengeReminders() {
    if (!state.currentUser) return;
    const all = loadPref(QC_STORE, {});
    const reminded = loadPref(JAMB_REMINDED_STORE, {});
    const todayKey = new Date().toDateString();
    const mine = Object.values(all).filter(c =>
      c.creator === state.currentUser && c.syncMode === 'scheduled'
      && c.scheduledStartAt && !c.startedAt && !c.ended
    );
    for (const c of mine) {
      if (reminded[c.code] === todayKey) continue; // already reminded today
      const daysUntil = Math.ceil((c.scheduledStartAt - Date.now()) / 86400000);
      if (daysUntil < 0 || daysUntil > 2) continue;
      const when = daysUntil === 0 ? 'today' : daysUntil === 1 ? 'in 1 day' : 'in 2 days';
      showInfoToast(`📅 You have a scheduled challenge (${c.code}) starting ${when}.`);
      reminded[c.code] = todayKey;
      savePref(JAMB_REMINDED_STORE, reminded);
      break; // one toast at a time — don't stack multiple on top of each other
    }
  }

  async function checkForStartedJambChallenges() {
    if (!state.currentUser) return;
    // Don't interrupt with a popup if the student is mid-quiz right now —
    // the badge will still be set so it's not lost, just not popped over
    // whatever they're actively doing.
    const inQuiz = document.getElementById('quizScreen')?.classList.contains('active');

    const all = loadPref(QC_STORE, {});
    const candidates = Object.values(all).filter(c =>
      c.syncMode && c.syncMode !== 'anytime' && !c.ended && !c.startedAt
      && (c.creator === state.currentUser || c.joinedAsParticipant)
    );
    if (!candidates.length) return;

    const justStarted = [];
    for (const c of candidates) {
      try {
        const res = await fetch(API_BASE + '/api/challenge', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'status', code: c.code }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok && data.startedAt) {
          all[c.code].startedAt = data.startedAt;
          justStarted.push({ code: c.code, challenge: all[c.code], startedAt: data.startedAt });
        }
      } catch (err) { /* skip — try again next time */ }
    }
    if (!justStarted.length) return;

    savePref(QC_STORE, all);
    setJambChallengeBadge(true);
    playChallengeBeep();

    if (inQuiz) return; // badge is set — they'll see it once they finish

    if (justStarted.length === 1) {
      showChallengeStartedNotice(justStarted[0].code, justStarted[0].challenge, justStarted[0].startedAt);
    } else {
      showMultipleChallengesStartedNotice(justStarted);
    }
  }

  // When more than one challenge starts around the same time, a student
  // can only actually take one right now — let them pick which, and leave
  // the rest sitting in the pending list (still joinable, as long as
  // they're still within their time window) rather than stacking popups.
  function showMultipleChallengesStartedNotice(startedList) {
    let card = document.getElementById('jambStartedNotice');
    if (card) card.remove();
    playChallengeBeep();

    card = document.createElement('div');
    card.id = 'jambStartedNotice';
    card.style.cssText = `
      position:fixed; bottom:1.25rem; left:50%; transform:translateX(-50%);
      background:#0a1628; border:1.5px solid var(--gold,#d4af37); border-radius:14px;
      padding:1.1rem 1.25rem; max-width:340px; width:calc(100% - 2rem);
      box-shadow:0 10px 40px rgba(0,0,0,.5); z-index:10001; font-family:var(--sans,sans-serif);
      text-align:center;
    `;
    const rows = startedList.map(({code, challenge}) => {
      const endTxt = challenge.time > 0
        ? ' · ends ' + new Date(challenge.startedAt + challenge.time * 60000).toLocaleTimeString(undefined, { hour:'numeric', minute:'2-digit' })
        : '';
      return `
        <div class="jqc-pending-row" style="text-align:left; margin-bottom:.5rem;">
          <div class="jqc-pending-info">
            <div class="jqc-pending-code">${escHtml(code)}</div>
            <div class="jqc-pending-sub">${escHtml(challenge.subject||'')}${endTxt}</div>
          </div>
          <button class="jqc-pending-btn" data-code="${escHtml(code)}">Join</button>
        </div>
      `;
    }).join('');
    card.innerHTML = `
      <button id="jambStartedClose" style="position:absolute; top:.6rem; right:.7rem; background:none; border:none;
              color:rgba(255,255,255,.5); font-size:1.1rem; cursor:pointer; line-height:1;">✕</button>
      <p style="margin:0 0 .7rem; color:#fff; font-size:.9rem; font-weight:600;">🎉 ${startedList.length} challenges have started!</p>
      <p style="margin:0 0 .7rem; color:rgba(255,255,255,.55); font-size:.75rem;">Pick one to join now — the rest stay in your challenge list.</p>
      ${rows}
    `;
    document.body.appendChild(card);

    document.getElementById('jambStartedClose').addEventListener('click', () => card.remove());
    card.querySelectorAll('.jqc-pending-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const code = btn.dataset.code;
        const picked = startedList.find(s => s.code === code);
        card.remove();
        if (picked) startJambChallengeAttempt(picked.challenge, picked.startedAt);
      });
    });
  }

  function generateJambChallengeCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = 'JAMB-';
    for (let i=0;i<5;i++) code += chars[Math.floor(Math.random()*chars.length)];
    return code;
  }

  const MAX_PENDING_CHALLENGES = 5;

  function getMyChallenges() {
    const all = loadPref(QC_STORE, {});
    return Object.values(all)
      .filter(c => c.creator === state.currentUser)
      .sort((a, b) => (b.createdAt||0) - (a.createdAt||0));
  }

  function getJoinedChallenges() {
    const all = loadPref(QC_STORE, {});
    return Object.values(all)
      .filter(c => c.joinedAsParticipant && c.creator !== state.currentUser)
      .sort((a, b) => (b.createdAt||0) - (a.createdAt||0));
  }

  function renderJambPendingChallenges() {
    const wrap = document.getElementById('jambPendingWrap');
    const list = document.getElementById('jambPendingList');
    const countEl = document.getElementById('jambPendingCount');
    if (!wrap || !list) return;

    const mine   = getMyChallenges().slice(0, MAX_PENDING_CHALLENGES);
    const joined = getJoinedChallenges().slice(0, MAX_PENDING_CHALLENGES);
    countEl && (countEl.textContent = mine.length);
    const maxEl = document.getElementById('jambPendingMax');
    if (maxEl) maxEl.textContent = MAX_PENDING_CHALLENGES;
    wrap.classList.toggle('hidden', mine.length === 0 && joined.length === 0);

    const renderRow = (c, isOwner) => {
      const completed = !!(c.scores && Object.hasOwn(c.scores,state.currentUser) && c.scores[state.currentUser]);
      const isDone = c.ended || completed;
      let statusLabel;
      if (c.ended)      statusLabel = '⏹ Ended';
      else if (completed) statusLabel = '✅ Completed';
      else if (c.syncMode === 'scheduled' && !c.startedAt) {
        const when = c.scheduledStartAt
          ? new Date(c.scheduledStartAt).toLocaleString(undefined, { month:'short', day:'numeric', hour:'numeric', minute:'2-digit' })
          : '';
        statusLabel = '📅 Scheduled' + (when ? ' for ' + when : '');
      }
      else if (c.syncMode === 'ready' && !c.startedAt)     statusLabel = '⏱ Waiting room';
      else if (c.startedAt && c.syncMode && c.syncMode !== 'anytime') {
        const endTxt = c.time > 0
          ? ' · ends ' + new Date(c.startedAt + c.time * 60000).toLocaleTimeString(undefined, { hour:'numeric', minute:'2-digit' })
          : '';
        statusLabel = '▶ Ongoing' + endTxt;
      } else statusLabel = '▶ Not yet taken';

      const actionBtn = isDone
        ? `<button class="jqc-pending-btn" data-code="${escHtml(c.code)}" data-action="results">View Results</button>`
        : `<button class="jqc-pending-btn" data-code="${escHtml(c.code)}" data-action="continue">Continue</button>`;
      const deleteBtn = isOwner
        ? `<button class="jqc-pending-delete" data-code="${escHtml(c.code)}" data-action="delete">Delete</button>`
        : '';

      return `
        <div class="jqc-pending-row">
          <div class="jqc-pending-info">
            <div class="jqc-pending-code">${escHtml(c.code)}${isOwner ? '' : ' <span class="jqc-pending-tag">Joined</span>'}</div>
            <div class="jqc-pending-sub">${escHtml(c.subject||'')} · ${statusLabel}</div>
          </div>
          ${actionBtn}
          ${deleteBtn}
        </div>
      `;
    };

    list.innerHTML = mine.map(c => renderRow(c, true)).join('')
      + joined.map(c => renderRow(c, false)).join('');

    list.querySelectorAll('[data-action="continue"]').forEach(btn => {
      btn.addEventListener('click', () => continueJambChallenge(btn.dataset.code));
    });
    list.querySelectorAll('[data-action="results"]').forEach(btn => {
      btn.addEventListener('click', () => viewJambChallengeResults(btn.dataset.code));
    });
    list.querySelectorAll('[data-action="delete"]').forEach(btn => {
      btn.addEventListener('click', () => deleteJambChallenge(btn.dataset.code));
    });
  }

  async function viewJambChallengeResults(code) {
    const local = loadPref(QC_STORE, {})[code];
    if (local && local.scores) renderJambLeaderboard(code, local.scores);
    try {
      const res = await fetch(API_BASE + '/api/challenge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'leaderboard', code }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        renderJambLeaderboard(code, mergeScores(data.scores, code));
        // This device's own result never reached the server: send it again.
        const mine = local?.scores?.[state.currentUser];
        if (mine && !(data.scores || {})[state.currentUser] && Array.isArray(local.answers)) {
          submitJambChallengeScore(code, state.currentUser, mine.score, mine.total, mine.pct, local.answers);
        }
      }
    } catch (err) { /* local scores already shown as a fallback */ }
  }

  function continueJambChallenge(code) {
    const challenges = loadPref(QC_STORE, {});
    const challenge = challenges[code];
    if (!challenge) return;
    _currentChallengeCode = code;
    const isOwner = challenge.creator === state.currentUser;
    if (challenge.syncMode && challenge.syncMode !== 'anytime' && !challenge.startedAt) {
      _pendingChallenge = challenge;
      openJambWaitingRoom(code, isOwner);
    } else if (challenge.syncMode && challenge.syncMode !== 'anytime' && challenge.startedAt) {
      showChallengeStartedNotice(code, challenge, challenge.startedAt);
    } else {
      document.getElementById('jambCodeDisplay').textContent = code;
      showJQCPanel('jambQcShare2');
    }
  }

  async function deleteJambChallenge(code, silent = false) {
    if (!silent) {
      const ok = await showConfirmModal(`Delete challenge ${code}? Anyone with the code will no longer be able to join.`, 'Delete', 'Cancel');
      if (!ok) return false;
    }
    try {
      const response = await fetch(API_BASE + '/api/challenge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'end_challenge', code, hostSecret: challengeCredentials(code, state.currentUser).hostSecret }),
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'Could not end challenge. Please retry.');
      }
    } catch (err) {
      showInfoToast(err.message || 'Could not end challenge. Please retry.');
      return false;
    }
    const challenges = loadPref(QC_STORE, {});
    if (challenges[code]) { challenges[code].ended = true; savePref(QC_STORE, challenges); }
    renderJambPendingChallenges();
    refreshJambChallengeBadgeState();
    return true;
  }

  // Credentials are scoped to the local profile and challenge, not shared challenge data.
  function challengeCredentialKey(code, name) {
    return 'jamb-challenge-auth-v1:' + JSON.stringify([code, name]);
  }
  function challengeCredentials(code, name) {
    const stored = loadPref(challengeCredentialKey(code, name), {});
    const credentials = {};
    if (typeof stored?.participantToken === 'string' && /^[a-f0-9]{64}$/.test(stored.participantToken)) credentials.participantToken = stored.participantToken;
    if (typeof stored?.hostSecret === 'string' && /^[a-f0-9]{48}$/.test(stored.hostSecret)) credentials.hostSecret = stored.hostSecret;
    return credentials;
  }
  function rememberChallengeCredentials(code, name, data) {
    const credentials = challengeCredentials(code, name);
    if (typeof data?.participantToken === 'string' && /^[a-f0-9]{64}$/.test(data.participantToken)) credentials.participantToken = data.participantToken;
    if (typeof data?.hostSecret === 'string' && /^[a-f0-9]{48}$/.test(data.hostSecret)) credentials.hostSecret = data.hostSecret;
    if (Object.keys(credentials).length) savePref(challengeCredentialKey(code, name), credentials);
  }

  const RECENT_QS_STORE = 'jamb-challenge-recent-qs-v1';
  const RECENT_QS_CAP = 80;

  // Picks `count` questions from `pool` (a QUESTION_BANK[subject] array),
  // preferring ones this student hasn't used in their recent challenges —
  // so repeated challenges with the same friends don't keep surfacing the
  // same questions. Uses "subject:index" as a stable ID since these
  // questions don't carry a real id field.
  function pickJambQuestions(subject, pool, count) {
    if (!pool.length) return [];
    const tagged = pool.map((q, i) => ({ ...q, _qid: `${subject}:${i}` }));
    const recentIds = loadPref(RECENT_QS_STORE, []);
    const recentSet = new Set(recentIds);
    // Passage questions travel as one unit — a unit counts as "recent" if
    // any of its questions was used recently.
    const units = toUnits(tagged);
    const isStale = u => u.some(q => recentSet.has(q._qid));
    const fresh = shuffle(units.filter(u => !isStale(u)));
    const stale = units.filter(isStale)
      .sort((a, b) => recentIds.indexOf(a[0]._qid) - recentIds.indexOf(b[0]._qid));

    const selected = fillFromUnits([...fresh, ...stale], count);

    const usedIds = selected.map(q => q._qid);
    const updated = [...recentIds.filter(id => !usedIds.includes(id)), ...usedIds].slice(-RECENT_QS_CAP);
    savePref(RECENT_QS_STORE, updated);

    return selected;
  }

  async function generateJambChallenge() {
    // Keep at most MAX_PENDING_CHALLENGES total — auto-retire the oldest
    // one rather than blocking creation.
    const mine = getMyChallenges();
    if (mine.length >= MAX_PENDING_CHALLENGES) {
      const oldest = mine[mine.length - 1];
      if (!await deleteJambChallenge(oldest.code, true)) return;
    }

    const subjectBoxes = [...document.querySelectorAll('#jambQcSubjects input:checked')].map(i => i.value);
    if (!subjectBoxes.length) { showInfoToast('Pick at least one subject.'); return; }
    if (!await prepareContent(subjectBoxes, "Preparing challenge subjects…")) return;
    const count      = parseInt(document.getElementById('jambQcCount')?.value || '10');
    const duration   = parseInt(document.getElementById('jambQcDuration')?.value || '0');
    const syncMode   = document.querySelector('input[name="jambSyncMode"]:checked')?.value || 'anytime';
    let scheduledStartAt = null;
    if (syncMode === 'scheduled') {
      const raw = document.getElementById('jambScheduledTime')?.value;
      if (!raw) { showInfoToast('Pick a date and time for the challenge to start.'); return; }
      scheduledStartAt = new Date(raw).getTime();
      if (!Number.isFinite(scheduledStartAt) || scheduledStartAt <= Date.now()) {
        showInfoToast('Pick a start time in the future.');
        return;
      }
    }

    // Split the requested count evenly across subjects, but keep each
    // subject's questions grouped together (not interleaved) so students can
    // switch between subjects the same way they do in a normal exam.
    const perSubject = Math.max(1, Math.floor(count / subjectBoxes.length));
    let selected = [];
    const subjectRanges = {};
    let offset = 0;
    subjectBoxes.forEach(subject => {
      const pool = QUESTION_BANK[subject] || [];
      const qs = pickJambQuestions(subject, pool, perSubject).map(q => ({ ...q, sourceSubject: subject }));
      subjectRanges[subject] = { start: offset, end: offset + qs.length - 1 };
      offset += qs.length;
      selected = selected.concat(qs);
    });
    if (!selected.length) { showInfoToast('No questions available for the selected subjects.'); return; }

    const subjectLabel = subjectBoxes.map(fmt).join(' + ');
    const code = generateJambChallengeCode();

    const btn = document.getElementById('jambQcGenerate');
    if (btn) { btn.disabled = true; btn.textContent = 'Creating…'; }

    try {
      const requestProfile = state.currentUser;
      const res = await fetch(API_BASE + '/api/challenge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create', code, subject: subjectLabel, subjects: subjectBoxes, subjectRanges,
          participantAuth: loadPref('jamb-secure-challenges-preview-v1', false) === true,
          count: selected.length, questions: selected, creator: requestProfile,
          time: duration, syncMode, scheduledStartAt,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'Could not create challenge');
      rememberChallengeCredentials(code, requestProfile, data);
      if (state.currentUser !== requestProfile) return; // do not apply a response to a different active profile

      // Also keep a local copy so the creator's own attempt works instantly
      // without waiting on a second network round trip.
      const challenges = loadPref(QC_STORE, {});
      const challengeObj = {
        code, subject: subjectLabel, subjects: subjectBoxes, subjectRanges,
        count: selected.length, questions: selected, creator: state.currentUser,
        time: duration, syncMode, scheduledStartAt,
        startedAt: syncMode === 'anytime' ? Date.now() : null,
        createdAt: Date.now(), ended: false, scores: {},
      };
      challenges[code] = challengeObj;
      savePref(QC_STORE, challenges);

      _currentChallengeCode = code;
      document.getElementById('jambCodeDisplay').textContent = code;

      if (syncMode !== 'anytime') {
        _pendingChallenge = challengeObj;
        openJambWaitingRoom(code, true);
      } else {
        showJQCPanel('jambQcShare2');
      }
    } catch (err) {
      showInfoToast('Could not create challenge — check your connection and try again.');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = 'Generate Code →'; }
    }
  }

  function shareJambChallengeLink() {
    if (!_currentChallengeCode) return;
    const url  = window.location.origin + window.location.pathname + '?challenge=' + _currentChallengeCode;
    const challenges = loadPref(QC_STORE, {});
    const subj = challenges[_currentChallengeCode]?.subject || '';
    const text = `🏆 JAMB Challenge! Beat my score in ${fmt(subj)}.\n\nCode: ${_currentChallengeCode}\nLink: ${url}`;
    if (navigator.share) navigator.share({ title:'JAMB Challenge', text, url }).catch(()=>{});
    else navigator.clipboard?.writeText(text).then(()=>alert('Link copied!')).catch(()=>prompt('Copy:',url));
  }

  async function joinJambChallenge() {
    const code = (document.getElementById('jambJoinCode')?.value||'').trim().toUpperCase();
    if (!code) return;

    const btn = document.getElementById('jambJoinConfirm');
    if (btn) { btn.disabled = true; btn.textContent = 'Joining…'; }

    try {
      // Check locally first (covers the creator's own device, no network
      // needed), then fall back to the shared backend for anyone else.
      const local = loadPref(QC_STORE, {})[code];
      if (local) {
        if (local.ended) { showInfoToast('This challenge has ended.'); return; }
        _currentChallengeCode = code;
        if (local.syncMode && local.syncMode !== 'anytime' && !local.startedAt) {
          _pendingChallenge = local;
          openJambWaitingRoom(code, local.creator === state.currentUser);
        } else if (local.syncMode && local.syncMode !== 'anytime' && local.startedAt) {
          // Already running with a shared clock — show the same Join Now /
          // snooze notice a watching participant would have gotten, rather
          // than dropping straight into the quiz.
          showChallengeStartedNotice(code, local, local.startedAt);
        } else {
          startJambChallengeAttempt(local);
        }
        return;
      }

      const requestProfile = state.currentUser;
      const payload = JSON.stringify({ action: 'join', code, student: requestProfile, participantAuth: true, participantToken: challengeCredentials(code, requestProfile).participantToken });
      let res, data;
      for (let attempt = 0; attempt < 3; attempt++) {
        if (state.currentUser !== requestProfile) return;
        res = await fetch(API_BASE + '/api/challenge', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
          signal: AbortSignal.timeout(8000),
        });
        data = await res.json().catch(() => ({}));
        if (res.status !== 409 || data.alreadyCompleted || data.error !== 'Challenge changed. Refresh and retry.') break;
        if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 250 * (attempt + 1) + Math.random() * 200));
      }
      if (res.ok && data.ok) rememberChallengeCredentials(code, requestProfile, data);
      if (state.currentUser !== requestProfile) return; // do not apply a response to a different active profile
      if (!res.ok || !data.ok) {
        if (res.status === 409 && data.alreadyCompleted) {
          showInfoToast("You've already completed this challenge — check the leaderboard for your result.");
          // We don't have the full scores list from this response alone —
          // fetch it fresh so the leaderboard shown is complete and current.
          const lbRes = await fetch(API_BASE + '/api/challenge', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'leaderboard', code }),
          });
          const lbData = await lbRes.json().catch(() => ({}));
          if (lbRes.ok && lbData.ok) renderJambLeaderboard(code, lbData.scores);
          return;
        }
        showInfoToast(res.status === 410 ? 'This challenge has ended.'
          : data.error === 'Challenge not found or expired'
          ? 'Challenge not found — check the code and try again.'
          : (data.error || 'Could not join challenge — check your connection and try again.'));
        return;
      }
      _currentChallengeCode = code;
      // Persist locally so this device has its own record of challenges it
      // joined, not just ones it created — without this, a joiner had no
      // way to find their way back except re-entering the code each time.
      {
        const challenges = loadPref(QC_STORE, {});
        challenges[code] = { ...data.challenge, joinedAsParticipant: true };
        savePref(QC_STORE, challenges);
      }
      if (data.challenge.syncMode && data.challenge.syncMode !== 'anytime' && !data.challenge.startedAt) {
        _pendingChallenge = data.challenge;
        openJambWaitingRoom(code, data.challenge.creator === state.currentUser);
      } else if (data.challenge.syncMode && data.challenge.syncMode !== 'anytime' && data.challenge.startedAt) {
        // Already started (including a scheduled challenge whose time has
        // passed) — show the Join Now / snooze notice instead of dropping
        // straight in, same as a watching participant would see.
        showChallengeStartedNotice(code, data.challenge, data.challenge.startedAt);
      } else {
        startJambChallengeAttempt(data.challenge);
      }
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = 'Join →'; }
    }
  }

  function openJambWaitingRoom(code, isCreator) {
    _isWaitingRoomCreator = isCreator;
    document.getElementById('jambWaitingCodeDisplay').textContent = code;
    document.getElementById('jambForceStartBtn')?.classList.toggle('hidden', !isCreator);
    document.getElementById('jambEndChallengeBtn')?.classList.toggle('hidden', !isCreator);
    const readyBtn = document.getElementById('jambReadyBtn');
    if (readyBtn) { readyBtn.disabled = false; readyBtn.textContent = "✅ I'm Ready"; }
    showJQCPanel('jambQcWaitingRoom');
    document.getElementById('jambQuizModal')?.classList.remove('hidden');
    pollJambWaitingRoom(code);
  }

  function renderJambWaitingList(participants) {
    const list = document.getElementById('jambWaitingList');
    if (!list) return;
    const entries = Object.entries(participants || {}).filter(([name,p]) => name && !Object.hasOwn(Object.prototype,name) && name !== 'prototype' && p && typeof p === 'object');
    list.innerHTML = entries.map(([name, p]) => `
      <div class="jqc-score-row">
        <span class="jqc-rank">${p.ready ? '✅' : '⏳'}</span>
        <span class="jqc-score-name">${escHtml(name)}${name === state.currentUser ? ' (you)' : ''}</span>
        <span class="jqc-score-val">${p.ready ? 'Ready' : 'Waiting'}</span>
        ${_isWaitingRoomCreator && name !== state.currentUser
          ? `<button class="jqc-pending-delete" data-name="${escHtml(name)}" style="margin-left:.4rem">Remove</button>` : ''}
      </div>
    `).join('') || '<p class="jqc-sub">Waiting for people to join…</p>';

    list.querySelectorAll('button[data-name]').forEach(btn => {
      btn.addEventListener('click', () => removeJambParticipant(btn.dataset.name));
    });
  }

  function updateJambCountdownDisplay(msRemaining) {
    const el2 = document.getElementById('jambWaitingCountdown');
    if (!el2) return;
    if (msRemaining == null || msRemaining <= 0) { el2.classList.add('hidden'); return; }
    const totalSec = Math.ceil(msRemaining / 1000);
    const m = Math.floor(totalSec / 60), s = totalSec % 60;
    el2.textContent = `Auto-starts in ${m}:${String(s).padStart(2,'0')}`;
    el2.classList.remove('hidden');
  }

  async function pollJambWaitingRoom(code) {
    clearInterval(_waitingRoomTimer);
    clearInterval(_waitingRoomCountdownTicker);
    let localFirstReadyAt = null;
    let localScheduledAt = null;

    // Smooth per-second countdown between the (slower) network polls.
    _waitingRoomCountdownTicker = setInterval(() => {
      if (localScheduledAt) updateJambCountdownDisplay(localScheduledAt - Date.now());
      else if (localFirstReadyAt) updateJambCountdownDisplay((localFirstReadyAt + WAITING_ROOM_TIMEOUT_MS) - Date.now());
    }, 1000);

    const tick = async () => {
      try {
        const res = await fetch(API_BASE + '/api/challenge', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'status', code }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) return; // transient network hiccup — just try again next tick

        if (data.ended) {
          clearInterval(_waitingRoomTimer);
          clearInterval(_waitingRoomCountdownTicker);
          document.getElementById('jambWaitingStatus').textContent = 'This challenge has ended.';
          document.getElementById('jambReadyBtn')?.classList.add('hidden');
          document.getElementById('jambForceStartBtn')?.classList.add('hidden');
          return;
        }

        renderJambWaitingList(data.participants);
        localFirstReadyAt = data.firstReadyAt || null;
        localScheduledAt  = data.scheduledStartAt || null;
        if (localScheduledAt) {
          document.getElementById('jambWaitingStatus').textContent = 'Challenge starts automatically at the scheduled time.';
        }

        if (data.startedAt) {
          clearInterval(_waitingRoomTimer);
          clearInterval(_waitingRoomCountdownTicker);
          showChallengeStartedNotice(code, _pendingChallenge, data.startedAt);
          return;
        }

        // Auto-start safety net: if someone's been ready a while and not
        // everyone else has joined in, start anyway rather than wait forever.
        if (data.firstReadyAt && (Date.now() - data.firstReadyAt) > WAITING_ROOM_TIMEOUT_MS) {
          await fetch(API_BASE + '/api/challenge', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'force_start', code }),
          });
        }
      } catch (err) { /* try again next tick */ }
    };

    tick();
    _waitingRoomTimer = setInterval(tick, 3000);
  }

  async function removeJambParticipant(name) {
    if (!_currentChallengeCode) return;
    try {
      const response = await fetch(API_BASE + '/api/challenge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'remove_participant', code: _currentChallengeCode, student: name, hostSecret: challengeCredentials(_currentChallengeCode, state.currentUser).hostSecret }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(response.status === 409 ? 'Challenge updated — please try again.' : (result.error || 'Challenge request failed. Please try again.'));
      }
    } catch (err) {
      showInfoToast(err.message || 'Could not remove participant — check your connection.');
    }
  }

  async function endJambChallengeFromWaitingRoom() {
    if (!_currentChallengeCode) return;
    const ok = await showConfirmModal('End this challenge for everyone? Nobody will be able to join or continue it.', 'End Challenge', 'Cancel');
    if (!ok) return;
    if (!await deleteJambChallenge(_currentChallengeCode, true)) return;
    clearInterval(_waitingRoomTimer);
    clearInterval(_waitingRoomCountdownTicker);
    document.getElementById('jambQuizModal')?.classList.add('hidden');
  }

  async function markJambReady() {
    if (!_currentChallengeCode) return;
    const btn = document.getElementById('jambReadyBtn');
    if (btn) { btn.disabled = true; btn.textContent = '✅ Waiting for others…'; }
    try {
      const response = await fetch(API_BASE + '/api/challenge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'mark_ready', code: _currentChallengeCode, student: state.currentUser, participantToken: challengeCredentials(_currentChallengeCode, state.currentUser).participantToken }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(response.status === 409 ? 'Challenge updated — please try again.' : (result.error || 'Challenge request failed. Please try again.'));
      }
    } catch (err) {
      showInfoToast(err.message || 'Could not mark ready — check your connection.');
      if (btn) { btn.disabled = false; btn.textContent = "✅ I'm Ready"; }
    }
  }

  async function forceStartJambChallenge() {
    if (!_currentChallengeCode) return;
    try {
      const response = await fetch(API_BASE + '/api/challenge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'force_start', code: _currentChallengeCode, hostSecret: challengeCredentials(_currentChallengeCode, state.currentUser).hostSecret }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(response.status === 409 ? 'Challenge updated — please try again.' : (result.error || 'Challenge request failed. Please try again.'));
      }
    } catch (err) {
      showInfoToast(err.message || 'Could not start — check your connection.');
    }
  }

  function startJambChallengeAttempt(challengeArg, startedAtOverride) {
    clearInterval(_waitingRoomTimer);
    clearInterval(_waitingRoomCountdownTicker);
    const challenges = loadPref(QC_STORE, {});
    const challenge  = challengeArg || challenges[_currentChallengeCode];
    if (!challenge) return;

    // A challenge is a one-shot comparison, not a retakeable practice set —
    // if this student already has a recorded score, show results instead.
    if (challenge.scores && challenge.scores[state.currentUser]) {
      showInfoToast("You've already completed this challenge — check the leaderboard for your result.");
      renderJambLeaderboard(challenge.code, challenge.scores);
      return;
    }

    document.getElementById('jambQuizModal')?.classList.add('hidden');

    state.sessionType = 'single';
    state.mode = 'exam';
    state.subject = challenge.subject;
    state.subjects = challenge.subjects || [challenge.subject];
    state.subjectRanges = challenge.subjectRanges || {};
    state.currentQuestions = challenge.questions;
    state.answers = new Array(challenge.questions.length).fill(null);
    state.currentIndex = 0;
    state.reviewMode = false;
    state.student = state.currentUser;
    state._challengeCode = challenge.code;

    // Timer: honour whatever duration the creator set (0 = no limit). For a
    // challenge with a shared clock (ready/scheduled modes), a late joiner
    // resumes the already-ticking timer rather than getting a fresh one.
    const startedAt = startedAtOverride || challenge.startedAt || Date.now();
    state.chosenDurationMinutes = challenge.time || 0;
    if (state.timerId) { clearInterval(state.timerId); state.timerId = null; }
    if (state.chosenDurationMinutes > 0) {
      const elapsedSec = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
      state.timeLeft = Math.max(0, state.chosenDurationMinutes * 60 - elapsedSec);
      startTimer();
    } else {
      state.timeLeft = 0;
    }

    el.sidebarStudent.textContent = state.currentUser;
    el.sidebarMode.textContent = state.chosenDurationMinutes > 0
      ? `Challenge · ${state.chosenDurationMinutes} min`
      : 'Challenge';

    // Subject switcher — same UI as a normal multi-subject exam.
    const isMulti = state.subjects.length > 1;
    el.subjectSwitcher.classList.toggle('hidden', !isMulti);
    if (isMulti) buildSubjectSwitcher();

    buildQuestionPills();
    renderQuestion();
    showScreen('quiz');
  }

  /* ════════════════════════════════════════════════════
     SESSION SHARING
  ════════════════════════════════════════════════════ */
  function shareJambResult() {
    const r  = window._jambLastResult;
    const qs = window._jambLastQuestions || [];
    const as = window._jambLastAnswers  || [];
    if (!r) return;
    const payload = {
      r,
      q: qs.slice(0,10).map((q,i)=>({
        q: q.question,
        o: q.options,
        a: q.answer,
        ua: as[i],
      }))
    };
    const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
    const url  = window.location.origin + window.location.pathname + '?session=' + encoded;
    const text = `🎯 ${r.student} scored ${r.percent}% in ${fmt(r.subject)} JAMB\n\nSee my full session:\n${url}\n\nThink you can beat it? 💪`;
    if (navigator.share) navigator.share({ title:'JAMB Result', text, url }).catch(()=>{});
    else navigator.clipboard?.writeText(text).then(()=>alert('Result link copied!')).catch(()=>prompt('Copy:',url));
  }

  function checkForSharedSession() {
    const params = new URLSearchParams(window.location.search);
    const data   = params.get('session');
    if (!data) return;
    history.replaceState(null,'',window.location.pathname);
    try {
      const payload = JSON.parse(decodeURIComponent(escape(atob(data))));
      showJambSharedSession(payload);
    } catch(e) { console.warn('Could not parse session:', e); }
  }

  function showJambSharedSession(payload) {
    const r   = payload.r;
    const modal = document.getElementById('jambSharedModal');
    if (!modal) return;
    const pct   = r.percent || 0;
    const emoji = pct>=70?'🏆':pct>=50?'🎯':'💪';
    const color = pct>=50?'#27ae60':'#e74c3c';
    document.getElementById('jambSsEmoji').textContent = emoji;
    document.getElementById('jambSsScore').textContent = pct + '%';
    document.getElementById('jambSsScore').style.color = color;
    document.getElementById('jambSsMeta').innerHTML = `<strong>${escHtml(r.student)}</strong> · ${escHtml(fmt(r.subject||'JAMB'))} · ${escHtml(r.mode||'')}`;
    document.getElementById('jambSsStats').innerHTML = `<span style="color:#27ae60">✓ ${r.correct} correct</span> · <span style="color:#e74c3c">✗ ${r.wrong} wrong</span> · <span>⊘ ${r.skipped} skipped</span>`;
    document.getElementById('jambSsClose')?.addEventListener('click', ()=>modal.classList.add('hidden'));
    modal.addEventListener('click', e=>{ if(e.target===modal) modal.classList.add('hidden'); });
    document.getElementById('jambSsTry')?.addEventListener('click', ()=>{
      modal.classList.add('hidden');
      showScreen('home');
    });
    modal.classList.remove('hidden');
  }

  /* ════════════════════════════════════════════════════
     UPGRADE BAR + CROSS-SELL
  ════════════════════════════════════════════════════ */
  const CROSSSELL_MSGS = [
    { title: 'Writing WAEC this year?',      sub: 'My Exams App is coming: 15 subjects across WAEC, NECO, GCE and NABTEB, with the same AI explanations.' },
    { title: 'NECO coming up next?',          sub: 'My Exams App is coming, with NECO past questions and full marking schemes.' },
    { title: 'Done with JAMB prep?',          sub: 'My Exams App is coming, with past questions from WAEC, NECO, GCE and NABTEB. We will let you know when it opens.' },
    { title: 'Score high in JAMB. Ace WAEC too.', sub: 'My Exams App is coming for WAEC and NECO, built the same way as this app.' },
    { title: 'Theory giving you trouble?',    sub: 'My Exams App is coming with snap-and-mark: write your theory answer, snap it, get marked against the official scheme.' },
  ];

  function initUpgradeBar() {
    const btn = document.getElementById('jambUpgradeBarBtn');
    if (btn) btn.addEventListener('click', () => showPaywall('upgrade'));
    const cardBtn = document.getElementById('jambUpgradeCardBtn');
    if (cardBtn) cardBtn.addEventListener('click', () => showPaywall('upgrade'));
    refreshUpgradeBar();
    setInterval(refreshUpgradeBar, 30000);
    rotateCrosssell();
    setInterval(rotateCrosssell, 45000);
  }

  function rotateCrosssell() {
    const card  = document.getElementById('jambCrosssell');
    if (!card) return;
    const idx   = Math.floor(Date.now() / 45000) % CROSSSELL_MSGS.length;
    const msg   = CROSSSELL_MSGS[idx];
    const title = document.getElementById('jcsTitleText');
    const sub   = card.querySelector('.jcs-sub');
    if (title) title.textContent = msg.title;
    if (sub)   sub.textContent   = msg.sub;
  }

  /* ════════════════════════════════
     SHOW WORKING MODE
  ════════════════════════════════ */

  /* ════════════════════════════════
     GENTLE VALIDATION POPUPS
  ════════════════════════════════ */
  function showGentlePopup(msg, anchorEl) {
    // Remove any existing popup
    document.querySelectorAll('.gentle-popup').forEach(p => p.remove());

    const popup = document.createElement('div');
    popup.className = 'gentle-popup';
    popup.textContent = msg;
    popup.style.cssText = [
      'display:block',
      'background:rgba(11,31,58,0.97)',
      'color:white',
      'border:1.5px solid rgba(245,166,35,.7)',
      'border-radius:10px',
      'padding:.6rem 1rem',
      'font-size:.82rem','font-weight:600',
      'text-align:center',
      'line-height:1.45',
      'margin-bottom:.5rem',
      'box-shadow:0 4px 16px rgba(0,0,0,.35)',
      'animation:gentlePopIn .18s ease',
    ].join(';');

    if (anchorEl) {
      // Insert directly before the anchor element
      anchorEl.parentNode.insertBefore(popup, anchorEl);
      anchorEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else {
      document.body.appendChild(popup);
      popup.style.cssText += ';position:fixed;top:80px;left:50%;transform:translateX(-50%);max-width:300px;z-index:9999';
    }

    setTimeout(() => {
      popup.style.opacity = '0';
      popup.style.transition = 'opacity .3s';
      setTimeout(() => popup.remove(), 300);
    }, 3000);
  }

  function showSWSnapWarning() {
    showGentlePopup('✍️ Snap your working first to unlock answers');
    const panel = document.getElementById('showWorkingPanel');
    if (panel) panel.classList.remove('hidden');
  }

  function showSWIntroBanner() {
    // One-time banner when entering Show Working mode
    let banner = document.getElementById('swIntroBanner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'swIntroBanner';
      banner.style.cssText = [
        'position:fixed','top:70px','left:50%','transform:translateX(-50%)',
        'background:#0d1f38','color:white',
        'border:2px solid var(--amber,#f5a623)',
        'border-radius:14px','padding:1rem 1.25rem',
        'font-size:.85rem','line-height:1.6',
        'text-align:center','z-index:9999',
        'max-width:420px','width:calc(100% - 2rem)',
        'box-shadow:0 8px 32px rgba(0,0,0,.5)',
      ].join(';');
      banner.innerHTML = [
        '<div style="font-size:1.5rem;margin-bottom:.35rem">✍️</div>',
        '<strong style="font-size:.95rem;color:var(--amber,#f5a623)">Show Working Mode</strong><br/>',
        'Write your solution on paper before selecting an answer.<br/>',
        'Snap your working — AI checks your method, then options unlock.<br/>',
        '<button id="swIntroBannerClose" style="margin-top:.65rem;background:var(--amber,#f5a623);color:#0b1f3a;border:none;border-radius:99px;padding:.4rem 1.1rem;font-weight:700;font-size:.82rem;cursor:pointer">Got it →</button>',
      ].join('');
      document.body.appendChild(banner);
      document.getElementById('swIntroBannerClose')?.addEventListener('click', () => { banner.style.display = 'none'; });
    }
    banner.style.display = 'block';
    clearTimeout(banner._timer);
    banner._timer = setTimeout(() => { banner.style.display = 'none'; }, 5000);
  }

  function lockOptionsUntilWorking(unlock) {
    const opts = document.querySelectorAll('.option-btn');
    opts.forEach(btn => {
      // Don't grey out — just block via click handler
      // Visual greyout confuses students into thinking app is broken
      btn.style.opacity    = '';
      btn.style.pointerEvents = '';
      btn.style.cursor     = '';
    });
    const lockBar = document.getElementById('swLockBar');
    if (lockBar) lockBar.classList.toggle('hidden', unlock);
  }

  function swSubjectKey(q) {
    return String(q?.sourceSubject || state.subjects?.[0] || '').toLowerCase();
  }

  function swNeedsAssessment(q) {
    return Boolean(q && !state.reviewMode && state.mode === 'showworking' &&
      SW_SUBJECTS.includes(swSubjectKey(q)) &&
      !state.swAssessments.has(q) && state.answers[state.currentIndex] == null);
  }

  function renderSWPanel(q) {
    const needed = swNeedsAssessment(q);
    const stored = state.mode === 'showworking' && !state.reviewMode ? state.swAssessments.get(q) : null;
    const panel = document.getElementById('showWorkingPanel');
    const result = document.getElementById('swResult');
    const credits = document.getElementById('swCredits');
    if (credits) credits.textContent = getSWCredits() + ' snaps left';
    if (result) result.classList.add('hidden');
    const showResult = Boolean(stored?.working && !stored.dismissed);
    for (const id of ['swSnapBtn','swGalleryBtn']) document.getElementById(id)?.classList.toggle('hidden', !needed);
    if (panel) panel.classList.toggle('hidden', !(needed || showResult));
    if (showResult) showSWResult(stored.working, stored.raw);
    lockOptionsUntilWorking(!needed);
  }

  async function triggerSWSnap(gallery = false) {
    if (swBusy || !swNeedsAssessment(state.currentQuestions[state.currentIndex])) return;
    if (!checkAccess()) { showPaywall('feature'); return; }
    if (!snapToken()) {
      alert('Snaps are linked to your pass. If you paid on another phone, tap "Restore access" on the payment screen to use your snaps here.');
      return;
    }
    // Open the camera straight away (browsers only allow it from the tap
    // itself); the server makes the final check when the photo is sent.
    if (getSWCredits() > 0) { document.getElementById(gallery ? 'swGalleryInput' : 'swFileInput')?.click(); syncSWCredits(); return; }
    const left = await syncSWCredits();
    if (left > 0) { alert(`You have ${left} snaps — tap Snap again.`); return; }
    showSWTopUp();
  }

  // Out of snaps: offer the ₦500 top-up. (It used to reuse an
  // 'exitConfirmModal' that this page doesn't have, so nothing appeared.)
  function showSWTopUp() {
    document.getElementById('swTopUpOverlay')?.remove();
    const overlay = document.createElement('div');
    overlay.id = 'swTopUpOverlay';
    overlay.style.cssText = `position:fixed; inset:0; background:rgba(5,10,20,.72); display:flex; align-items:center;
      justify-content:center; z-index:10000; padding:1rem; font-family:var(--sans,sans-serif);`;
    overlay.innerHTML = `
      <div style="background:#0a1628; border:1.5px solid var(--gold,#d4af37); border-radius:14px; padding:1.6rem 1.4rem;
                  max-width:340px; width:100%; text-align:center; box-shadow:0 10px 40px rgba(0,0,0,.5);">
        <div style="font-size:2rem;">📸</div>
        <h3 style="margin:.4rem 0; color:#fff; font-size:1.05rem;">You've used all your snaps</h3>
        <p style="margin:0 0 1.1rem; color:var(--text-dim,#9aa5b1); font-size:.88rem; line-height:1.45;">
          Get 10 more Show Working snaps for ₦500. They're added to your pass, on every phone it's on.</p>
        <div style="display:flex; gap:.6rem;">
          <button id="swTopUpNo" style="flex:1; padding:.65rem; border-radius:9px; border:1.5px solid #26344a; background:transparent; color:#fff; font-weight:600;">Not now</button>
          <button id="swTopUpYes" style="flex:1; padding:.65rem; border-radius:9px; border:none; background:var(--gold,#d4af37); color:#0a1628; font-weight:700;">Top up — ₦500</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    overlay.querySelector('#swTopUpNo').addEventListener('click', () => overlay.remove());
    overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });
    overlay.querySelector('#swTopUpYes').addEventListener('click', () => { overlay.remove(); handleSWTopUpPayment(); });
  }

  async function handleSWTopUpPayment() {
    const email = await getEmailViaModal();
    if (!email) return; // cancelled
    const handler = window.PaystackPop.setup({
      key: PAYSTACK_KEY,
      email,
      amount: 50000, // ₦500 in kobo
      currency: 'NGN',
      ref: 'SW-TOPUP-' + Date.now(),
      metadata: { custom_fields: [
        { display_name: 'Product', variable_name: 'product', value: 'Show Working Top-up 10 snaps' },
        // The server tells this ₦500 apart from Holiday Hub's ₦500 by app.
        { display_name: 'App', variable_name: 'app', value: 'My JAMB App' },
      ]},
      onClose() {},
      callback(response) {
        (async () => {
          const res = await fetch(API_BASE + '/api/verify-payment', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ reference: response.reference, snapToken: snapToken() })
          }).catch(() => null);
          const data = res ? await res.json().catch(() => ({})) : {};
          if (!res || !res.ok || !data.verified) {
            alert('We could not confirm this payment yet. If you were charged, please contact support with reference: ' + response.reference);
            return;
          }
          const addCredits = data.credits || 10;
          if (data.snapToken && !loadPref(SK_SNAP_TOKEN) && data.snapToken !== snapToken()) savePref(SK_SNAP_TOKEN, data.snapToken);
          if (typeof data.snapsLeft === 'number') setSWLeft(data.snapsLeft);
          alert(`✅ ${addCredits} snaps added! You now have ${getSWCredits()} snaps for your pass.`);
        })();
      }
    });
    handler.openIframe();
  }

  let swBusy = false;
  async function handleSWFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || swBusy) return;
    const q = state.currentQuestions[state.currentIndex];
    if (!swNeedsAssessment(q)) return;
    swBusy = true;
    try {
      if (file.size > 25 * 1024 * 1024) throw Error('Choose a photo smaller than 25 MB.');
      const photo = await compressForSW(file);
      if (state.currentQuestions[state.currentIndex] !== q) return;
      if (await confirmSWPhoto(photo) && state.currentQuestions[state.currentIndex] === q) await sendWorkingToMark(photo);
    } catch(err) { alert(err.message || 'Could not process image. Please try again.'); }
    finally { swBusy = false; }
  }

  function confirmSWPhoto(photo) {
    return new Promise(resolve => {
      const dialog = document.createElement('dialog');
      dialog.style.cssText = 'max-width:min(92vw,460px);width:100%;border:0;border-radius:16px;padding:16px;color:inherit;background:var(--card-bg,#fff)';
      dialog.innerHTML = '<h3>Review your working</h3><p>Make sure every step is readable. Submitting uses one snap if successfully assessed.</p><img alt="Your working preview" style="width:100%;max-height:55vh;object-fit:contain"><div style="display:flex;gap:12px;margin-top:12px"><button type="button">Retake</button><button type="button">Submit working</button></div>';
      dialog.querySelector('img').src = 'data:image/jpeg;base64,' + photo.base64;
      const finish = value => { dialog.close(); dialog.remove(); resolve(value); };
      const buttons = dialog.querySelectorAll('button');
      buttons[0].onclick = () => finish(false);
      buttons[1].onclick = () => finish(true);
      dialog.addEventListener('cancel', e => { e.preventDefault(); finish(false); });
      document.body.append(dialog);
      dialog.showModal();
    });
  }

  async function compressForSW(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      if (Math.min(img.naturalWidth,img.naturalHeight) < 320) throw Error('Photo is too small. Take a clearer photo.');
      const scale = Math.min(1, 1800 / Math.max(img.naturalWidth,img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(img,0,0,canvas.width,canvas.height);
      for (const quality of [0.9,0.8,0.7,0.6,0.5]) {
        const base64 = canvas.toDataURL('image/jpeg',quality).split(',')[1];
        if (base64 && base64.length <= 1300000) return {base64,mediaType:'image/jpeg'};
      }
      throw Error('Photo is too detailed to upload. Crop to your working and try again.');
    } finally { URL.revokeObjectURL(url); }
  }

  async function sendWorkingToMark({ base64, mediaType }) {
    const q = state.currentQuestions[state.currentIndex];
    if (!q) return;
    const proc = document.getElementById('swProcessing');
    const subjectKey = swSubjectKey(q);
    const assessments = state.swAssessments;
    const payload = JSON.stringify({
      snapToken: snapToken(), mode:'working', image:base64, mediaType,
      question:q.question, options:q.options, answer:q.answer,
      subject:SW_SUBJECTS_LBL[subjectKey] || state.subject
    });
    const started = Date.now();
    // Warn only while an assessment is unresolved; never persist the photo.
    const warnBeforeUnload = event => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warnBeforeUnload);
    try {
    while (state.swAssessments === assessments && state.currentQuestions[state.currentIndex] === q && swNeedsAssessment(q)) {
      if (proc) {
        proc.classList.remove('hidden');
        const sub = proc.querySelector('.sw-processing-sub');
        if (sub) sub.textContent = 'Uploading your photo and checking each step. This may take a minute.';
      }
      let retryMessage = '';
      try {
        const res = await fetch(SNAP_API_URL, {
          method:'POST', headers:{'Content-Type':'application/json'},
          body:payload, signal:AbortSignal.timeout(90000)
        });
        const data = await res.json().catch(()=>({}));
        if (typeof data.snapsLeft === 'number') setSWLeft(data.snapsLeft);
        if (res.ok && data.working) {
          if (state.swAssessments === assessments) {
            assessments.set(q, {working:data.working, raw:data, dismissed:false});
            if (!state.reviewMode && el.quizScreen?.classList.contains('active')) saveActivePaper();
            if (!state.reviewMode && state.currentQuestions[state.currentIndex] === q && el.quizScreen?.classList.contains('active')) showSWResult(data.working,data);
          }
          return;
        }
        if (data.code === 'NO_SNAPS') { showSWTopUp(); return; }
        if (data.code === 'NO_PASS') { alert(data.error || 'Restore your pass to use snaps.'); return; }
        if (data.code === 'RETAKE_IMAGE') { alert(data.error || 'Please take a clearer photo.'); return; }
        if (data.code?.startsWith('STAGING_')) { alert(data.error || 'Staging assessment unavailable.'); return; }
        if (res.status === 409 || res.status >= 500 || !data.error) retryMessage = data.error || 'Assessment could not be confirmed.';
        else { alert(data.error); return; }
      } catch { retryMessage = 'Connection interrupted. Your assessment may still be processing.'; }
      finally { if (proc) proc.classList.add('hidden'); }
      if (state.currentQuestions[state.currentIndex] !== q || Date.now()-started > 15*60*1000) return;
      if (!confirm(retryMessage + '\n\nRetry the exact same photo? This avoids another deduction for an already completed assessment. If you cancel, your balance will be checked again.')) {
        void syncSWCredits();
        return;
      }
      await new Promise(resolve=>setTimeout(resolve,3000));
    }
    } finally {
      window.removeEventListener('beforeunload', warnBeforeUnload);
      if (proc) proc.classList.add('hidden');
      // Reconcile abandoned reservations when connectivity permits.
      if (state.currentQuestions[state.currentIndex] !== q) void syncSWCredits().catch(()=>{});
    }
  }

  function showSWResult(parsed, rawData) {
    const swResult = document.getElementById('swResult');
    const swResultHead = document.getElementById('swResultHead');
    const swResultFeedback = document.getElementById('swResultFeedback');
    const swResultSteps = document.getElementById('swResultSteps');
    if (!swResult) return;

    const correct = parsed?.workingCorrect ?? (rawData?.percent >= 50);
    const feedback = parsed?.feedback || rawData?.feedback || 'Working reviewed.';
    const hint     = parsed?.hint || '';
    const steps    = parsed?.steps || rawData?.breakdown || [];

    swResultHead.innerHTML = correct
      ? '<span class="sw-correct">✓ Good working method!</span>'
      : '<span class="sw-wrong">✗ Check your working — see feedback below</span>';

    swResultFeedback.textContent = feedback;

    swResultSteps.innerHTML = '';
    if (steps.length) {
      swResultSteps.innerHTML = steps.map(s => `
        <div class="sw-step ${s.correct||s.awarded>0 ? 'sw-step-ok' : 'sw-step-err'}">
          <span class="sw-step-icon">${s.correct||s.awarded>0 ? '✓' : '✗'}</span>
          <div class="sw-step-body">
            <div class="sw-step-desc">${escHtml(s.step||s.point||'')}</div>
            ${s.comment ? `<div class="sw-step-comment">${escHtml(s.comment)}</div>` : ''}
          </div>
        </div>`).join('');
    }

    if (hint) {
      swResultFeedback.innerHTML += `<div class="sw-hint">💡 ${escHtml(hint)}</div>`;
    }

    swResult.classList.remove('hidden');
    for (const id of ['swSnapBtn','swGalleryBtn']) document.getElementById(id)?.classList.add('hidden');
    lockOptionsUntilWorking(true);
    const lockBar = document.getElementById('swLockBar');
    if (lockBar) lockBar.classList.add('hidden');

    // Update credits badge
    const swCredits = document.getElementById('swCredits');
    if (swCredits) swCredits.textContent = getSWCredits() + ' snaps left';
  }

  function swProceed() {
    // Hide feedback only after assessment; keep completion on revisit.
    const entry = state.swAssessments.get(state.currentQuestions[state.currentIndex]);
    if (!entry) return;
    entry.dismissed = true;
    // Hide the panel and let student select answer
    const swPanel = document.getElementById('showWorkingPanel');
    if (swPanel) swPanel.classList.add('hidden');
    lockOptionsUntilWorking(true);
  }

  // Inline onclick="..." attributes (in index.html) can only see truly
  // global functions — anything defined inside this closure is invisible to
  // them. Exposing defensively here since My Exams App had this exact bug.
  window.showPaywall       = showPaywall;
  window.handleJambPayment = handleJambPayment;

  // Called here, at the very end, so every const declared anywhere in this
  // file (like CROSSSELL_MSGS) has already been initialized by the time
  // init() and anything it calls actually runs. Calling init() earlier in
  // the file caused "Cannot access 'CROSSSELL_MSGS' before initialization".
  async function prepareContent(subjects, label) {
    return JambContent.run(label, () => JambContent.ensure(subjects));
  }
  window.addEventListener('jamb-offline-status', refreshSavedSubjectLabels);
  window.addEventListener('jamb-content-loaded', () => {
    normalizePassageBank(QUESTION_BANK);
    repeatIndex = null;
    for (const subject of Object.keys(trapCache)) delete trapCache[subject];
  });
  // Login and home navigation must never depend on a network manifest request.
  // Prepare content only when a student selects a resource.
  init();
  JambContent.ready().then(() => {
    populateSubjects();
  }).catch(() => {
    // Offline/slow networks must not block student login.
  });

  // Offline support (see sw.js). Only over http(s): service workers don't
  // run from file:// and need a secure origin, which GitHub Pages is.
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
        .then(registration => {
          let announced = false;
          const announce = () => {
            if (announced || !navigator.serviceWorker.controller) return;
            announced = true;
            showInfoToast('App update ready. After finishing your session, close all Better Scores tabs and reopen the app.');
          };
          if (registration.waiting) announce();
          registration.addEventListener('updatefound', () => {
            const worker = registration.installing;
            worker?.addEventListener('statechange', () => {
              if (worker.state === 'installed' && registration.waiting) announce();
            });
          });
          return registration.update().catch(() => {});
        }).catch(() => {});
    });
    // Do not force a reload on controllerchange: an exam, challenge or
    // payment modal may be open. Normal worker activation waits for old
    // clients to close; the first visit can be claimed without reloading.

  }

})();
