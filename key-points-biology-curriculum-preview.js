function populateBiologyCurriculum() {
  const nav = document.getElementById('biologyCurriculum');
  const batches = document.getElementById('biologyReviewBatches');
  const batchLinks = document.getElementById('chemistryBatchLinks');
  nav.hidden = batches.hidden = currentSubject !== 'biology';
  if (nav.hidden && batchLinks.parentElement === batches) {
    document.querySelector('main.wrap').prepend(batchLinks);
  } else if (!nav.hidden && batchLinks.parentElement !== batches) {
    batches.appendChild(batchLinks);
  }
  if (nav.hidden || nav.childElementCount) return;

  const lessonById = new Map(lessons.map((lesson, index) => [lesson.id, { lesson, index }]));

  for (const section of window.BIOLOGY_CURRICULUM) {
    const sectionGroup = curriculumDisclosure(section.id + '. ' + section.title);
    sectionGroup.className = 'biology-curriculum-section';
    for (const topic of section.topics) {
      const topicGroup = curriculumDisclosure(topic.title);
      const lessonList = document.createElement('ul');

      for (const id of topic.lessonIds) {
        const entry = lessonById.get(id);
        if (!entry) continue;
        const { lesson, index } = entry;
        const item = document.createElement('li');
        const link = document.createElement('a');
        const target = new URL(location.href);
        target.searchParams.set('subject', 'biology');
        target.searchParams.delete('batch');
        target.searchParams.set('lesson', id);
        link.href = target;
        link.dataset.lessonId = id;
        link.textContent = (index + 1) + '. ' + lesson.new.title;
        link.addEventListener('click', event => {
          if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          if (location.href !== link.href) history.pushState(null, '', link.href);
          selectRequestedLesson();
          sel.dispatchEvent(new Event('change'));
          document.getElementById('grid').focus();
        });
        item.appendChild(link);
        lessonList.appendChild(item);
      }

      topicGroup.appendChild(lessonList);
      sectionGroup.appendChild(topicGroup);
    }
    nav.appendChild(sectionGroup);
  }
}

function curriculumDisclosure(title) {
  const details = document.createElement('details');
  const summary = document.createElement('summary');
  summary.textContent = title;
  details.appendChild(summary);
  return details;
}

function markCurrentBiologyCurriculumLesson(lessonId) {
  const nav = document.getElementById('biologyCurriculum');
  if (nav.hidden) return;
  const previous = nav.querySelector('[aria-current]');
  if (previous?.dataset.lessonId === lessonId) return;
  previous?.removeAttribute('aria-current');
  const current = nav.querySelector(`[data-lesson-id="${CSS.escape(lessonId || '')}"]`);
  if (!current) return;
  current.setAttribute('aria-current', 'page');
  const topic = current.closest('details');
  topic.open = true;
  topic.parentElement.open = true;
}
