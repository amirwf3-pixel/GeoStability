function result = bishop_simplified_fos(slices, options)
%BISHOP_SIMPLIFIED_FOS Simplified Bishop factor of safety for circular slips.
%
%   RESULT = BISHOP_SIMPLIFIED_FOS(SLICES) evaluates vertical slices using
%   Bishop's simplified method. SLICES is a scalar struct containing equal-
%   length finite real numeric vectors:
%       c_kPa, phi_deg, weight_kN, slice_width_m, alpha_deg,
%       pore_pressure_kPa
%
%   Weight is per unit out-of-plane thickness (kN/m); slice_width_m is the
%   horizontal slice width. Pore pressure is the average base pressure.
%   Alpha follows the same sign convention as fellenius_fos.
%
%   The implicit factor of safety is solved by fixed-point iteration:
%     F = sum{ [c*b + (W-u*b)*tan(phi)] * sec(alpha) /
%              [1 + tan(phi)*tan(alpha)/F] } / sum(W*sin(alpha))
%
%   OPTIONS may contain initial_fos, tolerance, max_iterations, and
%   relaxation (0 < relaxation <= 1). The iteration stops when the absolute
%   update is <= tolerance*(1+abs(F)). Non-convergence raises an error.
%
%   This kernel assumes a circular slip surface, horizontal interslice
%   forces, and no interslice shear. It does not create slice geometry or
%   apply tension cut-offs. It is not a design-ready slope analysis tool.

    if nargin < 2 || isempty(options)
        options = struct();
    end
    if ~isstruct(options) || ~isscalar(options)
        error('GeoStability:InvalidOptions', ...
              'options must be a scalar struct.');
    end

    initial_fos = option_value(options, 'initial_fos', 1.0);
    tolerance = option_value(options, 'tolerance', 1e-8);
    max_iterations = option_value(options, 'max_iterations', 200);
    relaxation = option_value(options, 'relaxation', 1.0);

    if ~isnumeric(initial_fos) || ~isscalar(initial_fos) || ...
            ~isfinite(initial_fos) || initial_fos <= 0
        error('GeoStability:InvalidOptions', ...
              'initial_fos must be a finite positive scalar.');
    end
    if ~isnumeric(tolerance) || ~isscalar(tolerance) || ...
            ~isfinite(tolerance) || tolerance <= 0
        error('GeoStability:InvalidOptions', ...
              'tolerance must be a finite positive scalar.');
    end
    if ~isnumeric(max_iterations) || ~isscalar(max_iterations) || ...
            ~isfinite(max_iterations) || max_iterations < 1 || ...
            max_iterations ~= floor(max_iterations)
        error('GeoStability:InvalidOptions', ...
              'max_iterations must be a positive integer.');
    end
    if ~isnumeric(relaxation) || ~isscalar(relaxation) || ...
            ~isfinite(relaxation) || relaxation <= 0 || relaxation > 1
        error('GeoStability:InvalidOptions', ...
              'relaxation must satisfy 0 < relaxation <= 1.');
    end

    required = {'c_kPa', 'phi_deg', 'weight_kN', ...
                'slice_width_m', 'alpha_deg', 'pore_pressure_kPa'};
    if ~isstruct(slices) || ~isscalar(slices)
        error('GeoStability:InvalidInput', ...
              'slices must be a scalar struct.');
    end

    for k = 1:numel(required)
        if ~isfield(slices, required{k})
            error('GeoStability:MissingField', ...
                  'Missing required field: %s', required{k});
        end
    end

    n = numel(slices.c_kPa);
    if n < 1
        error('GeoStability:EmptySlices', ...
              'At least one slice is required.');
    end

    values = cell(size(required));
    for k = 1:numel(required)
        value = slices.(required{k});
        if ~isnumeric(value) || ~isreal(value) || ...
                ~isvector(value) || numel(value) ~= n || ...
                any(~isfinite(value(:)))
            error('GeoStability:InvalidField', ...
                  '%s must be a finite real numeric vector with %d elements.', ...
                  required{k}, n);
        end
        values{k} = double(value(:));
    end

    c = values{1};
    phi = values{2};
    weight = values{3};
    width = values{4};
    alpha = values{5};
    pore_pressure = values{6};

    if any(c < 0)
        error('GeoStability:InvalidCohesion', ...
              'Effective cohesion must be non-negative.');
    end
    if any(phi < 0) || any(phi >= 90)
        error('GeoStability:InvalidFrictionAngle', ...
              'Friction angle must satisfy 0 <= phi < 90 degrees.');
    end
    if any(weight < 0)
        error('GeoStability:InvalidWeight', ...
              'Slice weights must be non-negative.');
    end
    if any(width <= 0)
        error('GeoStability:InvalidSliceWidth', ...
              'Horizontal slice widths must be strictly positive.');
    end
    if any(abs(alpha) >= 90)
        error('GeoStability:InvalidBaseAngle', ...
              'Base inclinations must satisfy -90 < alpha < 90 degrees.');
    end
    if any(pore_pressure < 0)
        error('GeoStability:InvalidPorePressure', ...
              'Pore pressure must be non-negative; suction is outside scope.');
    end

    alpha_rad = alpha .* (pi / 180);
    phi_rad = phi .* (pi / 180);
    tan_phi = tan(phi_rad);
    tan_alpha = tan(alpha_rad);
    sec_alpha = 1 ./ cos(alpha_rad);
    driving_sum = sum(weight .* sin(alpha_rad));

    if ~isfinite(driving_sum) || driving_sum <= 0
        error('GeoStability:InvalidDrivingForce', ...
              'The total driving term must be finite and strictly positive.');
    end

    base_resistance = c .* width + ...
        (weight - pore_pressure .* width) .* tan_phi;

    fos = double(initial_fos);
    converged = false;
    residual = NaN;

    for iteration = 1:max_iterations
        m_alpha = 1 + (tan_phi .* tan_alpha) ./ fos;
        if any(~isfinite(m_alpha)) || any(m_alpha <= 0)
            error('GeoStability:InvalidBishopDenominator', ...
                  'Bishop iteration produced a non-positive slice denominator.');
        end

        rhs = sum(base_resistance .* sec_alpha ./ m_alpha) / driving_sum;
        if ~isfinite(rhs) || rhs <= 0
            error('GeoStability:InvalidIterate', ...
                  'Bishop iteration produced a non-positive or non-finite FoS.');
        end

        next_fos = fos + relaxation * (rhs - fos);
        residual = rhs - fos;
        if abs(next_fos - fos) <= tolerance * (1 + abs(next_fos))
            fos = next_fos;
            converged = true;
            break;
        end
        fos = next_fos;
    end

    if ~converged
        error('GeoStability:NonConvergence', ...
              'Bishop method did not converge within %d iterations.', ...
              max_iterations);
    end

    m_alpha = 1 + (tan_phi .* tan_alpha) ./ fos;
    if any(~isfinite(m_alpha)) || any(m_alpha <= 0)
        error('GeoStability:InvalidBishopDenominator', ...
              'Final Bishop slice denominator is non-positive.');
    end
    slice_resistance = base_resistance .* sec_alpha ./ m_alpha;
    rhs_final = sum(slice_resistance) / driving_sum;

    result = struct();
    result.method = 'Bishop Simplified';
    result.factor_of_safety = fos;
    result.slice_count = n;
    result.iterations = iteration;
    result.converged = true;
    result.fixed_point_residual = rhs_final - fos;
    result.driving_sum_kN = driving_sum;
    result.resisting_sum_kN = sum(slice_resistance);
    result.slices = struct( ...
        'm_alpha', m_alpha, ...
        'base_resistance_kN_per_m', base_resistance, ...
        'resisting_moment_term_kN_per_m', slice_resistance, ...
        'driving_force_kN_per_m', weight .* sin(alpha_rad));
    result.options = struct( ...
        'initial_fos', initial_fos, ...
        'tolerance', tolerance, ...
        'max_iterations', max_iterations, ...
        'relaxation', relaxation);
    result.assumptions = { ...
        'Two-dimensional circular slip surface', ...
        'Horizontal interslice forces; interslice shear neglected', ...
        'Vertical force equilibrium for each slice', ...
        'Overall moment equilibrium', ...
        'Effective-stress strength parameters', ...
        'Pore pressure is uniform on each slice base', ...
        'No tensile or negative-normal-force correction'};
end

function value = option_value(options, name, default_value)
    if isfield(options, name)
        value = options.(name);
    else
        value = default_value;
    end
end
