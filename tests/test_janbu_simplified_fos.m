function test_janbu_simplified_fos()
%TEST_JANBU_SIMPLIFIED_FOS Janbu simplified limiting and iterative tests.

    % Exact one-slice friction-only solution: F0 = 4/3 - 1/3 = 1.
    s = struct('c_kPa', 0, 'phi_deg', 30, ...
        'weight_kN_per_m', 100, 'slice_width_m', 2, ...
        'alpha_deg', 30, 'pore_pressure_kPa', 0);
    r = janbu_simplified_fos(s);
    assert(abs(r.uncorrected_factor_of_safety - 1.0) < 1e-7);
    assert(abs(r.factor_of_safety - 1.0) < 1e-7);
    assert(abs(r.fixed_point_residual) < 1e-7);

    % Independent multi-slice regression value from bisection.
    s = struct('c_kPa', [5; 8; 10], 'phi_deg', [28; 30; 32], ...
        'weight_kN_per_m', [100; 130; 80], ...
        'slice_width_m', [2; 2; 2], ...
        'alpha_deg', [20; 30; 40], ...
        'pore_pressure_kPa', [0; 5; 10]);
    r = janbu_simplified_fos(s);
    assert(abs(r.uncorrected_factor_of_safety - 1.2322513002093838) < 1e-7);
    assert(abs(r.fixed_point_residual) < 1e-7);

    % A user-supplied correction factor is applied after solving F0.
    corrected = janbu_simplified_fos(s, struct('correction_factor', 1.04));
    assert(abs(corrected.factor_of_safety - ...
        1.04 * corrected.uncorrected_factor_of_safety) < 1e-12);

    s.pore_pressure_kPa(2) = -1;
    assert_error(@() janbu_simplified_fos(s));
    s.pore_pressure_kPa(2) = 0;
    s.phi_deg(1) = 90;
    assert_error(@() janbu_simplified_fos(s));

    % Damping must not satisfy convergence while the unrelaxed residual is large.\n    s = struct('c_kPa', 0, 'phi_deg', 30, ...\n        'weight_kN_per_m', 100, 'slice_width_m', 2, ...\n        'alpha_deg', 30, 'pore_pressure_kPa', 0);\n    assert_error(@() janbu_simplified_fos(s, struct( ...\n        'initial_fos', 2, 'relaxation', 1e-8, ...\n        'max_iterations', 1, 'tolerance', 1e-6)));\n\n    fprintf('All Janbu Simplified tests passed.\\n');
end

function assert_error(callback)
    did_error = false;
    try
        callback();
    catch
        did_error = true;
    end
    assert(did_error, 'Expected Janbu input to raise an error.');
end
