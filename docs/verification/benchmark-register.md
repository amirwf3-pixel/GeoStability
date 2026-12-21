# Published Benchmark Register

This register separates executable verification cases from published results that are useful for future work but are not yet reproducible with the current model scope.

## Acceptance rule

A published result becomes an automated benchmark only when the source provides enough information to reproduce the same problem: geometry, material parameters, groundwater/loading assumptions, slip surface or search definition, method variant, and a reference result at a stated precision. A result from a different slip surface or a different method variant is not treated as a direct comparison. No correction factor is calibrated merely to force agreement.

## Current coverage

| Method | Published executable benchmark | Current status |
|---|---|---|
| Bishop Simplified | ACADS 1(a), Slide2 Verification Problem #1; Rocscience Hand Calculation #1, seven prescribed slices | Both implemented and regression-tested |
| Ordinary / Fellenius | U.S. Bureau of Mines OFR 84-52 Figure 5-5 (Site 1) and Manual of Practice Figure 4-11 (Example 2) | Implemented; source rounding and narrative discrepancy documented |
| Janbu Simplified (uncorrected) | U.S. Bureau of Mines OFR 84-52 Figure 5-5 (Site 1) and Manual of Practice Figure 4-11 (Example 2) | Implemented; method variant and source discrepancy documented |

## Executable fixture matrix

The following matrix is the release-check register. The detailed records linked in the fixture column contain the source citation, complete input transcription, unit conversion, and reproduction notes. The values in the expected-output column are the independently recomputed values asserted by GNU Octave and the standard-library Python reference; the source-precision band is shown separately where the published table is rounded.

| ID / method | Exact executable inputs | Expected output and numerical tolerance | Reproduction |
|---|---|---|---|
| ACADS 1(a) / Bishop | Ground `(20,25),(30,25),(50,35),(70,35)` m; reconstructed circle through `x = 30.027, 51.700` m with `center_x = 29.104` m; `gamma = 20`, `c' = 3`, `phi' = 19.6`, `u = 0`; 10 nominal slices; direction `-1` | `F = 0.9872363817`; Octave assertion `< 1e-8`; published `0.987` | `tests/test_acads_1a_bishop_benchmark.m`; `python3 tests/reference_checks.py`; `examples/acads_1a_bishop_benchmark.m` |
| Rocscience HC #1 / Bishop | `b = 2.5` m; `h = [0.8,2.3,3.3,3.9,4.1,3.6,1.65]` m; `alpha = [-9,0.5,9,18.5,28,39,52]`°; `gamma = 20`, `c' = 20`, `phi' = 20`, `u = 0` | `F = 2.1129426616`; independent/Octave tolerance `< 1e-9`; source `2.113 ± 0.005` | `tests/test_rocscience_hand_calculation_1_bishop.m`; `docs/verification/rocscience-hand-calculation-1-bishop.md` |
| USBM Site 1 / Fellenius | `b = [23,20,75,50,18,13,33]` ft; `alpha = [51,21,15.5,15.5,9,6,-10]`°; `phi' = [38,20.1,20.1,20.1,20.1,38,38]`°; displayed `W` and `U` rows; SI conversion; `c' = 0`; `u l = U` | `F = 0.9347339358`; independent/Octave tolerance `< 1e-9`; source precision `0.94 ± 0.01` | `tests/test_bureau_mines_site1_fellenius_janbu.m`; `docs/verification/bureau-mines-site1-fellenius-janbu.md` |
| USBM Site 1 / Janbu Simplified | Same displayed rows as Site 1; SI conversion; `c' = 0`; `u b = U`; uncorrected root | `F_0 = 0.9519649342`; independent/Octave tolerance `< 1e-9`; source precision `0.954 ± 0.005` | Same Site 1 test and record |
| USBM Example 2 / Fellenius | `b = [18,20,20,20,20,15]` ft; `alpha = [57,38.5,25.5,11,0,-8]`°; `phi' = 35.3`°; displayed `W` and `U` rows; SI conversion; `c' = 0`; `u l = U` | `F = 1.3565971022`; independent/Octave tolerance `< 1e-9`; source precision `1.35 ± 0.01` | `tests/test_bureau_mines_example2_deep_fellenius_janbu.m`; `docs/verification/bureau-mines-example2-deep-fellenius-janbu.md` |
| USBM Example 2 / Janbu Simplified | Same displayed rows as Example 2; SI conversion; `c' = 0`; `u b = U`; uncorrected root | `F_0 = 1.3228893351`; independent/Octave tolerance `< 1e-9`; source precision `1.32 ± 0.005` | Same Example 2 test and record |

