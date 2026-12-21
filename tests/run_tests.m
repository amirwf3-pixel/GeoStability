function run_tests()
%RUN_TESTS Run all project tests without proprietary test frameworks.
    root = fileparts(fileparts(mfilename('fullpath')));
    addpath(fullfile(root, 'src'));
    addpath(fullfile(root, 'tests'));
    test_fellenius_fos();
    test_bishop_simplified_fos();
    test_janbu_simplified_fos();
    test_edge_cases();
    test_build_circular_slices();
    test_layered_soil_slices();
    test_search_circular_fos();
    test_search_critical_circular_fos();
    test_search_critical_circular_fos_adaptive();
    test_acads_1a_bishop_benchmark();
    test_rocscience_hand_calculation_1_bishop();
    test_seven_slice_cross_method_regression();
    test_bureau_mines_site1_fellenius_janbu();
    test_bureau_mines_example2_deep_fellenius_janbu();
    test_analyze_circular_slip();
    fprintf('GeoStability test suite passed.\n');
end
