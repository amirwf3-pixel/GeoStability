% Hydrostatic water-table pore-pressure demonstration.
% This is a hydrostatic approximation; no seepage or external water forces.
% Run from the repository root in GNU Octave:
%   addpath('src'); run('examples/water_table_demo.m')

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
dry_model = build_circular_slices(ground, circle, soil, 10, -1);
dry = bishop_simplified_fos(dry_model.bishop);

soil.water_table_y_m = 30;
soil.water_unit_weight_kN_m3 = 9.81;
wet_model = build_circular_slices(ground, circle, soil, 10, -1);
wet = bishop_simplified_fos(wet_model.bishop);

fprintf('Dry Bishop FoS: %.6f\n', dry.factor_of_safety);
fprintf('Water-table Bishop FoS: %.6f\n', wet.factor_of_safety);
fprintf('FoS reduction: %.6f\n', ...
    dry.factor_of_safety - wet.factor_of_safety);
