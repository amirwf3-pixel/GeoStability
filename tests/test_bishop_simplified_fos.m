function test_bishop_simplified_fos()
%TEST_BISHOP_SIMPLIFIED_FOS GNU Octave-compatible Bishop tests.
    % With phi=0, Bishop reduces to Ordinary when l = b*sec(alpha).
    s = struct('c_kPa', 10, 'phi_deg', 0, 'weight_kN', 100, ...
        'slice_width_m', 2, 'alpha_deg', 30, 'pore_pressure_kPa', 0);
    r = bishop_simplified_fos(s);
    expected = 10 * 2 / cos(pi/6) / (100 * sin(pi/6));
    assert(abs(r.factor_of_safety - expected) < 1e-8);
    assert(r.converged);
    assert(r.iterations >= 1);

    % Exact one-slice friction-only solution: F = 4/3 - 1/3 = 1.
    s = struct('c_kPa', 0, 'phi_deg', 30, 'weight_kN', 100, ...
        'slice_width_m', 2, 'alpha_deg', 30, 'pore_pressure_kPa', 0);
    r = bishop_simplified_fos(s);
    assert(abs(r.factor_of_safety - 1.0) < 1e-7);
    assert(abs(r.fixed_point_residual) < 1e-7);

    % Pore pressure reduces the resisting contribution and FoS.
    s.pore_pressure_kPa = 5;
    wet = bishop_simplified_fos(s);
    assert(wet.factor_of_safety < r.factor_of_safety);

    % Invalid input and deliberately insufficient iteration budget fail.
    s.pore_pressure_kPa = -1;
    assert_error(@() bishop_simplified_fos(s));
    s.pore_pressure_kPa = 0;
    s.phi_deg = 90;
    assert_error(@() bishop_simplified_fos(s));
    s.phi_deg = 20;
    assert_error(@() bishop_simplified_fos(s, ...
        struct('max_iterations', 1, 'tolerance', 1e-14)));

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
