# Numerical method scope and verification policy

## Analysis model

GeoStability targets two-dimensional limit-equilibrium analysis using vertical slices and circular trial failure surfaces. Current calculation kernels accept slice properties directly. The geometry builder generates slice properties for a homogeneous soil unit or horizontal soil layers.

## Geometry-to-slice generation

The function `src/build_circular_slices.m` accepts a piecewise-linear ground profile, a lower circular slip arc, either one homogeneous soil unit or a stack of horizontal layers, a nominal slice count, and a sliding direction. It inserts ground-profile vertices into the slice boundaries, integrates each linear ground segment exactly, and integrates the circular arc analytically. Slice weight is unit weight times cross-sectional area, giving kN/m for unit out-of-plane thickness. Circular base length is computed from angular span; base inclination is evaluated from the circle tangent at each slice midpoint.

The builder returns input structures for Ordinary/Fellenius (inclined base length), Bishop Simplified, and Janbu Simplified (both use horizontal slice width). A water-table elevation, when supplied, overrides the layer-level prescribed pore pressure and estimates hydrostatic pressure at each slice-base midpoint; otherwise the base pressure specified on the base material layer is used. It requires the lower circular branch to intersect the ground at both entry and exit and remain below the ground surface. For horizontal layers, slice boundaries are added at every ground/base crossing of a layer interface. Each slice's area is partitioned analytically among the layers; weight is the sum of unit weight times layer area. Base strength is assigned from the layer containing the base midpoint. Gaps and overlaps in the layer stack are rejected. A supplied water-table elevation overrides prescribed layer pore pressures and sets hydrostatic base pressure at each slice midpoint using u = gamma_w * max(0, water_table_elevation - base_elevation). The water-table elevation must not exceed the ground elevation anywhere in the analysed interval. The implementation rejects a higher level because seepage faces and ponded-water forces are outside scope. This is a hydrostatic approximation only; the geometry builder does not derive seepage, surcharge, external-water forces, or tension-crack effects. The Bishop slice solver can accept prescribed external slice loads and moments separately, but these actions are not generated from geometry.

## Visualization

The function src/plot_slope_stability.m plots the ground profile, sliding mass, circular base, generated slice boundaries, and circle centre. It is a presentation helper only and does not modify the calculation inputs or results.

## Sampled circular candidate search

The function `src/search_circular_fos.m` samples circle centres along the upward normal to a fixed entry/exit chord. For each supplied centre offset, it constructs the circle, generates slices, evaluates the selected method, and retains valid results. Invalid geometry and solver failures are recorded as rejected candidates.

The function `src/search_critical_circular_fos.m` evaluates a finite Cartesian grid of entry coordinates, exit coordinates, and centre offsets. The minimum returned FoS is the best candidate in that supplied grid.

The function `src/search_critical_circular_fos_adaptive.m` adds bounded midpoint refinement around the best sampled candidates in all three grid dimensions. It supports explicit domain bounds, refinement levels, coordinate and FoS tolerances, a configurable number of refinement seeds, and a per-level candidate budget. The grid remains nested and the result includes a per-level history and stopping reason. This improves resolution around promising sampled candidates, but it is not a continuous optimizer and does not prove global criticality. If the best candidate is on a domain boundary, expand the relevant bounds and repeat.

See [bounded adaptive search](adaptive-search.md) for settings and interpretation.

## Ordinary / Fellenius method

The Ordinary method (also called Swedish or Fellenius method) neglects interslice forces. For a circular slip surface:

\[
F = \frac{\sum_i \left[c'_i l_i + (W_i\cos\alpha_i - u_i l_i)\tan\phi'_i\right]}{\sum_i W_i\sin\alpha_i}
\]

Here c' and phi' are effective-stress strength parameters, l is the inclined slice-base length, W is slice weight per unit out-of-plane thickness, alpha is the signed base inclination, and u is average base pore pressure. The implementation is `src/fellenius_fos.m`.

The kernel reports negative effective normal force rather than silently clamping it. Pore pressure must be non-negative; suction is outside scope.

## Bishop Simplified method

Bishop Simplified assumes a circular slip surface and neglects interslice shear forces while satisfying vertical force equilibrium for each slice and overall moment equilibrium. The factor of safety is implicit:

