# GeoStability

**Transparent limit-equilibrium analysis for geotechnical slope stability.**

GeoStability is an open-source engineering project for 2D soil-slope stability analysis using limit-equilibrium methods. The computational core is written in MATLAB-compatible .m files and runs with free GNU Octave.

> **Development status:** Ordinary/Fellenius and Bishop Simplified slice kernels, homogeneous circular geometry generation, and a sampled fixed-entry/exit circular candidate search are implemented. Automated GNU Octave tests and independent Python reference checks run in CI. Full global search, layered stratigraphy, and published-benchmark verification remain incomplete. Do not use this repository for design or construction decisions.

## Current capabilities

| Capability | Status |
|---|---|
| Ordinary / Fellenius FoS kernel | Implemented |
| Bishop Simplified FoS kernel | Implemented; iterative |
| Homogeneous circular slip geometry to slices | Implemented |
| Piecewise-linear ground profile | Supported |
| Exact circular-arc and ground-profile slice area | Implemented |
| Sampled circular candidates for fixed entry/exit points | Implemented |
| Effective cohesion, friction and constant base pore pressure | Supported |
| Per-slice force terms and diagnostics | Implemented |
| GNU Octave automated tests | Passing |
| Independent Python numerical cross-checks | Passing |
| Layered soil and groundwater model | Planned |
| Full critical circular slip-surface search | Planned |
| Published benchmark verification | Required before engineering claims |
| Browser-based analysis interface | Planned |

## Numerical methods

- **Ordinary / Fellenius:** neglects interslice forces.
- **Bishop Simplified:** satisfies vertical force equilibrium per slice and overall moment equilibrium; interslice shear is neglected. The implicit FoS is solved iteratively.

The geometry builder currently supports one homogeneous soil unit, a piecewise-linear ground surface, and a lower circular slip arc. The search routine samples a one-parameter family of circles passing through one fixed ground entry/exit pair. Its minimum is only the best sampled candidate in that family, not a global critical factor of safety.

See [the method scope and limitations](docs/theory/method-scope.md).

## Technology

- MATLAB-compatible .m computational core.
- GNU Octave as the free execution and CI target; no proprietary MATLAB runtime is required.
- Python standard library for an independent numerical reference implementation.
- GitHub Actions for automated regression tests.
- Markdown documentation and a planned GitHub Pages showcase.

## Repository layout

    GeoStability/
    ├── src/                 # Geometry, search, and calculation kernels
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

A factor of safety is meaningful only in the context of its method, assumptions, geometry, loading, groundwater model, and search strategy. The current geometry builder does not model stratigraphy, groundwater flow, external water forces, surcharge, or tension cut-offs. The circular search is deliberately bounded to a fixed entry/exit pair and a user-supplied centre-offset grid.

Passing unit tests and independent equation checks does not constitute validation against a published engineering benchmark. This is an educational and research tool under development. It is not certified, does not establish code compliance, and must not be treated as a substitute for project-specific geotechnical investigation, engineering judgement, or independent review.

## Roadmap

- [x] Establish project scope and repository structure.
- [x] Implement Ordinary/Fellenius kernel and unit tests.
- [x] Implement Bishop Simplified kernel and iterative tests.
- [x] Add independent Python reference checks.
- [x] Build homogeneous circular geometry-to-slice generator.
- [x] Add sampled fixed-entry/exit circular candidate search.
- [ ] Expand to a robust global critical-surface search.
- [ ] Add layered soil and groundwater profile models.
- [ ] Verify both methods against traceable published benchmarks.
- [ ] Publish a benchmark verification report.
- [ ] Build a browser-based project showcase.

## Contributing

Numerical contributions must include governing equations, references, assumptions, and tests demonstrating expected behaviour. Correctness takes priority over feature count.

## License

MIT. See [LICENSE](LICENSE).
