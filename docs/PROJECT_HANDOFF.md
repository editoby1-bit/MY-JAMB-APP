# How to build and continue My JAMB App

This is the working guide for any coding agent or developer with the [My JAMB App repository](https://github.com/editoby1-bit/MY-JAMB-APP). The root [AGENTS.md](../AGENTS.md) points here. Use the same source files and checks from any editor, chat or coding environment.

## Start from the checkout

1. Open the repository root. Run `git status --short --branch` and `git log -5 --oneline`. Read any local instructions and preserve existing user edits. Check the release branch before publishing.
2. Identify the task by where the student sees the result. Use the comparison page for lesson review, the student app for a live paper or topic-mapping change, and the standalone preview for lightweight Chemistry review. Use the file map below to trace that surface to its source.
3. Check actual coverage before choosing the next edit. In the comparison dataset, the lesson array gives the order and IDs. In live content, the manifest lists dated paper years and the topic files contain the lesson bodies and question links. Read the previous approved batch and review the syllabus objective or source paper behind the change.
4. Use the relevant procedure below and verify the same entry point a student or reviewer will open. Leave a short checkpoint after release so the next session can pick a task without relying on earlier chat.

There is no production install or build step for the GitHub Pages app. From the repository root, run `python3 -m http.server 8001` and open `/index.html` or `/key-points-review-v2.html` on that server. The lightweight public Chemistry page uses Jekyll includes. To check its standalone equivalent on a plain HTTP server, generate a self-contained HTML file with `tools/export-chemistry-preview.cjs`.

### Check coverage from source

Run this from the repo root for Chemistry. Change the subject used in the manifest lookup when checking a different live subject, and inspect that subject's review source for the comparison count.

```sh
node <<'NODE'
const fs = require('node:fs');
const vm = require('node:vm');
const { chemistry } = require('./content-manifest.json').subjects;
const context = { window: {} };
vm.runInNewContext(fs.readFileSync('key-points-review-chemistry.js', 'utf8'), context);
const lessons = context.window.CHEMISTRY_REVIEW_LESSONS;
console.log({ previewLessons: lessons.length, lastPreviewLesson: lessons.at(-1)?.title });
console.log({ datedYears: Object.keys(chemistry.years), liveLessons: chemistry.lessons });
NODE
```

## Find the source for the requested change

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

## Write or revise a Key Points lesson

1. Continue one four-lesson batch at a time in syllabus order for Chemistry. Before writing, cross-check the exact objectives against the [JAMB IBASS syllabus entry point](https://www.jamb.gov.ng/) or the [syllabus copy used for the Chemistry sequence](https://schoolingng.com/wp-content/uploads/2026/10/JAMB_chemistry_Syllabus.pdf). Preserve lesson IDs and numbering. Keep a batch visible in the selector and make the current subject prominent when publishing its preview. Review against the current UTME syllabus before claiming full coverage.
2. Follow the Government lesson model. Define each concept or group named in the lesson title in clear secondary-school language before the first worked example that uses it. When comparing groups, state the feature that separates them. Explain unfamiliar words inside the teaching text where they first appear, and use a familiar illustration to make the definition concrete. The glossary gives students a place to review those same terms. Add features, comparisons, merits/demerits, and uses where they teach the topic. Explain why an answer is correct and what a misleading clue actually measures.
3. Use at least two worked examples in each numbered teaching section for new Chemistry batches. Include straightforward early illustrations and multi-step problems inside the teaching sections. Reserve the closing `CHALLENGE EXAMPLES` section for two further applications that combine ideas from the lesson. Use sequential `Example (i)`, `Example (ii)` labels. Put `Solution` on its own line for Chemistry, Physics, Mathematics, Economics and Commerce. Use `Answer` for non-science subjects such as English, CRS and Literature. Use a blank line after the preceding solution and before the next example or section. State a formula and identify units before substituting numbers. Separate calculation steps onto lines.
4. Draw a precise figure where it assists the teaching point or solution. Place it next to the sentence or example that calls for it. If a stem says “above” or “below”, the rendered order must match. Name axes and their units, important coordinates, parts and intersections. Check labels, diagrams, values and stems together on mobile. Redraw weak scans without changing the underlying question. For Chemistry, the figure data use an exact and unique `anchor` in `new.body`, plus a labelled SVG and a caption. Put figure anchors outside the question/solution card unless the renderer explicitly supports diagrams inside it.
5. Close with five quick checks, a practice connection, and the practice cards. Chemistry quick checks use `QUICK UNDERSTANDING CHECK` followed by numbered `Question? Answer: ...` lines so the renderer can reveal them. Keep colour-coded example and solution panels consistent in both previews. “Guided Walkthrough” uses its separate styling. Keep the student-app and approved preview controls aligned when graduating a subject, including the top subject and topic selectors and the practice cards.
6. Inspect the preceding approved batch in source and in the browser. Match its structure, panel colours and interaction. Use the old panel for an actual previous lesson where one exists. For new Chemistry topics, use the established mapping-pending placeholder under `old.body`. Keep quick checks and original worked problems identifiable as lesson content when papers and verified mappings are pending.

## Import or audit past questions

Use the [question content workflow](QUESTION_CONTENT_WORKFLOW.md) for the full procedure and an existing source-to-lesson example.

1. Inventory the supplied papers against the manifest. Transcribe the requested subject and year files, keeping original numbering, options, stable IDs, diagrams and printed keys.
2. Verify the answer independently. Add the concise explanation and prepared Teach Me. Apply reviewed repeat, Exam Traps, alternate-answer or defective-key fields only where the evidence meets the corresponding rule.
3. Connect each classified question to an actual live lesson with the same lookup key in `TEACH_TOPICS[subject].of`. Check any preview bridge for the subject. Preserve existing known joins when editing a legacy wording-based key.
4. Rebuild the manifest and test the paper selector, Teach Me, Key Points, topic practice and any affected special segments and offline flow. Record missing papers, unanswered review cases and unmapped IDs in `content-review/`.

## Build and release a Chemistry batch

1. Write the next four objects in `key-points-review-chemistry.js`. Follow the latest batch shape, with `id`, `title`, `body`, derived `new` and `old` entries, and `revised: true`. Add any matching entries under `CHEMISTRY_PREVIEW_FIGURES`. Preserve the earlier lessons and mappings.
2. In `key-points-review-v2.html`, advance the Chemistry count and banner and give the Chemistry script a new version query. Update the “Chemistry Key Points Preview” card subtitle in `index.html`. The drop-down groups four lessons at a time. Pass the batch number as `?batch=N` to select its first lesson, or the printed lesson number as `?lesson=N` for a direct lesson link. Changing batches within the page updates the selection without a full reload.
3. Run `node tests/chemistry-preview-release.cjs` and `git diff --check`. Serve the repository and open the normal comparison preview at phone and desktop widths. Verify every lesson opens, the examples render as separate cards, the diagrams appear at the intended points, and the five quick answers reveal and advance. Try switching from an older batch and back and using the browser back button. Check that the default selection and dashboard shortcut open the latest batch. The focused static test guards lesson IDs, card structure, quick-check syntax, diagram anchors and selector counts. Read the lesson and recalculate worked answers as a separate review.
4. Publish the verified Git change to the existing GitHub Pages branch, typically `main` during this preview workflow. Recheck the remote head before updating it so concurrent changes are not overwritten. Wait for the Pages build. Test the public comparison URL with the current version and batch query and confirm the released script matches the checked-in file. The lightweight public preview is built by GitHub Pages from the same lesson data via Jekyll includes. The main app’s regular Key Points page reads its own live topic mappings.
5. Update the existing private review site as well. Open its existing source checkout with fresh repository access from the hosting service. From this repository, export the exact reviewed source into the separate static checkout:

   ```sh
   node tools/export-chemistry-preview.cjs /absolute/path/to/chemistry-review-site/dist/index.html
   ```

   The export embeds the Chemistry data and shared renderer and takes styling from the comparison page. The site manifest points to `dist`. Commit and push the matching source, package and publish the version to the existing project, and wait for success. Retain its private audience. Keep access tokens out of the repo, logs and docs. Report publication and browser checks accurately when sign-in prevents a post-publish browser check.
6. Record the new resume point under Release checkpoint. Report the lesson range, preview links, and any mapping, test, or publication work still pending.

## Verify the affected student flow

- Keep downloads scoped to the requested subject or exam combo. Use the small corner progress indicator and explain that content is downloaded and saved when practice or an exam starts. Leave verified saved content usable after a shell refresh. A stale or missing preview response must not render the dashboard in place of the lesson. The standalone Chemistry preview exists because the comparison page loads all subjects and early cache behaviour made review unreliable on phones.
- Long-press highlighting should open the toolbar promptly, save highlights and show the onboarding hint once. Test from a fresh profile as well as a profile that has already dismissed the hint. When touching this area, verify in the target surface rather than inferring support from another preview.
- Use `node tests/topic-practice-verdicts.cjs` and `node tests/crs-preview-release.cjs` for their focused checks. Browser coverage includes `tests/content-loading.cjs`, `tests/offline-status.cjs`, `tests/commerce-content.cjs` and `tests/crs-content.cjs`. See [CONTENT-LOADING.md](../CONTENT-LOADING.md) for the Playwright and Chromium requirements, local URL, and environment overrides. Do not infer app-wide verification from a subject preview smoke test.

## Release checkpoint

Biology Batches 1–19 are available in the [comparison preview](https://editoby1-bit.github.io/MY-JAMB-APP/key-points-review-v2.html?subject=biology&batch=19). Batch 1 covers the characteristics of life, cells, organisation, Monera and Protista. Batch 2 covers fungi, Spirogyra, bryophytes, ferns and seed plants from [IBASS Section A](https://ibass.jamb.gov.ng/assets/uploads/Biology.pdf). Batch 3 covers Hydra, flatworms, roundworms, annelids, arthropods and molluscs. Batch 4 covers bony and cartilaginous fish, amphibians, reptiles, birds and mammals. Batch 5 covers structural, functional and behavioural adaptations, including feeding, colouration, defence, termite castes, dormancy, mating displays, temperature regulation and water conservation. Batch 6 opens IBASS Section B with flowering plant root, stem and leaf sections, supporting tissues and the positions of mammalian organs. Batch 7 covers modes and types of nutrition, photosynthesis, controlled leaf starch investigations and plant mineral requirements. Batch 8 completes animal nutrition with food classes and balanced diet, food tests, mammalian teeth and dental formulae, and digestion, absorption and assimilation. Batch 9 covers transport in plants and animals, including membrane movement, xylem and phloem, mammalian circulation, blood, lymph and open and closed systems. Batch 10 covers gas exchange surfaces, mammalian ventilation, aerobic respiration and its investigations, and anaerobic pathways and yeast fermentation. Batch 11 covers excretion in plants and animals, kidney function, osmoregulation, the roles of lungs and skin, and useful plant products. Batch 12 covers support and movement in plants and animals, including plant supporting tissues, tropisms and nastic movements, animal skeleton types, and mammalian joints and muscle action. Batch 13 covers asexual reproduction, vegetative propagation, flower structure and pollination, fertilisation and fruit development, and mammalian reproduction and development. Batch 14 covers growth and its measurement, germination conditions and types, the nervous system, nerve impulses, and reflexes. Batch 15 covers vision, hearing and balance, touch, smell and taste, animal endocrine glands and plant hormones. Batch 16 finishes homeostasis and starts ecology with factors affecting distribution, ecological interactions, and feeding and energy flow. Batch 17 covers the carbon, water and nitrogen cycles, and aquatic habitats from fresh water to mangrove swamps. Batch 18 covers dry fields, abandoned farms, burrows and tree habitats, then Nigeria’s rainforest, savannas, semi-desert and highlands. Batch 19 covers population density, sampling and overcrowding, population growth and limiting factors, competition and niche differentiation, and ecological succession. Continue with soil properties and fertility. Use the batch links to show four lessons at a time, preserving their numbering across batches. Before the quick check, add a `DEFINITION OF TERMS` section for each Biology lesson. Use one `Term — Plain-language definition.` entry per line and keep the explanations in the teaching text where the terms first appear. Append to `key-points-review-biology.js`, retain the lesson IDs, group four lessons per batch and run `node tests/biology-preview-release.cjs`. The Biology student-app packages still need verified dated papers, mappings and the approved Key Points lessons.

Physics has 44 Key Points lessons. Chemistry has 56 lessons across 14 preview batches. Both subjects use their reviewed lesson arrays in the student app. Coverage follows the [Physics and Chemistry syllabus crosswalk](SCIENCE_SYLLABUS_CROSSWALK.md). The dated Physics and Chemistry paper imports and their verified question mappings are pending. Each base bank contains undated practice items.

### Build and verify a science Key Points release

1. Author Chemistry and Physics in the review dataset for that subject. Preserve existing lesson IDs and order. The `teach/physics-topics.js` and `teach/chemistry-topics.js` adapters expose those same bodies and titles to the main app. Their `of` tables take verified links keyed by stable question IDs. The practice card counts and serves verified, dated questions only. Follow the [question content workflow](QUESTION_CONTENT_WORKFLOW.md) before tagging a paper.
2. Use `key-points-physics-figures.js` for Physics diagrams and `CHEMISTRY_PREVIEW_FIGURES` in the Chemistry source for Chemistry diagrams. Give each figure an exact text anchor in the revised body. The shared lesson renderer places a figure in the question or solution card when its anchor lives there. The app renders the body on opening the lesson and uses the same markup when restoring saved highlights.
3. Put five authored checks after `QUICK UNDERSTANDING CHECK`, as numbered single lines in the form `Question? Answer: Explanation.` The main app reveals these interactively via the understanding-check card. Keep the app’s two practice cards distinct when importing or revising questions.
4. From the repo root, run `node tools/build-content-manifest.cjs physics chemistry`. Passing subject IDs preserves the recorded packages for other subjects. Run `node tests/chemistry-preview-release.cjs` and verify both app selectors, reveals, figures and highlights. Check the comparison and public lightweight Chemistry links against the same lesson sources. Regenerate the standalone Chemistry artifact with the existing export script when publishing it to its separate preview site.
