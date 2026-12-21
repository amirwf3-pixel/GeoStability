function test_edge_cases()
%TEST_EDGE_CASES Robustness and input-contract tests for the public API.
% These cases intentionally exercise failure paths as well as numerically
% difficult but valid inputs. They are GNU Octave-compatible and do not
% depend on a proprietary test framework.

    bishop_base = struct('c_kPa', 0, 'phi_deg', 30, ...
        'weight_kN_per_m', 100, 'slice_width_m', 2, ...
        'alpha_deg', 30, 'pore_pressure_kPa', 0);
    fellenius_base = struct('c_kPa', 0, 'phi_deg', 30, ...
        'weight_kN_per_m', 100, 'base_length_m', 2, ...
        'alpha_deg', 30, 'pore_pressure_kPa', 0);

    % Vector dimensions and numeric types are part of the public contract.
    bad = bishop_base;
    bad.c_kPa = [0, 1; 2, 3];
    assert_error(@() bishop_simplified_fos(bad));
    bad = bishop_base;
    bad.weight_kN_per_m = [100, 90];
    assert_error(@() bishop_simplified_fos(bad));
    bad = bishop_base;
    bad.phi_deg = complex(30, 1);
    assert_error(@() bishop_simplified_fos(bad));

    bad = fellenius_base;
    bad.base_length_m = [2, 2];
    assert_error(@() fellenius_fos(bad));
    bad = fellenius_base;
    bad.alpha_deg = complex(30, 1);
    assert_error(@() fellenius_fos(bad));

    % Zero widths/lengths are rejected; very small positive dimensions are
    % accepted when the resulting calculation remains finite.
    bad = bishop_base;
    bad.slice_width_m = 0;
    assert_error(@() bishop_simplified_fos(bad));
    tiny = bishop_base;
    tiny.slice_width_m = 1e-12;
    assert(isfinite(bishop_simplified_fos(tiny).factor_of_safety));
    bad = fellenius_base;
    bad.base_length_m = 0;
    assert_error(@() fellenius_fos(bad));
    tiny = fellenius_base;
    tiny.base_length_m = 1e-12;
    assert(isfinite(fellenius_fos(tiny).factor_of_safety));

    % Near-vertical bases remain valid below the explicit 90 degree limit.
    extreme_bishop = bishop_base;
    extreme_bishop.c_kPa = 10;
    extreme_bishop.phi_deg = 0;
    extreme_bishop.alpha_deg = 89.999;
    extreme_bishop_result = bishop_simplified_fos(extreme_bishop);
    assert(isfinite(extreme_bishop_result.factor_of_safety));
    extreme_janbu = extreme_bishop;
    extreme_janbu.slice_width_m = 2;
    extreme_janbu_result = janbu_simplified_fos(extreme_janbu);
    assert(isfinite(extreme_janbu_result.factor_of_safety));
    extreme_fellenius = fellenius_base;
    extreme_fellenius.c_kPa = 10;
    extreme_fellenius.phi_deg = 0;
    extreme_fellenius.alpha_deg = 89.999;
    assert(isfinite(fellenius_fos(extreme_fellenius).factor_of_safety));

    % A zero total driving term is invalid for every method.
    zero_drive_bishop = bishop_base;
    zero_drive_bishop.alpha_deg = 0;
    assert_error(@() bishop_simplified_fos(zero_drive_bishop));
    zero_drive_fellenius = fellenius_base;
    zero_drive_fellenius.alpha_deg = 0;
    assert_error(@() fellenius_fos(zero_drive_fellenius));
    zero_drive_janbu = bishop_base;
    zero_drive_janbu.alpha_deg = 0;
    assert_error(@() janbu_simplified_fos(zero_drive_janbu));

    % Excess pore pressure is reported by Fellenius and rejected by Bishop
    % when it makes the complete resisting iterate non-positive.
    high_u = fellenius_base;
    high_u.pore_pressure_kPa = 100;
    high_u_result = fellenius_fos(high_u);
    assert(high_u_result.diagnostics.has_negative_effective_normal_force);
    high_u_bishop = bishop_base;
    high_u_bishop.pore_pressure_kPa = 100;
    assert_error(@() bishop_simplified_fos(high_u_bishop));

    % Signed external moments have the documented effect on the driving term.
    loaded = bishop_base;
    loaded.surface_load_kN_per_m = 0;
    loaded.slice_top_inclination_deg = 0;
    loaded.surface_load_moment_kN = 0;
    loaded.slip_radius_m = 10;
    no_load = bishop_simplified_fos(loaded);
    positive_moment = loaded;
    positive_moment.surface_load_moment_kN = 10;
    negative_moment = loaded;
    negative_moment.surface_load_moment_kN = -10;
    assert(bishop_simplified_fos(positive_moment).factor_of_safety > ...
        no_load.factor_of_safety);
    assert(bishop_simplified_fos(negative_moment).factor_of_safety < ...
        no_load.factor_of_safety);
    bad_load = loaded;
    bad_load.surface_load_kN_per_m = [0, 1];
    assert_error(@() bishop_simplified_fos(bad_load));
    bad_load = loaded;
    bad_load.surface_load_kN_per_m = -1;
    assert_error(@() bishop_simplified_fos(bad_load));
    bad_load = loaded;
    bad_load.slice_top_inclination_deg = [0, 1];
    assert_error(@() bishop_simplified_fos(bad_load));

    % Invalid solver options and an intentionally insufficient budget fail
    % explicitly rather than returning an apparently converged value.
    assert_error(@() bishop_simplified_fos(bishop_base, ...
        struct('max_iterations', 0)));
    assert_error(@() bishop_simplified_fos(bishop_base, ...
        struct('relaxation', 0)));
    assert_error(@() janbu_simplified_fos(bishop_base, ...
        struct('max_iterations', 1.5)));
    assert_error(@() janbu_simplified_fos(bishop_base, ...
        struct('initial_fos', complex(1, 1))));

    % Geometry rejects non-vector profiles and degenerate horizontal spans.
    [ground, circle, soil] = simple_geometry();
    bad_ground = ground;
    bad_ground.x_m = [0, 1; 2, 3];
    assert_error(@() build_circular_slices(bad_ground, circle, soil, 8, -1));
    bad_ground = ground;
    bad_ground.y_m = [ground.y_m, ground.y_m(1)];
    assert_error(@() build_circular_slices(bad_ground, circle, soil, 8, -1));
    tiny_circle = circle;
    tiny_circle.x_exit_m = 1e-12;
    assert_error(@() build_circular_slices(ground, tiny_circle, soil, 8, -1));
    bad_circle = circle;
    bad_circle.radius_m = 0;
    assert_error(@() build_circular_slices(ground, bad_circle, soil, 8, -1));

    % A water table exactly at the lowest ground elevation is allowed; a
    % value above the ground profile remains outside the model scope.
    water_soil = soil;
    water_soil.water_table_y_m = min(ground.y_m);
    water_model = build_circular_slices(ground, circle, water_soil, 8, -1);
    assert(strcmp(water_model.groundwater.type, 'hydrostatic_water_table'));
    water_soil.water_table_y_m = min(ground.y_m) + 1e-6;
    assert_error(@() build_circular_slices(ground, circle, water_soil, 8, -1));

    % Fixed-entry/exit search accepts a single candidate, while malformed
    % profiles, offsets, and method dimensions are rejected clearly.
    entry_exit = struct('x_entry_m', 0, 'x_exit_m', 9);
    search_settings = struct('center_offsets_m', 4, 'n_slices', 8, ...
        'sliding_direction', -1, 'method', 'bishop');
    one_candidate = search_circular_fos(ground, entry_exit, soil, search_settings);
    assert(one_candidate.valid_candidate_count == 1);
    bad_search = search_settings;
    bad_search.center_offsets_m = [4, 5; 6, 7];
    assert_error(@() search_circular_fos(ground, entry_exit, soil, bad_search));
    bad_search = search_settings;
    bad_search.method = ['bishop'; 'bishop'];
    assert_error(@() search_circular_fos(ground, entry_exit, soil, bad_search));
    bad_entry = entry_exit;
    bad_entry.x_entry_m = -1;
    assert_error(@() search_circular_fos(ground, bad_entry, soil, search_settings));
    bad_ground = ground;
    bad_ground.x_m = [0, 1; 2, 3];
    assert_error(@() search_circular_fos(bad_ground, entry_exit, soil, search_settings));

    critical_settings = struct('entry_x_m', 0, 'exit_x_m', 9, ...
        'center_offsets_m', 4, 'n_slices', 8, ...
        'sliding_direction', -1, 'method', 'bishop');
    critical_one = search_critical_circular_fos( ...
        ground, soil, critical_settings);
    assert(critical_one.valid_candidate_count == 1);
    bad_critical = critical_settings;
    bad_critical.entry_x_m = [0, 1; 2, 3];
    assert_error(@() search_critical_circular_fos( ...
        ground, soil, bad_critical));

    % Adaptive search still requires at least two coordinates per axis so a
    % midpoint can be defined, and its declared bounds cannot be malformed.
    adaptive_bad = critical_settings;
    adaptive_bad.entry_x_m = 0;
    assert_error(@() search_critical_circular_fos_adaptive( ...
        ground, soil, adaptive_bad));
    adaptive = struct('entry_x_m', [0, 1], 'exit_x_m', [8, 9], ...
        'center_offsets_m', [4, 5], 'n_slices', 8, ...
        'sliding_direction', -1, 'method', 'bishop', ...
        'entry_bounds_m', [0, 1], 'exit_bounds_m', [8, 9], ...
        'center_offset_bounds_m', [4, 5], ...
        'max_refinement_levels', 1, 'max_candidates', 100);
    adaptive_result = search_critical_circular_fos_adaptive( ...
        ground, soil, adaptive);
    assert(adaptive_result.final_grid_combination_count <= 100);

    fprintf('Edge-case and input-contract tests passed.\n');
end

function [ground, circle, soil] = simple_geometry()
    radius = 6;
    center_x = 4;
    center_y = 8;
    y_entry = center_y - sqrt(radius^2 - (0 - center_x)^2);
    y_exit = center_y - sqrt(radius^2 - (9 - center_x)^2);
    ground = struct('x_m', [0, 9], 'y_m', [y_entry, y_exit]);
    circle = struct('center_x_m', center_x, 'center_y_m', center_y, ...
        'radius_m', radius, 'x_entry_m', 0, 'x_exit_m', 9);
    soil = struct('gamma_kN_m3', 18, 'c_kPa', 10, ...
        'phi_deg', 30, 'pore_pressure_kPa', 0);
end

function assert_error(callback)
    did_error = false;
    try
        callback();
    catch
        did_error = true;
    end
    assert(did_error, 'Expected the input to raise an error.');
end
