# Numerical method scope and verification policy

## Analysis model

The initial target is two-dimensional limit-equilibrium analysis of a soil mass divided into vertical slices, with circular trial failure surfaces. The kernels accept already-derived slice properties; they do not yet create slope geometry, assign layers, or generate pore-pressure distributions.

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

The Bishop kernel does not construct geometry, infer pore pressure, apply a tension cut-off, or handle non-circular surfaces. Its output must be interpreted with the supplied slice model and assumptions.

## Sign convention and input contract

- Alpha is positive when the slice base descends in the assumed direction of sliding, so W*sin(alpha) contributes positively to driving.
- All slices in one analysis must use a consistent assumed sliding direction.
- Cohesion and pore pressure are effective-stress inputs; suction is not supported.
- For the Ordinary kernel, supply inclined base length l.
- For Bishop Simplified, supply horizontal slice width b.
- Angles are in degrees; lengths in metres; stresses in kPa; slice weights in kN per metre out of plane. Returned force terms are therefore kN/m.

## Verification requirements

A passing unit-test suite is necessary but does not establish engineering suitability. Before claiming independent verification, each method must have:
1. Unit tests for valid and invalid slice inputs.
2. Hand-checkable limiting cases and cross-method consistency checks.
3. At least one traceable published benchmark with complete input data and reference output.
4. Regression tolerances justified by the source data.
5. Tests for convergence and numerical failure modes.
6. Independent review of sign conventions and pore-pressure treatment.

## Current limitations

- No automatic slope geometry or stratigraphy generation.
- No critical slip-surface search.
- No seismic pseudo-static loading.
- No non-circular failure surfaces.
- No unsaturated suction.
- No reinforcement or anchors.
- No automatic engineering design recommendations.

These capabilities may be considered only after the current kernels are benchmarked and the geometry model is verified.
