# My JAMB App development handoff

Snapshot dated 30 November 2026. Repository: `editoby1-bit/MY-JAMB-APP`. Start by checking `git status --short --branch` and `git log -5 --oneline` in the checkout. Read the relevant files below before editing. For paper uploads, tagging, scoring and links into live Key Points, use the [question content workflow](QUESTION_CONTENT_WORKFLOW.md). The committed lesson arrays and manifest are the current record if a later release overtakes this snapshot.

## Where to resume

Chemistry is the current Key Points subject. Batch 7 ends at Lesson 28. See the [Batch 7 comparison preview](https://editoby1-bit.github.io/MY-JAMB-APP/key-points-review-v2.html?v=chemistry-batch7-20261130&batch=7).

| Batch | Lessons | Coverage |
| --- | --- | --- |
| 1 | 1–4 | Matter, separation, atomic structure, formulae and equations |
| 2 | 5–8 | Mole calculations, gas laws, periodicity, bonding |
| 3 | 9–12 | Water and solubility, acids and bases, salts, titration |
| 4 | 13–16 | Redox, electrolysis and cells, energetics, reaction rates |
| 5 | 17–20 | Equilibrium, hydrogen and oxygen, halogens, nitrogen |
| 6 | 21–24 | Sulfur and the Contact process, carbon, metals and sodium, calcium and cement |
| 7 | 25–28 | Aluminium, tin, first transition series and complexes, iron and steel |

For the next batch, resume at Lesson 29. Start by checking copper and the remaining metals/metal compounds objectives, then plan the move into organic chemistry against [JAMB IBASS](https://www.jamb.gov.ng/) or the [syllabus copy used for this sequence](https://schoolingng.com/wp-content/uploads/2026/10/JAMB_chemistry_Syllabus.pdf). Check earlier coverage first so the next batch builds on the general metals and transition-element lessons. Dated Chemistry papers and live question mappings remain a separate pending task.

The current content manifest reports 20 dated years for Government, Economics, Commerce, Accounting, Mathematics, English, CRS and Literature. It reports zero dated years and zero mapped live lessons for Chemistry and Physics, although the preview contains 28 and 44 lessons respectively. The 55 questions reported for each science subject are a separate existing app pool. Chemistry and Physics preview checks are authored lesson questions. Their past-question buttons show mapping-pending messages until verified links are supplied.

Other current comparison counts from the source arrays are Government 17, Economics 20, Commerce 54, Accounting 24 (inline in the comparison page), Mathematics 29, English 21, CRS 36 and Literature 51. Use the topic source and manifest to establish student-app availability. Existing dated coverage and quality audits in [docs](./) include Mathematics, Economics diagrams, CRS and Literature. Check their dates before using them as release status.

## Which files to edit

| Area | Entry points and source of truth |
| --- | --- |
| App shell, student study tools, and visual styling | [index.html](../index.html), [app.js](../app.js), [styles.css](../styles.css) |
| Normal lesson comparison and subject/batch selection | [key-points-review-v2.html](../key-points-review-v2.html), [key-points-preview-shared.js](../key-points-preview-shared.js). The old `key-points-review.html` redirects here. Use the current comparison page for new work. |
| Chemistry lesson content and diagram definitions | [key-points-review-chemistry.js](../key-points-review-chemistry.js). This file feeds both previews. Data are in curriculum order, with stable lesson IDs. |
| Lightweight public Chemistry preview | [chemistry-key-points-batches-1-3.html](../chemistry-key-points-batches-1-3.html). The historical filename is a working URL. GitHub Pages expands its includes and it shows the latest batch by default. |
| Separate private Chemistry preview | Existing [Chemistry review site](https://my-jamb-chemistry-review.petitedrum32.chatgpt.site/), project `appgprj_6b0c12116ea8819180c6e4727d6e43a6`. Its source lives in a separate repository. Export it from this repo and publish to the existing project. |
| Other subject previews | `key-points-review-<subject>.js`, with common Government source in `key-points-review-data.js`. Accounting comparison lessons are inline. Locate the renderer/diagram file before editing subject-specific lessons. |
| Dated papers and live lesson mappings | [past-questions](../past-questions), [teach](../teach), [booklet](../booklet), and [content-manifest.json](../content-manifest.json). `TEACH_ME[subject]` stores prepared explanations. `TEACH_TOPICS[subject].lessons` stores live lessons and `.of` maps question keys to lesson IDs. |
| Offline preparation and cache behaviour | [content-loader.js](../content-loader.js), [sw.js](../sw.js), and [CONTENT-LOADING.md](../CONTENT-LOADING.md). Live AI, payments and other backend features use the existing external services. |

## Teaching and editorial standards

1. Continue one four-lesson batch at a time in syllabus order for Chemistry. Preserve lesson IDs and numbering. Keep a batch visible in the selector and make the current subject prominent when publishing its preview. Review against the current UTME syllabus before claiming full coverage.
2. Follow the Government lesson model. Start with a familiar illustration or situation, define the concept in clear secondary-school language, then explain how it works. Add features, comparisons, merits/demerits, and uses where they teach the topic. Explain why an answer is correct and what a misleading clue actually measures.
3. Use at least two worked examples in each numbered teaching section for new Chemistry batches. Include straightforward early illustrations and multi-step problems inside the teaching sections. Reserve the closing `CHALLENGE EXAMPLES` section for two further applications that combine ideas from the lesson. Use sequential `Example (i)`, `Example (ii)` labels. Put `Solution` on its own line for Chemistry, Physics, Mathematics, Economics and Commerce. Use `Answer` for non-science subjects such as English, CRS and Literature. Use a blank line after the preceding solution and before the next example or section. State a formula and identify units before substituting numbers. Separate calculation steps onto lines.
4. Draw a precise figure where it assists the teaching point or solution. Place it next to the sentence or example that calls for it. If a stem says “above” or “below”, the rendered order must match. Name axes and their units, important coordinates, parts and intersections. Check labels, diagrams, values and stems together on mobile. Redraw weak scans without changing the underlying question. For Chemistry, the figure data use an exact and unique `anchor` in `new.body`, plus a labelled SVG and a caption. Put figure anchors outside the question/solution card unless the renderer explicitly supports diagrams inside it.
5. Close with five quick checks, a practice connection, and the practice cards. Chemistry quick checks use `QUICK UNDERSTANDING CHECK` followed by numbered `Question? Answer: ...` lines so the renderer can reveal them. Keep colour-coded example and solution panels consistent in both previews. “Guided Walkthrough” uses its separate styling. Keep the student-app and approved preview controls aligned when graduating a subject, including the top subject and topic selectors and the practice cards.
6. Map past questions only after checking the question text, options, supplied key, and source paper. Keep repeated occurrences and their source years intact. In the 2012–2014 papers, retain the established Q1 omission and the original numbering. Repeated or related items need a reviewed grouping; two questions in the same topic are not necessarily repeats.
7. Apply special-segment rulings consistently. One clearly correct answer returns to ordinary practice. When choices are close and one is better supported, use Exam Traps only if the tempting alternative and reason are documented. Genuinely correct alternatives may use `alsoAccept`. Defective options may use `noanswer`. A source-key error needs evidence and a clear explanation. Leave genuinely unresolved cases provisional with `reviewPending`. Keep the original source key and stable paper ID available for audit. See [CONTENT-LOADING.md](../CONTENT-LOADING.md) for its current data fields.

## How to ship the next Chemistry batch

1. Write the next four objects in `key-points-review-chemistry.js`. Follow the latest batch shape, with `id`, `title`, `body`, derived `new` and `old` entries, and `revised: true`. Add any matching entries under `CHEMISTRY_PREVIEW_FIGURES`. Preserve the earlier lessons and mappings.
2. In `key-points-review-v2.html`, advance the Chemistry count and banner and give the Chemistry script a new version query. Update the “Chemistry Key Points Preview” card subtitle in `index.html`. The drop-down groups four lessons at a time. `?batch=7` selects the first lesson in that batch, and `?lesson=26` can open a single lesson directly. Changing batches within the page updates the selection without a full reload.
3. Run `node tests/chemistry-preview-release.cjs` and `git diff --check`. Serve the repository and open the normal comparison preview at phone and desktop widths. Verify every lesson opens, the examples render as separate cards, the diagrams appear at the intended points, and the five quick answers reveal and advance. Try switching from an older batch and back and using the browser back button. Check that the default selection and dashboard shortcut open the latest batch. The focused static test guards lesson IDs, card structure, quick-check syntax, diagram anchors and selector counts. Read the lesson and recalculate worked answers as a separate review.
4. Publish the verified Git change to the existing GitHub Pages branch, typically `main` during this preview workflow. Recheck the remote head before updating it so concurrent changes are not overwritten. Wait for the Pages build. Test the public comparison URL with the current version and batch query and confirm the released script matches the checked-in file. The lightweight public preview is built by GitHub Pages from the same lesson data via Jekyll includes. The main app’s regular Key Points page reads its own live topic mappings.
5. Update the existing private review site as well. Open its existing source checkout with fresh repository access from the hosting service. From this repository, export the exact reviewed source into the separate static checkout:

   ```sh
   node tools/export-chemistry-preview.cjs /absolute/path/to/chemistry-review-site/dist/index.html
   ```

   The export embeds the Chemistry data and shared renderer and takes styling from the comparison page. The site manifest points to `dist`. Commit and push the matching source, package and publish the version to the existing project, and wait for success. Retain its private audience. Keep access tokens out of the repo, logs and docs. Report publication and browser checks accurately when sign-in prevents a post-publish browser check.
6. Update the handoff’s resume point for each approved or released batch. Report the lesson range, preview links, and any mapping, test, or publication work still pending.

## Live imports, offline behaviour and verification

- Update `past-questions/` and `teach/` together for dated question imports. Preserve existing source identifiers. Use the stable `teachKey` when supplied, and preserve compatibility with older wording/options keys. Keep explanations, mappings, diagrams and annotations in the same change.
- Regenerate the content manifest with `node tools/build-content-manifest.cjs` when changing packaged papers, explanations, live topics, booklet annotations or referenced images. Preview-only lesson changes do not feed those live package hashes.
- Keep downloads scoped to the requested subject or exam combo. Use the small corner progress indicator and explain that content is downloaded and saved when practice or an exam starts. Leave verified saved content usable after a shell refresh. A stale or missing preview response must not render the dashboard in place of the lesson. The standalone Chemistry preview exists because the comparison page loads all subjects and early cache behaviour made review unreliable on phones.
- Long-press highlighting should open the toolbar promptly, save highlights and show the onboarding hint once. Test from a fresh profile as well as a profile that has already dismissed the hint. When touching this area, verify in the target surface rather than inferring support from another preview.
- Use `node tests/topic-practice-verdicts.cjs` and `node tests/crs-preview-release.cjs` for their focused checks. Browser coverage includes `tests/content-loading.cjs`, `tests/offline-status.cjs`, `tests/commerce-content.cjs` and `tests/crs-content.cjs`. See [CONTENT-LOADING.md](../CONTENT-LOADING.md) for the Playwright and Chromium requirements, local URL, and environment overrides. Do not infer app-wide verification from a subject preview smoke test.
