function result = search_critical_circular_fos_adaptive(ground, soil, settings)
%SEARCH_CRITICAL_CIRCULAR_FOS_ADAPTIVE Refine a finite 3D circular-search grid.
%
%   Uses search_critical_circular_fos for each nested grid. The grid is
%   refined by inserting midpoints around the best sampled candidates in
%   entry x, exit x, and centre-offset coordinates.
%
%   Required settings are identical to search_critical_circular_fos:
%       entry_x_m, exit_x_m, center_offsets_m, n_slices,
%       sliding_direction, method
%
%   Optional adaptive settings:
%       entry_bounds_m, exit_bounds_m, center_offset_bounds_m
%       max_refinement_levels (default 4)
%       refine_top_n            (default 3)
%       coordinate_tolerance_m (default 0.05)
%       fos_tolerance           (default 1e-4)
%       max_candidates          (default 5000)
%
%   Bounds default to the endpoints of the initial grids. Explicit bounds
%   must contain the initial grid; their endpoints are included in it.
%   The returned minimum is the best candidate in the final adaptively
%   refined finite grid. This is not a continuous optimizer and does not
%   prove global criticality.

    if ~isstruct(settings) || ~isscalar(settings)
        error('GeoStability:InvalidSearchSettings', ...
              'settings must be a scalar struct.');
    end

    required = {'entry_x_m', 'exit_x_m', 'center_offsets_m', ...
                'n_slices', 'sliding_direction', 'method'};
    for k = 1:numel(required)
        if ~isfield(settings, required{k})
            error('GeoStability:MissingField', ...
                  'Missing search setting: %s', required{k});
        end
    end

    entry_values = validate_grid(settings.entry_x_m, ...
        'entry_x_m', false);
    exit_values = validate_grid(settings.exit_x_m, ...
        'exit_x_m', false);
    offset_values = validate_grid(settings.center_offsets_m, ...
        'center_offsets_m', true);

    entry_bounds = axis_bounds(settings, 'entry_bounds_m', entry_values, false);
    exit_bounds = axis_bounds(settings, 'exit_bounds_m', exit_values, false);
    offset_bounds = axis_bounds(settings, 'center_offset_bounds_m', ...
        offset_values, true);

    entry_values = sort(unique([entry_values; entry_bounds(:)]));
    exit_values = sort(unique([exit_values; exit_bounds(:)]));
    offset_values = sort(unique([offset_values; offset_bounds(:)]));

    max_levels = option_value(settings, 'max_refinement_levels', 4);
    refine_top_n = option_value(settings, 'refine_top_n', 3);
    coordinate_tolerance = option_value(settings, 'coordinate_tolerance_m', 0.05);
    fos_tolerance = option_value(settings, 'fos_tolerance', 1e-4);
    max_candidates = option_value(settings, 'max_candidates', 5000);

    validate_integer_option(max_levels, 'max_refinement_levels', 0);
    validate_integer_option(refine_top_n, 'refine_top_n', 1);
    validate_integer_option(max_candidates, 'max_candidates', 1);
    if ~isnumeric(coordinate_tolerance) || ~isreal(coordinate_tolerance) || ...
            ~isscalar(coordinate_tolerance) || ...
            ~isfinite(coordinate_tolerance) || coordinate_tolerance <= 0
        error('GeoStability:InvalidAdaptiveTolerance', ...
              'coordinate_tolerance_m must be a positive finite scalar.');
    end
    if ~isnumeric(fos_tolerance) || ~isreal(fos_tolerance) || ...
            ~isscalar(fos_tolerance) || ...
            ~isfinite(fos_tolerance) || fos_tolerance < 0
        error('GeoStability:InvalidAdaptiveTolerance', ...
              'fos_tolerance must be a non-negative finite scalar.');
    end

    grid_count = numel(entry_values) * numel(exit_values) * numel(offset_values);
    if grid_count > max_candidates
        error('GeoStability:AdaptiveCandidateBudgetExceeded', ...
              'Initial grid has %d combinations, exceeding max_candidates (%d).', ...
              grid_count, max_candidates);
    end

    search_settings = settings;
    search_settings.entry_x_m = entry_values;
    search_settings.exit_x_m = exit_values;
    search_settings.center_offsets_m = offset_values;

    current = search_critical_circular_fos(ground, soil, search_settings);
    initial_minimum = current.minimum_sampled_factor_of_safety;
    previous_minimum = initial_minimum;
    cumulative_evaluations = grid_count;
    stable_levels = 0;

    history = struct( ...
        'level', 0, ...
        'minimum_sampled_factor_of_safety', initial_minimum, ...
        'improvement', NaN, ...
        'entry_grid_count', numel(entry_values), ...
        'exit_grid_count', numel(exit_values), ...
        'offset_grid_count', numel(offset_values), ...
        'grid_combination_count', grid_count, ...
        'valid_candidate_count', current.valid_candidate_count, ...
        'rejected_candidate_count', current.rejected_candidate_count);

    stopping_reason = 'maximum_refinement_levels_reached';
    levels_completed = 0;

    for level = 1:max_levels
        fos_values = [current.candidates.factor_of_safety];
        [~, order] = sort(fos_values, 'ascend');
        seed_count = min(refine_top_n, numel(order));
        seeds = current.candidates(order(1:seed_count));

        entry_seeds = [seeds.entry_x_m];
        exit_seeds = [seeds.exit_x_m];
        offset_seeds = [seeds.offset_m];

        [next_entry, added_entry] = refine_axis( ...
            entry_values, entry_seeds, entry_bounds, coordinate_tolerance);
        [next_exit, added_exit] = refine_axis( ...
            exit_values, exit_seeds, exit_bounds, coordinate_tolerance);
        [next_offsets, added_offsets] = refine_axis( ...
            offset_values, offset_seeds, offset_bounds, coordinate_tolerance);

        if added_entry + added_exit + added_offsets == 0
            stopping_reason = 'coordinate_tolerance_reached';
            break;
        end

        next_grid_count = numel(next_entry) * numel(next_exit) * ...
            numel(next_offsets);
        if next_grid_count > max_candidates
            stopping_reason = 'maximum_candidate_budget_reached';
            break;
        end

        search_settings.entry_x_m = next_entry;
        search_settings.exit_x_m = next_exit;
        search_settings.center_offsets_m = next_offsets;
        next_result = search_critical_circular_fos( ...
            ground, soil, search_settings);

        improvement = previous_minimum - ...
            next_result.minimum_sampled_factor_of_safety;
        if improvement <= fos_tolerance
            stable_levels = stable_levels + 1;
        else
            stable_levels = 0;
        end

        entry_values = next_entry;
        exit_values = next_exit;
        offset_values = next_offsets;
        current = next_result;
        cumulative_evaluations = cumulative_evaluations + next_grid_count;
        previous_minimum = current.minimum_sampled_factor_of_safety;
        levels_completed = level;

        history(end + 1) = struct( ... %#ok<AGROW>
            'level', level, ...
            'minimum_sampled_factor_of_safety', ...
                current.minimum_sampled_factor_of_safety, ...
            'improvement', improvement, ...
            'entry_grid_count', numel(entry_values), ...
            'exit_grid_count', numel(exit_values), ...
            'offset_grid_count', numel(offset_values), ...
            'grid_combination_count', next_grid_count, ...
            'valid_candidate_count', current.valid_candidate_count, ...
            'rejected_candidate_count', current.rejected_candidate_count);

        if stable_levels >= 2
            stopping_reason = 'factor_of_safety_tolerance_reached';
            break;
        end
    end

    result = current;
    result.initial_minimum_sampled_factor_of_safety = initial_minimum;
    result.refinement_levels_completed = levels_completed;
    result.refinement_history = history;
    result.stopping_reason = stopping_reason;
    result.final_grid_combination_count = ...
        numel(entry_values) * numel(exit_values) * numel(offset_values);
    result.cumulative_grid_evaluations = cumulative_evaluations;
    result.search_domain_bounds = struct( ...
        'entry_x_m', entry_bounds, ...
        'exit_x_m', exit_bounds, ...
        'center_offsets_m', offset_bounds);
    result.adaptive_settings = struct( ...
        'max_refinement_levels', max_levels, ...
        'refine_top_n', refine_top_n, ...
        'coordinate_tolerance_m', coordinate_tolerance, ...
        'fos_tolerance', fos_tolerance, ...
        'max_candidates', max_candidates);
    result.search_scope = ...
        ['Adaptive midpoint refinement around top sampled candidates in a ' ...
         'bounded finite grid; not a continuous optimizer or global-optimum proof.'];
