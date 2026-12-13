# Study dashboard preview · 13 December 2026

Branch `design-study-desk-preview` starts from `aa4a02c`. Review this branch with the owner before merging. The public GitHub Pages site stays on main.

- A new dashboard, mobile navigation, profile menu and campus illustration use the existing student, lesson and question handlers. Practice and single subject are selected initially. Students still choose the subject.
- All four study collections, games, community, class, challenges, both lesson reviews, paid access, session history and My Exams remain available. Challenge a friend appears after saving a student name. Switching student and clearing history are in the profile menu.
- The Submit Test click handler now passes false to the timeout flag. The countdown still passes true. This fixes the timeout label on manual submissions. Questions, scoring, access rules and the general disclaimer are unchanged.
- The private review copy uses its own browser storage. Its HTML blocks requests to the production API and payments, and the Chemistry page has its Jekyll includes expanded. Those packaging choices apply only to the review host. For GitHub Pages use the branch files directly. Do not copy the hosted build over the repository.
- Chromium checks included desktop, 820, 390 and 320 CSS pixel views, student switching, Physics practice, answer feedback, results, review, a timed four-subject session, exam restoration on reload, study panels and the two lesson preview links. No live transaction or account change was tested.
- All 671 manifest entries were checked by SHA-256. Run `node tests/desk-shell.cjs` for the offline shell simulation. The Biology, Chemistry and CRS preview release checks and inline topic verdict test passed. The full automated browser suites and a disconnected-device run remain for release testing.
- Next, collect the owner's design edits, reconcile with the latest main and repeat the full release checks before public rollout. No question manifest rebuild is needed for presentation changes.
