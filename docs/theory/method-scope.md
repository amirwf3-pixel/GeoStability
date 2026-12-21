# Numerical method scope and verification policy

## Purpose

This document defines the minimum technical evidence required before a limit-equilibrium method is considered implemented.

## Analysis model

The initial target is two-dimensional limit-equilibrium analysis of a soil mass divided into vertical slices, with a circular trial failure surface. The method formulation must state whether interslice forces are neglected, simplified, or explicitly modelled.

## Ordinary / Fellenius method

The Ordinary method (also called Swedish or Fellenius method) neglects the resultant interslice forces. For a circular slip surface, the conventional slice formulation is commonly expressed as:

\[
F = \frac{\sum_i \left[c'_i l_i + (W_i\cos\alpha_i - u_i l_i)\tan\phi'_i\right]}{\sum_i W_i\sin\alpha_i}
\]

where:

- \(F\) is the factor of safety;
- \(c'_i\) and \(\phi'_i\) are effective-stress strength parameters for slice \(i\);
- \(l_i\) is the slice-base length;
- \(W_i\) is the slice weight;
- \(\alpha_i\) is the base inclination, with a documented sign convention;
- \(u_i\) is the average pore-water pressure acting at the base.

The initial kernel is implemented in `src/fellenius_fos.m`. It accepts per-slice effective cohesion, effective friction angle, weight, base length, base inclination, and average base pore pressure. It computes the expression above and returns per-slice force components plus diagnostics.\n\nThe kernel does not clamp negative effective normal force: it reports affected slice indices for review. Pore pressure must be non-negative; suction is outside the initial scope. Slice geometry, surcharge conversion, water forces external to the base pore-pressure term, and tension treatment are not generated or inferred by the kernel. Inputs must already represent a consistent slice model. Automated tests cover hand-checkable limiting cases and invalid inputs. Published-benchmark verification is still required before describing the method as independently verified.

## Bishop Simplified method

Bishop Simplified satisfies vertical force equilibrium for each slice and overall moment equilibrium, while neglecting interslice shear forces. The factor of safety is implicit and must be solved iteratively. The implementation must specify the iteration equation, convergence tolerance, maximum iterations, and non-convergence behaviour.

## Verification requirements

A method is not considered verified until it has:

1. Unit tests for geometry and slice properties.
2. Hand-checkable limiting cases.
3. At least one traceable published benchmark with full input data and reference output.
4. Regression tests with documented tolerances.
5. Tests for invalid inputs and numerical non-convergence.
6. Independent review of sign conventions and water-pressure treatment.

## Sign conventions

The codebase must use one documented coordinate system and one sign convention for base inclination, driving shear, pore pressure, and moment. Conversion at input boundaries is preferable to mixed conventions inside the solver.

## Scope exclusions for the first milestone

- Three-dimensional stability.
- Seismic pseudo-static loading.
- Non-circular failure surfaces.
- Unsaturated soil suction.
- Reinforcement and anchors.
- Automatic engineering design recommendations.

These may be considered only after the core circular-surface methods are independently verified.
