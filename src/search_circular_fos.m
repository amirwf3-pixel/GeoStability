function result = search_circular_fos(ground, entry_exit, soil, settings)
%SEARCH_CIRCULAR_FOS Search a sampled family of circular slip surfaces.
%
%   RESULT = SEARCH_CIRCULAR_FOS(GROUND, ENTRY_EXIT, SOIL, SETTINGS) samples
%   circles passing through fixed ground entry/exit points. Circle centres
%   are moved along the upward normal to the entry/exit chord using the
%   positive offsets in SETTINGS.center_offsets_m.
%
%   Required SETTINGS fields:
%       center_offsets_m  non-empty vector of positive centre offsets, m
%       n_slices          nominal number of slices per candidate
%       sliding_direction +1 or -1
%       method            'bishop', 'fellenius', or 'janbu'
%
%   Optional SETTINGS field:
%       bishop_options    options passed to bishop_simplified_fos
%       janbu_options     options passed to janbu_simplified_fos
%
%   The returned minimum is only the best candidate in this sampled,
%   one-parameter family for the fixed entry/exit pair. It is NOT a global
%   critical-surface search and must not be interpreted as one.
%
%   Invalid geometry and solver failures are recorded as rejected
%   candidates; they do not abort the remaining search.

    if ~isstruct(entry_exit) || ~isscalar(entry_exit) || ...
            ~isfield(entry_exit, 'x_entry_m') || ...
            ~isfield(entry_exit, 'x_exit_m')
        error('GeoStability:InvalidEntryExit', ...
              'entry_exit must contain x_entry_m and x_exit_m.');
    end
    x_entry = entry_exit.x_entry_m;
    x_exit = entry_exit.x_exit_m;
    if ~isnumeric(x_entry) || ~isreal(x_entry) || ~isscalar(x_entry) || ...
            ~isfinite(x_entry) || ~isnumeric(x_exit) || ~isreal(x_exit) || ...
            ~isscalar(x_exit) || ~isfinite(x_exit) || x_entry >= x_exit
        error('GeoStability:InvalidEntryExit', ...
              'Entry and exit coordinates must be finite real scalars with x_entry < x_exit.');
    end

    if ~isstruct(settings) || ~isscalar(settings)
        error('GeoStability:InvalidSearchSettings', ...
              'settings must be a scalar struct.');
    end
    required = {'center_offsets_m', 'n_slices', ...
                'sliding_direction', 'method'};
    for k = 1:numel(required)
        if ~isfield(settings, required{k})
            error('GeoStability:MissingField', ...
                  'Missing search setting: %s', required{k});
        end
    end

    if ~isnumeric(settings.center_offsets_m) || ...
            ~isreal(settings.center_offsets_m) || ...
            ~isvector(settings.center_offsets_m)
        error('GeoStability:InvalidSearchOffsets', ...
              'center_offsets_m must be a real numeric vector.');
    end
    offsets = settings.center_offsets_m(:);
    if isempty(offsets) || ...
            any(~isfinite(offsets)) || any(offsets <= 0) || ...
            numel(unique(offsets)) ~= numel(offsets)
        error('GeoStability:InvalidSearchOffsets', ...
              'center_offsets_m must contain unique positive finite values.');
    end
    offsets = sort(double(offsets));

    method = settings.method;
    if ~ischar(method) || isempty(method) || size(method, 1) ~= 1 || ...
            ~(strcmpi(method, 'bishop') || strcmpi(method, 'fellenius') || ...
              strcmpi(method, 'janbu'))
        error('GeoStability:InvalidMethod', ...
              'method must be a non-empty character vector: ''bishop'', ''fellenius'', or ''janbu''.');
    end
    if ~isnumeric(settings.n_slices) || ~isreal(settings.n_slices) || ...
            ~isscalar(settings.n_slices) || ~isfinite(settings.n_slices) || ...
            settings.n_slices < 2 || settings.n_slices ~= floor(settings.n_slices)
        error('GeoStability:InvalidSliceCount', ...
              'n_slices must be an integer of at least 2.');
    end
    if ~isnumeric(settings.sliding_direction) || ...
            ~isreal(settings.sliding_direction) || ...
            ~isscalar(settings.sliding_direction) || ...
            ~any(settings.sliding_direction == [-1, 1])
        error('GeoStability:InvalidDirection', ...
              'sliding_direction must be +1 or -1.');
    end

    if ~isstruct(ground) || ~isscalar(ground) || ...
            ~isfield(ground, 'x_m') || ~isfield(ground, 'y_m') || ...
            ~isnumeric(ground.x_m) || ~isreal(ground.x_m) || ...
            ~isvector(ground.x_m) || ~isnumeric(ground.y_m) || ...
            ~isreal(ground.y_m) || ~isvector(ground.y_m)
        error('GeoStability:InvalidGround', ...
              'ground must contain finite real x_m and y_m vectors.');
    end
    ground_x = double(ground.x_m(:));
    ground_y = double(ground.y_m(:));
    if numel(ground_x) < 2 || numel(ground_x) ~= numel(ground_y) || ...
            any(~isfinite(ground_x)) || any(~isfinite(ground_y)) || ...
            any(diff(ground_x) <= 0)
        error('GeoStability:InvalidGround', ...
              'Ground coordinates must be finite vectors with strictly increasing x_m.');
    end
    if x_entry < ground_x(1) || x_exit > ground_x(end)
        error('GeoStability:InvalidEntryExit', ...
              'Entry and exit points must lie within the ground profile.');
    end
    y_entry = interp1(ground_x, ground_y, x_entry, 'linear');
    y_exit = interp1(ground_x, ground_y, x_exit, 'linear');
    if ~isfinite(y_entry) || ~isfinite(y_exit)
        error('GeoStability:InvalidEntryExit', ...
              'Entry and exit points must lie within the ground profile.');
    end

    chord = [x_exit - x_entry, y_exit - y_entry];
    chord_length = sqrt(sum(chord.^2));
    normal = [-chord(2), chord(1)] ./ chord_length;
    if normal(2) < 0
        normal = -normal;
    end
    midpoint = [0.5 * (x_entry + x_exit), ...
                0.5 * (y_entry + y_exit)];

    candidates = struct('offset_m', {}, 'center_x_m', {}, ...
        'center_y_m', {}, 'radius_m', {}, 'factor_of_safety', {}, ...
        'slice_count', {}, 'solver_result', {});
    rejected = struct('offset_m', {}, 'identifier', {}, 'message', {});

    for k = 1:numel(offsets)
        offset = offsets(k);
        center = midpoint + offset .* normal;
        if center(2) <= max(y_entry, y_exit)
            rejected(end + 1) = struct('offset_m', offset, ...
                'identifier', 'GeoStability:CenterNotAboveEntryExit', ...
                'message', 'Candidate centre is not above both ground endpoints.'); %#ok<AGROW>
            continue;
        end
        radius = sqrt((0.5 * chord_length)^2 + offset^2);
        circle = struct('center_x_m', center(1), ...
            'center_y_m', center(2), 'radius_m', radius, ...
            'x_entry_m', x_entry, 'x_exit_m', x_exit);

        try
            model = build_circular_slices(ground, circle, soil, ...
                settings.n_slices, settings.sliding_direction);
            if strcmpi(method, 'bishop')
                if isfield(settings, 'bishop_options')
                    solver_result = bishop_simplified_fos( ...
                        model.bishop, settings.bishop_options);
                else
                    solver_result = bishop_simplified_fos(model.bishop);
                end
            elseif strcmpi(method, 'fellenius')
                solver_result = fellenius_fos(model.fellenius);
            else
                if isfield(settings, 'janbu_options')
                    solver_result = janbu_simplified_fos( ...
                        model.janbu, settings.janbu_options);
                else
                    solver_result = janbu_simplified_fos(model.janbu);
                end
            end

            candidate = struct( ...
                'offset_m', offset, ...
                'center_x_m', center(1), ...
                'center_y_m', center(2), ...
                'radius_m', radius, ...
                'factor_of_safety', solver_result.factor_of_safety, ...
                'slice_count', model.slice_count, ...
                'solver_result', solver_result);
            candidates(end + 1) = candidate; %#ok<AGROW>
        catch ME
            rejected(end + 1) = struct('offset_m', offset, ...
                'identifier', ME.identifier, ...
                'message', ME.message); %#ok<AGROW>
        end
    end

    if isempty(candidates)
        error('GeoStability:NoValidCandidates', ...
              'No candidate circle produced a valid slice model and FoS.');
    end

    fos_values = [candidates.factor_of_safety];
    [minimum_fos, best_index] = min(fos_values);

    result = struct();
    result.method = upper(method);
    result.best_candidate = candidates(best_index);
    result.minimum_sampled_factor_of_safety = minimum_fos;
    result.candidates = candidates;
    result.rejected_candidates = rejected;
    result.valid_candidate_count = numel(candidates);
    result.rejected_candidate_count = numel(rejected);
    result.search_scope = ...
        'Sampled centre-offset family for one fixed entry/exit pair; not a global critical-surface search.';
    result.settings = settings;
end
