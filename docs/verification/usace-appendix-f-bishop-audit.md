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
- The pore-pressure distribution is derived from the piezometric height hₚ; it is not represented by a single horizontal water-table elevation.
- Slices 4–9 contain both embankment and foundation portions for weight calculation. The manual assigns base strength according to whether the slice base lies in the embankment or foundation.

The governing expression shown by the manual is:

\[
F = \frac{\displaystyle\sum_i
\frac{c'_i b_i + (W_i + p_i\cos\beta_i - u_i b_i\\sec\\alpha_i)\tan\phi'_i}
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

The arithmetic of the published summary equation is internally consistent to the reported precision.

### Why F-17 is not a direct regression for the current kernel

The current Bishop implementation evaluates the simpler slice equation

\[
F=\frac{\displaystyle\sum_i
\frac{c'_i b_i+(W_i-u_i b_i\\sec\\alpha_i)\tan\phi'_i}{m_{\alpha,i}}}
{\displaystyle\sum_i W_i\sin\alpha_i}.
\]

It has no input for the surface-load resultant p and its inclination β, no moment arms or external-load moment Mₚ, and no term for the corresponding moment correction in the driving denominator. The geometry workflow also does not currently reconstruct the complete embankment/foundation geometry and non-horizontal piezometric profile shown in the USACE example.

Although the slice solver accepts per-slice pore pressures and material properties, that alone does not reproduce the F-17 loading and seepage model. Removing p, Mₚ, or the published piezometric distribution would create a different problem, not a reproduction of F-17.

### Implementation requirements before reconsidering F-17

1. Define and document the sign convention and units for external surface-load resultants and their components.
2. Add the p cos β contribution to the Bishop slice normal/resistance expression, with a clear distinction between surface water pressure and other surcharge loads.
3. Add external-load moment arms and the moment contribution to overall moment equilibrium.
4. Support the source's piezometric profile and derive slice-base pore pressures consistently.
5. Reconstruct the embankment/foundation weight partition and base-material assignment from the source geometry.
6. Verify each intermediate column and the final factor of safety independently; do not assert only the final rounded 2.01.

These are model-scope extensions, not documentation-only changes. They should be designed and tested separately before F-17 is considered for CI.

## Decision

- F-1: retain as a procedural reference only.
- F-11: retain as an unresolved source-data discrepancy; not an accepted benchmark.
- F-17: retain as a future model-extension target; not a direct benchmark for the current Bishop kernel.

No USACE Appendix F example is currently accepted as an additional automated numerical benchmark for the existing GeoStability implementation.
