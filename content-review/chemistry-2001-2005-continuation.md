# Chemistry 2001–2005 continuation checkpoint

Source: `CHEMISTRY QUESTIONS 2001 TO 2005.pdf` (seven scanned pages) and `CHEMISTRY ANSWERS .pdf` (one scanned page), supplied 12 December 2026. Preserve the original printed numbering and source option order. Check figures, equations and subscripts against the scans; the printed key is not authoritative.

## Status — unfinished, do not merge or publish

- 2001: 50 questions already exist, with Teach Me, lesson links and three redraws. Prior review: `science-release-2001-2002-2010.md`. A full reconciliation with the new scans remains outstanding; preserve the existing work.
- 2002: 44 candidate questions. Missing Q5, 13, 14, 17, 19, 42. Q34 has a redrawn pressure graph and a candidate corrected key. Check the graph against the scan.
- 2003: 42 candidate questions. Missing Q9, 13, 15, 22, 26, 39, 43, 44. Q22 and Q39 require source figure recreation. Q26 was held because option B is cut off in the scan and an online copy differs; resolve with a reliable source before including it.
- 2004: 48 candidate questions. Missing Q30 and 46. Q36 has a redrawn air-treatment setup. Verify its arrangement and labels against the scan. Q8 and Q37 have noanswer candidates because the calculated values are absent from the printed options.
- 2005: 48 candidate questions. Missing Q5 and 24. Q43 has a redrawn Arrhenius graph. Q5 resembles 2001 Q29 but the 2005 source has uncertain halogen formulae; online copies differ. Q24 compares toxicity without specifying exposure conditions.

Every candidate has a Teach Me entry, explicit lesson mapping, source page and printed key. Some authored explanation and mapping entries remain for held Q2003-26 and Q2004-46; these are orphan metadata until the source questions are resolved. The questions and rulings are candidates, not a completed independent source-to-record review. Examine all stems, options, chemical formulas, edits, answer keys, diagrams and special-segment classifications against the scans. Review repeat groups across the existing bank; none have been asserted merely because topics match.

## Notable decisions to verify

- 2002 Q2: key D conflicts with counting atoms; 7 mol monatomic Ar has the fewest atoms. Q20: carbon and nitrogen both show catenation. Q29, Q34, Q37 and Q38 have candidate corrected keys. Q39 accepts B and C depending on the unspecified mercury ion charge.
- 2003 Q6: O²⁻ and Mg²⁺ both have 10 electrons. Q31: multiple common oxidants can generate chlorine from concentrated HCl. Q33: the source includes both calcium and tin; calcium can react with water in the alkaline solution. Verify both rulings.
- 2004 Q1: both platinum and carbon may be used as anodes. Q4: compare hydrogen-halide gas standard molar entropies. Q6: hydrogen and SO₂ can act as both oxidising and reducing agents under suitable conditions. Q8: reaction as written gives −565.2 kJ, absent from options; Q37 gives about 44.7 s, also absent. Q26 uses an approximate volume assumption missing from the source. Check all rulings and editorial clarifications.
- 2005 Q13: alkene, aldehyde and some alcohols can decolourise permanganate depending on conditions; candidate accepts A, B and C. Q19: calcium sulfate and magnesium silicate both form scale. Q23: solvent dissolves and dilutes oil; it does not make palm oil readily evaporate. Q33: scan says pressure reduced **by** 100 mmHg; no option matches about 115.4 cm³. Some online copies instead say **to** 100 mmHg and give 750 cm³; preserve scan wording unless better evidence resolves the source. Q34 uses the most complete list including radiopharmaceuticals. Q44: oxygen is most abundant in the crust. Q48: candidate assumes the blue glass is cobalt glass and uses the analytical-text colour; verify the assumption.

## Checks and release

The shared topic-practice verdict test and Chemistry preview check pass. Static checks cover candidate IDs, answer bounds, lesson and Teach Me joins, and manifest hashes, not full source review. Chromium is absent in this environment and its download was blocked by the network. A reset alone does not guarantee Chromium. On an environment where Playwright Chromium is installed or `CHROMIUM_PATH` points to a working browser, serve the repo, run `node tests/content-loading.cjs` and `node tests/offline-status.cjs`, then exercise year selection, diagrams, Teach Me, Key Points, rulings and offline restart.

Complete the holds and reviews, run `node tools/build-content-manifest.cjs chemistry`, review the manifest, perform the required tests, then deploy via the established release procedure and verify the served manifest and content. Do not publish this partial checkpoint.
