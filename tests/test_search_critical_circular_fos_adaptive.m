function test_search_critical_circular_fos_adaptive()
%TEST_SEARCH_CRITICAL_CIRCULAR_FOS_ADAPTIVE Tests bounded adaptive refinement.

    ground = struct('x_m', [20, 30, 50, 70], ...
                    'y_m', [25, 25, 35, 35]);
    soil = struct('gamma_kN_m3', 20, 'c_kPa', 3, ...
        'phi_deg', 19.6, 'pore_pressure_kPa', 0);
    settings = struct( ...
        'entry_x_m', [30, 31, 32], ...
        'exit_x_m', [51, 52, 53], ...
        'center_offsets_m', [20, 30, 40], ...
        'n_slices', 10, ...
        'sliding_direction', -1, ...
        'method', 'bishop', ...
        'max_refinement_levels', 2, ...
        'refine_top_n', 1, ...
        'coordinate_tolerance_m', 0.001, ...
        'fos_tolerance', 0, ...
        'max_candidates', 1000);

    result = search_critical_circular_fos_adaptive(ground, soil, settings);
    assert(result.refinement_levels_completed == 2);
    assert(numel(result.refinement_history) == 3);
    assert(result.refinement_history(1).level == 0);
    assert(result.minimum_sampled_factor_of_safety <= ...
        result.initial_minimum_sampled_factor_of_safety + 1e-12);
    assert(result.final_grid_combination_count <= settings.max_candidates);
    assert(result.cumulative_grid_evaluations >= result.final_grid_combination_count);
    assert(result.valid_candidate_count > 0);
    assert(result.best_candidate.entry_x_m >= min(settings.entry_x_m));
    assert(result.best_candidate.entry_x_m <= max(settings.entry_x_m));
    assert(result.best_candidate.exit_x_m >= min(settings.exit_x_m));
    assert(result.best_candidate.exit_x_m <= max(settings.exit_x_m));
    assert(result.best_candidate.offset_m >= min(settings.center_offsets_m));
    assert(result.best_candidate.offset_m <= max(settings.center_offsets_m));
    assert(~isempty(strfind(result.search_scope, 'not a continuous optimizer')));

    % A large coordinate tolerance stops before creating a finer grid.
    coarse = settings;
    coarse.coordinate_tolerance_m = 100;
    coarse.max_refinement_levels = 3;
    coarse_result = search_critical_circular_fos_adaptive( ...
        ground, soil, coarse);
    assert(coarse_result.refinement_levels_completed == 0);
    assert(strcmp(coarse_result.stopping_reason, ...
        'coordinate_tolerance_reached'));

    % Explicit bounds are inserted into the initial grid and reported.
    bounded = settings;
    bounded.entry_bounds_m = [29, 33];
    bounded.exit_bounds_m = [50, 54];
    bounded.center_offset_bounds_m = [15, 45];
    bounded.max_refinement_levels = 0;
    bounded.max_candidates = 200;
    bounded_result = search_critical_circular_fos_adaptive( ...
        ground, soil, bounded);
    assert(bounded_result.final_grid_combination_count == 125);
    assert(isequal(bounded_result.search_domain_bounds.entry_x_m, [29, 33]));
    assert(isequal(bounded_result.search_domain_bounds.exit_x_m, [50, 54]));
    assert(isequal(bounded_result.search_domain_bounds.center_offsets_m, [15, 45]));

    % The candidate budget prevents an unexpectedly large Cartesian grid.
    budget = settings;
    budget.max_candidates = 30;
    budget_result = search_critical_circular_fos_adaptive( ...
        ground, soil, budget);
    assert(budget_result.refinement_levels_completed == 0);
    assert(strcmp(budget_result.stopping_reason, ...
        'maximum_candidate_budget_reached'));
    assert(budget_result.final_grid_combination_count <= 30);

    invalid = settings;
    invalid.refine_top_n = 0;
    assert_error(@() search_critical_circular_fos_adaptive( ...
        ground, soil, invalid));

    fprintf('All adaptive critical circular search tests passed.\n');
end

function assert_error(callback)
    did_error = false;
    try
        callback();
    catch
        did_error = true;
    end
    assert(did_error, 'Expected adaptive search input to raise an error.');
end
