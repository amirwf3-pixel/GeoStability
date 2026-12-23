# GeoStability user guide

## 1. Runtime

The supported free runtime is GNU Octave. No proprietary MATLAB runtime or toolbox is required.

From the repository root:

    octave --no-gui --quiet --eval "addpath('src'); addpath('tests'); run_tests"
    python3 tests/reference_checks.py
    octave --no-gui --quiet --eval "addpath('src'); addpath('tests'); run_examples"
    octave --no-gui --quiet --eval "graphics_toolkit('gnuplot'); addpath('src'); addpath('tests'); test_plot_slope_stability"

The headless plot command additionally requires gnuplot-nox, fonts-freefont-otf, and Ghostscript.

## 2. Units and conventions

| Quantity | Unit |
|---|---|
| Coordinates, widths, base lengths, radii | m |
| Unit weight | kN/m3 |
| Slice weight | kN/m (per unit out-of-plane thickness) |
| Cohesion and pore pressure | kPa |
| Prescribed surface-load resultant | kN/m (per unit out-of-plane thickness) |
| Prescribed external-load moment | kN (moment per unit out-of-plane thickness) |
| Angles | degrees |

The signed base angle alpha is positive when the base descends in the assumed direction of sliding. The same direction must be used consistently for every slice.

## 3. Define a homogeneous slope

The ground profile is a piecewise-linear polyline:

    ground = struct('x_m', [20, 30, 50, 70], ...
                    'y_m', [25, 25, 35, 35]);

The homogeneous material is:

    soil = struct('gamma_kN_m3', 20, ...
                  'c_kPa', 3, ...
                  'phi_deg', 19.6, ...
                  'pore_pressure_kPa', 0);

The geometry builder accepts a lower circular arc that intersects the ground at entry and exit. It inserts ground-profile vertices and layer-interface crossings into slice boundaries and calculates cross-sectional areas analytically.

## 4. Define horizontal soil layers

For horizontal stratigraphy, provide an ordered `layers` struct array. Each layer must have contiguous top/bottom elevations and its own unit weight, effective strength parameters, and constant base pore pressure:

    layers(1) = struct('top_y_m', 40, 'bottom_y_m', 28, ...
        'gamma_kN_m3', 18, 'c_kPa', 5, 'phi_deg', 28, ...
        'pore_pressure_kPa', 0);
    layers(2) = struct('top_y_m', 28, 'bottom_y_m', 10, ...
        'gamma_kN_m3', 20, 'c_kPa', 3, 'phi_deg', 19.6, ...
        'pore_pressure_kPa', 0);
    soil = struct('layers', layers);

The builder splits slices where the base or ground crosses a layer interface, integrates each layer area analytically, sums layer-specific weights, and assigns base strength from the layer containing each slice-base midpoint. Layer gaps and overlaps are rejected. An optional water-table elevation overrides the layer pore-pressure values and computes hydrostatic pressure at each base midpoint:

    soil.water_table_y_m = 30;
    soil.water_unit_weight_kN_m3 = 9.81;

The water table must be at or below the ground surface throughout the analysed interval. A higher level is rejected because seepage faces and ponded-water forces are not modelled. This simplified input does not calculate seepage.

## 5. Generate slices and run the methods

For a specified circle:

    circle = struct('center_x_m', 29.104, ...
                    'center_y_m', 55.527567, ...
                    'radius_m', 30.528024, ...
                    'x_entry_m', 30.027, ...
                    'x_exit_m', 51.700);

    model = build_circular_slices(ground, circle, soil, 10, -1);

    ordinary = fellenius_fos(model.fellenius);
    bishop = bishop_simplified_fos(model.bishop);
    janbu = janbu_simplified_fos(model.janbu);

The builder may create more slices than requested when the ground profile contains interior vertices. This is intentional: it prevents a slice from crossing a piecewise-linear ground break.

## 6. Prescribe Bishop external loads

The Bishop slice solver accepts external actions only when all four fields are supplied. These are prescribed slice-level resultants; the geometry builder does not calculate loads or moment arms from surcharge or surface-water geometry. `surface_load_kN_per_m` is the magnitude P of a resultant acting normal to the slice top. `slice_top_inclination_deg` is the signed inclination β of that top from horizontal, not the force direction; therefore P cos β is the vertical component used in the Bishop numerator. Positive external moment is subtracted from the driving term, following USACE EM 1110-2-1902 Eq. C-15.

    n = numel(model.bishop.slice_width_m);
    model.bishop.surface_load_kN_per_m = zeros(1, n);
    model.bishop.slice_top_inclination_deg = zeros(1, n);
    model.bishop.surface_load_moment_kN = zeros(1, n);
    model.bishop.surface_load_kN_per_m(1) = 20;
    model.bishop.surface_load_moment_kN(1) = 5;
    model.bishop.slip_radius_m = circle.radius_m;
    bishop = bishop_simplified_fos(model.bishop);

