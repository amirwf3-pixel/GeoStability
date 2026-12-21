# ACADS 1(a) simple-slope — Bishop fixed-circle verification

## Reference sources

- Rocscience, *Slide2 Slope Stability Verification Manual*, Verification Problem #1, Sections 1.1–1.4. The manual identifies this as ACADS 1(a), publishes the geometry and material properties, reports the Bishop simplified factor of safety as 0.987, and gives the corresponding circle centre and endpoints: [official verification PDF](https://static.rocscience.cloud/assets/verification-and-theory/Slide2/Slide_SlopeStabilityVerification.pdf).
- Giam, P.S.K. and Donald, I.B. (1989), *Example Problems for Testing Soil Slope Stability Programs*. Bibliographic record: [Transportation Research Board TRID](https://trid.trb.org/View/313937).
- USACE, *EM 1110-2-1902: Slope Stability* (31 Oct 2003), Appendix F, Equations F-1 and F-2, for the simplified Bishop iteration: [official manual](https://www.publications.usace.army.mil/Portals/76/Publications/EngineerManuals/EM_1110-2-1902.pdf).

## Published problem data

| Parameter | Value |
|---|---:|
| Cohesion, c' | 3.0 kPa |
| Friction angle, phi' | 19.6 degrees |
| Unit weight, gamma | 20.0 kN/m3 |
| Pore pressure | 0 kPa (no pore-water pressure applied) |
| Ground profile | (20,25), (30,25), (50,35), (70,35) m |
| Reported Bishop FoS | 0.987 |
| Reported circle centre | (29.104, 55.527) m |
| Reported radius | 30.527 m |
| Reported entry | (30.027, 25.014) m |
| Reported exit | (51.700, 35.000) m |

The published centre and radius are rounded. The regression test retains the reported centre x-coordinate and entry/exit x-coordinates, then recomputes centre y and radius so the lower arc intersects the piecewise-linear ground exactly. The resulting circle is centre (29.104, 55.527567454) m and radius 30.528023873 m. These values are recomputed from the published centre x-coordinate and the reported entry/exit coordinates; they are not the rounded centre and radius copied verbatim from the manual.

## Reproduction protocol

1. Use the ground profile and homogeneous soil parameters above.
2. Use the reported entry/exit pair and the reconstructed circle.
3. Request 10 nominal slices. The geometry engine inserts the ground break at x = 50 m as an additional boundary, producing 11 slices.
4. Calculate slice areas using the exact piecewise-linear ground integral and analytic circular-arc integral.
5. Calculate slice weights as gamma times area, with unit out-of-plane thickness.
6. Evaluate Bishop Simplified with zero pore pressure and sliding direction -1.
7. Solve the implicit factor of safety using fixed-point iteration.

## Result

| Quantity | GeoStability | Published Slide2 |
|---|---:|---:|
| Bishop Simplified FoS | 0.987236382 | 0.987 |
| Absolute difference | 0.000236382 | — |
| Relative difference | 0.023950% | — |

The result is within the published three-decimal precision. The small difference is expected because the published circle coordinates are rounded and GeoStability reconstructs the arc to pass through the reported ground entry/exit points. The 10 nominal intervals are split at the ground-profile vertex x = 50 m, producing 11 slices.

The source also reports an ACADS referee factor of safety of 1.00. That is a benchmark reference for the overall problem/search, not the value used for this fixed-circle regression. The published Slide2 value is reported to three decimal places; the additional digits shown for GeoStability are the numerical output of this reconstruction, not additional precision in the published reference. This test verifies one reported circular surface; it does not verify global critical-surface search or establish design suitability.

## Automated test

The case is executed by GNU Octave in the repository CI through tests/test_acads_1a_bishop_benchmark.m.
