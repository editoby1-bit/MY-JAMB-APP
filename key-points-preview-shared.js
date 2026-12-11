const previewBatchSize = 4;
const previewBatchSubjects = new Set(['chemistry', 'biology']);
function populatePreviewBatchLinks() {
  const nav = document.getElementById('chemistryBatchLinks');
  nav.hidden = !previewBatchSubjects.has(currentSubject);
  nav.setAttribute('aria-label', currentSubject === 'biology' ? 'Biology batches' : 'Chemistry batches');
  nav.replaceChildren();
  if (nav.hidden) return;
  const batchCount = Math.ceil(lessons.length / previewBatchSize);
  for (let batch = 1; batch <= batchCount; batch++) {
    const link = document.createElement('a');
    const target = new URL(location.href);
    target.searchParams.delete('lesson');
    if (currentSubject === 'biology' || target.searchParams.has('subject')) {
      target.searchParams.set('subject', currentSubject);
    }
    target.searchParams.set('batch', batch);
    link.href = target;
    link.dataset.batch = batch;
    link.textContent = 'Batch ' + batch;
    link.addEventListener('click', event => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (location.href !== link.href) history.pushState(null, '', link.href);
      if (currentSubject === 'biology') selectRequestedLesson();
      else sel.value = String((batch - 1) * previewBatchSize);
      sel.dispatchEvent(new Event('change'));
    });
    nav.appendChild(link);
  }
}
function populateLessonOptions() {
  sel.replaceChildren();
  if (currentSubject === 'biology' && window.BIOLOGY_CURRICULUM) {
    const indexById = new Map(lessons.map((lesson, index) => [lesson.id, index]));
    for (const section of window.BIOLOGY_CURRICULUM) {
      const group = document.createElement('optgroup');
      group.label = section.id + '. ' + section.title;
      for (const { lessonIds } of section.topics) {
        for (const id of lessonIds) {
          const index = indexById.get(id);
          if (index === undefined) continue;
          const option = document.createElement('option');
          option.value = index;
          option.textContent = (index + 1) + '. ' + lessons[index].new.title;
          group.appendChild(option);
        }
      }
      sel.appendChild(group);
    }
    return;
  }
  const usesBatches = previewBatchSubjects.has(currentSubject);
  const usesLessonNumbers = ['mathematics', 'crs', 'english', 'literature', 'physics', 'chemistry', 'biology'].includes(currentSubject);
  let group = sel;
  lessons.forEach((lesson, index) => {
    if (usesBatches && index % previewBatchSize === 0) {
      const batch = index / previewBatchSize + 1;
      const last = Math.min(index + previewBatchSize, lessons.length);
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
  if (previewBatchSubjects.has(currentSubject)) {
    const lastBatch = Math.ceil(lessons.length / previewBatchSize);
    const batch = params.get('batch') || (currentSubject === 'biology' ? '1' : String(lastBatch));
    if (!/^[1-9]\d*$/.test(batch) || Number(batch) > lastBatch || (requested && (requested.startsWith(currentSubject + '-') || /^\d+$/.test(requested)))) {
      document.getElementById('newText').textContent = 'The requested lesson or batch could not load. Choose a published batch or reload the preview.';
      sel.selectedIndex = -1;
      return;
    }
    sel.value = String((Number(batch) - 1) * previewBatchSize);
    return;
  }
  sel.value = '0';
}
function markCurrentPreviewBatch() {
  const currentBatch = sel.value === '' ? 0 : Math.floor(Number(sel.value) / previewBatchSize) + 1;
  for (const link of document.querySelectorAll('#chemistryBatchLinks a')) {
    if (Number(link.dataset.batch) === currentBatch) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
}

window.addEventListener('popstate', () => {
  if (!previewBatchSubjects.has(currentSubject)) return;
  selectRequestedLesson();
  sel.dispatchEvent(new Event('change'));
});

function sciencePreviewUnderstandingCheck(lesson) {
  const panel = document.getElementById('practicePanel');
  const subject = currentSubject[0].toUpperCase() + currentSubject.slice(1);
  renderScienceUnderstandingCheck(panel, subject,
    scienceQuickCheckItems(lesson.new.body), () => panel.classList.add('hidden'));
}

function escapePractice(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
}
