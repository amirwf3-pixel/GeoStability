function result = analyze_circular_slip(ground, circle, soil, n_slices, sliding_direction)
%ANALYZE_CIRCULAR_SLIP Run Ordinary/Fellenius, Bishop, and Janbu on one circular surface.
%
%   RESULT = ANALYZE_CIRCULAR_SLIP(GROUND, CIRCLE, SOIL, N_SLICES, DIRECTION)
%   generates a homogeneous or horizontal-layer slice model and evaluates all three methods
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
    result.bishop_minus_fellenius_difference = ...
        bishop.factor_of_safety - fellenius.factor_of_safety;
    result.bishop_minus_fellenius_percent_of_bishop = 100 * ...
        result.bishop_minus_fellenius_difference / bishop.factor_of_safety;
    result.janbu_minus_fellenius_difference = ...
        janbu.factor_of_safety - fellenius.factor_of_safety;
    result.bishop_minus_janbu_difference = ...
        bishop.factor_of_safety - janbu.factor_of_safety;
    result.note = ['All methods use the same generated slices but different ' ...
        'equilibrium assumptions; differences are not correction factors.'];
end
