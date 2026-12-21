% Reproducible sampled circular-search example.
% Synthetic ground and soil values; not a published benchmark.
% Run from the repository root in GNU Octave:
%   addpath('src'); run('examples/circular_search_demo.m')

radius = 6;
center_x = 4;
center_y = 8;
y_entry = center_y - sqrt(radius^2 - (0-center_x)^2);
y_exit = center_y - sqrt(radius^2 - (9-center_x)^2);

ground = struct('x_m', [0, 9], 'y_m', [y_entry, y_exit]);
soil = struct('gamma_kN_m3', 18, 'c_kPa', 10, ...
    'phi_deg', 30, 'pore_pressure_kPa', 0);
entry_exit = struct('x_entry_m', 0, 'x_exit_m', 9);
settings = struct('center_offsets_m', 1:0.5:6, ...
    'n_slices', 16, 'sliding_direction', -1, 'method', 'bishop');

result = search_circular_fos(ground, entry_exit, soil, settings);
fprintf('Valid candidates: %d\n', result.valid_candidate_count);
fprintf('Rejected candidates: %d\n', result.rejected_candidate_count);
fprintf('Minimum sampled Bishop FoS: %.6f\n', ...
    result.minimum_sampled_factor_of_safety);
fprintf('Best radius: %.3f m\n', result.best_candidate.radius_m);
