function test_bishop_simplified_fos()
%TEST_BISHOP_SIMPLIFIED_FOS GNU Octave-compatible Bishop tests.
    % With phi=0, Bishop reduces to Ordinary when l = b*sec(alpha).
    s = struct('c_kPa', 10, 'phi_deg', 0, 'weight_kN_per_m', 100, ...
        'slice_width_m', 2, 'alpha_deg', 30, 'pore_pressure_kPa', 0);
    r = bishop_simplified_fos(s);
    expected = 10 * 2 / cos(pi/6) / (100 * sin(pi/6));
    assert(abs(r.factor_of_safety - expected) < 1e-8);
    ordinary = struct('c_kPa', 10, 'phi_deg', 0, 'weight_kN_per_m', 100, ...
        'base_length_m', 2/cos(pi/6), 'alpha_deg', 30, ...
        'pore_pressure_kPa', 0);
    ordinary_result = fellenius_fos(ordinary);
    assert(abs(r.factor_of_safety - ordinary_result.factor_of_safety) < 1e-8);

    % Exact one-slice friction-only solution: F = 4/3 - 1/3 = 1.
    s = struct('c_kPa', 0, 'phi_deg', 30, 'weight_kN_per_m', 100, ...
        'slice_width_m', 2, 'alpha_deg', 30, 'pore_pressure_kPa', 0);
    r = bishop_simplified_fos(s);
    assert(abs(r.factor_of_safety - 1.0) < 1e-7);
    assert(abs(r.fixed_point_residual) < 1e-8);

    % Multi-slice regression case with varying strength and pore pressure.
    s = struct('c_kPa', [5; 8; 10], 'phi_deg', [28; 30; 32], ...
        'weight_kN_per_m', [100; 130; 80], 'slice_width_m', [2; 2; 2], ...
        'alpha_deg', [20; 30; 40], 'pore_pressure_kPa', [0; 5; 10]);
    r = bishop_simplified_fos(s);
    assert(abs(r.factor_of_safety - 1.2182988816870053) < 1e-7);
    assert(r.iterations > 1 && r.iterations <= 200);
    assert(abs(r.fixed_point_residual) < 1e-7);

    % Pore pressure reduces the resisting contribution and FoS.
    s = struct('c_kPa', 0, 'phi_deg', 30, 'weight_kN_per_m', 100, ...
        'slice_width_m', 2, 'alpha_deg', 30, 'pore_pressure_kPa', 0);
    dry = bishop_simplified_fos(s);
    s.pore_pressure_kPa = 5;
    wet = bishop_simplified_fos(s);
    assert(wet.factor_of_safety < dry.factor_of_safety);

    % USACE C-15 external surface load and signed moment terms.
    s = struct('c_kPa', 0, 'phi_deg', 30, 'weight_kN_per_m', 100, ...
        'slice_width_m', 2, 'alpha_deg', 30, 'pore_pressure_kPa', 0, ...
        'surface_load_kN_per_m', 20, 'slice_top_inclination_deg', 0, ...
        'surface_load_moment_kN', 0, 'slip_radius_m', 10);
    loaded = bishop_simplified_fos(s);
    assert(abs(loaded.factor_of_safety - 1.266666666666665) < 1e-8);
    assert(abs(loaded.slices.surface_load_vertical_kN_per_m - 20) < 1e-12);
    assert(loaded.factor_of_safety > dry.factor_of_safety);

    s.slice_top_inclination_deg = 60;
    inclined_load = bishop_simplified_fos(s);
    assert(abs(inclined_load.factor_of_safety - 1.1333333333333324) < 1e-8);
    assert(abs(inclined_load.slices.surface_load_vertical_kN_per_m - 10) < 1e-12);
    s.slice_top_inclination_deg = 0;

    s.surface_load_kN_per_m = 0;
    s.surface_load_moment_kN = 10;
    moment_case = bishop_simplified_fos(s);
    assert(abs(moment_case.factor_of_safety - 1.0272108843537406) < 1e-8);
    assert(moment_case.factor_of_safety > dry.factor_of_safety);

    % Bishop pore pressure acts over the inclined base length b*sec(alpha).
    s = struct('c_kPa', 0, 'phi_deg', 30, 'weight_kN_per_m', 100, ...
        'slice_width_m', 2, 'alpha_deg', 30, 'pore_pressure_kPa', 5);
    inclined_base = bishop_simplified_fos(s);
    assert(abs(inclined_base.factor_of_safety - 0.8460399282161024) < 1e-8);

    % External-load fields are an all-or-none contract and radius is positive.
    s.surface_load_kN_per_m = 0;
    assert_error(@() bishop_simplified_fos(s));
    s = struct('c_kPa', 0, 'phi_deg', 30, 'weight_kN_per_m', 100, ...
        'slice_width_m', 2, 'alpha_deg', 30, 'pore_pressure_kPa', 0, ...
        'surface_load_kN_per_m', 0, 'slice_top_inclination_deg', 0, ...
        'surface_load_moment_kN', 0, 'slip_radius_m', 0);
    assert_error(@() bishop_simplified_fos(s));

    % Slice-top inclination is beta (not the force direction) and must be bounded.
    bad_angle = struct('c_kPa', 0, 'phi_deg', 30, ...
        'weight_kN_per_m', 100, 'slice_width_m', 2, ...
        'alpha_deg', 30, 'pore_pressure_kPa', 0, ...
        'surface_load_kN_per_m', 10, 'slice_top_inclination_deg', 90, ...
        'surface_load_moment_kN', 0, 'slip_radius_m', 10);
    assert_error(@() bishop_simplified_fos(bad_angle));

    % Reject the ambiguous legacy field instead of silently ignoring it.
    legacy_angle = struct('c_kPa', 0, 'phi_deg', 30, ...
        'weight_kN_per_m', 100, 'slice_width_m', 2, ...
        'alpha_deg', 30, 'pore_pressure_kPa', 0, ...
        'surface_load_angle_deg', 30);
    assert_error(@() bishop_simplified_fos(legacy_angle));

    % Invalid input and deliberately insufficient iteration budget fail.
    s = struct('c_kPa', 0, 'phi_deg', 30, 'weight_kN_per_m', 100, ...
        'slice_width_m', 2, 'alpha_deg', 30, 'pore_pressure_kPa', -1);
    assert_error(@() bishop_simplified_fos(s));
    s.pore_pressure_kPa = 0;
    s.phi_deg = 90;
    assert_error(@() bishop_simplified_fos(s));
    s.phi_deg = 20;
    assert_error(@() bishop_simplified_fos(s, ...
        struct('max_iterations', 1, 'tolerance', 1e-14)));

    % A small relaxation factor must not make a large fixed-point residual
    % look converged merely because the damped update is tiny.
    s = struct('c_kPa', 0, 'phi_deg', 30, 'weight_kN_per_m', 100, ...
        'slice_width_m', 2, 'alpha_deg', 30, 'pore_pressure_kPa', 0);
    assert_error(@() bishop_simplified_fos(s, struct( ...
        'initial_fos', 2, 'relaxation', 1e-8, ...
        'max_iterations', 1, 'tolerance', 1e-6)));

    fprintf('All Bishop Simplified tests passed.\n');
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
