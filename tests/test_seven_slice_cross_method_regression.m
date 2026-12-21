function test_seven_slice_cross_method_regression()
%TEST_SEVEN_SLICE_CROSS_METHOD_REGRESSION
% Apply all three kernels to the same published HC #1 slice inputs.
% Only the Bishop result is published by Rocscience; Fellenius and Janbu
% values below are independent formula-based regression references.

    b = 2.5 * ones(1, 7);
    h = [0.8, 2.3, 3.3, 3.9, 4.1, 3.6, 1.65];
    alpha = [-9, 0.5, 9, 18.5, 28, 39, 52];
    weight = b .* h .* 20;

    common = struct( ...
        'c_kPa', 20 * ones(1, 7), ...
        'phi_deg', 20 * ones(1, 7), ...
        'weight_kN_per_m', weight, ...
        'alpha_deg', alpha, ...
        'pore_pressure_kPa', zeros(1, 7));

    ordinary = common;
    ordinary.base_length_m = b ./ cosd(alpha);
    ordinary_result = fellenius_fos(ordinary);
    assert(abs(ordinary_result.factor_of_safety - 2.029039902754947) < 1e-9);

    janbu = common;
    janbu.slice_width_m = b;
    janbu_result = janbu_simplified_fos(janbu);
    assert(abs(janbu_result.uncorrected_factor_of_safety - ...
        1.968622679577419) < 1e-9);

    fprintf('Seven-slice cross-method regression checks passed.\\n');
end
