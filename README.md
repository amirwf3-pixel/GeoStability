# GeoStability

**Transparent limit-equilibrium analysis for geotechnical slope stability.**

GeoStability is an open-source engineering project for 2D soil-slope stability analysis using limit-equilibrium methods. The computational core is written in MATLAB-compatible .m files and runs with free GNU Octave.

> **Development status:** Ordinary/Fellenius and Bishop Simplified slice kernels are implemented with automated GNU Octave tests and independent Python reference checks. Geometry generation, critical-surface search, and published-benchmark verification are not yet complete. Do not use this repository for design or construction decisions.

## Current capabilities

| Capability | Status |
|---|---|
| Ordinary / Fellenius FoS kernel | Implemented |
| Bishop Simplified FoS kernel | Implemented; iterative |
| Effective cohesion, friction and base pore pressure | Kernel inputs |
| Per-slice force terms and diagnostics | Implemented |
| GNU Octave automated tests | Passing |
| Independent Python numerical cross-checks | Passing |
| Geometry and stratigraphy model | Planned |
| Critical circular slip-surface search | Planned |
| Published benchmark verification | Required before engineering claims |
| Browser-based analysis interface | Planned |

## Numerical methods

- **Ordinary / Fellenius:** neglects interslice forces.
- **Bishop Simplified:** satisfies vertical force equilibrium per slice and overall moment equilibrium; interslice shear is neglected. The implicit FoS is solved iteratively.

Each method documents its assumptions, units, convergence behaviour, and limitations in [the method scope](docs/theory/method-scope.md).

## Technology

- MATLAB-compatible .m computational core.
- GNU Octave as the free execution and CI target; no proprietary MATLAB runtime is required.
- Python standard library for an independent numerical reference implementation.
- GitHub Actions for automated regression tests.
- Markdown documentation and a planned GitHub Pages showcase.

## Repository layout

    GeoStability/
    ├── src/                 # Engineering calculation kernels
    ├── tests/               # Unit and independent reference tests
    ├── examples/            # Reproducible inputs
    ├── docs/
    │   ├── theory/          # Equations, assumptions, and references
    │   └── verification/    # Benchmark evidence
    └── .github/workflows/   # Automated checks

## Run locally

From the repository root:

    octave --no-gui --quiet --eval "addpath('src'); addpath('tests'); run_tests"
    python3 tests/reference_checks.py

Both checks run automatically on pushes and pull requests to main.

## Engineering integrity

A factor of safety is meaningful only in the context of its method, assumptions, geometry, loading, groundwater model, and search strategy. The current kernels accept already-derived slice properties; they do not generate or validate a complete slope geometry.

Passing unit tests and independent equation checks does not constitute validation against a published engineering benchmark. This is an educational and research tool under development. It is not certified, does not establish code compliance, and must not be treated as a substitute for project-specific geotechnical investigation, engineering judgement, or independent review.

## Roadmap

- [x] Establish project scope and repository structure.
- [x] Implement Ordinary/Fellenius kernel and unit tests.
- [x] Implement Bishop Simplified kernel and iterative tests.
- [x] Add independent Python reference checks.
- [ ] Build geometry, material, and groundwater data models.
- [ ] Verify both methods against traceable published benchmarks.
- [ ] Implement critical circular slip-surface search.
- [ ] Add layered soil and groundwater profile support.
- [ ] Publish a benchmark verification report.
- [ ] Build a browser-based project showcase.

## Contributing

Numerical contributions must include governing equations, references, assumptions, and tests demonstrating expected behaviour. Correctness takes priority over feature count.

## License

MIT. See [LICENSE](LICENSE).
