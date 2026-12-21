function test_build_circular_slices()
%TEST_BUILD_CIRCULAR_SLICES Geometry-to-slice regression tests.

    radius = 6;
    center_x = 4;
    center_y = 8;
    y_entry = center_y - sqrt(radius^2 - (0-center_x)^2);
    y_exit = center_y - sqrt(radius^2 - (9-center_x)^2);
    ground = struct('x_m', [0, 9], 'y_m', [y_entry, y_exit]);
    circle = struct('center_x_m', center_x, 'center_y_m', center_y, ...
        'radius_m', radius, 'x_entry_m', 0, 'x_exit_m', 9);
    soil = struct('gamma_kN_m3', 18, 'c_kPa', 10, ...
        'phi_deg', 30, 'pore_pressure_kPa', 0);

    model = build_circular_slices(ground, circle, soil, 8, -1);
    assert(model.slice_count == 8);
    assert(all(model.geometry.slice_area_m2 > 0));
    assert(all(model.geometry.base_length_m > 0));
    assert(abs(sum(model.geometry.slice_area_m2) - ...
        13.053502443955068) < 1e-9);
    assert(all(model.fellenius.weight_kN_per_m > 0));
    assert(all(model.bishop.slice_width_m > 0));

    % A profile vertex numerically coincident with a nominal slice edge must\n    % not create a sliver slice.\n    near_break_x = 4.5 + 1e-12;\n    near_ground = struct('x_m', [0, near_break_x, 9], ...\n        'y_m', [y_entry, y_entry + (y_exit-y_entry)*near_break_x/9, y_exit]);\n    near_model = build_circular_slices(near_ground, circle, soil, 8, -1);\n    assert(near_model.slice_count == 8);\n\n    fellenius = fellenius_fos(model.fellenius);
    bishop = bishop_simplified_fos(model.bishop);
    assert(fellenius.factor_of_safety > 0);
    assert(bishop.factor_of_safety > 0);

    % The builder must reject a circle that does not meet the ground at entry.
    bad_circle = circle;
    bad_circle.center_y_m = center_y + 0.1;
    assert_error(@() build_circular_slices(ground, bad_circle, soil, 8, -1));

    % Invalid direction and soil data must be rejected.
    assert_error(@() build_circular_slices(ground, circle, soil, 8, 0));
    bad_soil = soil;
    bad_soil.gamma_kN_m3 = 0;
    assert_error(@() build_circular_slices(ground, circle, bad_soil, 8, -1));

    fprintf('All circular slice geometry tests passed.\n');
end

function assert_error(callback)
    did_error = false;
    try
        callback();
    catch
        did_error = true;
    end
    assert(did_error, 'Expected the geometry input to raise an error.');
end
