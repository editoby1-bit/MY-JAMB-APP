# Biology curriculum and student-app handoff

The comparison preview has five expandable syllabus sections, 24 expandable topics and 108 lesson links. Open `key-points-review-v2.html?subject=biology` from a static HTTP server at the repository root. Use **Biology review batches**, the lesson dropdown, or the existing `batch` and `lesson` URLs for editorial review. The comparison preview accepts both the original lesson number and the stable lesson ID. For example, `?subject=biology&lesson=107` and `?subject=biology&lesson=biology-height-mass-and-frequency-practical` open the same lesson.

## Shared hierarchy

`biology-curriculum.js` exports `window.BIOLOGY_CURRICULUM`, an ordered array of sections with `id`, `title` and `topics`. Each topic has `id`, `title` and an ordered `lessonIds` array. Each ID appears once. Resolve these IDs against the existing lesson data. Use `BIOLOGY_REVIEW_LESSONS` in comparison and `TEACH_TOPICS.biology.lessons` in the student app. Derive original numbers from the editorial array order. The order of the hierarchy is independent of that array and of the 27 batches.

## Educational scope of lessons 100 and 106

| Lesson | Syllabus home | What students should practise |
|---|---|---|
| 100 · Biotechnology: Recombinant Products, GM Organisms and Gene Therapy | D2 · Heredity | Explain how a gene directs production of a useful protein, distinguish GM organisms from gene therapy, and reason about inheritance, exposure and biosafety from evidence. |
| 106 · Biotechnology in Agriculture, Food, Medicine and Manufacturing | D3 · Biotechnology | Recognise biotechnology by the role of cells, organisms or enzymes and match applications to their purposes, including fermentation, tissue culture, diagnostics and industrial enzymes. |

The existing lessons teach these different tasks. Both use insulin as a familiar example. Lesson 100 explains the link between a gene and its protein product. Lesson 106 uses the same product as one example of a pharmaceutical application. Preserve that scope when revising either lesson.

## Student-app integration after presentation approval

1. Load the same hierarchy in the Biology student Key Points flow. Keep it available alongside the Biology lesson data on the supported offline path. If wired into a content package, update its script order and regenerate the relevant manifest and cache metadata through the established workflow.
2. Build the expandable section and topic navigation from the shared data. Resolve a selected ID to the existing lesson entry point so access checks and rendering run as usual. Use the existing access rules for locked lessons and restore the containing section and topic when opening a lesson from another surface.
3. Keep highlight and progress lookups on their existing keys. Where a control currently takes a flat index, translate at the boundary using the original lesson order. Continue resolving practice from the selected lesson ID and the existing `TEACH_TOPICS.biology.of` table.
4. Verify all 108 lessons in the student app, including a locked and an unlocked lesson, a saved highlight, restored progress, direct navigation from a mapped question, an understanding check, and dated practice. Exercise the 49-question Biology 2010 package offline and verify diagrams, examples, definitions and practice cards at phone width. Run `node tests/biology-preview-release.cjs` and the existing `tests/biology-live.cjs` browser suite.
