# GeoStability

**Transparent limit-equilibrium analysis for geotechnical slope stability.**

GeoStability is an open-source engineering project for soil-slope stability analysis using limit-equilibrium methods. It is being developed with a MATLAB/ GNU Octave-compatible computational core, reproducible benchmark cases, and explicit documentation of assumptions.

> **Development status:** Initial Ordinary/Fellenius calculation kernel implemented. Automated GNU Octave tests and CI are added; published-benchmark verification and full slope-geometry workflow remain incomplete. Do not use this repository for design or construction decisions.

## Objectives

- Implement traceable limit-equilibrium calculations.
- Support user-defined slope geometry and layered soil profiles.
- Account for groundwater and pore-water pressure.
- Search for critical circular slip surfaces.
- Compare methods and report factors of safety (FoS).
- Verify results against published examples and independent calculations.

## Planned methods

| Method | Planned scope |
|---|---|
| Ordinary / Fellenius | Initial implementation |
| Bishop Simplified | Initial implementation |
| Janbu Simplified | Subsequent implementation |
| Morgenstern–Price | Later, after formulation verification |

Methods will be added only with documented equations, convergence criteria, limitations, and regression tests.

## Technology

- **Primary:** MATLAB-compatible .m source
- **Free execution target:** GNU Octave
- **Verification:** Independent numerical checks and published benchmark examples
- **Automation:** GitHub Actions
- **Documentation:** Markdown and GitHub Pages

MATLAB is optional; supported core workflows must not require a paid MATLAB licence.

## Repository layout

    GeoStability/
    ├── src/                 # Engineering calculation core
    ├── tests/               # Unit and regression tests
    ├── examples/            # Reproducible example inputs
    ├── docs/
    │   ├── theory/          # Equations, assumptions, and references
    │   └── verification/    # Benchmark evidence
    └── .github/workflows/   # Automated checks

## Engineering integrity

A factor of safety is meaningful only in the context of its method, assumptions, geometry, loading, groundwater model, and search strategy. GeoStability will expose these inputs rather than hide them behind a single result.

This is an educational and research tool under development. It is not certified, does not establish code compliance, and must not be treated as a substitute for project-specific geotechnical investigation, engineering judgement, or independent review.

## Development principles

1. Correctness before feature count.
2. Every numerical method has a documented formulation.
3. Every release-critical calculation has automated tests.
4. No unsupported claims of accuracy or design readiness.
5. Free and reproducible development workflow.

## Roadmap

- [x] Establish project scope and repository structure.
- [ ] Define geometry, material, and groundwater data models.
- [x] Implement the initial slice-based Ordinary/Fellenius calculation kernel and unit tests.\n- [ ] Verify against a traceable published benchmark.
- [ ] Implement and test Bishop Simplified analysis.
- [ ] Add critical circular slip-surface search.
- [ ] Add layered soil and groundwater support.
- [ ] Publish benchmark verification report.
- [ ] Build a browser-based project showcase.

## Contributing

Issues and technical discussions are welcome. Numerical contributions should include governing equations, references, assumptions, and tests demonstrating expected behaviour.

## License

MIT. See LICENSE.