For a no-load analysis, omit all four fields. The Bishop pore-pressure resultant is computed over the inclined base length, u*b*sec(alpha). Do not use this solver-level interface as an automatic surcharge, ponded-water, or seepage model.

## 7. Compare all methods

Use the convenience wrapper:

    comparison = analyze_circular_slip(ground, circle, soil, 10, -1);

The result contains the generated model and the three method outputs. Method differences are descriptive; they are not correction factors. Janbu returns an uncorrected value by default; an optional user-supplied correction factor is applied after convergence and is not inferred automatically.

## 8. Search circular candidates

A fixed entry/exit search samples centre offsets:

    entry_exit = struct('x_entry_m', 30.027, 'x_exit_m', 51.700);
    settings = struct('center_offsets_m', [20, 25, 28.1, 30], ...
                      'n_slices', 10, ...
                      'sliding_direction', -1, ...
                      'method', 'bishop');

    candidates = search_circular_fos(ground, entry_exit, soil, settings);

A broader finite grid samples entry coordinates, exit coordinates, and centre offsets:

    grid = struct('entry_x_m', [30.027, 31], ...
                  'exit_x_m', [51.7, 53], ...
                  'center_offsets_m', [20, 25, 28.1, 30], ...
                  'n_slices', 10, ...
                  'sliding_direction', -1, ...
                  'method', 'bishop');

    search = search_critical_circular_fos(ground, soil, grid);

The minimum is the best candidate in the supplied finite grid, not a mathematically guaranteed global minimum. Refine the grid and expand the search domain before relying on the result.

For bounded adaptive midpoint refinement around the best sampled candidates:

    adaptive = grid;
    adaptive.entry_bounds_m = [29, 32];
    adaptive.exit_bounds_m = [51, 54];
    adaptive.center_offset_bounds_m = [18, 32];
    adaptive.max_refinement_levels = 4;
    adaptive.refine_top_n = 3;
    adaptive.coordinate_tolerance_m = 0.05;
    adaptive.fos_tolerance = 1e-4;
    adaptive.max_candidates = 5000;

    refined = search_critical_circular_fos_adaptive( ...
        ground, soil, adaptive);

The routine inserts midpoints in entry, exit, and centre-offset coordinates while remaining inside the explicit bounds. The candidate budget applies to the Cartesian grid at each refinement level; `cumulative_grid_evaluations` reports the sum across levels. If the best candidate is on a boundary, expand that bound and repeat. This is bounded adaptive refinement, not a continuous optimizer or proof of global criticality. See [adaptive-search method details](theory/adaptive-search.md).

The method setting accepts bishop, fellenius, or janbu. Optional solver settings can be supplied as bishop_options or janbu_options.

## 9. Plot a result

    plot_slope_stability(ground, circle, model, bishop);

The plotting helper is optional and does not alter numerical results.

## 10. Verification

Published solver-level verification currently includes ACADS 1(a) and Rocscience Hand Calculation #1 for Bishop, plus two U.S. Bureau of Mines slice-table cases for both Ordinary/Fellenius and Janbu Simplified. See [the benchmark register](verification/benchmark-register.md) and its method-specific reports.

Evidence is reported in four distinct senses, and the workbench labels each one:

- **Published** — a value stated in a third-party reference (e.g. the ACADS 1(a) Bishop FoS 0.987 from the Rocscience Slide2 Verification Manual problem set).
- **Calculated** — the value this workbench produces for that configuration (ACADS 1(a): 0.987236, a 0.024% difference from the published figure).
- **Parity** — agreement between the Octave/MATLAB reference (`src/*.m`), the independent Python reference, and the JavaScript port, checked in CI with the fixed tolerances (FOS_TOL 1e-6/1e-9, PARITY_TOL 1e-9/1e-12).
- **Independent** — a separate method or authorship (e.g. the Python reference implementation cross-checking the ports).

Published and calculated values are always quoted separately; no published number is presented as this application's own output, and no parity check is presented as an independent engineering validation. The Basic Slope example is illustrative and distinct from the ACADS 1(a) benchmark.

