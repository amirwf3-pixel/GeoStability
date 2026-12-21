function test_fellenius_fos()
%TEST_FELLENIUS_FOS GNU Octave-compatible tests for fellenius_fos.

    % Hand-checkable one-slice case with phi = 0:
    % FoS = (c*l)/(W*sin(alpha)) = (10*2)/(100*0.5) = 0.4.
    s = struct('c_kPa', 10, 'phi_deg', 0, 'weight_kN_per_m', 100, ...
        'base_length_m', 2, 'alpha_deg', 30, 'pore_pressure_kPa', 0);
    r = fellenius_fos(s);
    assert(abs(r.factor_of_safety - 0.4) < 1e-12);
    assert(r.slice_count == 1);
    assert(strcmp(r.method, 'Ordinary/Fellenius'));

    % Friction contribution and pore pressure are both included.
    s = struct('c_kPa', 0, 'phi_deg', 30, 'weight_kN_per_m', 100, ...
        'base_length_m', 2, 'alpha_deg', 30, 'pore_pressure_kPa', 5);
    r = fellenius_fos(s);
    expected = ((100*cos(pi/6) - 5*2)*tan(pi/6)) / (100*sin(pi/6));
    assert(abs(r.factor_of_safety - expected) < 1e-12);

    % Negative effective normal force is surfaced, not silently clamped.
    s.pore_pressure_kPa = 100;
    r = fellenius_fos(s);
    assert(r.diagnostics.has_negative_effective_normal_force);
    assert(r.diagnostics.negative_effective_normal_slice_indices(1) == 1);

    % Invalid input cases must fail explicitly.
    s.pore_pressure_kPa = -1;
    assert_error(@() fellenius_fos(s));

    s.pore_pressure_kPa = 0;
    s.phi_deg = 90;
    assert_error(@() fellenius_fos(s));

    s.phi_deg = 30;
    s.base_length_m = 0;
    assert_error(@() fellenius_fos(s));

    s.base_length_m = 2;
    s.alpha_deg = 0;
    assert_error(@() fellenius_fos(s));

    s.alpha_deg = 30;
    s.weight_kN_per_m = [100, 100];
    assert_error(@() fellenius_fos(s));

    fprintf('All Fellenius tests passed.\n');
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
