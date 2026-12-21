function result = janbu_simplified_fos(slices, options)
%JANBU_SIMPLIFIED_FOS Janbu simplified factor of safety by fixed-point iteration.
%
%   SLICES requires finite real vectors:
%       c_kPa, phi_deg, weight_kN_per_m, slice_width_m,
%       alpha_deg, pore_pressure_kPa
%
%   F0 = sum{[c*b + (W-u*b)*tan(phi)]/n_alpha}/sum(W*tan(alpha))
%   n_alpha = cos(alpha)^2 * [1 + tan(alpha)*tan(phi)/F0]
%
%   OPTIONS: initial_fos (1.0), tolerance (1e-8), max_iterations (200),
%   relaxation (1.0), correction_factor (1.0).
%
%   The iterative solution is the uncorrected Janbu simplified value F0.
%   The optional user-supplied correction_factor f0 is applied afterward:
%       RESULT.factor_of_safety = f0 * F0
%   No empirical correction factor is inferred by this function.
%
%   Janbu simplified satisfies vertical slice force equilibrium and overall
%   horizontal force equilibrium, but not overall moment equilibrium.
%   It neglects interslice shear and can be used with non-circular surfaces.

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
    correction_factor = option_value(options, 'correction_factor', 1.0);

    if ~isnumeric(initial_fos) || ~isreal(initial_fos) || ...
            ~isscalar(initial_fos) || ~isfinite(initial_fos) || initial_fos <= 0
        error('GeoStability:InvalidOptions', ...
              'initial_fos must be a finite positive scalar.');
    end
    if ~isnumeric(tolerance) || ~isreal(tolerance) || ...
            ~isscalar(tolerance) || ~isfinite(tolerance) || tolerance <= 0
        error('GeoStability:InvalidOptions', ...
              'tolerance must be a finite positive scalar.');
    end
    if ~isnumeric(max_iterations) || ~isreal(max_iterations) || ...
            ~isscalar(max_iterations) || ~isfinite(max_iterations) || ...
            max_iterations < 1 || ...
            max_iterations ~= floor(max_iterations)
        error('GeoStability:InvalidOptions', ...
              'max_iterations must be a positive integer.');
    end
    if ~isnumeric(relaxation) || ~isreal(relaxation) || ...
            ~isscalar(relaxation) || ~isfinite(relaxation) || ...
            relaxation <= 0 || relaxation > 1
        error('GeoStability:InvalidOptions', ...
              'relaxation must satisfy 0 < relaxation <= 1.');
    end
    if ~isnumeric(correction_factor) || ~isreal(correction_factor) || ...
            ~isscalar(correction_factor) || ~isfinite(correction_factor) || ...
            correction_factor <= 0
        error('GeoStability:InvalidOptions', ...
              'correction_factor must be a finite positive scalar.');
    end

    required = {'c_kPa', 'phi_deg', 'weight_kN_per_m', ...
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
    driving_force = weight .* tan_alpha;
    driving_sum = sum(driving_force);
    if ~isfinite(driving_sum) || driving_sum <= 0
        error('GeoStability:InvalidDrivingForce', ...
              'The total Janbu driving term must be finite and positive.');
    end

    base_resistance = c .* width + ...
        (weight - pore_pressure .* width) .* tan_phi;

    fos0 = double(initial_fos);
    converged = false;
    for iteration = 1:max_iterations
        n_alpha = cos(alpha_rad).^2 .* ...
            (1 + tan_alpha .* tan_phi ./ fos0);
        if any(~isfinite(n_alpha)) || any(n_alpha <= 0)
            error('GeoStability:InvalidJanbuDenominator', ...
                  'Janbu iteration produced a non-positive slice denominator.');
        end

        rhs = sum(base_resistance ./ n_alpha) / driving_sum;
        if ~isfinite(rhs) || rhs <= 0
            error('GeoStability:InvalidIterate', ...
                  'Janbu iteration produced a non-positive or non-finite FoS.');
        end

        next_fos = fos0 + relaxation * (rhs - fos0);
        if abs(rhs - fos0) <= tolerance * (1 + abs(next_fos))
            fos0 = next_fos;
            converged = true;
            break;
        end
        fos0 = next_fos;
    end

    if ~converged
        error('GeoStability:NonConvergence', ...
              'Janbu method did not converge within %d iterations.', ...
              max_iterations);
    end

    n_alpha = cos(alpha_rad).^2 .* ...
        (1 + tan_alpha .* tan_phi ./ fos0);
    if any(~isfinite(n_alpha)) || any(n_alpha <= 0)
        error('GeoStability:InvalidJanbuDenominator', ...
              'Final Janbu slice denominator is non-positive.');
    end
    slice_resistance = base_resistance ./ n_alpha;
    residual = sum(slice_resistance) / driving_sum - fos0;

    result = struct();
    result.method = 'Janbu Simplified';
    result.uncorrected_factor_of_safety = fos0;
    result.correction_factor = correction_factor;
    result.factor_of_safety = correction_factor * fos0;
    result.slice_count = n;
    result.iterations = iteration;
    result.converged = true;
    result.fixed_point_residual = residual;
    result.driving_sum_kN_per_m = driving_sum;
    result.resisting_sum_kN_per_m = sum(slice_resistance);
    result.slices = struct( ...
        'n_alpha', n_alpha, ...
        'base_resistance_kN_per_m', base_resistance, ...
        'slice_resisting_term_kN_per_m', slice_resistance, ...
        'driving_force_kN_per_m', driving_force);
    result.assumptions = { ...
        'Two-dimensional vertical slices', ...
        'Vertical force equilibrium for each slice', ...
        'Overall horizontal force equilibrium', ...
        'Overall moment equilibrium is not satisfied', ...
        'Interslice shear forces neglected', ...
        'Effective-stress strength parameters', ...
        'No tensile or negative-normal-force correction'};
end

function value = option_value(options, name, default_value)
    if isfield(options, name)
        value = options.(name);
    else
        value = default_value;
    end
end
