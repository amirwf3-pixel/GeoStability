# Tests and verification

Tests will run in GNU Octave where practical and must not require proprietary MATLAB toolboxes.

Each numerical method must have:
- unit tests for input validation and slice calculations;
- benchmark/regression tests with documented provenance;
- convergence and failure-mode tests;
- explicit numeric tolerances justified by the reference data.

A passing test suite is necessary but does not, by itself, establish engineering suitability.
\n## Current coverage\n\n`run_tests` executes the Ordinary/Fellenius kernel tests in GNU Octave. Coverage includes a hand-checkable cohesion-only case, friction and pore-pressure contributions, negative effective-normal-force diagnostics, and invalid input rejection. These are unit tests, not a published benchmark validation.\n