Only ACADS 1(a) checks one generated fixed circular surface; the other references use prescribed slice inputs. These tests do not establish global critical-surface search. Geometry supports homogeneous soil or horizontal layers, with either prescribed base pressure or hydrostatic water-table pressure. Seepage and geometry-derived surcharge/external-water forces are not yet supported. Prescribed slice-level surface-load resultants and moments are accepted by the Bishop kernel only. Tension cracks, seismic loading, and reinforcement are also outside scope.

## 11. Browser application (GeoStability Workbench)

The repository also contains **GeoStability Workbench**, a static browser application
in `app/` that runs the same verified workflow without installing anything:

1. **Geometry** — preset or custom ground profile, fixed slip circle or bounded
   critical circle search.
2. **Materials** — homogeneous or horizontal layered soils, water table, units and
   ranges with inline validation.
3. **Method & search** — slice count and direction, primary method, optional
   prescribed external actions, grid bounds and adaptive refinement budget.
4. **Results** — factor of safety for all three methods with iteration/convergence
   diagnostics, critical-circle geometry, slice table, search statistics
   (refinement levels, evaluations, stopping reason, bound warnings), method
   comparison, warnings, and assumptions; interactive SVG plot; PDF report export
   (inputs, results, plot, assumptions, warnings, version) and input JSON export.

The workbench embeds a JavaScript port of `src/*.m`. It is validated by automated
parity tests against the Octave-generated fixtures and the independent Python
reference (`app/tests/parity.test.mjs`), so the browser numbers are the same
numbers the command-line tools produce. Engineering scope is unchanged: no seismic
loading, reinforcement, non-circular surfaces, general seepage, or certification
claims — the PDF report states this explicitly.

Input management in the workbench:

- **Presets** load every field; if you have edited the form, the button asks
  `Replace edits?` before overwriting anything.
- **Import inputs** restores a JSON file produced by *Download inputs*. The file
  must match the export schema and pass full validation — malformed, foreign, or
  invalid files are rejected with actionable messages and never partially apply.
- **Reset** (two-step confirmation) restores the default example.
- **Stale results:** any input change after a run marks the results as outdated
  and relabels exports as `— last run`; re-run before treating results as current.
- Advisory notes (non-blocking) flag ambiguous-but-valid combinations such as a
  water table overriding prescribed pore pressures, or external actions paired
  with a non-Bishop primary method.

### Quick start examples

| Example | What it demonstrates |
|---|---|
| **Basic slope — recommended first example** | Homogeneous gentle bench, round numbers, fixed circle, 20 slices: the shortest path to a complete result. |
| **ACADS 1(a) — published benchmark** | Rocscience Slide2 Verification Manual problem #1 with the exact published inputs: published Bishop FoS **0.987**, workbench calculates **0.987236** (0.024% difference). One published surface — not a search, not a design check. |
| **Two-layer soil — horizontal stratigraphy** | Contiguous horizontal layers with distinct γ, c′, φ′ and slice weight partition. |
| **Groundwater — hydrostatic water table** | Hydrostatic pore pressure below the table; the elevation shares the ground-profile datum. |
| **Advanced search — bounded adaptive critical search** | Entry/exit/centre grids with bounded adaptive refinement, budget and stopping-reason diagnostics. |

Every example loads complete, internally consistent inputs, is editable after
loading, runs immediately, and is labelled as an example — not a design
recommendation. The **Run analysis** button in the quick-start bar works from
any step and validates the whole form before running. The description under the
selector always names the **selected** example and states whether it is the one
currently **loaded** in the form (an explicit "not currently loaded" note
appears otherwise), so the active example is never ambiguous.

### Result states

The results step shows exactly one of these states at a time:

| State | What you see |
|---|---|
| **Never run** | The empty-state panel (no results content, no banner). |
| **Current** | Results dashboard plus a run timestamp chip ("Last run HH:MM:SS") in the status strip. |
| **Stale** | Results stay visible with an "Results are outdated" banner — inputs changed after the run; exports are labelled accordingly. |
| **Running** | All Run buttons are disabled and a progress overlay is shown; only one run can be active. |
| **Failed** | The run's errors are listed in a summary, previous results are cleared, and a dedicated failed panel offers **Run analysis** to retry. |
| **Provenance** | Every export carries the snapshot: PDF settings show the run timestamp and whether the snapshot is current or OUTDATED; JSON exports add `run_timestamp` and `stale_at_export` (unknown keys are ignored on import). |

The results page itself is ordered for reading: status strip → primary FoS
cards → method comparison → interpretation → cross-section plot → model/search
summary → warnings → slice-level data → method assumptions. All sections derive
from one run snapshot.

### Slice counts: nominal, computational, and boundaries

Three different numbers describe slicing, and the interface labels each one
explicitly:

