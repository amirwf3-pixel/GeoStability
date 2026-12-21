function test_search_circular_fos()
%TEST_SEARCH_CIRCULAR_FOS Tests sampled fixed-entry/exit circle search.

    radius = 6;
    center_x = 4;
    center_y = 8;
    y_entry = center_y - sqrt(radius^2 - (0-center_x)^2);
    y_exit = center_y - sqrt(radius^2 - (9-center_x)^2);
    ground = struct('x_m', [0, 9], 'y_m', [y_entry, y_exit]);
    soil = struct('gamma_kN_m3', 18, 'c_kPa', 10, ...
        'phi_deg', 30, 'pore_pressure_kPa', 0);
    entry_exit = struct('x_entry_m', 0, 'x_exit_m', 9);
    settings = struct('center_offsets_m', [1, 2, 3, 4, 5, 6], ...
        'n_slices', 8, 'sliding_direction', -1, 'method', 'bishop');

    result = search_circular_fos(ground, entry_exit, soil, settings);
    assert(result.valid_candidate_count >= 2);
    assert(result.rejected_candidate_count + result.valid_candidate_count == 6);
    fos_values = [result.candidates.factor_of_safety];
    assert(abs(result.minimum_sampled_factor_of_safety - min(fos_values)) < 1e-12);
    assert(result.best_candidate.factor_of_safety == min(fos_values));
    assert(result.best_candidate.radius_m > 0);
    assert(~isempty(strfind(result.search_scope, 'not a global critical-surface search')));

    % The same candidate family is also evaluated by Ordinary/Fellenius.
    settings.method = 'fellenius';
    fellenius_result = search_circular_fos(ground, entry_exit, soil, settings);
    assert(fellenius_result.valid_candidate_count >= 2);
    assert(fellenius_result.minimum_sampled_factor_of_safety > 0);

    settings.method = 'janbu';
    janbu_result = search_circular_fos(ground, entry_exit, soil, settings);
    assert(janbu_result.valid_candidate_count >= 2);
    assert(janbu_result.minimum_sampled_factor_of_safety > 0);

    % Unsupported method must fail before attempting candidate evaluation.
    settings.method = 'morgenstern-price';
    assert_error(@() search_circular_fos(ground, entry_exit, soil, settings));

    fprintf('All circular search tests passed.\n');
end

function assert_error(callback)
    did_error = false;
    try
        callback();
    catch
        did_error = true;
    end
    assert(did_error, 'Expected search input to raise an error.');
end
