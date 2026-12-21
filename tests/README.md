# Tests and verification

The test suite runs in GNU Octave without proprietary MATLAB toolboxes. The independent reference checks use only the Python standard library.

## Run the complete local checks

From the repository root:

```sh
octave --no-gui --quiet --eval "addpath('src'); addpath('tests'); run_tests"
python3 tests/reference_checks.py
octave --no-gui --quiet --eval "addpath('src'); addpath('tests'); run_examples"
octave --no-gui --quiet --eval "graphics_toolkit('gnuplot'); addpath('src'); addpath('tests'); test_plot_slope_stability"
```

The same four commands run in GitHub Actions. The plotting check additionally requires `gnuplot-nox`, `fonts-freefont-otf`, and Ghostscript.

## Coverage

`run_tests` includes:

- Ordinary/Fellenius, Bishop Simplified, and Janbu Simplified unit calculations;
- explicit validation of units, vector dimensions, angle limits, pore-pressure limits, external loads and moments, and solver options;
- convergence and deliberate non-convergence/failure-path checks;
- homogeneous and horizontal-layer circular geometry, exact area partition, water-table pressure, and degenerate geometry checks;
- fixed-entry/exit, three-parameter, and bounded adaptive search behavior, including boundaries and candidate budgets;
- ACADS 1(a) fixed-circle Bishop geometry and solver verification;
- Rocscience Hand Calculation #1 Bishop verification;
- U.S. Bureau of Mines Site 1 and Example 2 Fellenius/Janbu slice checks;
- cross-method regression on a shared seven-slice data set; and
- a headless plotting smoke test in `test_plot_slope_stability`.

`tests/reference_checks.py` independently recomputes the method equations with scalar Python calculations and bisection where appropriate. Published benchmark provenance, exact inputs, tolerances, and limitations are recorded in the [benchmark register](../docs/verification/benchmark-register.md).

A passing suite establishes regression evidence for the declared inputs and equations. It does not establish engineering certification, code compliance, global critical-surface optimality, or suitability for construction decisions.
