# GeoStability

[![Octave regression tests](https://github.com/amirwf3-pixel/GeoStability/actions/workflows/octave-regression.yml/badge.svg)](https://github.com/amirwf3-pixel/GeoStability/actions/workflows/octave-regression.yml)

**Transparent limit-equilibrium analysis for geotechnical slope stability.**

GeoStability is an open-source engineering project for 2D soil-slope stability analysis using limit-equilibrium methods. The computational core is written in MATLAB-compatible .m files and runs with free GNU Octave.

> **Development status:** Ordinary/Fellenius, Bishop Simplified, and Janbu Simplified slice kernels, homogeneous and horizontal-layer circular geometry generation, and sampled plus bounded adaptive circular-candidate search are implemented. Six solver-level comparisons against published slice calculations now cover all three methods; ACADS 1(a) additionally verifies one fixed circular surface through the geometry pipeline. Global critical-surface optimization, inclined/irregular stratigraphy, and broader independent benchmark coverage remain incomplete. Do not use this repository for design or construction decisions.

## Quick start

The fastest way to use GeoStability is the browser workbench — no installation:

1. Open **[GeoStability Workbench](https://amirwf3-pixel.github.io/GeoStability/app/)**.
2. The **Basic slope** example is listed first under *Quick start* — pick it and
   press **Load example** (every field is editable afterwards). The app opens
   with the ACADS 1(a) benchmark already loaded, which is equally runnable as-is.
3. Press **Run analysis** (available from any step). Read the factor of safety,
   inspect the cross-section and slice table, then **Export PDF report**.

Five editable examples ship with the tool: *Basic slope* (recommended first
run), *ACADS 1(a)* (published benchmark), *Two-layer soil*, *Groundwater*, and
*Advanced search*. Examples are learning starting points — **not design
recommendations**. Parameter ranges and troubleshooting are documented in the
[user guide §11](docs/user-guide.md).

## Current capabilities

| Capability | Status |
|---|---|
| Ordinary / Fellenius FoS kernel | Implemented |
| Same-circle comparison of all three methods | Implemented |
| Bishop Simplified FoS kernel | Implemented; iterative; prescribed slice-level external loads and signed moments supported |
| Janbu Simplified FoS kernel | Implemented; iterative; optional external correction factor |
| Homogeneous and horizontal-layer circular geometry to slices | Implemented |
| Horizontal layered soil units and slice-weight partition | Implemented |
| Hydrostatic water-table base pore pressure | Implemented |
| Piecewise-linear ground profile | Supported |
| Exact circular-arc and ground-profile slice area | Implemented |
| Sampled circular candidates for fixed entry/exit points | Implemented |
| Three-parameter entry/exit/centre grid search | Implemented; finite grid only |
| Bounded adaptive refinement of the three-parameter grid | Implemented; explicit bounds and candidate budget |
| ACADS 1(a) Bishop fixed-circle geometry + solver verification | Passed |
| Rocscience Hand Calculation #1 Bishop slice benchmark | Passed |
| U.S. Bureau of Mines Fellenius slice benchmarks (2 cases) | Passed with source-precision caveats |
| U.S. Bureau of Mines Janbu Simplified slice benchmarks (2 cases) | Passed with source-precision caveats |
| GNU Octave automated tests | Passing |
| Independent Python numerical cross-checks | Passing |
| Inclined/irregular stratigraphy | Planned |
| Geometry-derived seepage and external water/surcharge forces | Planned |
| Continuous/global critical-surface optimization | Planned |
| Broader independent benchmark coverage and source reconciliation | In progress |
| Browser-based analysis interface (GeoStability Workbench) | Implemented; static no-build app in `app/`, wizard workflow, live SVG plots, PDF export |
| Frontend numerical parity with the Octave/Python reference | Implemented; automated in CI |

## Numerical methods

- **Ordinary / Fellenius:** neglects interslice forces.
- **Bishop Simplified:** satisfies vertical force equilibrium per slice and overall moment equilibrium; interslice shear is neglected. The implicit FoS is solved iteratively.
- **Janbu Simplified:** satisfies vertical slice force equilibrium and overall horizontal force equilibrium, but not overall moment equilibrium. The implicit uncorrected FoS is solved iteratively; an optional externally supplied correction factor is applied only after convergence.

The geometry builder supports either one homogeneous soil unit or a stack of horizontal soil layers, a piecewise-linear ground surface, a lower circular slip arc, and hydrostatic water-table pore pressure. The Bishop slice kernel additionally accepts prescribed resultants acting normal to slice tops, slice-top inclinations, signed external moments, and slip-circle radius; the geometry workflow does not yet derive these actions from surcharge or surface-water geometry. The water table must remain at or below the ground surface across the analysed interval; ponded water and seepage faces are not modelled. All three methods can be run on the same generated slice model for direct comparison. A plotting helper visualizes the generated slices and selected circular surface. The search routines sample circles over entry/exit coordinates and centre offsets. The adaptive routine inserts midpoints around top candidates within explicit bounds and a per-level candidate budget. The minimum is still only the best candidate in a bounded finite grid, not a guaranteed global critical factor of safety. See the [adaptive-search method note](docs/theory/adaptive-search.md).

Project site: https://amirwf3-pixel.github.io/GeoStability/

See the [user guide](docs/user-guide.md), [method scope and limitations](docs/theory/method-scope.md), [adaptive-search method note](docs/theory/adaptive-search.md), [published benchmark register](docs/verification/benchmark-register.md), and the [release notes](RELEASE_NOTES.md). Detailed records: [ACADS 1(a) Bishop](docs/verification/acads-1a-bishop.md), [Rocscience Hand Calculation #1 Bishop](docs/verification/rocscience-hand-calculation-1-bishop.md), [Bureau of Mines Site 1 Fellenius/Janbu](docs/verification/bureau-mines-site1-fellenius-janbu.md), and [Bureau of Mines Example 2 Fellenius/Janbu](docs/verification/bureau-mines-example2-deep-fellenius-janbu.md).

## Technology

- MATLAB-compatible .m computational core.
- GNU Octave as the free execution and CI target; no proprietary MATLAB runtime is required.
- Python standard library for an independent numerical reference implementation.
- Browser application: plain ES modules (no build step), SVG plotting, vendored jsPDF (MIT).
- GitHub Actions for automated regression tests, frontend parity tests, and Pages deployment.
- Markdown documentation and a live GitHub Pages project site.

## Repository layout

    GeoStability/
    ├── src/                 # Geometry, search, and calculation kernels
    ├── tests/               # Unit and independent reference tests
    ├── app/                 # Browser application (GeoStability Workbench)
    │   ├── js/core/         # JavaScript port of the numerical core
    │   ├── js/ui/           # Wizard, forms, dashboard, plots, PDF report
    │   └── tests/           # Node.js unit, frontend, and parity tests
    ├── examples/            # Reproducible inputs
    ├── docs/
    │   ├── theory/          # Equations, assumptions, and references
    │   └── verification/    # Benchmark evidence
    ├── site/                # Public project and verification pages
    └── .github/workflows/   # Automated checks

## Web application (GeoStability Workbench)

A static, no-build browser application lives in `app/`. It runs the verified numerical
core (a line-faithful JavaScript port of `src/*.m`) entirely in the browser and offers:

- A four-step wizard: geometry → materials → method & search → results,
  with units, hard limits, indicative ranges, and inline validation on every
  field; step links jump freely (forward jumps are validated).
- **Quick start bar:** five explained examples (Basic slope, ACADS 1(a),
  layered, groundwater, advanced search), a one-click **Run analysis** button
  that works from any step, JSON import, and confirmed Reset.
- Results dashboard ordered as an engineering report: status strip (with run
  timestamp) → factor of safety for all three methods → method comparison →
  interpretation → cross-section plot → model/search summary → warnings →
  slice-level data → method assumptions. Slice counts are always reported as
  **nominal request**, **computational slices** (what the builder produced —
  ground vertices and layer crossings are inserted into the boundaries) and
  **slice boundaries** (always one more than slices, e.g. ACADS 1(a): 10 → 11 → 12).
- Explicit result states — never-run (empty), current, stale (inputs changed),
  running (buttons disabled), and failed (errors listed, previous results
  cleared, retry offered) — with mutually exclusive panels and a run timestamp
  in the status strip; regression-tested against the real stylesheet.
- Interactive SVG plots built from the computed model (slice boundaries, soil layers,
  water table, candidate arcs, hover read-outs).
- PDF report export (inputs, results, plot, slice-level data, assumptions,
  warnings, version) and versioned JSON input export **and import** with strict
  validation — invalid files are rejected without touching the form. Both
  exports carry the **last-run snapshot** with provenance: the PDF shows the
  run timestamp and marks the snapshot OUTDATED when inputs changed since;
  JSON adds `run_timestamp` and `stale_at_export` (import ignores unknown keys).
- Stale-result detection: editing inputs after a run marks the results as
  outdated and relabels exports until you re-run. Reset and preset switching
  require confirmation so edits are never lost silently. The quick-start
  description distinguishes the **selected** example from the one **loaded**
  in the form.
- Pre-run advisory notes for admissible-but-ambiguous inputs (e.g. a water
  table overriding prescribed pore pressures, external actions paired with a
  non-Bishop primary method).

Run the frontend test suite (Node.js ≥ 20):

    cd app && npm install && npm test

Serve the app locally:

    python3 -m http.server 8080 --directory app

The app is deployed to GitHub Pages under `/app/` by the Pages workflow:
https://amirwf3-pixel.github.io/GeoStability/app/

Numerical trust chain: `src/*.m` (reference) → Octave CI fixtures and the independent
Python reference → `app/js/core/*` (port) → automated parity tests in CI on every
change. See [docs/user-guide.md](docs/user-guide.md) for the engineering scope.

## Run locally

From the repository root:

    octave --no-gui --quiet --eval "addpath('src'); addpath('tests'); run_tests"
    python3 tests/reference_checks.py
    octave --no-gui --quiet --eval "addpath('src'); addpath('tests'); run_examples"
    octave --no-gui --quiet --eval "graphics_toolkit('gnuplot'); addpath('src'); addpath('tests'); test_plot_slope_stability"

All four checks run automatically on pushes and pull requests to main. The plotting smoke test requires gnuplot-nox, fonts-freefont-otf, and Ghostscript.

Frontend and parity tests:

    cd app && npm install && npm test

The full application test suite (kernels, geometry, search, validation, form/DOM
behaviour, dashboard, plots, PDF report, and Octave parity) runs automatically on
pushes and pull requests via `.github/workflows/app-tests.yml`; the parity job
generates Octave fixtures inside CI.

## Engineering integrity

The ACADS 1(a) regression reproduces one published circular surface and matches the reported Slide2 Bishop factor of safety within 0.024%. Five additional solver-level reference checks use prescribed slice inputs for Bishop, Fellenius, and Janbu; they do not independently validate geometry generation. The Bureau of Mines calculation sheets contain documented rounding and narrative inconsistencies, which are preserved in the benchmark records. None of these checks validates global critical-surface search. The current geometry builder does not model inclined or irregular stratigraphy, seepage, automatic external-water/surcharge load generation, or tension cut-offs. Bishop external loads are accepted only as user-prescribed slice-level inputs; they are not generated from geometry.

Passing regression tests and solver-level published references does not establish engineering suitability. This is an educational and research tool under development. It is not certified, does not establish code compliance, and must not be treated as a substitute for project-specific geotechnical investigation, engineering judgement, or independent review.

## Roadmap

- [x] Establish project scope and repository structure.
- [x] Implement Ordinary/Fellenius kernel and unit tests.
- [x] Implement Bishop Simplified kernel and iterative tests.
- [x] Implement Janbu Simplified kernel and iterative tests.
- [x] Add independent Python reference checks.
- [x] Build homogeneous and horizontal-layer circular geometry-to-slice generator.
- [x] Add sampled fixed-entry/exit circular candidate search.
- [x] Add finite entry/exit/centre-offset grid search.
- [x] Add bounded adaptive midpoint refinement of the circular candidate grid.
- [x] Verify Bishop fixed-circle geometry and solver against ACADS 1(a) / Slide2.
- [x] Add published slice-level solver references for Bishop, Fellenius, and Janbu.
- [ ] Expand to a robust global critical-surface search.
- [x] Add horizontal layered soil profiles and exact area partition.
- [x] Add hydrostatic water-table pore-pressure model.
- [ ] Add seepage and geometry-derived external water/surcharge load models.
- [ ] Extend to inclined/irregular stratigraphy.
- [ ] Expand independent published cases, reconcile source discrepancies, and validate geometry/search workflows.
- [x] Publish benchmark register and solver-level verification records.
- [x] Publish the project showcase with a benchmark record.
- [x] Ship the browser-based GeoStability Workbench (wizard, dashboard, plots, PDF export) with automated numerical parity tests.

## Contributing

Numerical contributions must include governing equations, references, assumptions, and tests demonstrating expected behaviour. Correctness takes priority over feature count.

## License

MIT. See [LICENSE](LICENSE).