end

function values = validate_grid(raw, name, require_positive)
    if ~isnumeric(raw) || ~isreal(raw) || ~isvector(raw) || ...
            numel(raw) < 2 || any(~isfinite(raw(:))) || ...
            numel(unique(raw(:))) ~= numel(raw)
        error('GeoStability:InvalidAdaptiveGrid', ...
              '%s must contain at least two unique finite real values in a vector.', name);
    end
    values = double(raw(:));
    if require_positive && any(values <= 0)
        error('GeoStability:InvalidAdaptiveGrid', ...
              '%s values must be strictly positive.', name);
    end
end

function bounds = axis_bounds(settings, name, values, require_positive)
    if isfield(settings, name)
        bounds = settings.(name);
        if ~isnumeric(bounds) || ~isreal(bounds) || ~isvector(bounds) || ...
                numel(bounds) ~= 2 || any(~isfinite(bounds(:)))
            error('GeoStability:InvalidAdaptiveBounds', ...
                  '%s must contain two finite real values in a vector.', name);
        end
        bounds = sort(double(bounds(:)))';
        if bounds(1) >= bounds(2) || ...
                bounds(1) > min(values) || bounds(2) < max(values)
            error('GeoStability:InvalidAdaptiveBounds', ...
                  '%s must be increasing and contain the initial grid.', name);
        end
    else
        bounds = [min(values), max(values)];
    end
    if require_positive && bounds(1) <= 0
        error('GeoStability:InvalidAdaptiveBounds', ...
              '%s must be strictly positive.', name);
    end
