// Use the approved lesson source for both Key Points and the previews.
window.TEACH_TOPICS ||= {};
window.TEACH_TOPICS.physics = {
  lessons: Object.fromEntries(window.PHYSICS_REVIEW_LESSONS.map(lesson => [
    lesson.id, { title: lesson.new.title.replace(/^\d+\.\s+/, ''), body: lesson.new.body }
  ])),
  of: {},
  repeats: {}
};