The HC #1 Ordinary/Fellenius value `2.0290399028` and uncorrected Janbu value `1.9686226796` are independent formula regressions on the same seven prescribed slices, not published targets. They remain in `tests/test_seven_slice_cross_method_regression.m` and `tests/reference_checks.py`.

## Source audit

### 1. ACADS 1(a) — Slide2 Verification Problem #1

Source: [Rocscience Slide2 Slope Stability Verification Manual](https://static.rocscience.cloud/assets/verification-and-theory/Slide2/Slide_SlopeStabilityVerification.pdf), Problem #1.

- **Usable now:** Bishop Simplified fixed-circle reproduction. The manual publishes the soil parameters, ground profile, Bishop circle centre/endpoints and the Slide2 Bishop result (0.987).
- **Implemented reference:** docs/verification/acads-1a-bishop.md and tests/test_acads_1a_bishop_benchmark.m.
- **Not a Fellenius benchmark:** the Problem #1 result table does not publish an Ordinary/Fellenius result.
- **Not a direct uncorrected-Janbu benchmark:** the table reports *Janbu Corrected* (0.990), and the annotated Janbu result uses a different circle from the Bishop result. GeoStability implements the uncorrected Janbu Simplified kernel with an optional externally supplied correction factor. The corrected value and different surface must not be presented as a direct validation of the uncorrected kernel.

### 2. Rocscience Hand Calculation #1 — Simple homogeneous dry slope

Source: [Rocscience Hand Calculation #1: Simple Homogeneous Dry Slope](https://static.rocscience.cloud/assets/verification-and-theory/Slide2/Hand-Calculation-1-Simple-Homogeneous-Dry-Slope.pdf).

- The reference defines seven vertical slices with horizontal width 2.5 m, heights [0.8, 2.3, 3.3, 3.9, 4.1, 3.6, 1.65] m, and base inclinations [-9, 0.5, 9, 18.5, 28, 39, 52] degrees.
- Material inputs are homogeneous: c' = 20 kPa, φ' = 20°, γ = 20 kN/m³; no pore pressure is applied. Slice weights are reconstructed directly as W = b h γ.
- Rocscience reports Bishop Simplified FoS = 2.113 and states a hand-calculation tolerance of 0.005; its Slide verification result is also 2.113.
- Independent bisection using the published slice inputs gives FoS = 2.112942662, within the published tolerance.
- Detailed protocol: docs/verification/rocscience-hand-calculation-1-bishop.md. Automated checks: tests/test_rocscience_hand_calculation_1_bishop.m and tests/reference_checks.py.

**Scope:** this is a solver-level benchmark using prescribed slice data. The source says the slice geometry was measured from a scaled diagram, so this case does not independently validate GeoStability's geometry-generation routines.

### 3. U.S. Bureau of Mines OFR 84-52 — Site 1, Figure 5-5

Source: Swanson, Giese & Jones, *Surface Coal Mine Spoil Stability Study — Eastern Coal Province*, U.S. Bureau of Mines, Open File Report 84-52 (1), August 1983, Volume I, Figure 5-5, Site No. 1 — Initial Reclamation Scheme.

Official public record: [CDC Stacks PDF](https://stacks.cdc.gov/view/cdc/235406/cdc_235406_DS1.pdf), Figure 5-5.

- The calculation sheet publishes seven slice widths/heights/base angles, friction angles, weights, pore-water resultants U = Ru W, and separate Ordinary/Fellenius and Janbu calculation tables.
- **Fellenius:** the source reports 0.94. Reconstructing the displayed rounded slice rows with the Ordinary equation gives 0.934733936. The difference is attributable to the source's rounded row values and intermediate sums; the regression uses a 0.01 source-precision band.
- **Janbu Simplified:** the source table reports 0.954 for an assumed F = 0.98 and notes that an assumed F = 0.95 recalculates to 0.95. Independent solution using the displayed slice rows gives 0.951964934, within 0.005 of the table value.
- The pore-water resultant must be mapped separately for each kernel: Fellenius uses u·l = U with base length l = b sec α; Janbu uses u·b = U. The automated test converts the report's imperial force/length and geometry to SI before invoking the kernels.
- Detailed protocol: docs/verification/bureau-mines-site1-fellenius-janbu.md. Automated checks: tests/test_bureau_mines_site1_fellenius_janbu.m and tests/reference_checks.py.

**Source inconsistency:** the narrative on report page 79 describes the Figure 5-5 result as “about 0.975”, conflicting with the method-specific calculation sheet values. The regression uses the explicit method tables and records the prose discrepancy; it does not silently substitute 0.975.

**Scope:** this verifies the two solver kernels on published slice inputs. It does not validate reconstruction of the original site geometry, the Ru estimation procedure, or a critical-surface search.

### 4. U.S. Bureau of Mines Manual of Practice — Example 2, Figure 4-11

Source: Swanson, Giese & Jones, *Surface Coal Mine Spoil Stability Study — Eastern Coal Province, Manual of Practice*, U.S. Bureau of Mines Open File Report 52(3)-84, August 1983, Figure 4-11, Example 2 — Revised Reclamation Scheme, Deep Failure Plane.

Official public record: [CDC Stacks PDF](https://stacks.cdc.gov/view/cdc/206707/cdc_206707_DS1.pdf), Figure 4-11.

- The six-slice calculation sheet publishes slice widths/heights/base angles, φ' = 35.3°, weights, pore-water resultants U, and separate Ordinary/Fellenius and Janbu calculation tables.
- The report gives final Ru = 0.150. The automated test converts the source's imperial inputs to SI and maps U as u·l for Fellenius and u·b for Janbu.
- **Fellenius:** published FoS = 1.35; independent solution from displayed rows = 1.356597102 (within 0.01).
- **Janbu Simplified, uncorrected:** published FoS = 1.32; independent solution from displayed rows = 1.322889335 (within 0.005).
- Detailed protocol: docs/verification/bureau-mines-example2-deep-fellenius-janbu.md. Automated checks: tests/test_bureau_mines_example2_deep_fellenius_janbu.m and tests/reference_checks.py.

**Scope:** a second solver-level case for both methods using a distinct slice configuration and pore-pressure distribution. It does not validate the geometry builder or the Ru estimation process.

### 5. Rocscience Slide2 Verification Problem #55 — Pockoski & Duncan test slope 1

Source: [Rocscience Slide2 Slope Stability Verification Manual](https://static.rocscience.cloud/assets/verification-and-theory/Slide2/Slide_SlopeStabilityVerification.pdf), Problem #55.

The manual reports results for all three target methods on a homogeneous, unreinforced slope with a water table:

| Method | Slide2 published FoS |
|---|---:|
| Bishop Simplified | 1.29 |
| Janbu Simplified | 1.15 |
| Ordinary / Fellenius | 1.05 |

This is a strong future cross-method candidate, but it is **not yet an executable benchmark** for the current engine. The published case is a critical-surface search, and the water table is represented by a non-horizontal piezometric profile. GeoStability currently supports only a horizontal hydrostatic water-table elevation and a finite sampled search; it does not yet reproduce the source search protocol or document a method-specific fixed-circle surface for all three methods. Do not compare these global-minimum outputs against an arbitrary fixed circle or approximate the piezometric profile without source-backed coordinates.

### 6. Ontario MNR — Geotechnical Principles for Stable Slopes, Tables 6.5 and 6.6

Source: [Geotechnical Principles for Stable Slopes](https://conservationontario.ca/fileadmin/pdf/Members_Program_Areas/Section_28_Regulations/LUPRegs_Geotechnical_Principles_Stable_Slopes_1998.pdf), Section 6.10, Tables 6.5–6.6.

- Table 6.5 reports Fellenius and Bishop factors of safety for three example slope conditions.
- Table 6.6 reports Fellenius, Bishop Simplified, and Janbu Simplified factors for six variants of a hypothetical slope.
- These tables are valuable published cross-method comparison references, but the tables do not provide the complete geometry, slice/surface definition, and material/groundwater inputs needed to reproduce the reported values. They are not suitable as automated numerical assertions by themselves.

### 7. USACE EM 1110-2-1902 — Appendix F

Source: [USACE EM 1110-2-1902, Slope Stability](https://www.publications.usace.army.mil/Portals/76/Publications/EngineerManuals/EM_1110-2-1902.pdf), Appendix F.

The appendix contains three materially different kinds of evidence; they must not be conflated.

- **Figure F-1 (no-water Bishop procedure):** the slice table is a blank calculation template. It defines the calculation sequence and equations F-1/F-2, but supplies no numerical slice inputs or reference FoS. It is a theory/procedure reference, not a numerical benchmark.
- **Figure F-11 (end-of-construction Bishop example):** this is a fixed circular surface with ten slices, two materials, and a published FoS of 1.33. The printed table reports rounded slice widths, weights, base angles, strengths, intermediate terms, and totals (ΣW sin α = 524; Σ resistance numerator = 698). However, recomputing the Bishop terms from the printed row inputs (c, φ, W, b, α) does not reproduce the printed intermediate numerator column or the reported FoS: using the displayed rounded inputs gives Σ(W sin α) = 522.556 (versus the printed 524), a resisting numerator of 758.231 at F = 1.33 (versus the printed 698), and a fixed-point root of approximately 1.455509, rather than 1.33. The table therefore cannot be promoted to an automated benchmark until the discrepancy is resolved against a higher-fidelity source or the original calculation workbook. No values are adjusted to force agreement.
- **Figure F-17 (steady seepage Bishop example):** the manual reports FoS = 2.01 for a nine-slice circular surface. The printed Figure F-17 table's numerator contains the external surface-load term p cos β and uses the pore-pressure term `u b` (without `sec α`), while the overall moment denominator contains ΣMₚ/R. This differs from Appendix C Eq. C-15, which uses `u b sec α`:
  \[
  F=\frac{\sum_i\left[c'_i b_i+(W_i+p_i\cos\beta_i-u_i b_i)\tan\phi'_i\right]/m_{\alpha,i}}
  {\sum_i W_i\sin\alpha_i-\sum_i M_{p,i}/R}.
  \]
  The published totals are Σ(resistance/mα) = 1476 kips, Σ(W sin α) = 764 kips, ΣMₚ = 8363 kip-ft, and R = 281 ft; substitution gives 2.010246, consistent with the reported 2.01. The Bishop kernel accepts prescribed p cos β slice terms and signed external moments through the Appendix C C-15 formulation. Because the printed F-17 table uses a different pore-pressure resultant, its intermediate columns are not a direct C-15 regression target. Independently, the example still cannot be reproduced end-to-end: the current geometry workflow does not derive those loads and moment arms from the source surface-water geometry, reconstruct the non-horizontal piezometric profile, or partition the mixed embankment/foundation geometry. It remains a future geometry/loading integration target, not a direct test of the current workflow. See [the detailed USACE Appendix F audit](usace-appendix-f-bishop-audit.md) for the source interpretation, arithmetic, and required capabilities.

**Decision:** no USACE Appendix F example is currently accepted as a second automated benchmark for the existing Bishop kernel. F-1 is procedural only; F-11 needs source-data reconciliation; F-17 requires model capabilities not yet implemented.

### 8. Rocscience Slide2 Verification Problem #43 — Janbu planar failure

Source: [Rocscience Slide2 Slope Stability Verification Manual](https://static.rocscience.cloud/assets/verification-and-theory/Slide2/Slide_SlopeStabilityVerification.pdf), Problem #43.

A Scribd-hosted excerpt of the manual reports a Janbu Simplified result of 1.352 for a planar failure case and identifies a 49.5° failure-plane angle. However, the independent XSLOPE reconstruction of Problem #43 identifies the 1.352 result as Spencer (matching SLOPE/W), not Janbu. This is a material method-label conflict, not a rounding issue. Until the official Problem #43 result table and its model/slice inputs are inspected directly, 1.352 must not be used as a Janbu regression target. The planar geometry and material properties (c' = 30 kPa, φ' = 30°, γ = 20 kN/m³) are useful leads, but the complete slice discretization and method-specific reference remain to be established.

## Implementation sequence

1. Preserve ACADS 1(a) as the Bishop fixed-circle regression; do not broaden its claim.
2. Resolve the USACE F-11 intermediate-table discrepancy from a higher-fidelity source. For F-17, first resolve the printed Appendix F versus Appendix C pore-pressure convention and 280 ft / 281 ft radius discrepancy; only then integrate source-derived loads, moment arms, and the piezometric profile.
3. Resolve the official method attribution for Problem #43, then reconstruct its slice inputs and independently verify the method-specific result before adding it to CI.
4. Reconcile the Bureau of Mines Figure 5-5 narrative/table discrepancy and seek a second independent Fellenius/Janbu published case with complete slice inputs; MNR Tables 6.5–6.6 remain comparison leads, not executable inputs.
5. Add the Pockoski–Duncan Problem #55 three-method case only after the piecewise-linear pore-pressure profile and compatible search protocol are implemented.

All published values remain separate from synthetic unit tests. A benchmark is marked passed only after the executable inputs and method assumptions are independently reviewed.
