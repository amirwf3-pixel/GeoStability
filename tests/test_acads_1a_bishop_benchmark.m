function test_acads_1a_bishop_benchmark()
%TEST_ACADS_1A_BISHOP_BENCHMARK ACADS simple-slope fixed-circle check.
% Reference: Rocscience Slide2 Slope Stability Verification, Problem #1.

    ground = struct('x_m', [20, 30, 50, 70], ...
                    'y_m', [25, 25, 35, 35]);
    x_entry = 30.027;
    x_exit = 51.700;
    y_entry = interp1(ground.x_m, ground.y_m, x_entry, 'linear');
    y_exit = interp1(ground.x_m, ground.y_m, x_exit, 'linear');

    % Rocscience reports centre x and rounded circle geometry. Recompute
    % centre y and radius from the reported x-centre and surface endpoints
    % so that the test circle intersects the rounded ground coordinates.
    center_x = 29.104;
    center_y = ((x_exit-center_x)^2 + y_exit^2 - ...
        (x_entry-center_x)^2 - y_entry^2) / (2*(y_exit-y_entry));
    radius = sqrt((x_entry-center_x)^2 + (y_entry-center_y)^2);
    circle = struct('center_x_m', center_x, ...
        'center_y_m', center_y, 'radius_m', radius, ...
        'x_entry_m', x_entry, 'x_exit_m', x_exit);

    soil = struct('gamma_kN_m3', 20, 'c_kPa', 3, ...
        'phi_deg', 19.6, 'pore_pressure_kPa', 0);
    model = build_circular_slices(ground, circle, soil, 10, -1);
    result = bishop_simplified_fos(model.bishop);

    assert(model.slice_count == 11); % crest vertex splits one nominal slice
    assert(abs(result.factor_of_safety - 0.9872363817) < 1e-8);
    assert(result.converged);
    assert(abs(result.fixed_point_residual) < 1e-7);

    fprintf('ACADS 1(a) Bishop fixed-circle benchmark passed: %.6f\n', ...
        result.factor_of_safety);
end
