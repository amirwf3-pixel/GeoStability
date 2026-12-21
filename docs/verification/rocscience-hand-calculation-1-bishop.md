# Rocscience Hand Calculation #1 — Bishop Simplified benchmark

## Source

Rocscience, *Hand Calculation #1: Simple Homogeneous Dry Slope*.

Official PDF: https://static.rocscience.cloud/assets/verification-and-theory/Slide2/Hand-Calculation-1-Simple-Homogeneous-Dry-Slope.pdf

The source prescribes a circular failure surface and seven vertical slices. The slice data are measured from the published cross-section; this benchmark therefore checks the Bishop solver against prescribed slice inputs, not the geometry builder.

## Published inputs

| Slice | Horizontal width b (m) | Average height h (m) | Base angle α (deg) |
|---:|---:|---:|---:|
| 1 | 2.5 | 0.80 | -9.0 |
| 2 | 2.5 | 2.30 | 0.5 |
| 3 | 2.5 | 3.30 | 9.0 |
| 4 | 2.5 | 3.90 | 18.5 |
| 5 | 2.5 | 4.10 | 28.0 |
| 6 | 2.5 | 3.60 | 39.0 |
| 7 | 2.5 | 1.65 | 52.0 |

Homogeneous material properties:

- Effective cohesion: c' = 20 kPa
- Effective friction angle: φ' = 20°
- Unit weight: γ = 20 kN/m³
- Pore pressure: u = 0 kPa

Slice weights are reconstructed from the published dimensions:

\[
W_i=b_i h_i\gamma
\]

This gives W = [40, 115, 165, 195, 205, 180, 82.5] kN/m.

## Method and formulation

The benchmark uses the Simplified Bishop fixed-point equation implemented by GeoStability:

\[
F=\frac{\displaystyle\sum_i
\frac{c'_i b_i+(W_i-u_i b_i)\tan\phi'_i}
{\cos\alpha_i+\frac{\sin\alpha_i\tan\phi'_i}{F}}}
{\displaystyle\sum_i W_i\sin\alpha_i}
\]

The hand-calculation document first writes cohesion resistance along the inclined base as c'l, with l = b sec α. Its vertical-equilibrium substitution simplifies the final fixed-point numerator to c'b, consistent with the kernel formulation above.

## Results

| Result | FoS |
|---|---:|
| GeoStability, independent bisection | 2.112942662 |
| Rocscience hand calculation | 2.113 |
| Rocscience Slide verification | 2.113 |

Rocscience specifies a hand-calculation tolerance of 0.005. The GeoStability result differs from the published value by approximately 0.0000573 and is within that tolerance.

## Automated coverage

- GNU Octave test: tests/test_rocscience_hand_calculation_1_bishop.m
- Independent Python bisection: tests/reference_checks.py
- Registered in tests/run_tests.m

The same seven-slice input is also evaluated by the Ordinary/Fellenius and uncorrected Janbu kernels as a cross-method regression:
- Ordinary/Fellenius: 2.029039903
- Janbu Simplified (uncorrected): 1.968622680

These two values are independently computed from the method equations in Python; **Rocscience does not publish them for this example**, so they are not external validation targets. They only check deterministic implementation consistency on a shared slice dataset.

This benchmark does not establish accuracy of slice geometry generation, critical-surface search, groundwater modelling, or construction suitability.
