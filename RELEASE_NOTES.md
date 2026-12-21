# GeoStability release notes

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
