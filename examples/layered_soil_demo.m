% Two horizontal soil layers with exact slice-area partition.
% The layer boundary is horizontal; this example does not model seepage.
% Run from the repository root in GNU Octave:
%   addpath('src'); run('examples/layered_soil_demo.m')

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
result = analyze_circular_slip(ground, circle, soil, 10, -1);
fprintf('Generated slices: %d\n', model.slice_count);
fprintf('Layer 1 area: %.6f m2\n', sum(model.geometry.layer_area_m2(:,1)));
fprintf('Layer 2 area: %.6f m2\n', sum(model.geometry.layer_area_m2(:,2)));
fprintf('Bishop FoS: %.6f\n', result.bishop.factor_of_safety);
