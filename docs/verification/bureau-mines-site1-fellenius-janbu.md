# U.S. Bureau of Mines Site 1 — Fellenius and Janbu slice-table verification

## Source

Paul G. Swanson, J. Christopher Giese, and John S. Jones, *Surface Coal Mine Spoil Stability Study — Eastern Coal Province*, U.S. Bureau of Mines, Open File Report 84-52 (1), August 1983, Volume I, Figure 5-5, Site No. 1 — Initial Reclamation Scheme.

Official public record: https://stacks.cdc.gov/view/cdc/235406/cdc_235406_DS1.pdf

Figure 5-5 provides a seven-slice calculation sheet with slice widths, heights, base inclinations, friction angles, weights, pore-water resultants, and intermediate Fellenius and Janbu terms. The report's equations identify the Ordinary/Fellenius and Janbu formulations used in the sheet.

## Published slice inputs

The source uses feet and kip/ft per unit out-of-plane thickness. The table below transcribes the printed values.

| Slice | b (ft) | h (ft) | α (deg) | φ' (deg) | W (kip/ft) | U = Ru W (kip/ft) |
|---:|---:|---:|---:|---:|---:|---:|
| 1 | 23 | 13 | 51 | 38.0 | 37.38 | 14.80 |
| 2 | 20 | 22 | 21 | 20.1 | 55.00 | 21.78 |
| 3 | 75 | 21 | 15.5 | 20.1 | 196.88 | 77.96 |
| 4 | 50 | 20 | 15.5 | 20.1 | 125.00 | 49.50 |
| 5 | 18 | 19 | 9 | 20.1 | 42.75 | 16.93 |
| 6 | 13 | 17 | 6 | 38.0 | 27.65 | 10.94 |
| 7 | 33 | 11 | -10 | 38.0 | 45.38 | 17.97 |

- Cohesion is zero for this calculation sheet.
- The report gives final Ru = 0.396 and tabulates each slice's U = Ru W.
- The table values are rounded in the source; calculations use the displayed row values.
- Widths and weights are converted to SI before being passed to GeoStability. The conversion is ratio-preserving.

## Pore-pressure mapping

The source tabulates the pore-water resultant U, not a pressure in kPa. The two kernels express the same resultant using different geometric lengths:

- **Fellenius:** the base-normal resultant is W cos α − U. GeoStability's kernel uses W cos α − u l, so set base length l = b sec α and u = U/l.
- **Janbu Simplified:** the effective slice term is W − U. GeoStability's kernel uses W − u b, so set u = U/b.

This method-specific mapping is necessary to preserve the published resultant. Reusing the same numerical pressure value for both kernels would be dimensionally and mechanically incorrect.

## Results

| Method | GeoStability from displayed slice rows | Published calculation sheet |
|---|---:|---:|
| Ordinary / Fellenius | 0.934733936 | 0.94 |
| Janbu Simplified, uncorrected | 0.951964934 | 0.954 |

The Fellenius source table reports Σ(N tan φ') = 127.55 and Σ(W sin α) = 136.38, giving 0.94 to two decimals. The row-wise displayed values have small rounding/summation differences; the regression therefore uses a 0.01 source-precision band.

The Janbu table shows an assumed FoS of 0.98 and a recalculated value of 0.954. It also notes that an assumed FoS of 0.95 recalculates to 0.95. The independent root from the displayed slice rows is 0.951964934, within 0.005 of the table's 0.954.

**Source inconsistency:** the narrative on report page 79 describes the Figure 5-5 result as “about 0.975”, which conflicts with the method-specific Figure 5-5 calculation sheet values (0.94 and 0.954). This benchmark records the explicit row-level calculation tables and does not use 0.975 as a method-specific target. The narrative discrepancy remains documented rather than silently reconciled.

## Automated coverage

- GNU Octave: tests/test_bureau_mines_site1_fellenius_janbu.m
- Independent Python calculation: tests/reference_checks.py
- Registered in tests/run_tests.m

This verifies the two solver kernels on the published slice inputs. It does not validate reconstruction of the original site geometry, the Ru estimation procedure, circular/non-circular search, or design suitability.
