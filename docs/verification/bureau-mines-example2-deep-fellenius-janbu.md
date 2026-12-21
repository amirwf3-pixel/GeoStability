# U.S. Bureau of Mines Example 2 — deep-surface Fellenius and Janbu verification

## Source

Paul G. Swanson, J. Christopher Giese, and John S. Jones, *Surface Coal Mine Spoil Stability Study — Eastern Coal Province, Manual of Practice*, U.S. Bureau of Mines Open File Report 52(3)-84, August 1983, Figure 4-11, Example 2 — Revised Reclamation Scheme, Deep Failure Plane.

Official public record: https://stacks.cdc.gov/view/cdc/206707/cdc_206707_DS1.pdf

Figure 4-11 contains a complete six-slice calculation sheet for Ordinary/Fellenius and Janbu. The report gives the slice dimensions, base angles, friction angle, slice weights, pore-water resultants, intermediate terms, and method-specific factors of safety.

## Published slice inputs

The source uses feet and kip/ft per unit out-of-plane thickness. The printed values are:

| Slice | b (ft) | h (ft) | α (deg) | φ' (deg) | W (kip/ft) | U (kip/ft) |
|---:|---:|---:|---:|---:|---:|---:|
| 1 | 18 | 4 | 57 | 35.3 | 30.24 | 4.61 |
| 2 | 20 | 25 | 38.5 | 35.3 | 61.00 | 9.15 |
| 3 | 20 | 28 | 25.5 | 35.3 | 68.32 | 10.25 |
| 4 | 20 | 25 | 11 | 35.3 | 61.00 | 9.15 |
| 5 | 20 | 17 | 0 | 35.3 | 41.48 | 6.22 |
| 6 | 15 | 6 | -8 | 35.3 | 10.98 | 1.65 |

The source reports final Ru = 0.150. Cohesion is zero. The slice values are rounded in the published table.

## Pore-pressure mapping and units

The source tabulates the pore-water resultant U = Ru W. The SI conversion is applied before the solver call:

- 1 ft = 0.3048 m
- 1 kip/ft = 4.4482216152605 / 0.3048 kN/m

The same resultant is represented with the kernel-specific pressure convention:

- Fellenius: u·l = U, where l = b sec α.
- Janbu Simplified: u·b = U.

This avoids treating a force resultant as though it were a pressure and preserves the method-specific base-length convention.

## Results

| Method | GeoStability from displayed rows | Published Figure 4-11 |
|---|---:|---:|
| Ordinary / Fellenius | 1.356597102 | 1.35 |
| Janbu Simplified, uncorrected | 1.322889335 | 1.32 |

The differences are consistent with the precision of the displayed inputs and calculation-sheet totals. Acceptance bands are 0.01 for the two-decimal Fellenius result and 0.005 for the two-decimal Janbu result.

## Automated coverage

- GNU Octave: tests/test_bureau_mines_example2_deep_fellenius_janbu.m
- Independent Python calculation: tests/reference_checks.py
- Registered in tests/run_tests.m

This is a solver-level verification on prescribed slice data. It does not validate reconstruction of the cross-section, the Ru estimation procedure, the failure-surface search, or design suitability.