end

function [updated, added_count] = refine_axis(values, seed_values, bounds, tolerance)
    values = sort(double(values(:)));
    additions = [];
    for k = 1:numel(seed_values)
        [distance, index] = min(abs(values - seed_values(k)));
        if distance > 1e-10 * max(1, abs(seed_values(k)))
            continue;
        end
        if index > 1
            midpoint = 0.5 * (values(index - 1) + values(index));
            if midpoint - values(index - 1) > tolerance && ...
                    midpoint > bounds(1) && midpoint < bounds(2)
                additions(end + 1, 1) = midpoint; %#ok<AGROW>
            end
        end
        if index < numel(values)
            midpoint = 0.5 * (values(index) + values(index + 1));
            if values(index + 1) - midpoint > tolerance && ...
                    midpoint > bounds(1) && midpoint < bounds(2)
                additions(end + 1, 1) = midpoint; %#ok<AGROW>
            end
        end
    end
    updated = sort(unique([values; additions]));
    added_count = numel(updated) - numel(values);
end

function validate_integer_option(value, name, minimum)
    if ~isnumeric(value) || ~isreal(value) || ~isscalar(value) || ...
            ~isfinite(value) || ...
            value < minimum || value ~= floor(value)
        error('GeoStability:InvalidAdaptiveOption', ...
              '%s must be an integer >= %d.', name, minimum);
    end
end

function value = option_value(settings, name, default_value)
    if isfield(settings, name)
        value = settings.(name);
    else
        value = default_value;
    end
end
