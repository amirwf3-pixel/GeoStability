function model = build_circular_slices(ground, circle, soil, n_slices, sliding_direction)
%BUILD_CIRCULAR_SLICES Convert ground/circle geometry to vertical slice inputs.
%
%   GROUND: x_m, y_m piecewise-linear ground profile.
%   CIRCLE: center_x_m, center_y_m, radius_m, x_entry_m, x_exit_m.
%   SOIL supports either:
%     Homogeneous: gamma_kN_m3, c_kPa, phi_deg, pore_pressure_kPa.
%     Layered: layers struct array with top_y_m, bottom_y_m, gamma_kN_m3,
%              c_kPa, phi_deg, pore_pressure_kPa (horizontal layers).
%   N_SLICES: nominal slice count; ground vertices and layer intersections
%             are added as boundaries, so the final count may be larger.
%   SLIDING_DIRECTION: +1 toward increasing x, -1 toward decreasing x.
%
%   Ground and circular-arc areas are integrated analytically. Layered
%   weights are assembled from exact per-layer areas. Base strength and
%   pore pressure are assigned from the layer containing each base midpoint.
%
%   MODEL.fellenius, MODEL.bishop, and MODEL.janbu are ready for their
%   respective calculation kernels. This builder uses a lower circular arc.

    if ~isstruct(ground) || ~isscalar(ground) || ...
            ~isfield(ground, 'x_m') || ~isfield(ground, 'y_m')
        error('GeoStability:InvalidGround', ...
              'ground must contain x_m and y_m vectors.');
    end
    if ~isnumeric(ground.x_m) || ~isreal(ground.x_m) || ...
            ~isvector(ground.x_m) || ~isnumeric(ground.y_m) || ...
            ~isreal(ground.y_m) || ~isvector(ground.y_m)
        error('GeoStability:InvalidGround', ...
              'Ground x_m and y_m must be finite real vectors.');
    end
    gx = double(ground.x_m(:));
    gy = double(ground.y_m(:));
    if numel(gx) < 2 || numel(gx) ~= numel(gy) || ...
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
    coordinate_tolerance = 1e-10 * max([1; abs(gx); abs(x_entry); abs(x_exit)]);
    if x_exit - x_entry <= coordinate_tolerance
        error('GeoStability:DegenerateCircle', ...
              'The entry-to-exit horizontal span is zero or too small for stable slicing.');
    end

    if ~isnumeric(n_slices) || ~isreal(n_slices) || ~isscalar(n_slices) || ...
            ~isfinite(n_slices) || n_slices < 2 || ...
            n_slices ~= floor(n_slices)
        error('GeoStability:InvalidSliceCount', ...
              'n_slices must be an integer of at least 2.');
    end
    if ~isnumeric(sliding_direction) || ~isreal(sliding_direction) || ...
            ~isscalar(sliding_direction) || ...
            ~any(sliding_direction == [-1, 1])
        error('GeoStability:InvalidDirection', ...
              'sliding_direction must be +1 or -1.');
    end

    regular_edges = linspace(x_entry, x_exit, n_slices + 1);
    profile_edges = gx(gx > x_entry & gx < x_exit);
    x_edges = unique([regular_edges(:); profile_edges(:)]);

    initial_radicand = radius^2 - (x_edges - cx).^2;
    radicand_tolerance = 1e-10 * max(1, radius^2);
    if any(initial_radicand < -radicand_tolerance)
        error('GeoStability:CircleOutsideDomain', ...
              'The selected circle does not span the entry and exit coordinates.');
    end
    initial_base_y = cy - sqrt(max(0, initial_radicand));
    initial_ground_y = interp1(gx, gy, x_edges, 'linear');
    x_at_min_base = min(max(cx, x_entry), x_exit);
    minimum_base_y = cy - sqrt(radius^2 - (x_at_min_base - cx)^2);

    geometry_tolerance = 1e-7 * max([1, radius, max(abs(gy))]);
    if abs(initial_base_y(1) - initial_ground_y(1)) > geometry_tolerance || ...
            abs(initial_base_y(end) - initial_ground_y(end)) > geometry_tolerance
        error('GeoStability:CircleMustIntersectGround', ...
              'The lower circular arc must intersect the ground at entry and exit.');
    end

    if ~isstruct(soil) || ~isscalar(soil)
        error('GeoStability:InvalidSoil', ...
              'soil must be a scalar struct.');
    end
    has_water_table = isfield(soil, 'water_table_y_m');
    water_table_y = NaN;
    water_unit_weight = 9.81;
    if has_water_table
        water_table_y = soil.water_table_y_m;
        if ~isnumeric(water_table_y) || ~isscalar(water_table_y) || ...
                ~isreal(water_table_y) || ~isfinite(water_table_y)
            error('GeoStability:InvalidWaterTable', ...
                  'water_table_y_m must be a finite real elevation in metres.');
        end
        if water_table_y > min(initial_ground_y) + geometry_tolerance
            error('GeoStability:WaterTableAboveGround', ...
                  ['The hydrostatic water table must not rise above the ground ' ...
                   'surface within the analysed interval; seepage faces and ' ...
                   'ponded-water forces are not modelled.']);
        end
    end
    if isfield(soil, 'water_unit_weight_kN_m3')
        water_unit_weight = soil.water_unit_weight_kN_m3;
        if ~isnumeric(water_unit_weight) || ~isscalar(water_unit_weight) || ...
                ~isreal(water_unit_weight) || ~isfinite(water_unit_weight) || ...
                water_unit_weight <= 0
            error('GeoStability:InvalidWaterUnitWeight', ...
                  'water_unit_weight_kN_m3 must be a finite positive scalar.');
        end
    end

    layered = isfield(soil, 'layers');
    if layered
        layers = validate_layers(soil.layers);
        % Split at every internal horizontal interface crossing the ground
        % or the circular base. This keeps base strength uniform per slice.
        interfaces = [layers(1:end-1).bottom_y_m];
        for j = 1:numel(interfaces)
            y_interface = interfaces(j);
            z = cy - y_interface;
            if z >= 0 && z <= radius
                offset = sqrt(max(0, radius^2 - z^2));
                intersections = [cx - offset, cx + offset];
                intersections = intersections( ...
                    intersections > x_entry & intersections < x_exit);
                x_edges = [x_edges; intersections(:)]; %#ok<AGROW>
            end
            for k = 1:numel(gx)-1
                y1 = gy(k);
                y2 = gy(k + 1);
                if (y_interface - y1) * (y_interface - y2) < 0
                    x_cross = gx(k) + ...
                        (y_interface - y1) * (gx(k + 1) - gx(k)) / (y2 - y1);
                    if x_cross > x_entry && x_cross < x_exit
                        x_edges(end + 1, 1) = x_cross; %#ok<AGROW>
                    end
                end
            end
        end
        x_edges = merge_close_edges(x_edges, x_entry, x_exit);
    else
        homogeneous_fields = {'gamma_kN_m3', 'c_kPa', ...
                              'phi_deg', 'pore_pressure_kPa'};
        if ~isstruct(soil) || ~isscalar(soil)
            error('GeoStability:InvalidSoil', ...
                  'soil must be a scalar struct.');
        end
        for k = 1:numel(homogeneous_fields)
            if ~isfield(soil, homogeneous_fields{k})
                error('GeoStability:MissingField', ...
                      'Missing soil field: %s', homogeneous_fields{k});
            end
            v = soil.(homogeneous_fields{k});
            if ~isnumeric(v) || ~isscalar(v) || ~isreal(v) || ~isfinite(v)
                error('GeoStability:InvalidSoil', ...
                      '%s must be a finite real scalar.', homogeneous_fields{k});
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
        layers = struct( ...
            'top_y_m', max(gy) + 1, ...
            'bottom_y_m', minimum_base_y - 1, ...
            'gamma_kN_m3', gamma, ...
            'c_kPa', cohesion, ...
            'phi_deg', friction, ...
            'pore_pressure_kPa', pore_pressure);
    end

    % Merge nominal and profile boundaries that coincide within geometric tolerance.
    % This prevents near-zero-width slices caused by floating-point coordinate noise.
    x_edges = merge_close_edges(x_edges, x_entry, x_exit);

    radicand = radius^2 - (x_edges - cx).^2;
    if any(radicand < -radicand_tolerance)
        error('GeoStability:CircleOutsideDomain', ...
              'The selected circle does not span the entry and exit coordinates.');
    end
    radicand(radicand < 0) = 0;
    base_y = cy - sqrt(radicand);
    ground_y = interp1(gx, gy, x_edges, 'linear');

    if cy <= max(base_y) || any(base_y > ground_y + geometry_tolerance)
        error('GeoStability:InvalidSlipArc', ...
              'The lower circular arc must lie below the ground surface.');
    end

    layers = validate_layers(layers);
    if layers(1).top_y_m < max(ground_y) - geometry_tolerance || ...
            layers(end).bottom_y_m > minimum_base_y + geometry_tolerance
        error('GeoStability:LayerCoverage', ...
              'The soil layers must cover the entire sliding mass from ground to slip base.');
    end

    n = numel(x_edges) - 1;
    n_layers = numel(layers);
    slice_width = diff(x_edges);
    slice_area = zeros(n, 1);
    layer_area = zeros(n, n_layers);
    base_length = zeros(n, 1);
    alpha_deg = zeros(n, 1);
    base_mid_y = zeros(n, 1);
    top_mid_y = zeros(n, 1);
    base_layer_index = zeros(n, 1);
    c_base = zeros(n, 1);
    phi_base = zeros(n, 1);
    pore_base = zeros(n, 1);
    weight = zeros(n, 1);

    theta = atan2(base_y - cy, x_edges - cx);
    theta(theta > 0) = theta(theta > 0) - 2*pi;
    area_tolerance = 1e-10 * max(1, radius^2);

    for i = 1:n
        xa = x_edges(i);
        xb = x_edges(i + 1);
        dx = xb - xa;
        ya = ground_y(i);
        yb = ground_y(i + 1);
        xm = 0.5 * (xa + xb);
        ground_mid = interp1(gx, gy, xm, 'linear');
        z_mid = xm - cx;
        root_mid = sqrt(radius^2 - z_mid^2);
        base_mid = cy - root_mid;

        ground_area = 0.5 * (ya + yb) * dx;
        base_area = cy * dx - ...
            (circle_primitive(xb - cx, radius) - ...
             circle_primitive(xa - cx, radius));
        total_area = ground_area - base_area;
        if ~isfinite(total_area) || total_area <= area_tolerance
            error('GeoStability:InvalidSliceArea', ...
                  'Slice %d has non-positive or numerically negligible area.', i);
        end
        slice_area(i) = total_area;

        for j = 1:n_layers
            if ground_mid <= layers(j).top_y_m
                upper_area = ground_area;
            else
                upper_area = layers(j).top_y_m * dx;
            end

            if base_mid >= layers(j).bottom_y_m
                lower_area = base_area;
            else
                lower_area = layers(j).bottom_y_m * dx;
            end

            a_layer = upper_area - lower_area;
            if a_layer > area_tolerance
                layer_area(i, j) = a_layer;
            end
        end

        area_sum = sum(layer_area(i, :));
        if abs(area_sum - total_area) > 1e-7 * max(1, total_area)
            error('GeoStability:LayerAreaBalance', ...
                  'Layer areas do not sum to total area in slice %d.', i);
        end

        matches = find(base_mid <= [layers.top_y_m] + geometry_tolerance & ...
            base_mid >= [layers.bottom_y_m] - geometry_tolerance);
        if numel(matches) ~= 1
            error('GeoStability:AmbiguousBaseLayer', ...
                  'Slice %d base midpoint does not lie in exactly one soil layer.', i);
        end
        base_layer_index(i) = matches;
        c_base(i) = layers(matches).c_kPa;
        phi_base(i) = layers(matches).phi_deg;
        if has_water_table
            pore_base(i) = water_unit_weight * max(0, ...
                water_table_y - base_mid);
        else
            pore_base(i) = layers(matches).pore_pressure_kPa;
        end
        gamma_values = [layers.gamma_kN_m3];
        weight(i) = sum(gamma_values .* layer_area(i, :));

        base_length(i) = radius * (theta(i + 1) - theta(i));
        if ~isfinite(base_length(i)) || base_length(i) <= 0
            error('GeoStability:InvalidBaseLength', ...
                  'Slice %d has invalid circular base length.', i);
        end
        tangent_slope = z_mid / root_mid;
        alpha_deg(i) = -double(sliding_direction) * ...
            atan(tangent_slope) * (180 / pi);
        base_mid_y(i) = base_mid;
        top_mid_y(i) = ground_mid;
    end

    model = struct();
    model.slice_count = n;
    model.layer_count = n_layers;
    model.fellenius = struct( ...
        'c_kPa', c_base, ...
        'phi_deg', phi_base, ...
        'weight_kN_per_m', weight, ...
        'base_length_m', base_length, ...
        'alpha_deg', alpha_deg, ...
        'pore_pressure_kPa', pore_base);
    model.bishop = struct( ...
        'c_kPa', c_base, ...
        'phi_deg', phi_base, ...
        'weight_kN_per_m', weight, ...
        'slice_width_m', slice_width, ...
        'alpha_deg', alpha_deg, ...
        'pore_pressure_kPa', pore_base);
    model.janbu = model.bishop;
    model.soil_layers = layers;
    if has_water_table
        model.groundwater = struct('type', 'hydrostatic_water_table', ...
            'water_table_y_m', water_table_y, ...
            'water_unit_weight_kN_m3', water_unit_weight);
    else
        model.groundwater = struct('type', 'prescribed_base_pore_pressure');
    end
    model.geometry = struct( ...
        'x_edges_m', x_edges, ...
        'ground_y_edges_m', ground_y, ...
        'base_y_edges_m', base_y, ...
        'slice_area_m2', slice_area, ...
        'layer_area_m2', layer_area, ...
        'slice_width_m', slice_width, ...
        'base_length_m', base_length, ...
        'base_alpha_deg', alpha_deg, ...
        'base_midpoint_y_m', base_mid_y, ...
        'ground_midpoint_y_m', top_mid_y, ...
        'base_layer_index', base_layer_index);
    if layered
        model.assumptions = { ...
            'Horizontal layered soil units', ...
            'Piecewise-linear ground profile', ...
            'Lower circular slip-surface branch', ...
            'Hydrostatic water-table pore pressure at slice-base midpoints; water table below ground', ...
            'Slice weight per unit out-of-plane thickness'};
    else
        model.assumptions = { ...
            'Homogeneous soil unit', ...
            'Piecewise-linear ground profile', ...
            'Lower circular slip-surface branch', ...
            'Constant average base pore pressure unless a water table is supplied', ...
            'Slice weight per unit out-of-plane thickness'};
    end
