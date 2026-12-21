function result = analyze_circular_slip(ground, circle, soil, n_slices, sliding_direction)
%ANALYZE_CIRCULAR_SLIP Run Ordinary/Fellenius and Bishop on one circle.
%
%   RESULT = ANALYZE_CIRCULAR_SLIP(GROUND, CIRCLE, SOIL, N_SLICES, DIRECTION)
%   generates one homogeneous-soil slice model and evaluates both methods
%   using the same geometry, material properties, and pore pressure.
%
%   The returned method difference is descriptive only. Different methods
%   use different equilibrium assumptions; neither result is a design check.

    model = build_circular_slices( ...
        ground, circle, soil, n_slices, sliding_direction);
    fellenius = fellenius_fos(model.fellenius);
    bishop = bishop_simplified_fos(model.bishop);
    janbu = janbu_simplified_fos(model.janbu);

    result = struct();
    result.model = model;
    result.fellenius = fellenius;
    result.bishop = bishop;
    result.janbu = janbu;
    result.factor_of_safety_difference = ...
        bishop.factor_of_safety - fellenius.factor_of_safety;
    result.difference_percent_of_bishop = 100 * ...
        result.factor_of_safety_difference / bishop.factor_of_safety;
    result.note = ['Both methods use the same generated slices but different ' ...
        'equilibrium assumptions; the difference is not a correction factor.'];
end
