# Published Benchmark Register

This register separates executable verification cases from published results that are useful for future work but are not yet reproducible with the current model scope.

## Acceptance rule

A published result becomes an automated benchmark only when the source provides enough information to reproduce the same problem: geometry, material parameters, groundwater/loading assumptions, slip surface or search definition, method variant, and a reference result at a stated precision. A result from a different slip surface or a different method variant is not treated as a direct comparison. No correction factor is calibrated merely to force agreement.

## Current coverage

| Method | Published executable benchmark | Current status |
|---|---|---|
| Bishop Simplified | ACADS 1(a), Slide2 Verification Problem #1, fixed circular surface | Implemented and regression-tested |
| Ordinary / Fellenius | None meeting the complete-input rule yet | Synthetic analytical and independent-reference tests only |
| Janbu Simplified (uncorrected) | None meeting the complete-input rule yet | Synthetic analytical and independent-reference tests only |

## Source audit

### 1. ACADS 1(a) — Slide2 Verification Problem #1

Source: [Rocscience Slide2 Slope Stability Verification Manual](https://static.rocscience.cloud/assets/verification-and-theory/Slide2/Slide_SlopeStabilityVerification.pdf), Problem #1.

- **Usable now:** Bishop Simplified fixed-circle reproduction. The manual publishes the soil parameters, ground profile, Bishop circle centre/endpoints and the Slide2 Bishop result (0.987).
- **Implemented reference:** docs/verification/acads-1a-bishop.md and tests/test_acads_1a_bishop_benchmark.m.
- **Not a Fellenius benchmark:** the Problem #1 result table does not publish an Ordinary/Fellenius result.
- **Not a direct uncorrected-Janbu benchmark:** the table reports *Janbu Corrected* (0.990), and the annotated Janbu result uses a different circle from the Bishop result. GeoStability implements the uncorrected Janbu Simplified kernel with an optional externally supplied correction factor. The corrected value and different surface must not be presented as a direct validation of the uncorrected kernel.

### 2. Rocscience Slide2 Verification Problem #55 — Pockoski & Duncan test slope 1

Source: [Rocscience Slide2 Slope Stability Verification Manual](https://static.rocscience.cloud/assets/verification-and-theory/Slide2/Slide_SlopeStabilityVerification.pdf), Problem #55.

The manual reports results for all three target methods on a homogeneous, unreinforced slope with a water table:

| Method | Slide2 published FoS |
|---|---:|
| Bishop Simplified | 1.29 |
| Janbu Simplified | 1.15 |
| Ordinary / Fellenius | 1.05 |

This is a strong future cross-method candidate, but it is **not yet an executable benchmark** for the current engine. The published case is a critical-surface search, and the water table is represented by a non-horizontal piezometric profile. GeoStability currently supports only a horizontal hydrostatic water-table elevation and a finite sampled search; it does not yet reproduce the source search protocol or document a method-specific fixed-circle surface for all three methods. Do not compare these global-minimum outputs against an arbitrary fixed circle or approximate the piezometric profile without source-backed coordinates.

### 3. Ontario MNR — Geotechnical Principles for Stable Slopes, Tables 6.5 and 6.6

Source: [Geotechnical Principles for Stable Slopes](https://conservationontario.ca/fileadmin/pdf/Members_Program_Areas/Section_28_Regulations/LUPRegs_Geotechnical_Principles_Stable_Slopes_1998.pdf), Section 6.10, Tables 6.5–6.6.

- Table 6.5 reports Fellenius and Bishop factors of safety for three example slope conditions.
- Table 6.6 reports Fellenius, Bishop Simplified, and Janbu Simplified factors for six variants of a hypothetical slope.
- These tables are valuable published cross-method comparison references, but the tables do not provide the complete geometry, slice/surface definition, and material/groundwater inputs needed to reproduce the reported values. They are not suitable as automated numerical assertions by themselves.

### 4. USACE EM 1110-2-1902 — Appendix F

Source: [USACE EM 1110-2-1902, Slope Stability](https://www.publications.usace.army.mil/Portals/76/Publications/EngineerManuals/EM_1110-2-1902.pdf), Appendix F.

Appendix F provides worked Simplified Bishop calculations, including no-water and seepage cases. It is a useful independent source for expanding Bishop verification and checking slice-level terms. It does not, by itself, provide a matching three-method benchmark set for the current Ordinary and Janbu kernels.

### 5. Rocscience Slide2 Verification Problem #43 — Janbu planar failure

Source: [Rocscience Slide2 Slope Stability Verification Manual](https://static.rocscience.cloud/assets/verification-and-theory/Slide2/Slide_SlopeStabilityVerification.pdf), Problem #43.

The manual reports a Janbu Simplified result of 1.352 for a planar failure case and identifies a 49.5° failure-plane angle. This is a potential Janbu kernel-only reference because the solver accepts slice arrays independently of the circular geometry builder. It is not yet accepted as a regression benchmark: the exact slice discretization and complete slice-level input data must first be reconstructed and independently checked against the source method.

## Implementation sequence

1. Preserve ACADS 1(a) as the Bishop fixed-circle regression; do not broaden its claim.
2. Extract and independently reconstruct the USACE Appendix F Bishop slice tables as a second Bishop reference.
3. Reconstruct the Janbu Problem #43 slice inputs and verify the 1.352 reference before adding it to CI.
4. Obtain complete input/model data for a Fellenius reference case; MNR Tables 6.5–6.6 are reference leads, not executable inputs.
5. Add the Pockoski–Duncan Problem #55 three-method case only after the piecewise-linear pore-pressure profile and compatible search protocol are implemented.

All published values remain separate from synthetic unit tests. A benchmark is marked passed only after the executable inputs and method assumptions are independently reviewed.
