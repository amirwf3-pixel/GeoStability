# USACE EM 1110-2-1902 Appendix F — Bishop example audit

## Source and scope

U.S. Army Corps of Engineers, *EM 1110-2-1902: Slope Stability* (31 October 2003), Appendix F, especially Figures F-1, F-11, F-15, F-16 and F-17.

Official PDF: https://www.publications.usace.army.mil/Portals/76/Publications/EngineerManuals/EM_1110-2-1902.pdf

This record distinguishes procedural guidance, a numerically inconsistent printed example, and a steady-seepage example whose governing equation contains terms absent from the current GeoStability Bishop kernel. It is an audit of source suitability, not an accepted numerical benchmark.

## Figure F-1 — procedure, not a numerical benchmark

Figure F-1 presents a blank Bishop calculation table and the calculation sequence. It does not provide a complete numerical slice dataset or a reference factor of safety. It can support a method explanation, but it cannot supply an automated numerical regression target.

## Figure F-11 — do not use until source discrepancy is resolved

Figure F-11 presents a fixed circular end-of-construction example with ten slices, two materials, and a published factor of safety of 1.33. The printed table includes rounded slice inputs and intermediate totals.

Recalculation from the displayed row inputs does not reproduce the printed values:

| Quantity | Recalculated from printed rows | Printed source |
|---|---:|---:|
| Sum of driving terms, Σ(W sin α) | 522.556 | 524 |
| Resisting numerator at F = 1.33 | 758.231 | 698 |
| Fixed-point root | approximately 1.455509 | 1.33 |

The discrepancy is too large to attribute to the displayed rounding alone. Do not tune inputs, silently alter the equation, or register 1.33 as a regression target until a higher-fidelity table, original spreadsheet, or authoritative erratum resolves the difference.

## Figure F-17 — steady-state seepage Bishop example

The manual reports a nine-slice example with a factor of safety of 2.01. The printed calculation table is evaluated at the assumed value F = 2.01 and includes the following terms:

- Slice resistance includes the external surface-load component p cos β as well as pore pressure u.
- The external load also has horizontal and vertical moment arms, producing a moment Mₚ about the centre of the circular surface.
- The pore-pressure distribution is derived from the piezometric height hₚ; it is not represented by a single horizontal water-table elevation. The printed table's `u b` resultant also differs from the C-15 inclined-base resultant.
- Slices 4–9 contain both embankment and foundation portions for weight calculation. The manual assigns base strength according to whether the slice base lies in the embankment or foundation.

**Equation-form caution:** the printed Figure F-17 table (Column 21) and Appendix F procedure use `u b`, not `u b sec(alpha)`. This differs materially from Appendix C Eq. C-15, which uses the inclined-base resultant `u b sec(alpha)`. The row calculation and the Appendix C equation must therefore not be treated as one internally consistent formulation. The printed table expression is transcribed below for audit only:

\[
F = \frac{\displaystyle\sum_i
\frac{c'_i b_i + (W_i + p_i\cos\beta_i - u_i b_i)\tan\phi'_i}
{m_{\alpha,i}}}
{\displaystyle\sum_i W_i\sin\alpha_i - \frac{\sum_i M_{p,i}}{R}}
\]

with

\[
m_{\alpha,i}=\cos\alpha_i+
\frac{\sin\alpha_i\tan\phi'_i}{F}.
\]

The published totals are:

| Quantity | Published value |
|---|---:|
| Σ resistance terms divided by mα | 1,476 kips |
| Σ(W sin α) | 764 kips |
| ΣMₚ | 8,363 kip-ft |
| Circle radius R | 281 ft |
| Reported FoS | 2.01 |

Substitution gives:

\[
F=\frac{1476}{764-8363/281}=2.01024617\approx2.01.
\]

The arithmetic of the published summary totals is internally consistent to the reported precision. This does not resolve the row-equation discrepancy: the table's Column 21 convention differs from C-15, so the aggregate total cannot be used to certify a C-15 row-by-row reproduction.

### Source equation and geometry inconsistencies

The printed Figure F-17 table (Column 21) and Appendix F Eq. F-4 use the pore-pressure term `u b`, without `sec(alpha)`. Appendix C Eq. C-15 instead uses `u b sec(alpha)`, the inclined-base pore-pressure resultant. These are materially different formulations, not a rounding difference.

For the first F-17 slice, the printed table gives approximately `b = 31 ft`, `W = 108 kips`, `u = 1.00 ksf`, `alpha = 53 deg`, `c = 0`, and `phi = 34 deg`. The Appendix F expression gives:

`(108 - 1.00 * 31) * tan(34 deg) = 51.94 kips`

which rounds to the printed Column 21 value of 52 kips. Using C-15 instead gives:

`(108 - 1.00 * 31 * sec(53 deg)) * tan(34 deg) ≈ 37.9 kips`

and does not reproduce the printed intermediate value. GeoStability must retain its C-15 formulation; it must not drop `sec(alpha)` merely to force agreement with Appendix F.

A separate geometry discrepancy remains: Figure F-16 labels the radius as approximately 280 ft, while the F-17 summary calculation uses 281 ft. The published summary arithmetic is internally consistent with 281 ft:

`1476 / (764 - 8363 / 281) = 2.010246...`

The aggregate totals therefore reproduce the reported FoS to rounding, but they do not establish that the table rows follow C-15 or that the radius discrepancy is resolved.

### Why F-17 is not a direct regression for the current kernel

The Bishop kernel now implements the USACE C-15 slice equation, including the inclined-base pore-pressure resultant, prescribed surface-load component, and signed external moment. The external actions and circle radius must be supplied explicitly at slice level. The geometry workflow does not derive surface-load resultants or moment arms from the F-17 surface-water geometry, nor does it reconstruct the complete embankment/foundation weight partition and non-horizontal piezometric profile.

Therefore the new solver interface is a necessary kernel capability, but it is not a reproduction of F-17. The source's slice-level loads, moments, pore pressures, material assignments, and intermediate columns must still be transcribed and independently reconciled before F-17 can be an executable benchmark. Removing or approximating any of these terms would create a different problem.

### Remaining requirements before F-17 can be considered

1. Preserve the Appendix F `u b` table calculation as a distinct source procedure; do not compare it directly with the C-15 kernel.
2. Resolve whether the intended trial-circle radius is 280 ft or 281 ft from a higher-fidelity source.
3. Transcribe all nine-slice surface-load resultants, top inclinations, moment arms, signed moments, and piezometric data.
4. Reconstruct the embankment/foundation weight partition and base-material assignment.
5. Independently verify every intermediate column at trial FoS = 2.01 before considering a separate Appendix F regression fixture.

The kernel-level equation is implemented, but the complete source model and geometry-to-load workflow are not.

## Decision

- F-1: retain as a procedural reference only.
- F-11: retain as an unresolved source-data discrepancy; not an accepted benchmark.
- F-17: retain as a source-audit target; its Appendix F table convention is not a direct benchmark for the current C-15 Bishop kernel. A separate Appendix F reproduction requires complete row transcription and resolution of the radius discrepancy.

No USACE Appendix F example is currently accepted as an additional automated numerical benchmark for the existing GeoStability implementation.
