function test_search_critical_circular_fos()
%TEST_SEARCH_CRITICAL_CIRCULAR_FOS Tests the sampled three-parameter grid.

    ground = struct('x_m', [20, 30, 50, 70], ...
                    'y_m', [25, 25, 35, 35]);
    soil = struct('gamma_kN_m3', 20, 'c_kPa', 3, ...
        'phi_deg', 19.6, 'pore_pressure_kPa', 0);
    settings = struct( ...
        'entry_x_m', [30.027, 31.0], ...
        'exit_x_m', [51.7, 53.0], ...
        'center_offsets_m', [6, 10, 15, 20, 25, 28.1, 30], ...
        'n_slices', 10, ...
        'sliding_direction', -1, ...
        'method', 'bishop');

    result = search_critical_circular_fos(ground, soil, settings);
    assert(result.valid_candidate_count == 28);
    assert(result.rejected_candidate_count == 0);
    fos_values = [result.candidates.factor_of_safety];
    assert(abs(result.minimum_sampled_factor_of_safety - min(fos_values)) < 1e-12);
    assert(result.best_candidate.factor_of_safety == min(fos_values));
    assert(result.best_candidate.radius_m > 0);
    assert(abs(result.minimum_sampled_factor_of_safety - 0.987) < 0.0015);
    assert(abs(result.best_candidate.entry_x_m - 30.027) < 1e-9);
    assert(abs(result.best_candidate.exit_x_m - 51.7) < 1e-9);
    assert(abs(result.best_candidate.offset_m - 28.1) < 1e-9);
    assert(~isempty(strfind(result.search_scope, 'not a global optimum guarantee')));

    settings.method = 'janbu';
    janbu_result = search_critical_circular_fos(ground, soil, settings);
    assert(janbu_result.valid_candidate_count == 28);
    assert(janbu_result.minimum_sampled_factor_of_safety > 0);

    settings.method = 'unsupported';
    assert_error(@() search_critical_circular_fos(ground, soil, settings));

    fprintf('All sampled critical circular search tests passed.\n');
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
