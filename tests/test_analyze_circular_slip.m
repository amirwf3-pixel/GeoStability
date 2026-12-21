function test_analyze_circular_slip()
%TEST_ANALYZE_CIRCULAR_SLIP Compare methods on the ACADS 1(a) circle.

    ground = struct('x_m', [20, 30, 50, 70], ...
                    'y_m', [25, 25, 35, 35]);
    x_entry = 30.027;
    x_exit = 51.700;
    y_entry = interp1(ground.x_m, ground.y_m, x_entry, 'linear');
    y_exit = interp1(ground.x_m, ground.y_m, x_exit, 'linear');
    center_x = 29.104;
    center_y = ((x_exit-center_x)^2 + y_exit^2 - ...
        (x_entry-center_x)^2 - y_entry^2) / (2*(y_exit-y_entry));
    radius = sqrt((x_entry-center_x)^2 + (y_entry-center_y)^2);
    circle = struct('center_x_m', center_x, ...
        'center_y_m', center_y, 'radius_m', radius, ...
        'x_entry_m', x_entry, 'x_exit_m', x_exit);
    soil = struct('gamma_kN_m3', 20, 'c_kPa', 3, ...
        'phi_deg', 19.6, 'pore_pressure_kPa', 0);

    result = analyze_circular_slip(ground, circle, soil, 10, -1);
    assert(abs(result.bishop.factor_of_safety - 0.987) < 0.0015);
    assert(result.fellenius.factor_of_safety > 0);
    assert(result.janbu.factor_of_safety > 0);
    assert(result.bishop_minus_fellenius_difference > 0);
    assert(result.model.slice_count == 11);

    fprintf('Both slice methods evaluated on the same ACADS circle.\n');
end