| Term | Meaning |
|---|---|
| **Nominal slice count** | The value you request in step 3. |
| **Computational slices** | What the geometry builder actually produces: ground-profile vertices and layer-interface crossings are inserted into the slice boundaries, so the count can exceed the nominal request (e.g. ACADS 1(a): nominal 10 → 11 computational slices). This equals the number of rows in the slice table and the number the plot labels. |
| **Slice boundaries** | The vertical boundary lines between slices — always one more than the number of slices (11 slices → 12 boundaries). The plot draws all of them; the chart caption and accessible summary state both counts. |

### Input parameter reference

Hard limits are enforced by validation (the run is rejected, never guessed);
"typical" values are indicative examples for this class of model, not
universal engineering rules.

| Parameter | Symbol | Unit | Hard limit | Typical (indicative) |
|---|---|---|---|---|
| Ground vertices | x, y | m | 2–60, x strictly increasing | slope-scale extent ≈ 0–500 m |
| Circle entry/exit x | — | m | on the ground profile (profile x extent) | inside the slope face |
| Circle centre x | — | m | must yield a circle below ground between entry/exit | re-derive from entry/exit |
| Unit weight | γ | kN/m³ | 0.01–100 | 15–25 |
| Cohesion | c′ | kPa | 0–1000 | 0–100 |
| Friction angle | φ′ | ° | 0 ≤ φ′ < 90 | 15–45 |
| Base pore pressure | u | kPa | 0–1000 | 0 (dry) |
| Water-table elevation | y_w | m | ≤ lowest ground elevation in the profile | below the slope surface |
| Water unit weight | γ_w | kN/m³ | 1–20 | 9.81 |
| Slice count | — | — | 2–500 (more boundaries added at vertices/layer crossings) | 20–60 |
| External resultant | P | kN/m | 0–10 000 | user-prescribed only |
| External moment | M_p | kN·m/m | ±10⁶ | user-prescribed only |
| Search grids (entry/exit/offset) | — | m | ≤40 finite, unique values each; offsets > 0; every exit x > every entry x (list order irrelevant); initial grid combos ≤ 5000 | bounds must contain the grid |
| Adaptive levels / seeds / budget | — | — | 0–8 / 1–10 / 1–5000 | 2 / 3 / 2000 |
| Adaptive tolerances | — | m, — | coordinate tolerance > 0; FoS tolerance ≥ 0 | 0.05 m, 1e-4 |

Validation messages state *why* a value is rejected (e.g. "water table must be
at or below the lowest ground elevation (25 m); seepage faces are not
modelled") rather than a generic "invalid value".

### Troubleshooting

| Symptom | Cause & fix |
|---|---|
| "Fix the following before running…" summary | A field is out of range; the summary links focus the offending input. |
| "The total driving term must be … positive" | The sliding direction does not match the downslope sense — switch the direction selector. |
| "The lower circular arc must intersect the ground…" | Entry/exit/centre x do not form a circle below the profile — adjust values or press *Re-derive circle*. |
| Grid values rejected ("values must be unique", "every exit must be greater…") | Remove duplicates; every exit x must exceed every entry x. The order of values within a list does not matter. |
| Water table rejected | The table sits above the lowest ground elevation — lower it (no seepage faces are modelled). |
| Results marked *Outdated* | Inputs changed after the run — press **Run analysis** again; exports are relabelled `— last run` until then. |
| Import rejected | The file must be a workbench export `{application, version, inputs}` that passes full validation; nothing is applied on failure. Extra snapshot keys (`run_timestamp`, `stale_at_export`) are accepted and ignored. |
| "The soil layers must cover the entire sliding mass…" | The layer stack has a gap or does not extend below the slip surface at some slice base — make layers contiguous (`lower` of one row = `upper` of the next) and extend the bottom layer below the deepest arc point. |
| "Cannot re-derive the circle: entry and exit are at the same ground elevation" | The centre formula divides by the entry–exit elevation difference — move entry or exit to different ground elevations, or type centre y and radius manually. |
| Failed run (red panel) | The run's validation errors are listed above the results step; fix them and press **Run analysis** in the failed panel (or the quick-start Run button). No results are shown for a failed run. |
| Advisory notes (blue) | Non-blocking reminders (e.g. water table overriding u, external actions with a non-Bishop primary) — the run still proceeds. |
| Page refresh resets the form | State is intentionally not persisted; use *Download inputs* to keep a case, then *Import inputs*. |

Run it locally with `python3 -m http.server 8080 --directory app` (or open the
deployed copy at https://amirwf3-pixel.github.io/GeoStability/app/). Frontend tests:
`cd app && npm install && npm test`.
