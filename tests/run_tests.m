function run_tests()
%RUN_TESTS Run all project tests without proprietary test frameworks.
    root = fileparts(fileparts(mfilename('fullpath')));
    addpath(fullfile(root, 'src'));
    addpath(fullfile(root, 'tests'));
    test_fellenius_fos();
    test_bishop_simplified_fos();
    test_build_circular_slices();
    fprintf('GeoStability test suite passed.\n');
end
