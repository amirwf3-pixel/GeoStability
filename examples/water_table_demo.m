% Hydrostatic water-table pore-pressure demonstration.
% This is a hydrostatic approximation; no seepage or external water forces.
% Run from the repository root in GNU Octave:
%   addpath('src'); run('examples/water_table_demo.m')

ground = struct('x_m', [0, 20, 60, 80], ...
                'y_m', [30, 30, 35, 35]);
center_x = 25;
center_y = ((60-center_x)^2 + 35^2 - ...
    (20-center_x)^2 - 30^2) / (2*(35-30));
radius = sqrt((20-center_x)^2 + (30-center_y)^2);
circle = struct('center_x_m', center_x, 'center_y_m', center_y, ...
    'radius_m', radius, 'x_entry_m', 20, 'x_exit_m', 60);

soil = struct('gamma_kN_m3', 20, 'c_kPa', 3, ...
    'phi_deg', 25, 'pore_pressure_kPa', 0);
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
