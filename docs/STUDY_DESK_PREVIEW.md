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

## Take Flight · alternative preview · 13 December 2026

- Branch `design-better-scores-flight` starts at `1097be8`. The original preview on `design-study-desk-preview` stays available. Keep both designs off main until review.
- The new guest line reads “Understand more. Get Better Scores.” The larger wordmark stays at the upper left. The custom B and folded gold plane appear in the header and browser icon. The new AI-generated illustration shows two students studying together near a campus library. The reviewed WebP is 1,922 by 818 pixels. It uses the existing offline image path.
- The plane also marks progress towards today's goal and appears on the results screen. The native progress bar supplies the position. The counter shows all answers, even after reaching the goal. No change to scoring, prices, question packages or storage keys.
- The second private build includes a review-only `compare.html` with guest views of both designs at desktop and phone sizes. It uses the same study calendar, subject art and counts without loading student data. Keep the review page and its original artwork and CSS out of the public release. The app opens directly at the root.
- Checked in Chromium at 320, 360, 390, 410, 620, 708, 820, 1080, 1220, 1440 and 1920 CSS pixels during development. Checked the drawer, returning student, practice and mock presets, results and goal marker. One Physics answer with nine skips advanced a two-question goal halfway. Changing the goal to one moved the marker to the end. Rechecked the singular label after the cache update.
- The six Node checks above passed, including new SVG reference and progress cases. All 671 manifest entries matched in the branch and preview. The offline test simulates loss of network after shell installation. No disconnected device, payment, remote AI or multiplayer test. Next step is owner review before release.