\[
F = \frac{\displaystyle\sum_i
\left[c'_i b_i+(W_i+P_i\cos\beta_i-u_i b_i\sec\alpha_i)
\tan\phi'_i\right]/m_{\alpha,i}}
{\displaystyle\sum_i W_i\sin\alpha_i-\displaystyle\sum_i M_{P,i}/R}
\qquad
m_{\alpha,i}=\cos\alpha_i+
\frac{\sin\alpha_i\tan\phi'_i}{F}
\]

Here b is the horizontal slice width and the pore-pressure resultant is u b sec(alpha), acting over the inclined base length. P is the external resultant acting normal to the slice top, beta is the signed inclination of that top from horizontal (not the force direction), Mp is its signed moment about the circle centre, and R is the slip-circle radius. Thus P cos(beta) is the vertical component entering the Bishop numerator. Positive Mp is subtracted from the driving moment term. The optional external-load fields must be supplied together as `surface_load_kN_per_m`, `slice_top_inclination_deg`, `surface_load_moment_kN`, and scalar `slip_radius_m`. These are prescribed slice-level actions; GeoStability does not yet generate them from surcharge, ponded water, surface geometry, or moment arms. The implementation is `src/bishop_simplified_fos.m`. **Source distinction:** USACE Appendix C Eq. C-15 uses `u b sec(alpha)`, which is the implemented formulation. The printed USACE Appendix F Figure F-17 table uses `u b` in its intermediate resistance column. This discrepancy is documented in [the Appendix F audit](../verification/usace-appendix-f-bishop-audit.md); F-17 is not treated as a direct C-15 regression benchmark.

The implicit equation is solved by fixed-point iteration. Defaults are initial FoS 1.0, tolerance 1e-8, and maximum 200 iterations. Optional relaxation is available. Non-positive slice denominators, non-positive iterates, invalid driving terms, and non-convergence raise explicit errors.

## Janbu Simplified method

Janbu Simplified is a force-equilibrium method. It satisfies vertical equilibrium for each slice and overall horizontal force equilibrium, but not overall moment equilibrium. It neglects interslice shear and is applicable to circular and non-circular slip surfaces. The uncorrected factor of safety is implicit:

\[
F_0 = \frac{\displaystyle\sum_i \left[c'_i b_i + (W_i-u_i b_i)\tan\phi'_i\right]/n_{\alpha,i}}{\displaystyle\sum_i W_i\tan\alpha_i}
\qquad
n_{\alpha,i}=\cos^2\alpha_i\left(1+\frac{\tan\alpha_i\tan\phi'_i}{F_0}\right)
\]

The implementation is `src/janbu_simplified_fos.m`. It solves the uncorrected value F0 by fixed-point iteration. An optional user-supplied correction factor f0 is applied afterward; the function does not infer an empirical correction factor. The default f0 is 1.0, so the default result is the uncorrected Janbu Simplified value. The formulation follows the Janbu simplified equations summarized in [OGR Slip2D theory](https://opengeorock.org/docs/slip2d/theory/methods.html) and the published method comparison by [Zhang et al.](https://www.mdpi.com/2071-1050/14/7/3872).

## Sign convention and input contract

- Alpha is positive when the slice base descends in the assumed direction of sliding, so W*sin(alpha) contributes positively to driving.
- All slices in one analysis must use a consistent assumed sliding direction.
- Cohesion and pore pressure are effective-stress inputs; suction is not supported.
- For the Ordinary kernel, supply inclined base length l.
- For Bishop Simplified and Janbu Simplified, supply horizontal slice width b.
- Angles are in degrees; lengths in metres; stresses in kPa; slice weights in kN per metre out of plane. Returned force terms are therefore kN/m.

## Verification requirements

A passing unit-test suite is necessary but does not establish engineering suitability. Before claiming independent verification, each method must have:
1. Unit tests for valid and invalid geometry and slice inputs.
2. Hand-checkable limiting cases and cross-method consistency checks.
3. At least one traceable published benchmark with complete input data and reference output.
4. Regression tolerances justified by the source data.
5. Tests for convergence and numerical failure modes.
6. Independent review of sign conventions and pore-pressure treatment.

## Current limitations

- Horizontal soil layers only; inclined or irregular stratigraphy is not supported.
- Geometry-derived pore pressure is limited to hydrostatic water-table pressure or prescribed constant base pressure; no seepage analysis or non-horizontal piezometric profile generation.
- Bishop accepts prescribed slice-level external surface-load resultants and signed moments, but no geometry-derived surcharge or external-water load generation.
- Bounded adaptive refinement only; no continuous optimizer or proof of global criticality.
- No seismic pseudo-static loading.
- No non-circular failure surfaces.
- No unsaturated suction.
- No reinforcement or anchors.
- No automatic engineering design recommendations.

These capabilities may be considered only after the current geometry model and kernels are benchmarked and verified.
