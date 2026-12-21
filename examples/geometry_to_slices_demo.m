% Reproducible geometry-to-slice example for a homogeneous soil unit.
% The geometry is synthetic and is not a published engineering benchmark.
% Run from the repository root in GNU Octave:
%   addpath('src'); run('examples/geometry_to_slices_demo.m')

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
fellenius = fellenius_fos(model.fellenius);
bishop = bishop_simplified_fos(model.bishop);

fprintf('Generated slices: %d\n', model.slice_count);
fprintf('Fellenius FoS: %.6f\n', fellenius.factor_of_safety);
fprintf('Bishop FoS: %.6f\n', bishop.factor_of_safety);
