function test_rocscience_hand_calculation_1_bishop()
%TEST_ROCSCIENCE_HAND_CALCULATION_1_BISHOP
% Published seven-slice Bishop Simplified hand calculation, Rocscience HC #1.

    b = 2.5 * ones(1, 7);
    h = [0.8, 2.3, 3.3, 3.9, 4.1, 3.6, 1.65];
    alpha = [-9, 0.5, 9, 18.5, 28, 39, 52];
    gamma = 20 * ones(1, 7);
    weight = b .* h .* gamma;

    slices = struct( ...
        'c_kPa', 20 * ones(1, 7), ...
        'phi_deg', 20 * ones(1, 7), ...
        'weight_kN_per_m', weight, ...
        'slice_width_m', b, ...
        'alpha_deg', alpha, ...
        'pore_pressure_kPa', zeros(1, 7));

    result = bishop_simplified_fos(slices, struct('tolerance', 1e-12));

    % Independent bisection of the published slice-input equation.
    expected_fos = 2.1129426616473954;
    fprintf('Rocscience HC #1 actual FoS: %.12f; expected: %.12f\n', ...
        result.factor_of_safety, expected_fos);
    assert(abs(result.factor_of_safety - expected_fos) < 1e-9);

    % Rocscience reports 2.113 with a stated hand-calculation tolerance 0.005.
    assert(abs(result.factor_of_safety - 2.113) <= 0.005);
    assert(result.slice_count == 7);
    assert(abs(result.fixed_point_residual) < 1e-8);

    fprintf('Rocscience Hand Calculation #1 Bishop benchmark passed. FoS = %.9f\n', ...
        result.factor_of_safety);
end
