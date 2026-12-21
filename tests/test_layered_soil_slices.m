function test_layered_soil_slices()
%TEST_LAYERED_SOIL_SLICES Exact area partition and base-layer assignment.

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

    layers(1) = struct('top_y_m', 40, 'bottom_y_m', 28, ...
        'gamma_kN_m3', 18, 'c_kPa', 5, 'phi_deg', 28, ...
        'pore_pressure_kPa', 0);
    layers(2) = struct('top_y_m', 28, 'bottom_y_m', 10, ...
        'gamma_kN_m3', 20, 'c_kPa', 3, 'phi_deg', 19.6, ...
        'pore_pressure_kPa', 0);
    soil = struct('layers', layers);

    model = build_circular_slices(ground, circle, soil, 10, -1);
    assert(model.layer_count == 2);
    assert(model.slice_count == 13); % nominal, crest, and interface splits
    assert(any(model.geometry.base_layer_index == 1));
    assert(any(model.geometry.base_layer_index == 2));
    assert(all(model.geometry.layer_area_m2(:) >= 0));
    assert(max(abs(sum(model.geometry.layer_area_m2, 2) - ...
        model.geometry.slice_area_m2)) < 1e-8);
    assert(abs(sum(model.geometry.layer_area_m2(:, 1)) - ...
        32.449825189205555) < 1e-8);
    assert(abs(sum(model.geometry.layer_area_m2(:, 2)) - ...
        14.987073180182954) < 1e-8);
    assert(abs(sum(model.bishop.weight_kN_per_m) - ...
        883.8383170093591) < 1e-7);

    assert(all(model.bishop.c_kPa(model.geometry.base_layer_index == 1) == 5));
    assert(all(model.bishop.c_kPa(model.geometry.base_layer_index == 2) == 3));
    bishop = bishop_simplified_fos(model.bishop);
    janbu = janbu_simplified_fos(model.janbu);
    assert(bishop.factor_of_safety > 0);
    assert(janbu.factor_of_safety > 0);

    % Hydrostatic pressure is checked on a separate submerged-base case.
    water_ground = struct('x_m', [0, 20, 60, 80], ...
                          'y_m', [30, 30, 35, 35]);
    water_center_x = 35;
    water_center_y = 72.5;
    water_radius = sqrt((20-water_center_x)^2 + (30-water_center_y)^2);
    water_circle = struct('center_x_m', water_center_x, ...
        'center_y_m', water_center_y, 'radius_m', water_radius, ...
        'x_entry_m', 20, 'x_exit_m', 60);
    water_soil = struct('gamma_kN_m3', 20, 'c_kPa', 3, ...
        'phi_deg', 25, 'pore_pressure_kPa', 0);
    dry_model = build_circular_slices(water_ground, water_circle, ...
        water_soil, 10, -1);
    wet_soil = water_soil;
    wet_soil.water_table_y_m = 30;
    wet_soil.water_unit_weight_kN_m3 = 9.81;
    wet_model = build_circular_slices(water_ground, water_circle, ...
        wet_soil, 10, -1);
    expected_u = 9.81 .* max(0, 30 - dry_model.geometry.base_midpoint_y_m);
    assert(max(abs(wet_model.bishop.pore_pressure_kPa - expected_u)) < 1e-10);
    dry_bishop = bishop_simplified_fos(dry_model.bishop);
    wet_bishop = bishop_simplified_fos(wet_model.bishop);
    assert(wet_bishop.factor_of_safety < dry_bishop.factor_of_safety);
    assert(strcmp(wet_model.groundwater.type, 'hydrostatic_water_table'));\n\n    % The default water unit weight is 9.81 kN/m^3 when omitted.\n    default_water_soil = water_soil;\n    default_water_soil.water_table_y_m = 30;\n    default_water_model = build_circular_slices(water_ground, water_circle, ...\n        default_water_soil, 10, -1);\n    assert(max(abs(default_water_model.bishop.pore_pressure_kPa - expected_u)) < 1e-10);\n\n    % A phreatic elevation below every slice-base midpoint produces zero u.\n    deep_water_soil = water_soil;\n    deep_water_soil.water_table_y_m = 0;\n    deep_water_model = build_circular_slices(water_ground, water_circle, ...\n        deep_water_soil, 10, -1);\n    assert(all(deep_water_model.bishop.pore_pressure_kPa == 0));

    bad_water = water_soil;
    bad_water.water_table_y_m = NaN;
    assert_error(@() build_circular_slices(water_ground, water_circle, ...
        bad_water, 10, -1));
    bad_water = water_soil;
    bad_water.water_table_y_m = 31;
    assert_error(@() build_circular_slices(water_ground, water_circle, ...
        bad_water, 10, -1));
    bad_water = water_soil;
    bad_water.water_table_y_m = 27;
    bad_water.water_unit_weight_kN_m3 = 0;
    assert_error(@() build_circular_slices(water_ground, water_circle, ...
        bad_water, 10, -1));

    % Layer gaps are rejected rather than silently interpolated.
    bad_layers = layers;
    bad_layers(1).bottom_y_m = 29;
    bad_soil = struct('layers', bad_layers);
    assert_error(@() build_circular_slices(ground, circle, bad_soil, 10, -1));

    fprintf('All layered soil slice tests passed.\n');
end

function assert_error(callback)
    did_error = false;
    try
        callback();
    catch
        did_error = true;
    end
    assert(did_error, 'Expected invalid layered soil input to raise an error.');
end
