// UTME dates use Nigerian civil days, even for students studying abroad.
const StudyPlan = (() => {
  const day = 86400000;
  const nigeriaDay = now => Math.floor((now + 3600000) / day);
  function countdown(now, start, end) {
    const remaining = Date.parse(start) / day - nigeriaDay(now);
    if (remaining > 0) return remaining.toLocaleString('en-NG') +
      (remaining === 1 ? ' day' : ' days') + ' to UTME ' + start.slice(0, 4);
    if (nigeriaDay(now) <= Date.parse(end) / day) return 'UTME is in progress';
    return 'UTME ' + start.slice(0, 4) + ' has ended';
  }
  function answered(history, now) {
    // Older sessions have only a locale-specific display date. Don't guess
    // whether e.g. 3/4 meant March or April when calculating a day's total.
    return history.reduce((sum, result) => {
      if (nigeriaDay(result.completedAt) !== nigeriaDay(now)) return sum;
      return sum + Math.max(0, result.total - result.skipped);
    }, 0);
  }
  function reviewIndex(questions, answers, isCorrect) {
    // Prioritise an attempted mistake over a skip. Only suggest a question
    // where the student can read an explanation that has been reviewed.
    let skipped = -1;
    for (const [i, question] of questions.entries()) {
      if (question.reviewPending || typeof question.explanation !== 'string' || !question.explanation.trim()) continue;
      if (answers[i] == null) {
        if (skipped < 0) skipped = i;
      } else if (!isCorrect(question, answers[i])) return i;
    }
    return skipped;
  }
  return { countdown, answered, reviewIndex };
})();
