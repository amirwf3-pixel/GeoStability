function fig = plot_slope_stability(ground, circle, model, solver_result, visible)
%PLOT_SLOPE_STABILITY Plot ground, circular slip arc, and generated slices.
%
%   FIG = PLOT_SLOPE_STABILITY(GROUND, CIRCLE, MODEL, RESULT) draws the
%   geometry used by build_circular_slices and annotates the factor of
%   safety. VISIBlE may be 'on' or 'off' (default 'on').
%
%   This is a presentation helper only; it does not affect calculations.

    if nargin < 5 || isempty(visible)
        visible = 'on';
    end
    if ~ischar(visible) || ...
            ~(strcmpi(visible, 'on') || strcmpi(visible, 'off'))
        error('GeoStability:InvalidPlotOption', ...
              'visible must be ''on'' or ''off''.');
    end
    if ~isstruct(ground) || ~isfield(ground, 'x_m') || ~isfield(ground, 'y_m') || ...
            ~isstruct(circle) || ~isfield(circle, 'center_x_m') || ...
            ~isfield(circle, 'center_y_m') || ~isfield(circle, 'radius_m') || ...
            ~isfield(circle, 'x_entry_m') || ~isfield(circle, 'x_exit_m') || ...
            ~isstruct(model) || ~isfield(model, 'geometry') || ...
            ~isstruct(solver_result) || ~isfield(solver_result, 'factor_of_safety')
        error('GeoStability:InvalidPlotInput', ...
              'Inputs must contain ground, circle, geometry, and solver result data.');
    end

    x = linspace(circle.x_entry_m, circle.x_exit_m, 300);
    ground_y = interp1(ground.x_m(:), ground.y_m(:), x, 'linear');
    radicand = circle.radius_m^2 - (x - circle.center_x_m).^2;
    if any(radicand < 0)
        error('GeoStability:InvalidPlotInput', ...
              'Circle does not span the requested plotting interval.');
    end
    base_y = circle.center_y_m - sqrt(radicand);

    fig = figure('visible', visible);
    hold on;
    h_mass = patch([x, fliplr(x)], [ground_y, fliplr(base_y)], ...
        [0.86, 0.89, 0.93], 'EdgeColor', 'none', 'FaceAlpha', 0.75);
    h_ground = plot(ground.x_m, ground.y_m, 'k-', 'LineWidth', 2);
    h_base = plot(x, base_y, 'r-', 'LineWidth', 2);

    h_slices = [];
    edges = model.geometry.x_edges_m(:);
    for k = 1:numel(edges)
        xk = edges(k);
        y_top = interp1(ground.x_m(:), ground.y_m(:), xk, 'linear');
        y_base = circle.center_y_m - ...
            sqrt(circle.radius_m^2 - (xk - circle.center_x_m)^2);
        h = plot([xk, xk], [y_base, y_top], ':', ...
            'Color', [0.35, 0.35, 0.35], 'LineWidth', 0.6);
        if isempty(h_slices)
            h_slices = h;
        end
    end

    h_center = plot(circle.center_x_m, circle.center_y_m, 'kx', ...
        'MarkerSize', 8, 'LineWidth', 1.5);
    label = sprintf('%s | FoS = %.4f', ...
        solver_result.method, solver_result.factor_of_safety);
    title(label, 'Interpreter', 'none');
    xlabel('Horizontal distance, x (m)');
    ylabel('Elevation, y (m)');
    legend([h_mass, h_ground, h_base, h_slices, h_center], ...
        {'Sliding mass', 'Ground surface', 'Circular slip surface', ...
         'Slice boundaries', 'Circle centre'}, 'Location', 'northeast');
    grid on;
    axis equal;
    xlim([min(ground.x_m), max(ground.x_m)]);
    hold off;
end
