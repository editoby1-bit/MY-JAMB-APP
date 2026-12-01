const chemistryBatchSize = 4;
function populateChemistryBatchLinks() {
  const nav = document.getElementById('chemistryBatchLinks');
  nav.hidden = currentSubject !== 'chemistry';
  nav.replaceChildren();
  if (nav.hidden) return;
  const batchCount = Math.ceil(lessons.length / chemistryBatchSize);
  for (let batch = 1; batch <= batchCount; batch++) {
    const link = document.createElement('a');
    const target = new URL(location.href);
    target.searchParams.delete('lesson');
    target.searchParams.set('batch', batch);
    link.href = target;
    link.dataset.batch = batch;
    link.textContent = 'Batch ' + batch;
    link.addEventListener('click', event => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (location.href !== link.href) history.pushState(null, '', link.href);
      sel.value = String((batch - 1) * chemistryBatchSize);
      sel.dispatchEvent(new Event('change'));
    });
    nav.appendChild(link);
  }
}
function populateLessonOptions() {
  sel.replaceChildren();
  const isChemistry = currentSubject === 'chemistry';
  const usesLessonNumbers = ['mathematics', 'crs', 'english', 'literature', 'physics', 'chemistry'].includes(currentSubject);
  let group = sel;
  lessons.forEach((lesson, index) => {
    if (isChemistry && index % chemistryBatchSize === 0) {
      const batch = index / chemistryBatchSize + 1;
      const last = Math.min(index + chemistryBatchSize, lessons.length);
      group = document.createElement('optgroup');
      group.label = 'Batch ' + batch + ' · Lessons ' + (index + 1) + '–' + last;
      sel.appendChild(group);
    }
    const option = document.createElement('option');
    option.value = index;
    const number = usesLessonNumbers ? (index + 1) + '. ' : '';
    const title = currentSubject === 'physics' ? lesson.new.title.replace(/^\d+\.\s+/, '') : lesson.new.title;
    option.textContent = number + title + (currentSubject === 'mathematics' ? ' · ✓ Revised' : '');
    group.appendChild(option);
  });
}
function selectRequestedLesson() {
  const params = new URLSearchParams(location.search);
  const requested = params.get('lesson');
  const requestedIndex = requested ? lessons.findIndex((lesson, index) => lesson.id === requested || String(index + 1) === requested) : -1;
  if (requestedIndex >= 0) {
    sel.value = String(requestedIndex);
    return;
  }
  if (currentSubject === 'chemistry') {
    const lastBatch = Math.ceil(lessons.length / chemistryBatchSize);
    const batch = params.get('batch') || String(lastBatch);
    if (!/^[1-9]\d*$/.test(batch) || Number(batch) > lastBatch || (requested && (requested.startsWith('chemistry-') || /^\d+$/.test(requested)))) {
      document.getElementById('newText').textContent = 'The requested Chemistry lesson or batch could not load. Reconnect and reload the preview.';
      sel.selectedIndex = -1;
      return;
    }
    sel.value = String((Number(batch) - 1) * chemistryBatchSize);
    return;
  }
  sel.value = '0';
}
function markCurrentChemistryBatch() {
  const currentBatch = sel.value === '' ? 0 : Math.floor(Number(sel.value) / chemistryBatchSize) + 1;
  for (const link of document.querySelectorAll('#chemistryBatchLinks a')) {
    if (Number(link.dataset.batch) === currentBatch) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
}

window.addEventListener('popstate', () => {
  if (currentSubject !== 'chemistry') return;
  selectRequestedLesson();
  sel.dispatchEvent(new Event('change'));
});

function physicsPreviewUnderstandingCheck(lesson) {
  const panel = document.getElementById('practicePanel');
  renderScienceUnderstandingCheck(panel, currentSubject === 'chemistry' ? 'Chemistry' : 'Physics',
    scienceQuickCheckItems(lesson.new.body), () => panel.classList.add('hidden'));
}

function escapePractice(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
}
