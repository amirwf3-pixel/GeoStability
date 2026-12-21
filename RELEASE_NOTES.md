# GeoStability release notes

## Unreleased — 21 December 2026

This repository remains an unreleased research prototype. No stable semantic version or engineering-design release is claimed.

### Verified in this revision

- Ordinary/Fellenius, Bishop Simplified, and uncorrected Janbu Simplified slice kernels retain their documented equations and sign conventions.
- Bishop Appendix C C-15 prescribed surface-load and signed-moment inputs remain distinct from the Appendix F F-17 worked-table convention.
- Homogeneous and horizontal-layer circular slice generation, hydrostatic water-table pressure, sampled search, and bounded adaptive refinement have regression coverage.
- The executable benchmark register records exact slice inputs, independently recomputed values, source-precision bands, and reproduction commands for six published solver comparisons.
- Additional robustness tests cover malformed dimensions and types, degenerate geometry, near-zero dimensions, extreme angles, pore-pressure limits, external moments, non-convergence, search boundaries, refinement budgets, and headless plotting.

### Explicitly not a release claim

The evidence does not establish global critical-surface optimality, code compliance, certified engineering use, or construction readiness. The following remain outside the declared implementation scope or unresolved verification scope:

- continuous/global search and non-circular failure surfaces;
- inclined or irregular stratigraphy;
- seepage and non-horizontal piezometric profiles;
- geometry-derived surcharge, ponded-water, and external-water loading;
- tension cut-offs, seismic loading, reinforcement, and design recommendations;
- USACE Appendix F F-11 source reconciliation and complete F-17 reproduction; and
- broader independent geometry/search benchmark coverage.

A stable release should be tagged only after those limitations are either addressed or deliberately accepted with an evidence-backed release scope. Until then, use the `main` branch and the CI results as development evidence only.