end

function layers = validate_layers(layers)
    required = {'top_y_m', 'bottom_y_m', 'gamma_kN_m3', ...
                'c_kPa', 'phi_deg', 'pore_pressure_kPa'};
    if ~isstruct(layers) || isempty(layers)
        error('GeoStability:InvalidLayers', ...
              'soil.layers must be a non-empty struct array.');
    end
    for j = 1:numel(layers)
        for k = 1:numel(required)
            if ~isfield(layers(j), required{k})
                error('GeoStability:MissingLayerField', ...
                      'Layer %d is missing %s.', j, required{k});
            end
            v = layers(j).(required{k});
            if ~isnumeric(v) || ~isscalar(v) || ~isreal(v) || ~isfinite(v)
                error('GeoStability:InvalidLayerField', ...
                      'Layer %d field %s must be a finite real scalar.', ...
                      j, required{k});
            end
        end
        if layers(j).top_y_m <= layers(j).bottom_y_m || ...
                layers(j).gamma_kN_m3 <= 0 || layers(j).c_kPa < 0 || ...
                layers(j).phi_deg < 0 || layers(j).phi_deg >= 90 || ...
                layers(j).pore_pressure_kPa < 0
            error('GeoStability:InvalidLayerProperties', ...
                  'Layer %d has invalid bounds or material properties.', j);
        end
    end
    tolerance = 1e-8 * max(1, max(abs([layers.top_y_m])));
    for j = 1:numel(layers)-1
        if abs(layers(j).bottom_y_m - layers(j + 1).top_y_m) > tolerance
            error('GeoStability:LayerContinuity', ...
                  'Layers must be ordered top-to-bottom without gaps or overlaps.');
        end
    end
end

function edges = merge_close_edges(edges, x_entry, x_exit)
    edges = sort(edges(:));
    tolerance = 1e-10 * max(1, x_exit - x_entry);
    merged = edges(1);
    for k = 2:numel(edges)
        if edges(k) - merged(end) > tolerance
            merged(end + 1, 1) = edges(k); %#ok<AGROW>
        end
    end
    merged(1) = x_entry;
    merged(end) = x_exit;
    edges = merged;
end

function value = circle_primitive(z, radius)
    radicand = max(0, radius^2 - z^2);
    value = 0.5 * (z * sqrt(radicand) + ...
        radius^2 * asin(max(-1, min(1, z / radius))));
end
