# Browser security policy — prelaunch handoff

The main index currently enforces object-src 'none' and base-uri 'self'. Do not mistake this for script injection protection.

## Observed dependencies
- Main document loads same-origin scripts and https://js.paystack.co/v1/inline.js.
- One inline startup recovery script is present. Hash the exact inline bytes or move it into a versioned same-origin shell asset and update offline precache before disabling inline scripts.
- Google Fonts CSS and fonts use fonts.googleapis.com and fonts.gstatic.com.
- app.js calls https://editoby-api.vercel.app and links to wa.me.
- content-loader.js fetches same-origin content, with raw.githubusercontent.com fallback, verifies manifest hashes and executes downloaded JavaScript through blob URLs. Preserve this offline behavior until a replacement is tested.
- No eval/new Function calls were found in the inspected app.js, content-loader.js, sw.js, key-points-lesson-renderer.js and math-shared-renderer.js. This is not an exhaustive dependency audit.
- Inline styles are extensive. Do not block them without a separate migration.
- Paystack runtime frame, script and connection destinations have not been observed in a real checkout. Do not guess an exhaustive allowlist.
- SNAP-specific implementation and regression belong to feature/snap-production-readiness; coordinate any shared CSP constraints with that specialist.

## Release gates
1. Inventory remaining shell scripts, dynamically generated markup and content scripts.
2. Run a report-only policy via HTTP headers on a controlled preview host (meta CSP cannot provide report-only or frame-ancestors).
3. Test normal boot, offline reload, content downloads, fallback recovery, AI requests and Paystack checkout on that preview.
4. Tighten script-src and connect-src only after observed legitimate destinations are accounted for. Avoid unsafe-eval and unsafe-inline for scripts where possible. Blob script permission remains a residual risk.
5. Verify hostile inline scripts and event attributes are blocked, and check for policy violations on legitimate workflows.
6. Keep production unchanged until integration approval. GitHub Pages custom response headers are not assumed available; a hosting change requires separate approval.

Do not claim CSP compatibility from static inspection alone.

## Verified checkpoint — 2026-12-16
- Startup recovery is now a versioned local script, precache verified.
- Main shell enforces script-src-attr 'none'; active Chromium tests verify inline event handler blocking and cross-origin base URL blocking.
- Candidate header: script-src 'self' blob: https://js.paystack.co; object-src 'none'; base-uri 'self'; script-src-attr 'none'.
- Candidate offline regression and injected inline script probe passed in CI runs 49741909437 and 49741931732. The candidate is injected by the test harness, not production. External network requests are blocked by the test harness, so these results do not establish Paystack compatibility or comprehensive third-party script restrictions.
- Before enforcing candidate in index.html, validate actual checkout on a controlled preview and coordinate shared policy with SNAP specialist. Do not make a live charge without owner authorization. Keep production unchanged.
- Continue other launch security work in parallel; do not treat this external integration gate as a reason to stall the wider audit.
