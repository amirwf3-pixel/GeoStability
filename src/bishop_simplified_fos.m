function result = bishop_simplified_fos(slices, options)
%BISHOP_SIMPLIFIED_FOS Simplified Bishop factor of safety for circular slips.
%
% Required slice fields (finite real vectors, one value per slice):
%   c_kPa, phi_deg, weight_kN_per_m, slice_width_m, alpha_deg,
%   pore_pressure_kPa
% Optional external-load fields must be supplied together:
%   surface_load_kN_per_m, slice_top_inclination_deg,
%   surface_load_moment_kN
% Also required with external-load fields:
%   slip_radius_m (positive scalar)
%
% USACE EM 1110-2-1902 Eq. C-15:
% F = sum{[c*b + (W + P*cos(beta) - u*b*sec(alpha))*tan(phi)]/m_alpha}
%     / [sum(W*sin(alpha)) - sum(Mp)/R]
% m_alpha = cos(alpha) + sin(alpha)*tan(phi)/F
%
% P is the magnitude of the external resultant acting normal to the slice top
% (per unit out-of-plane thickness); beta is the signed inclination of the
% slice top from horizontal, not the force direction. Mp is the signed moment of that resultant about the
% circle centre, positive when subtracted from the driving denominator.
% The caller is responsible for consistent force/moment units and signs.
%
% OPTIONS: initial_fos (1.0), tolerance (1e-8), max_iterations (200),
% relaxation (1.0; 0 < relaxation <= 1).
%
% Assumptions: circular slip surface, vertical slice force equilibrium,
% overall moment equilibrium, and zero interslice shear. This kernel does
% not generate external loads, moment arms, geometry, or pore pressures.

    if nargin < 2 || isempty(options)
        options = struct();
    end
    if ~isstruct(options) || ~isscalar(options)
        error('GeoStability:InvalidOptions', 'options must be a scalar struct.');
    end

    initial_fos = option_value(options, 'initial_fos', 1.0);
    tolerance = option_value(options, 'tolerance', 1e-8);
    max_iterations = option_value(options, 'max_iterations', 200);
    relaxation = option_value(options, 'relaxation', 1.0);
    if ~isnumeric(initial_fos) || ~isreal(initial_fos) || ...
            ~isscalar(initial_fos) || ~isfinite(initial_fos) || initial_fos <= 0
        error('GeoStability:InvalidOptions', 'initial_fos must be a finite positive scalar.');
    end
    if ~isnumeric(tolerance) || ~isreal(tolerance) || ...
            ~isscalar(tolerance) || ~isfinite(tolerance) || tolerance <= 0
        error('GeoStability:InvalidOptions', 'tolerance must be a finite positive scalar.');
    end
    if ~isnumeric(max_iterations) || ~isreal(max_iterations) || ...
            ~isscalar(max_iterations) || ~isfinite(max_iterations) || ...
            max_iterations < 1 || ...
            max_iterations ~= floor(max_iterations)
        error('GeoStability:InvalidOptions', 'max_iterations must be a positive integer.');
    end
    if ~isnumeric(relaxation) || ~isreal(relaxation) || ...
            ~isscalar(relaxation) || ~isfinite(relaxation) || ...
            relaxation <= 0 || relaxation > 1
        error('GeoStability:InvalidOptions', 'relaxation must satisfy 0 < relaxation <= 1.');
    end

    required = {'c_kPa', 'phi_deg', 'weight_kN_per_m', ...
                'slice_width_m', 'alpha_deg', 'pore_pressure_kPa'};
    if ~isstruct(slices) || ~isscalar(slices)
        error('GeoStability:InvalidInput', 'slices must be a scalar struct.');
    end
    for k = 1:numel(required)
        if ~isfield(slices, required{k})
            error('GeoStability:MissingField', 'Missing required field: %s', required{k});
        end
    end

    n = numel(slices.c_kPa);
    if n < 1
        error('GeoStability:EmptySlices', 'At least one slice is required.');
    end
    values = cell(size(required));
    for k = 1:numel(required)
        value = slices.(required{k});
        if ~isnumeric(value) || ~isreal(value) || ~isvector(value) || ...
                numel(value) ~= n || any(~isfinite(value(:)))
            error('GeoStability:InvalidField', ...
                '%s must be a finite real numeric vector with %d elements.', required{k}, n);
        end
        values{k} = double(value(:));
    end

    c = values{1}; phi = values{2}; weight = values{3};
    width = values{4}; alpha = values{5}; pore_pressure = values{6};
    if any(c < 0)
        error('GeoStability:InvalidCohesion', 'Effective cohesion must be non-negative.');
    end
    if any(phi < 0) || any(phi >= 90)
        error('GeoStability:InvalidFrictionAngle', 'Friction angle must satisfy 0 <= phi < 90 degrees.');
    end
    if any(weight < 0)
        error('GeoStability:InvalidWeight', 'Slice weights must be non-negative.');
    end
    if any(width <= 0)
        error('GeoStability:InvalidSliceWidth', 'Horizontal slice widths must be strictly positive.');
    end
    if any(abs(alpha) >= 90)
        error('GeoStability:InvalidBaseAngle', 'Base inclinations must satisfy -90 < alpha < 90 degrees.');
    end
    if any(pore_pressure < 0)
        error('GeoStability:InvalidPorePressure', 'Pore pressure must be non-negative; suction is outside scope.');
    end

    if isfield(slices, 'surface_load_angle_deg')
        error('GeoStability:RenamedSliceTopInclination', ...
            ['surface_load_angle_deg is ambiguous and unsupported; use ' ...
             'slice_top_inclination_deg for the signed inclination of the slice top.']);
    end
    load_fields = {'surface_load_kN_per_m', 'slice_top_inclination_deg', ...
                   'surface_load_moment_kN', 'slip_radius_m'};
    present = false(size(load_fields));
    for k = 1:numel(load_fields)
        present(k) = isfield(slices, load_fields{k});
    end
    if any(present) && ~all(present)
        error('GeoStability:IncompleteExternalLoad', ...
            'External loading requires surface_load_kN_per_m, slice_top_inclination_deg, surface_load_moment_kN, and slip_radius_m together.');
    end
    if all(present)
        load_values = cell(1, 3);
        for k = 1:3
            value = slices.(load_fields{k});
            if ~isnumeric(value) || ~isreal(value) || ~isvector(value) || ...
                    numel(value) ~= n || any(~isfinite(value(:)))
                error('GeoStability:InvalidExternalLoad', ...
                    '%s must be a finite real numeric vector with %d elements.', load_fields{k}, n);
            end
            load_values{k} = double(value(:));
        end
        surface_load = load_values{1};
        beta = load_values{2};
        external_moment = load_values{3};
        radius = slices.slip_radius_m;
        if any(surface_load < 0)
            error('GeoStability:InvalidExternalLoad', 'Surface-load magnitudes must be non-negative.');
        end
        if any(abs(beta) >= 90)
            error('GeoStability:InvalidSliceTopInclination', ...
                'Slice-top inclinations beta must satisfy -90 < beta < 90 degrees.');
        end
        if ~isnumeric(radius) || ~isreal(radius) || ~isscalar(radius) || ...
                ~isfinite(radius) || radius <= 0
            error('GeoStability:InvalidSlipRadius', 'slip_radius_m must be a finite positive scalar.');
        end
        radius = double(radius);
    else
        surface_load = zeros(n, 1);
        beta = zeros(n, 1);
        external_moment = zeros(n, 1);
        radius = 1;
    end

    alpha_rad = alpha .* (pi / 180);
    phi_rad = phi .* (pi / 180);
    beta_rad = beta .* (pi / 180);
    tan_phi = tan(phi_rad);
    sec_alpha = 1 ./ cos(alpha_rad);
    driving_force = weight .* sin(alpha_rad);
    driving_sum = sum(driving_force) - sum(external_moment) / radius;
    if ~isfinite(driving_sum) || driving_sum <= 0
        error('GeoStability:InvalidDrivingForce', ...
            'The net driving term, including external-load moments, must be finite and strictly positive.');
    end

    base_resistance = c .* width + ...
        (weight + surface_load .* cos(beta_rad) - ...
         pore_pressure .* width .* sec_alpha) .* tan_phi;

    fos = double(initial_fos);
    converged = false;
    for iteration = 1:max_iterations
        m_alpha = cos(alpha_rad) + sin(alpha_rad) .* tan_phi ./ fos;
        if any(~isfinite(m_alpha)) || any(m_alpha <= 0)
            error('GeoStability:InvalidBishopDenominator', ...
                'Bishop iteration produced a non-positive slice denominator.');
        end
        rhs = sum(base_resistance ./ m_alpha) / driving_sum;
        if ~isfinite(rhs) || rhs <= 0
            error('GeoStability:InvalidIterate', ...
                'Bishop iteration produced a non-positive or non-finite FoS.');
        end
        next_fos = fos + relaxation * (rhs - fos);
        if abs(rhs - fos) <= tolerance * (1 + abs(next_fos))
            fos = next_fos;
            converged = true;
            break;
        end
        fos = next_fos;
    end
    if ~converged
        error('GeoStability:NonConvergence', ...
            'Bishop method did not converge within %d iterations.', max_iterations);
    end

    m_alpha = cos(alpha_rad) + sin(alpha_rad) .* tan_phi ./ fos;
    if any(~isfinite(m_alpha)) || any(m_alpha <= 0)
        error('GeoStability:InvalidBishopDenominator', 'Final Bishop slice denominator is non-positive.');
    end
    slice_resistance = base_resistance ./ m_alpha;
    rhs_final = sum(slice_resistance) / driving_sum;

    result = struct();
    result.method = 'Bishop Simplified';
    result.factor_of_safety = fos;
    result.slice_count = n;
    result.iterations = iteration;
    result.converged = true;
    result.fixed_point_residual = rhs_final - fos;
    result.driving_sum_kN_per_m = driving_sum;
    result.weight_driving_sum_kN_per_m = sum(driving_force);
    result.external_moment_sum_kN = sum(external_moment);
    result.resisting_sum_kN_per_m = sum(slice_resistance);
    result.slices = struct( ...
        'm_alpha', m_alpha, ...
        'base_resistance_kN_per_m', base_resistance, ...
        'slice_resisting_term_kN_per_m', slice_resistance, ...
        'driving_force_kN_per_m', driving_force, ...
        'surface_load_vertical_kN_per_m', surface_load .* cos(beta_rad), ...
        'pore_pressure_resultant_kN_per_m', pore_pressure .* width .* sec_alpha, ...
        'external_moment_kN', external_moment);
    result.options = struct( ...
        'initial_fos', initial_fos, 'tolerance', tolerance, ...
        'max_iterations', max_iterations, 'relaxation', relaxation);
    result.assumptions = { ...
        'Two-dimensional circular slip surface', ...
        'Horizontal interslice forces; interslice shear neglected', ...
        'Vertical force equilibrium for each slice', ...
        'Overall moment equilibrium', ...
        'Effective-stress strength parameters', ...
        'Pore pressure acts over the inclined slice-base length (u*b*sec(alpha))', ...
        'P acts normal to the slice top; its vertical component is P*cos(beta), with signed moment Mp', ...
        'Positive Mp is subtracted from the driving moment term', ...
        'No tensile or negative-normal-force correction'};
end

function value = option_value(options, name, default_value)
    if isfield(options, name)
        value = options.(name);
    else
        value = default_value;
    end
end
