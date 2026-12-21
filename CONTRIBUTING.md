# Contributing

## Engineering requirements

- Correctness and traceability take priority over feature count.
- Every numerical method (including Ordinary/Fellenius, Bishop Simplified, and Janbu Simplified) must include its governing equations, assumptions, sign conventions, units, and limitations.
- Every method or geometry change must include GNU Octave-compatible regression tests.
- Numerical outputs must be checked against hand-calculable cases and, where possible, traceable published benchmarks.
- Do not label a method verified based only on agreement with another unverified implementation.
- Never describe the software as certified, code-compliant, or construction-ready.

## Code requirements

- Keep the calculation core in MATLAB-compatible .m files.
- GNU Octave must remain the free execution and CI target.
- Avoid proprietary MATLAB toolboxes and third-party runtime dependencies.
- Use explicit input validation and descriptive error identifiers.
- Use SI units: m, kN/m, kPa, kN/m3, and degrees at the public API.
- Return structured diagnostics; do not silently clamp or repair physically invalid states.
- Keep visualization and file I/O separate from calculation kernels.

## Test workflow

Run from the repository root:

    octave --no-gui --quiet --eval "addpath('src'); addpath('tests'); run_tests"
    python3 tests/reference_checks.py
    octave --no-gui --quiet --eval "addpath('src'); addpath('tests'); run_examples"
    octave --no-gui --quiet --eval "graphics_toolkit('gnuplot'); addpath('src'); addpath('tests'); test_plot_slope_stability"

All four checks must pass before a pull request is considered ready. The plotting check requires gnuplot-nox, fonts-freefont-otf, and Ghostscript.
