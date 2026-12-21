# Numerical method scope and verification policy

## Analysis model

GeoStability targets two-dimensional limit-equilibrium analysis using vertical slices and circular trial failure surfaces. Current calculation kernels accept slice properties directly; the initial geometry builder generates those properties for a homogeneous soil unit.

## Geometry-to-slice generation

The function src/build_circular_slices.m accepts:
- a piecewise-linear ground profile;
- a lower circular arc defined by its centre, radius, and ground entry/exit coordinates;
- one homogeneous soil unit with unit weight, effective cohesion, effective friction angle, and constant average base pore pressure;
- a requested nominal slice count and sliding direction.

All ground-profile vertices inside the entry/exit interval are inserted as slice boundaries. This keeps the ground surface linear within each slice. The ground area is integrated exactly by the trapezoidal rule on each linear segment. The circular-arc area uses the analytic primitive:

\[
\int \sqrt{R^2-(x-x_c)^2}\,dx =
\frac{1}{2}\left[z\sqrt{R^2-z^2}+R^2\sin^{-1}(z/R)\right],
\qquad z=x-x_c
\]

Slice weight is unit weight times cross-sectional area, giving kN/m for unit out-of-plane thickness. Circular base length is computed from the angular span, and the base inclination is evaluated from the circle tangent at the slice midpoint.

The builder returns separate input structures for Ordinary/Fellenius (inclined base length) and Bishop Simplified (horizontal slice width). It requires the lower circular branch to intersect the ground at both entry and exit and remain below the ground surface. It currently does not support layered soils, non-constant pore pressure, surcharge, external water forces, or tension cracks.

## Ordinary / Fellenius method

The Ordinary method (also called Swedish or Fellenius method) neglects interslice forces. For a circular slip surface:

\[
F = \frac{\sum_i \left[c'_i l_i + (W_i\cos\alpha_i - u_i l_i)\tan\phi'_i\right]}{\sum_i W_i\sin\alpha_i}
\]

Here c' and phi' are effective-stress strength parameters, l is the inclined slice-base length, W is slice weight per unit out-of-plane thickness, alpha is the signed base inclination, and u is average base pore pressure. The implementation is src/fellenius_fos.m.

The kernel reports negative effective normal force rather than silently clamping it. Pore pressure must be non-negative; suction is outside scope. Slice geometry, surcharge conversion, external water forces, and tension treatment are not generated or inferred by the kernel.

## Bishop Simplified method

Bishop Simplified assumes a circular slip surface and neglects interslice shear forces while satisfying vertical force equilibrium for each slice and overall moment equilibrium. The factor of safety is implicit:

\[
F = \frac{\displaystyle\sum_i
\left[c'_i b_i + (W_i-u_i b_i)\tan\phi'_i\right]/m_{\alpha,i}}
{\displaystyle\sum_i W_i\sin\alpha_i}
\qquad
m_{\alpha,i}=\cos\alpha_i+
\frac{\sin\alpha_i\tan\phi'_i}{F}
\]

Here b is the horizontal slice width, not the inclined base length. Weight is per unit out-of-plane thickness (kN/m); pore pressure is the average pressure acting on the base. The implementation is src/bishop_simplified_fos.m.

The implicit equation is solved by fixed-point iteration. Defaults are initial FoS 1.0, tolerance 1e-8, and maximum 200 iterations. Optional relaxation is available. Non-positive slice denominators, non-positive iterates, invalid driving terms, and non-convergence raise explicit errors. The final fixed-point residual and iteration count are returned.

## Sign convention and input contract

- Alpha is positive when the slice base descends in the assumed direction of sliding, so W*sin(alpha) contributes positively to driving.
- All slices in one analysis must use a consistent assumed sliding direction.
- Cohesion and pore pressure are effective-stress inputs; suction is not supported.
- For the Ordinary kernel, supply inclined base length l.
- For Bishop Simplified, supply horizontal slice width b.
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

- Homogeneous soil only; no stratigraphy.
- Constant average pore pressure per slice; no groundwater surface or seepage analysis.
- No surcharge or external water forces.
- No critical slip-surface search.
- No seismic pseudo-static loading.
- No non-circular failure surfaces.
- No unsaturated suction.
- No reinforcement or anchors.
- No automatic engineering design recommendations.

These capabilities may be considered only after the current geometry model and kernels are benchmarked and verified.
