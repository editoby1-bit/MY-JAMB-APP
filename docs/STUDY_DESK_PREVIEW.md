# My Exams App · UTME design preview · 13 December 2026

Branch `design-study-desk-preview` started from `aa4a02c`. This revision builds on the first design at `d3f98ff` and brings in Biology Batch 21 from `d2f9152`, including the matching manifest and review script version. Keep the public GitHub Pages app on main pending owner review.

## What to review

- The open book and star, illustrated campus and twelve subject drawings belong to My Exams App. The Nigeria selector and countdown carry the UTME 2027 details. See [JAMB announcements](https://jamb.gov.ng/news) for the 15–25 March window. The countdown targets the first day, with a reminder to check the individual slip. Update the dates and labels together for the next cycle.
- Quick practice sets ten mixed questions. A subject shortcut also preselects that subject. The mock preset selects English plus three editable subjects, 180 questions and 120 minutes. Both routes wait for Start. Full setup, Key Points, both lesson reviews, four collections, games, class, community and challenges remain accessible. The other exam workspace is linked from exam details.
- The daily goal defaults to 20 answered questions. It uses Nigerian calendar days and saved sessions on this device. New results store a timestamp and subject keys alongside the existing fields. Legacy results stay in history and score summaries. The daily count skips ambiguous older date strings. Recent subjects move forward after English.
- Storage keys for existing profiles, billing identifiers, prices, question scoring and the general disclaimer remain intact. The previous preview fixed manual submission being labelled a timeout. A subject download now leaves focus in the active panel.
- The private review build uses separate browser storage, blocks production API calls and disables checkout, code redemption and restoration. It expands the Chemistry page's Jekyll includes. Only deploy the repository files to GitHub Pages.

## Verification and next steps

- Chromium checks covered 320, 360, 390, 620 and 820 CSS pixels and desktop, switching students, exam dates, daily goals, Physics practice and feedback, duplicate subjects, a four-subject timed mock and refresh at question 101. The timer, answer and position survived. Checked Key Points, all four collections, games, school and pass dialogs including keyboard dismissal.
- Checked all 671 files against manifest lengths and SHA-256 in the branch and packaged preview. The six Node checks passed for the offline shell, study plan, inline practice verdicts and Biology, Chemistry and CRS previews. No full automated browser suite, disconnected-device run, payment, remote AI or multiplayer transaction was tested.
- Collect design feedback, check main for further updates and rerun release checks before any public rollout. No public release was authorised for this design.
