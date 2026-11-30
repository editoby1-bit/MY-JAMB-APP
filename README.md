# My JAMB App

A static UTME study app with timed practice, question explanations, Key Points, and offline subject packages.

**Continuing development?** Start with the [build and continuation guide](docs/PROJECT_HANDOFF.md). Use the [question content workflow](docs/QUESTION_CONTENT_WORKFLOW.md) for paper imports, tags and Key Points mapping, and [content loading and offline use](CONTENT-LOADING.md) for subject packaging and caching.

- [Student app](https://editoby1-bit.github.io/MY-JAMB-APP/)
- [Key Points comparison preview](https://editoby1-bit.github.io/MY-JAMB-APP/key-points-review-v2.html)
- [Chemistry-only preview](https://my-jamb-chemistry-review.petitedrum32.chatgpt.site/)

The repository has no production build or npm dependencies. Serve it over HTTP for local app and comparison testing.

```sh
python3 -m http.server 8001
```

Open [localhost:8001](http://localhost:8001/) for the app or [the comparison preview](http://localhost:8001/key-points-review-v2.html) for lesson review. Run the focused checks for the area you change. The build guide lists commands and release checks.
