function result = fellenius_fos(slices)
%FELLENIUS_FOS Compute factor of safety using the Ordinary/Fellenius method.
%
%   RESULT = FELLENIUS_FOS(SLICES) evaluates a 2D vertical-slice model.
%   SLICES must be a scalar struct with equal-length numeric vector fields:
%       c_kPa             effective cohesion, kPa
%       phi_deg           effective friction angle, degrees
%       weight_kN         slice weight, kN
%       base_length_m     slice-base length, m
%       alpha_deg         base inclination, degrees
%       pore_pressure_kPa average base pore pressure, kPa
%
%   Alpha is positive when the base rises in the direction of increasing
%   slice index; the driving term uses W*sin(alpha). Supply a consistent
%   sign convention for the chosen slip direction.
%
%   The conventional expression is:
%     FoS = sum(c*l + (W*cos(alpha)-u*l)*tan(phi)) / sum(W*sin(alpha))
%
%   No tensile/negative-effective-normal correction is imposed. Such slices
%   are reported in diagnostics and require engineering review.
%
%   Units: kPa, kN, m, degrees. No MATLAB toolboxes are required.
%
%   This is a calculation kernel, not a complete slope-stability workflow.
%   It assumes slice properties and geometry have already been established.

    required = {'c_kPa', 'phi_deg', 'weight_kN', ...
                'base_length_m', 'alpha_deg', 'pore_pressure_kPa'};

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
    base_length = values{4};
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
    if any(base_length <= 0)
        error('GeoStability:InvalidBaseLength', ...
              'Slice-base lengths must be strictly positive.');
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

    total_normal_force = weight .* cos(alpha_rad);
    pore_force = pore_pressure .* base_length;
    effective_normal_force = total_normal_force - pore_force;
    cohesion_resistance = c .* base_length;
    friction_resistance = effective_normal_force .* tan(phi_rad);
    driving_force = weight .* sin(alpha_rad);

    resisting_sum = sum(cohesion_resistance + friction_resistance);
    driving_sum = sum(driving_force);

    if ~isfinite(driving_sum) || driving_sum <= 0
        error('GeoStability:InvalidDrivingForce', ...
              'The total driving term must be finite and strictly positive.');
    end
    if ~isfinite(resisting_sum)
        error('GeoStability:NumericalOverflow', ...
              'The total resisting term is not finite.');
    end

    result = struct();
    result.method = 'Ordinary/Fellenius';
    result.factor_of_safety = resisting_sum / driving_sum;
    result.resisting_sum_kN = resisting_sum;
    result.driving_sum_kN = driving_sum;
    result.slice_count = n;
    result.slices = struct( ...
        'normal_force_kN', total_normal_force, ...
        'pore_force_kN', pore_force, ...
        'effective_normal_force_kN', effective_normal_force, ...
        'cohesion_resistance_kN', cohesion_resistance, ...
        'friction_resistance_kN', friction_resistance, ...
        'driving_force_kN', driving_force);
    result.diagnostics = struct( ...
        'negative_effective_normal_slice_indices', ...
            find(effective_normal_force < 0), ...
        'has_negative_effective_normal_force', ...
            any(effective_normal_force < 0), ...
        'warning', ['Negative effective normal force is not corrected; ' ...
                    'review the slice model and tension treatment.']);
    result.assumptions = { ...
        'Two-dimensional vertical slices', ...
        'Circular slip surface formulation', ...
        'Interslice forces neglected', ...
        'Effective-stress strength parameters', ...
        'No tensile or negative-normal-force correction', ...
        'Pore pressure is uniform on each slice base'};
end
