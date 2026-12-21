function test_plot_slope_stability()
%TEST_PLOT_SLOPE_STABILITY Headless graphics smoke test for Octave CI.

    old_visibility = get(0, 'defaultfigurevisible');
    set(0, 'defaultfigurevisible', 'off');
    cleanup = onCleanup(@() set(0, 'defaultfigurevisible', old_visibility)); %#ok<NASGU>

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
    model = build_circular_slices(ground, circle, soil, 10, -1);
    result = bishop_simplified_fos(model.bishop);

    fig = plot_slope_stability(ground, circle, model, result, 'off');
    output_file = [tempname, '.png'];
    try
        print(fig, output_file, '-dpng');
        assert(exist(output_file, 'file') == 2);
    catch ME
        if ishandle(fig)
            close(fig);
        end
        rethrow(ME);
    end
    close(fig);
    delete(output_file);
    fprintf('Headless slope visualization smoke test passed.\n');
end
