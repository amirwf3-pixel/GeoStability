% Plot the ACADS 1(a) benchmark geometry and Bishop result.
% Run from the repository root in GNU Octave with a graphics toolkit:
%   addpath('src'); run('examples/plot_acads_1a_result.m')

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
plot_slope_stability(ground, circle, model, result);
