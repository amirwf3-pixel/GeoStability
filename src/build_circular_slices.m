function model = build_circular_slices(ground, circle, soil, n_slices, sliding_direction)
%BUILD_CIRCULAR_SLICES Build homogeneous-soil vertical slices under a circle.
%
%   MODEL = BUILD_CIRCULAR_SLICES(GROUND, CIRCLE, SOIL, N_SLICES, DIRECTION)
%   converts a piecewise-linear ground profile and a lower circular slip arc
%   into slice inputs for fellenius_fos and bishop_simplified_fos.
%
%   GROUND fields: x_m, y_m (finite vectors; x_m strictly increasing).
%   CIRCLE fields: center_x_m, center_y_m, radius_m, x_entry_m, x_exit_m.
%   SOIL fields: gamma_kN_m3, c_kPa, phi_deg, pore_pressure_kPa (scalars).
%   DIRECTION is +1 for assumed sliding toward increasing x, or -1 toward
%   decreasing x. Alpha is positive when the base descends in that direction.
%
%   The ground profile is split at every existing vertex, so its area over
%   each slice is integrated exactly. The circular-arc area is integrated
%   analytically. Weights are per unit out-of-plane thickness (kN/m).
%
%   MODEL.fellenius and MODEL.bishop are ready for their respective kernels.
%   This initial geometry builder supports one homogeneous soil unit and a
%   lower circular branch only. It does not infer a groundwater surface.

    if ~isstruct(ground) || ~isscalar(ground) || ...
            ~isfield(ground, 'x_m') || ~isfield(ground, 'y_m')
        error('GeoStability:InvalidGround', ...
              'ground must contain x_m and y_m vectors.');
    end
    gx = ground.x_m(:);
    gy = ground.y_m(:);
    if ~isnumeric(gx) || ~isnumeric(gy) || ~isreal(gx) || ~isreal(gy) || ...
            numel(gx) < 2 || numel(gx) ~= numel(gy) || ...
            any(~isfinite(gx)) || any(~isfinite(gy)) || any(diff(gx) <= 0)
        error('GeoStability:InvalidGround', ...
              'Ground coordinates must be finite vectors with strictly increasing x_m.');
    end

    circle_fields = {'center_x_m', 'center_y_m', 'radius_m', ...
                     'x_entry_m', 'x_exit_m'};
    if ~isstruct(circle) || ~isscalar(circle)
        error('GeoStability:InvalidCircle', ...
              'circle must be a scalar struct.');
    end
    for k = 1:numel(circle_fields)
        if ~isfield(circle, circle_fields{k})
            error('GeoStability:MissingField', ...
                  'Missing circle field: %s', circle_fields{k});
        end
        v = circle.(circle_fields{k});
        if ~isnumeric(v) || ~isscalar(v) || ~isreal(v) || ~isfinite(v)
            error('GeoStability:InvalidCircle', ...
                  '%s must be a finite real scalar.', circle_fields{k});
        end
    end

    cx = double(circle.center_x_m);
    cy = double(circle.center_y_m);
    radius = double(circle.radius_m);
    x_entry = double(circle.x_entry_m);
    x_exit = double(circle.x_exit_m);
    if radius <= 0 || x_entry >= x_exit || ...
            x_entry < gx(1) || x_exit > gx(end)
        error('GeoStability:InvalidCircle', ...
              'Radius must be positive and entry/exit must be ordered within the ground profile.');
    end

    if ~isnumeric(n_slices) || ~isscalar(n_slices) || ...
            ~isfinite(n_slices) || n_slices < 2 || ...
            n_slices ~= floor(n_slices)
        error('GeoStability:InvalidSliceCount', ...
              'n_slices must be an integer of at least 2.');
    end
    if ~isnumeric(sliding_direction) || ~isscalar(sliding_direction) || ...
            ~any(sliding_direction == [-1, 1])
        error('GeoStability:InvalidDirection', ...
              'sliding_direction must be +1 or -1.');
    end

    soil_fields = {'gamma_kN_m3', 'c_kPa', 'phi_deg', 'pore_pressure_kPa'};
    if ~isstruct(soil) || ~isscalar(soil)
        error('GeoStability:InvalidSoil', ...
              'soil must be a scalar struct.');
    end
    for k = 1:numel(soil_fields)
        if ~isfield(soil, soil_fields{k})
            error('GeoStability:MissingField', ...
                  'Missing soil field: %s', soil_fields{k});
        end
        v = soil.(soil_fields{k});
        if ~isnumeric(v) || ~isscalar(v) || ~isreal(v) || ~isfinite(v)
            error('GeoStability:InvalidSoil', ...
                  '%s must be a finite real scalar.', soil_fields{k});
        end
    end
    gamma = double(soil.gamma_kN_m3);
    cohesion = double(soil.c_kPa);
    friction = double(soil.phi_deg);
    pore_pressure = double(soil.pore_pressure_kPa);
    if gamma <= 0 || cohesion < 0 || friction < 0 || friction >= 90 || ...
            pore_pressure < 0
        error('GeoStability:InvalidSoil', ...
              'Require gamma > 0, c >= 0, 0 <= phi < 90, and u >= 0.');
    end

    % Add all ground-profile vertices to the regular slice boundaries.
    regular_edges = linspace(x_entry, x_exit, n_slices + 1);
    profile_edges = gx(gx > x_entry & gx < x_exit);
    x_edges = unique([regular_edges(:); profile_edges(:)]);
    x_edges = sort(x_edges);
    n = numel(x_edges) - 1;

    radicand = radius^2 - (x_edges - cx).^2;
    tolerance = 1e-10 * max(1, radius^2);
    if any(radicand < -tolerance)
        error('GeoStability:CircleOutsideDomain', ...
              'The selected circle does not span the entry and exit coordinates.');
    end
    radicand(radicand < 0) = 0;
    base_y = cy - sqrt(radicand);
    ground_y = interp1(gx, gy, x_edges, 'linear');

    geometry_tolerance = 1e-7 * max([1, radius, max(abs(gy))]);
    if abs(base_y(1) - ground_y(1)) > geometry_tolerance || ...
            abs(base_y(end) - ground_y(end)) > geometry_tolerance
        error('GeoStability:CircleMustIntersectGround', ...
              'The lower circular arc must intersect the ground at entry and exit.');
    end
    if cy <= max(base_y) || any(base_y > ground_y + geometry_tolerance)
        error('GeoStability:InvalidSlipArc', ...
              'The lower circular arc must lie below the ground surface.');
    end

    slice_width = diff(x_edges);
    slice_area = zeros(n, 1);
    base_length = zeros(n, 1);
    alpha_deg = zeros(n, 1);
    base_mid_y = zeros(n, 1);
    top_mid_y = zeros(n, 1);

    theta = atan2(base_y - cy, x_edges - cx);
    theta(theta > 0) = theta(theta > 0) - 2*pi;

    for i = 1:n
        xa = x_edges(i);
        xb = x_edges(i + 1);
        dx = xb - xa;
        ya = ground_y(i);
        yb = ground_y(i + 1);

        z1 = xa - cx;
        z2 = xb - cx;
        primitive1 = circle_primitive(z1, radius);
        primitive2 = circle_primitive(z2, radius);
        ground_area = 0.5 * (ya + yb) * dx;
        base_area = cy * dx - (primitive2 - primitive1);
        area = ground_area - base_area;
        if ~isfinite(area) || area <= geometry_tolerance^2
            error('GeoStability:InvalidSliceArea', ...
                  'Slice %d has non-positive or numerically negligible area.', i);
        end
        slice_area(i) = area;

        base_length(i) = radius * (theta(i + 1) - theta(i));
        if ~isfinite(base_length(i)) || base_length(i) <= 0
            error('GeoStability:InvalidBaseLength', ...
                  'Slice %d has invalid circular base length.', i);
        end

        xm = 0.5 * (xa + xb);
        zm = xm - cx;
        root_term = sqrt(radius^2 - zm^2);
        tangent_slope = zm / root_term;
        alpha_deg(i) = -double(sliding_direction) * ...
            atan(tangent_slope) * (180 / pi);
        base_mid_y(i) = cy - root_term;
        top_mid_y(i) = 0.5 * (ya + yb);
    end

    weight = gamma .* slice_area;
    model = struct();
    model.slice_count = n;
    model.fellenius = struct( ...
        'c_kPa', cohesion .* ones(n, 1), ...
        'phi_deg', friction .* ones(n, 1), ...
        'weight_kN_per_m', weight, ...
        'base_length_m', base_length, ...
        'alpha_deg', alpha_deg, ...
        'pore_pressure_kPa', pore_pressure .* ones(n, 1));
    model.bishop = struct( ...
        'c_kPa', cohesion .* ones(n, 1), ...
        'phi_deg', friction .* ones(n, 1), ...
        'weight_kN_per_m', weight, ...
        'slice_width_m', slice_width, ...
        'alpha_deg', alpha_deg, ...
        'pore_pressure_kPa', pore_pressure .* ones(n, 1));
    model.janbu = model.bishop;
    model.geometry = struct( ...
        'x_edges_m', x_edges, ...
        'ground_y_edges_m', ground_y, ...
        'base_y_edges_m', base_y, ...
        'slice_area_m2', slice_area, ...
        'slice_width_m', slice_width, ...
        'base_length_m', base_length, ...
        'base_alpha_deg', alpha_deg, ...
        'base_midpoint_y_m', base_mid_y, ...
        'ground_midpoint_y_m', top_mid_y);
    model.assumptions = { ...
        'Homogeneous soil unit', ...
        'Piecewise-linear ground profile', ...
        'Lower circular slip-surface branch', ...
        'Constant average base pore pressure', ...
        'Slice weight per unit out-of-plane thickness'};
end

function value = circle_primitive(z, radius)
    radicand = max(0, radius^2 - z^2);
    value = 0.5 * (z * sqrt(radicand) + ...
        radius^2 * asin(max(-1, min(1, z / radius))));
end
