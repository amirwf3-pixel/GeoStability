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
    assert(abs(r.factor_of_safety - 1.2546055967891334) < 1e-7);
    assert(r.iterations > 1 && r.iterations <= 200);
    assert(abs(r.fixed_point_residual) < 1e-7);

    % Pore pressure reduces the resisting contribution and FoS.
    s = struct('c_kPa', 0, 'phi_deg', 30, 'weight_kN_per_m', 100, ...
        'slice_width_m', 2, 'alpha_deg', 30, 'pore_pressure_kPa', 0);
    dry = bishop_simplified_fos(s);
    s.pore_pressure_kPa = 5;
    wet = bishop_simplified_fos(s);
    assert(wet.factor_of_safety < dry.factor_of_safety);

    % Invalid input and deliberately insufficient iteration budget fail.
    s.pore_pressure_kPa = -1;
    assert_error(@() bishop_simplified_fos(s));
    s.pore_pressure_kPa = 0;
    s.phi_deg = 90;
    assert_error(@() bishop_simplified_fos(s));
    s.phi_deg = 20;
    assert_error(@() bishop_simplified_fos(s, ...
        struct('max_iterations', 1, 'tolerance', 1e-14)));

    % A small relaxation factor must not make a large fixed-point residual\n    % look converged merely because the damped update is tiny.\n    s = struct('c_kPa', 0, 'phi_deg', 30, 'weight_kN_per_m', 100, ...\n        'slice_width_m', 2, 'alpha_deg', 30, 'pore_pressure_kPa', 0);\n    assert_error(@() bishop_simplified_fos(s, struct( ...\n        'initial_fos', 2, 'relaxation', 1e-8, ...\n        'max_iterations', 1, 'tolerance', 1e-6)));\n\n    fprintf('All Bishop Simplified tests passed.\\n');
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
