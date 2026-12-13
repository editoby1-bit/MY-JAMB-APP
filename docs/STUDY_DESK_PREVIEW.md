# Better Scores · UTME design preview · 13 December 2026

Branch `design-study-desk-preview` started from `aa4a02c`. The previous revision at `16c9dc0` includes Biology Batch 21 from `d2f9152`, including the matching manifest and review script version. Keep the public GitHub Pages app on main pending owner review.

## What to review

- The Better Scores wordmark pairs a B with a gold tick. The campus and twelve subject drawings carry over from the previous preview. The Nigeria selector and countdown carry the UTME 2027 details. See [JAMB announcements](https://jamb.gov.ng/news) for the 15–25 March window. The countdown targets the first day, with a reminder to check the individual slip. Update the dates and labels together for the next cycle.
- Quick practice sets ten mixed questions. A subject shortcut also preselects that subject. The mock preset selects English plus three editable subjects, 180 questions and 120 minutes. Both routes wait for Start. Full setup, Key Points, both lesson reviews, four collections, games, class, community and challenges remain accessible. The other exam workspace is linked from exam details.
- The daily goal defaults to 20 answered questions. It uses Nigerian calendar days and saved sessions on this device. New results store a timestamp and subject keys alongside the existing fields. Legacy results stay in history and score summaries. The daily count skips ambiguous older date strings. Recent subjects move forward after English.
- Storage keys for existing profiles, billing identifiers, prices, question scoring and the general disclaimer remain intact. The previous preview fixed manual submission being labelled a timeout. A subject download now leaves focus in the active panel.
- The private review build uses separate browser storage, blocks production API calls and disables checkout, code redemption and restoration. It expands the Chemistry page's Jekyll includes. Only deploy the repository files to GitHub Pages.

## Better Scores revision

- The guest headline is “Understand more. Score higher.” Students with saved names still see a personal greeting. The name is updated in the dashboard, quiz, results, share copy, exam details, browser icon and lesson return links. Keep the existing repository and preview addresses. The linked external exams workspace, support email and billing identifiers remain separate launch decisions. No registration or trademark clearance has been completed.
- The results shortcut opens an explained mistake before a skipped question. It follows the existing score rules and paper numbering. The review screen now returns to recorded results without saving another attempt.
- This revision was checked in Chromium on desktop and at 390 CSS pixels. A Physics session with question 1 skipped and question 2 incorrect opened the correct explanation. Two reviews left one saved session and one answered question. The study plan test now covers the review priority and duplicate submission guard. The same six Node checks and all 671 content hashes passed for this revision.

## Earlier verification and next steps

- Chromium checks covered 320, 360, 390, 620 and 820 CSS pixels and desktop, switching students, exam dates, daily goals, Physics practice and feedback, duplicate subjects, a four-subject timed mock and refresh at question 101. The timer, answer and position survived. Checked Key Points, all four collections, games, school and pass dialogs including keyboard dismissal.
- Checked all 671 files against manifest lengths and SHA-256 in the branch and packaged preview. The six Node checks passed for the offline shell, study plan, inline practice verdicts and Biology, Chemistry and CRS previews. No full automated browser suite, disconnected-device run, payment, remote AI or multiplayer transaction was tested.
- Collect design feedback, check main for further updates and rerun release checks before any public rollout. No public release was authorised for this design.
