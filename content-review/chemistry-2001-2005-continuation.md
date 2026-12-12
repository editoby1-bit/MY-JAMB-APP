# Chemistry 2001–2005 continuation checkpoint

Source: `CHEMISTRY QUESTIONS 2001 TO 2005.pdf` (seven scanned pages) and `CHEMISTRY ANSWERS .pdf` (one scanned page), supplied 12 December 2026. The source numbering is 1–50 for each year. Check equations and subscripts against the scans; the printed key is not authoritative.

## Status — unfinished, do not merge or publish

- 2001: 50 questions already exist, with Teach Me, lesson links and three redraws. The prior review is `science-release-2001-2002-2010.md`. A full reconciliation with the new scans remains outstanding; preserve the existing work.
- 2002: 35 candidate questions added. Still missing Q5, 13, 14, 17–19, 21, 23–24, 34–35, 42–43, 47–48. Q34 needs its source figure redrawn. Verify all items against the source, including corrections and multiple-answer decisions.
- 2003–2004: no questions added. Process all 50 questions for each year.
- 2005: 45 candidate questions added. Still missing Q5, 13, 23, 24 and 34. Q43 has a redrawn Arrhenius graph. Verify every item and the graph against the source.

The candidate questions have explicit Teach Me entries, lesson mappings, source page and printed key. No repeat groups have been asserted; compare all reviewed papers, including 2001, before grouping. The recorded verdicts are candidates that need independent end-to-end review before release.

## Decisions needing particular care

- 2002 Q2: the printed key D conflicts with counting atoms; 7 mol monatomic Ar has fewer atoms than the other choices. Q20: carbon and nitrogen both exhibit catenation; nitrogen chain examples include azide. Q29, Q37 and Q38: printed key conflicts with the reviewed calculation or concept. Q39: Hg(I) and Hg(II) require different answers because the mercury ion is unspecified; both B and C are candidates for acceptance.
- 2005 Q5 resembles 2001 Q29 but the 2005 source prints different halogen formulae. Online versions conflict; inspect the equations before deciding scoring and repeat grouping. Q13: permanganate can oxidise more than one class of substance; verify the conditions and alternatives. Q23: source explanation involving oil evaporation is questionable. Q24: toxicity comparison needs conditions; do not assert a definitive answer without support. Q34: the inclusion of preparation of drugs among uses of radioisotopes needs checking.
- 2005 Q19: printed key A was corrected to B: calcium sulfate and magnesium silicate can both form scale. Reference in the question record. Q33: the scanned source says pressure is reduced **by** 100 mmHg; no listed answer matches approximately 115.4 cm³. Some online sources instead say reduced **to** 100 mmHg and give 750 cm³. Preserve the scanned wording and neutral-credit candidate unless a stronger source resolves it. Q44: oxygen is most abundant in the crust; source key A is wrong. Q48: the source specifies viewing through blue glass; candidate A follows the cobalt-glass table in the cited analytical text, while the source key D is the direct brick-red flame. Verify interpretation and filter assumption.

## Checks and release

The shared topic-practice verdict test and Chemistry preview check pass. Static checks verified candidate IDs, option indices, Teach Me joins, lesson IDs, manifest counts and hashes. These checks do not replace independent source review or browser testing. Chromium is absent here and its download was blocked by the network. A reset alone does not guarantee Chromium; on an environment where Playwright Chromium is installed or `CHROMIUM_PATH` points to a working browser, serve the repository and run `node tests/content-loading.cjs` and `node tests/offline-status.cjs`, then test the actual paper selectors, rulings, diagrams and offline restart.

After finishing the papers and repeats, rebuild with `node tools/build-content-manifest.cjs chemistry`, review all manifest differences, run the required checks, deploy using the established release procedure and verify the served manifest and content. Do not publish the incomplete checkpoint.
