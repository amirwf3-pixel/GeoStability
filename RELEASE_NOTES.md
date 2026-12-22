# GeoStability release notes

## v0.2.0 — 21 December 2026

This release adds the **GeoStability Workbench**, a static browser application that runs the verified numerical core without installing MATLAB or Octave. It remains scope-limited research software: not certified, not code-compliant, and not a substitute for project-specific investigation, engineering judgement, or independent review.

### Added

- Browser workbench (`app/`): four-step wizard (geometry, materials, method & search, results) with units, ranges, defaults, inline validation, and one-click verified presets.
- JavaScript port of the Octave reference core (`src/*.m`): Fellenius, Bishop Simplified, Janbu Simplified kernels, circular slice geometry, prescribed external actions, sampled/grid/adaptive circular search.
- Automated MATLAB/Octave ↔ JavaScript parity tests: CI regenerates fixtures from the Octave core on every push and compares geometry arrays, factors of safety, search statistics, and error identifiers (tolerance rtol 1e-9 / atol 1e-12).
- Results dashboard: three-method comparison with convergence and iteration diagnostics, critical-search statistics and refinement history, slice-level results table, interactive SVG cross-section, warnings and assumptions.
- PDF report export (inputs, results, search diagnostics, plot, slice data, warnings, assumptions, reproducibility JSON, version, timestamp) and versioned JSON input export/import.
- Stale-result detection: inputs changed after a run mark the results as outdated and relabel exports; Reset and preset switching require confirmation before replacing edits.
- GitHub Pages deployment of the landing page plus the workbench at `/app/`, with an independent Python reference check in CI.

### Verified in this release

- ACADS 1(a) Bishop fixed circle reproduced through the browser port: FoS 0.987236379 vs published Slide2 0.987 (0.024%).
- Independent Python reference suite passes for all three methods, layered areas, and benchmark slice tables.
- Octave ↔ JavaScript parity suite passes in CI across fixed-circle, layered, water-table, external-action, grid, and adaptive-search scenarios plus error-identifier cases.
- Application test suite covers kernels, geometry, search, validation, form/DOM behaviour, dashboard, plotting, PDF generation, and end-to-end wizard flows.

### Scope and limitations

Unchanged from v0.1.0: no global-optimality guarantee for the bounded search, no inclined/irregular stratigraphy, no seepage or geometry-derived external water/surcharge loading, no tension cut-offs, seismic loading, or reinforcement, and no certification or code-compliance claims. Browser rendering and PDF visual layout are covered by structural/automated tests; visual review remains manual.

Git tag `v0.2.0` marks this release after the corresponding pull request merges to `main`.

## v0.1.0 — 21 December 2026

This is an initial, scope-limited research-software release. It is not certified engineering design software, does not establish code compliance, and must not be used as the sole basis for design or construction decisions.

### Verified in this release

- Ordinary/Fellenius, Bishop Simplified, and uncorrected Janbu Simplified slice kernels retain their documented equations and sign conventions.
- Bishop Appendix C C-15 prescribed surface-load and signed-moment inputs remain distinct from the Appendix F F-17 worked-table convention.
- Homogeneous and horizontal-layer circular slice generation, hydrostatic water-table pressure, sampled search, and bounded adaptive refinement have regression coverage.
- The executable benchmark register records exact slice inputs, independently recomputed values, source-precision bands, and reproduction commands for six published solver comparisons.
- Additional robustness tests cover malformed dimensions and types, degenerate geometry, near-zero dimensions, extreme angles, pore-pressure limits, external moments, non-convergence, search boundaries, refinement budgets, and headless plotting.

### Scope and limitations

The evidence in this release does not establish global critical-surface optimality, code compliance, certified engineering use, or construction readiness. The following remain outside the declared implementation scope or unresolved verification scope:

- continuous/global search and non-circular failure surfaces;
- inclined or irregular stratigraphy;
- seepage and non-horizontal piezometric profiles;
- geometry-derived surcharge, ponded-water, and external-water loading;
- tension cut-offs, seismic loading, reinforcement, and design recommendations;
- USACE Appendix F F-11 source reconciliation and complete F-17 reproduction; and
- broader independent geometry/search benchmark coverage.

Use the `main` branch and the linked CI results as the source of current development evidence. Future releases should expand the evidence or explicitly preserve these limitations in their release scope.
