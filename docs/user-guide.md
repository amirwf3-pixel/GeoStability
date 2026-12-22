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

Run it locally with `python3 -m http.server 8080 --directory app` (or open the
deployed copy at https://amirwf3-pixel.github.io/GeoStability/app/). Frontend tests:
`cd app && npm install && npm test`.
