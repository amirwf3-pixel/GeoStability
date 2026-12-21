// Circular slip-surface search — exact port of
//   src/search_circular_fos.m
//   src/search_critical_circular_fos.m
//   src/search_critical_circular_fos_adaptive.m
//
// The returned minimum is always the best candidate of a bounded finite
// grid. It is NOT a global optimum guarantee — the reference wording is
// preserved in search_scope.

import { geoError } from './errors.js';
import { build_circular_slices } from './geometry.js';
import { fellenius_fos, bishop_simplified_fos, janbu_simplified_fos } from './kernels.js';

function isFiniteRealNumber(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function validateGround(ground) {
  if (typeof ground !== 'object' || ground === null || Array.isArray(ground) ||
      !Array.isArray(ground.x_m) || !Array.isArray(ground.y_m) ||
      !ground.x_m.every(isFiniteRealNumber) || !ground.y_m.every(isFiniteRealNumber)) {
    geoError('GeoStability:InvalidGround',
      'ground must contain finite real x_m and y_m vectors.');
  }
  const gx = ground.x_m.slice();
  const gy = ground.y_m.slice();
  if (gx.length < 2 || gx.length !== gy.length ||
      gx.some((v, i) => i > 0 && v <= gx[i - 1])) {
    geoError('GeoStability:InvalidGround',
      'Ground coordinates must be finite vectors with strictly increasing x_m.');
  }
  return { gx, gy };
}

function validateMethod(method) {
  const allowed = ['bishop', 'fellenius', 'janbu'];
  if (typeof method !== 'string' || !allowed.includes(method.toLowerCase())) {
    geoError('GeoStability:InvalidMethod',
      "method must be a non-empty character vector: 'bishop', 'fellenius', or 'janbu'.");
  }
  return method.toLowerCase();
}

function validateSliceCount(n_slices) {
  if (!isFiniteRealNumber(n_slices) || n_slices < 2 || n_slices !== Math.floor(n_slices)) {
    geoError('GeoStability:InvalidSliceCount', 'n_slices must be an integer of at least 2.');
  }
}

function validateDirection(sliding_direction) {
  if (sliding_direction !== 1 && sliding_direction !== -1) {
    geoError('GeoStability:InvalidDirection', 'sliding_direction must be +1 or -1.');
  }
}

/** MATLAB treats a scalar as a 1-element vector; mirror that. */
function coerceVector(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === 'number') return [value];
  return null;
}

function validateOffsets(offsetsRaw) {
  const offsets = coerceVector(offsetsRaw);
  // Reference: isvector() rejects non-vectors and empty arrays (msg 1),
  // then non-finite / non-positive / duplicated values (msg 2).
  if (offsets === null || offsets.length === 0) {
    geoError('GeoStability:InvalidSearchOffsets',
      'center_offsets_m must be a real numeric vector.');
  }
  if (offsets.some((v) => !Number.isFinite(v))) {
    geoError('GeoStability:InvalidSearchOffsets',
      'center_offsets_m must contain unique positive finite values.');
  }
  if (offsets.some((v) => v <= 0) || new Set(offsets).size !== offsets.length) {
    geoError('GeoStability:InvalidSearchOffsets',
      'center_offsets_m must contain unique positive finite values.');
  }
  return offsets.slice().sort((a, b) => a - b);
}

function solveMethod(model, method, settings) {
  if (method === 'fellenius') return fellenius_fos(model.fellenius);
  if (method === 'bishop') {
    return Object.prototype.hasOwnProperty.call(settings, 'bishop_options') &&
    settings.bishop_options !== undefined
      ? bishop_simplified_fos(model.bishop, settings.bishop_options)
      : bishop_simplified_fos(model.bishop);
  }
  return Object.prototype.hasOwnProperty.call(settings, 'janbu_options') &&
    settings.janbu_options !== undefined
    ? janbu_simplified_fos(model.janbu, settings.janbu_options)
    : janbu_simplified_fos(model.janbu);
}

function firstMinimumIndex(values) {
  let best = 0;
  for (let i = 1; i < values.length; i += 1) {
    if (values[i] < values[best]) best = i;
  }
  return best;
}

/**
 * Sample circles through one fixed entry/exit pair over centre offsets.
 * Port of search_circular_fos.
 */
export function search_circular_fos(ground, entry_exit, soil, settings) {
  if (typeof entry_exit !== 'object' || entry_exit === null ||
      !Object.prototype.hasOwnProperty.call(entry_exit, 'x_entry_m') ||
      entry_exit.x_entry_m === undefined ||
      !Object.prototype.hasOwnProperty.call(entry_exit, 'x_exit_m') ||
      entry_exit.x_exit_m === undefined) {
    geoError('GeoStability:InvalidEntryExit',
      'entry_exit must contain x_entry_m and x_exit_m.');
  }
  const x_entry = entry_exit.x_entry_m;
  const x_exit = entry_exit.x_exit_m;
  if (!isFiniteRealNumber(x_entry) || !isFiniteRealNumber(x_exit) ||
      !(x_entry < x_exit)) {
    geoError('GeoStability:InvalidEntryExit',
      'Entry and exit coordinates must be finite real scalars with x_entry < x_exit.');
  }

  if (typeof settings !== 'object' || settings === null || Array.isArray(settings)) {
    geoError('GeoStability:InvalidSearchSettings', 'settings must be a scalar struct.');
  }
  for (const name of ['center_offsets_m', 'n_slices', 'sliding_direction', 'method']) {
    if (!Object.prototype.hasOwnProperty.call(settings, name) || settings[name] === undefined) {
      geoError('GeoStability:MissingField', `Missing search setting: ${name}`);
    }
  }
  const offsets = validateOffsets(settings.center_offsets_m);
  const method = validateMethod(settings.method);
  validateSliceCount(settings.n_slices);
  validateDirection(settings.sliding_direction);

  const { gx, gy } = validateGround(ground);
  if (x_entry < gx[0] || x_exit > gx[gx.length - 1]) {
    geoError('GeoStability:InvalidEntryExit',
      'Entry and exit points must lie within the ground profile.');
  }
  const y_entry = interpGround(gx, gy, x_entry);
  const y_exit = interpGround(gx, gy, x_exit);
  if (!Number.isFinite(y_entry) || !Number.isFinite(y_exit)) {
    geoError('GeoStability:InvalidEntryExit',
      'Entry and exit points must lie within the ground profile.');
  }

  const chordX = x_exit - x_entry;
  const chordY = y_exit - y_entry;
  const chordLength = Math.sqrt(chordX * chordX + chordY * chordY);
  let normal = [-chordY / chordLength, chordX / chordLength];
  if (normal[1] < 0) normal = [-normal[0], -normal[1]];
  const midpoint = [0.5 * (x_entry + x_exit), 0.5 * (y_entry + y_exit)];

  const candidates = [];
  const rejected = [];

  for (const offset of offsets) {
    const center = [midpoint[0] + offset * normal[0], midpoint[1] + offset * normal[1]];
    if (center[1] <= Math.max(y_entry, y_exit)) {
      rejected.push({
        offset_m: offset,
        identifier: 'GeoStability:CenterNotAboveEntryExit',
        message: 'Candidate centre is not above both ground endpoints.',
      });
      continue;
    }
    const radius = Math.sqrt((0.5 * chordLength) ** 2 + offset ** 2);
    const circle = {
      center_x_m: center[0],
      center_y_m: center[1],
      radius_m: radius,
      x_entry_m: x_entry,
      x_exit_m: x_exit,
    };
    try {
      const model = build_circular_slices(ground, circle, soil,
        settings.n_slices, settings.sliding_direction);
      const solverResult = solveMethod(model, method, settings);
      candidates.push({
        offset_m: offset,
        center_x_m: center[0],
        center_y_m: center[1],
        radius_m: radius,
        factor_of_safety: solverResult.factor_of_safety,
        slice_count: model.slice_count,
        solver_result: solverResult,
      });
    } catch (err) {
      rejected.push({
        offset_m: offset,
        identifier: err.identifier || err.name || 'Error',
        message: err.message,
      });
    }
  }

  if (candidates.length === 0) {
    geoError('GeoStability:NoValidCandidates',
      'No candidate circle produced a valid slice model and FoS.');
  }

  const fosValues = candidates.map((c) => c.factor_of_safety);
  const bestIndex = firstMinimumIndex(fosValues);

  return {
    method: method.toUpperCase(),
    best_candidate: candidates[bestIndex],
    minimum_sampled_factor_of_safety: fosValues[bestIndex],
    candidates,
    rejected_candidates: rejected,
    valid_candidate_count: candidates.length,
    rejected_candidate_count: rejected.length,
    search_scope: 'Sampled centre-offset family for one fixed entry/exit pair; ' +
      'not a global critical-surface search.',
    settings,
  };
}

function interpGround(gx, gy, x) {
  const n = gx.length;
  if (x < gx[0] || x > gx[n - 1]) return NaN;
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (gx[mid] <= x) lo = mid; else hi = mid;
  }
  if (gx[lo] === x) return gy[lo];
  const t = (x - gx[lo]) / (gx[hi] - gx[lo]);
  return gy[lo] + t * (gy[hi] - gy[lo]);
}

/**
 * Grid search over entry x, exit x and centre-offset coordinates.
 * Port of search_critical_circular_fos.
 */
export function search_critical_circular_fos(ground, soil, settings) {
  validateGround(ground);
  if (typeof settings !== 'object' || settings === null || Array.isArray(settings)) {
    geoError('GeoStability:InvalidSearchSettings', 'settings must be a scalar struct.');
  }
  for (const name of ['entry_x_m', 'exit_x_m', 'center_offsets_m', 'n_slices',
    'sliding_direction', 'method']) {
    if (!Object.prototype.hasOwnProperty.call(settings, name) || settings[name] === undefined) {
      geoError('GeoStability:MissingField', `Missing search setting: ${name}`);
    }
  }
  const entryValues = coerceVector(settings.entry_x_m);
  const exitValues = coerceVector(settings.exit_x_m);
  // Reference: isvector() rejects non-vectors and empty arrays (msg 1),
  // then non-finite values (msg 2), then duplicated coordinates (msg 3).
  if (entryValues === null || exitValues === null ||
      entryValues.length === 0 || exitValues.length === 0) {
    geoError('GeoStability:InvalidEntryExitGrid',
      'Entry and exit grids must be finite real numeric vectors.');
  }
  if (entryValues.some((v) => !Number.isFinite(v)) ||
      exitValues.some((v) => !Number.isFinite(v))) {
    geoError('GeoStability:InvalidEntryExitGrid',
      'Entry and exit grids must be non-empty finite numeric vectors.');
  }
  if (new Set(entryValues).size !== entryValues.length ||
      new Set(exitValues).size !== exitValues.length) {
    geoError('GeoStability:InvalidEntryExitGrid',
      'Entry and exit grid coordinates must be unique.');
  }
  validateOffsets(settings.center_offsets_m);
  validateSliceCount(settings.n_slices);
  validateDirection(settings.sliding_direction);
  validateMethod(settings.method);

  const candidates = [];
  const rejected = [];

  for (const x_entry of entryValues) {
    for (const x_exit of exitValues) {
      if (x_entry >= x_exit) {
        rejected.push({
          entry_x_m: x_entry,
          exit_x_m: x_exit,
          offset_m: NaN,
          identifier: 'GeoStability:InvalidEntryExitPair',
          message: 'Exit coordinate must be greater than entry coordinate.',
        });
        continue;
      }
      const pairSettings = { ...settings };
      delete pairSettings.entry_x_m;
      delete pairSettings.exit_x_m;
      pairSettings.center_offsets_m = settings.center_offsets_m;
      const pair = { x_entry_m: x_entry, x_exit_m: x_exit };
      try {
        const pairResult = search_circular_fos(ground, pair, soil, pairSettings);
        for (const c of pairResult.candidates) {
          candidates.push({
            entry_x_m: x_entry,
            exit_x_m: x_exit,
            offset_m: c.offset_m,
            center_x_m: c.center_x_m,
            center_y_m: c.center_y_m,
            radius_m: c.radius_m,
            factor_of_safety: c.factor_of_safety,
            slice_count: c.slice_count,
            solver_result: c.solver_result,
          });
        }
        for (const r of pairResult.rejected_candidates) {
          rejected.push({
            entry_x_m: x_entry,
            exit_x_m: x_exit,
            offset_m: r.offset_m,
            identifier: r.identifier,
            message: r.message,
          });
        }
      } catch (err) {
        rejected.push({
          entry_x_m: x_entry,
          exit_x_m: x_exit,
          offset_m: NaN,
          identifier: err.identifier || err.name || 'Error',
          message: err.message,
        });
      }
    }
  }

  if (candidates.length === 0) {
    geoError('GeoStability:NoValidCandidates',
      'No valid circular slip candidate was found in the supplied grid.');
  }

  const fosValues = candidates.map((c) => c.factor_of_safety);
  const bestIndex = firstMinimumIndex(fosValues);

  return {
    method: String(settings.method).toUpperCase(),
    best_candidate: candidates[bestIndex],
    minimum_sampled_factor_of_safety: fosValues[bestIndex],
    candidates,
    rejected_candidates: rejected,
    valid_candidate_count: candidates.length,
    rejected_candidate_count: rejected.length,
    search_scope: 'Finite grid over entry x, exit x, and centre offset; ' +
      'not a global optimum guarantee.',
    settings,
  };
}

function validateGrid(raw, name, requirePositive) {
  if (!Array.isArray(raw) || raw.length < 2 || raw.some((v) => !isFiniteRealNumber(v)) ||
      new Set(raw).size !== raw.length) {
    // Reference: numel(raw) < 2 || non-finite || duplicated -> same message.
    geoError('GeoStability:InvalidAdaptiveGrid',
      `${name} must contain at least two unique finite real values in a vector.`);
  }
  const values = raw.slice().sort((a, b) => a - b);
  if (requirePositive && values.some((v) => v <= 0)) {
    geoError('GeoStability:InvalidAdaptiveGrid', `${name} values must be strictly positive.`);
  }
  return values;
}

function axisBounds(settings, name, values, requirePositive) {
  let bounds;
  if (Object.prototype.hasOwnProperty.call(settings, name) && settings[name] !== undefined) {
    const raw = settings[name];
    if (!Array.isArray(raw) || raw.length !== 2 || raw.some((v) => !isFiniteRealNumber(v))) {
      geoError('GeoStability:InvalidAdaptiveBounds',
        `${name} must contain two finite real values in a vector.`);
    }
    bounds = raw.slice().sort((a, b) => a - b);
    if (bounds[0] >= bounds[1] || bounds[0] > Math.min(...values) ||
        bounds[1] < Math.max(...values)) {
      geoError('GeoStability:InvalidAdaptiveBounds',
        `${name} must be increasing and contain the initial grid.`);
    }
  } else {
    bounds = [Math.min(...values), Math.max(...values)];
  }
  if (requirePositive && bounds[0] <= 0) {
    geoError('GeoStability:InvalidAdaptiveBounds',
      `${name} must be strictly positive.`);
  }
  return bounds;
}

function validateIntegerOption(value, name, minimum) {
  if (!isFiniteRealNumber(value) || value < minimum || value !== Math.floor(value)) {
    geoError('GeoStability:InvalidAdaptiveOption', `${name} must be an integer >= ${minimum}.`);
  }
}

function refineAxis(values, seedValues, bounds, tolerance) {
  const sorted = values.slice().sort((a, b) => a - b);
  const additions = [];
  for (const seed of seedValues) {
    let distance = Infinity;
    let index = 0;
    for (let i = 0; i < sorted.length; i += 1) {
      const d = Math.abs(sorted[i] - seed);
      if (d < distance) {
        distance = d;
        index = i;
      }
    }
    if (distance > 1e-10 * Math.max(1, Math.abs(seed))) continue;
    if (index > 0) {
      const midpoint = 0.5 * (sorted[index - 1] + sorted[index]);
      if (midpoint - sorted[index - 1] > tolerance &&
          midpoint > bounds[0] && midpoint < bounds[1]) {
        additions.push(midpoint);
      }
    }
    if (index < sorted.length - 1) {
      const midpoint = 0.5 * (sorted[index] + sorted[index + 1]);
      if (sorted[index + 1] - midpoint > tolerance &&
          midpoint > bounds[0] && midpoint < bounds[1]) {
        additions.push(midpoint);
      }
    }
  }
  const updated = Array.from(new Set([...sorted, ...additions])).sort((a, b) => a - b);
  return { updated, addedCount: updated.length - sorted.length };
}

/**
 * Bounded adaptive midpoint refinement of the three-parameter grid.
 * Port of search_critical_circular_fos_adaptive.
 */
export function search_critical_circular_fos_adaptive(ground, soil, settings) {
  if (typeof settings !== 'object' || settings === null || Array.isArray(settings)) {
    geoError('GeoStability:InvalidSearchSettings', 'settings must be a scalar struct.');
  }
  for (const name of ['entry_x_m', 'exit_x_m', 'center_offsets_m', 'n_slices',
    'sliding_direction', 'method']) {
    if (!Object.prototype.hasOwnProperty.call(settings, name) || settings[name] === undefined) {
      geoError('GeoStability:MissingField', `Missing search setting: ${name}`);
    }
  }
  let entryValues = validateGrid(settings.entry_x_m, 'entry_x_m', false);
  let exitValues = validateGrid(settings.exit_x_m, 'exit_x_m', false);
  let offsetValues = validateGrid(settings.center_offsets_m, 'center_offsets_m', true);

  const entryBounds = axisBounds(settings, 'entry_bounds_m', entryValues, false);
  const exitBounds = axisBounds(settings, 'exit_bounds_m', exitValues, false);
  const offsetBounds = axisBounds(settings, 'center_offset_bounds_m', offsetValues, true);

  entryValues = Array.from(new Set([...entryValues, ...entryBounds])).sort((a, b) => a - b);
  exitValues = Array.from(new Set([...exitValues, ...exitBounds])).sort((a, b) => a - b);
  offsetValues = Array.from(new Set([...offsetValues, ...offsetBounds])).sort((a, b) => a - b);

  const optionOr = (name, fallback) =>
    (Object.prototype.hasOwnProperty.call(settings, name) && settings[name] !== undefined)
    ? settings[name] : fallback;
  const maxLevels = optionOr('max_refinement_levels', 4);
  const refineTopN = optionOr('refine_top_n', 3);
  const coordinateTolerance = optionOr('coordinate_tolerance_m', 0.05);
  const fosTolerance = optionOr('fos_tolerance', 1e-4);
  const maxCandidates = optionOr('max_candidates', 5000);

  validateIntegerOption(maxLevels, 'max_refinement_levels', 0);
  validateIntegerOption(refineTopN, 'refine_top_n', 1);
  validateIntegerOption(maxCandidates, 'max_candidates', 1);
  if (!isFiniteRealNumber(coordinateTolerance) || coordinateTolerance <= 0) {
    geoError('GeoStability:InvalidAdaptiveTolerance',
      'coordinate_tolerance_m must be a positive finite scalar.');
  }
  if (!isFiniteRealNumber(fosTolerance) || fosTolerance < 0) {
    geoError('GeoStability:InvalidAdaptiveTolerance',
      'fos_tolerance must be a non-negative finite scalar.');
  }

  const gridCount = entryValues.length * exitValues.length * offsetValues.length;
  if (gridCount > maxCandidates) {
    geoError('GeoStability:AdaptiveCandidateBudgetExceeded',
      `Initial grid has ${gridCount} combinations, exceeding max_candidates (${maxCandidates}).`);
  }

  const searchSettings = { ...settings };
  searchSettings.entry_x_m = entryValues;
  searchSettings.exit_x_m = exitValues;
  searchSettings.center_offsets_m = offsetValues;

  let current = search_critical_circular_fos(ground, soil, searchSettings);
  const initialMinimum = current.minimum_sampled_factor_of_safety;
  let previousMinimum = initialMinimum;
  let cumulativeEvaluations = gridCount;
  let stableLevels = 0;

  const history = [{
    level: 0,
    minimum_sampled_factor_of_safety: initialMinimum,
    improvement: NaN,
    entry_grid_count: entryValues.length,
    exit_grid_count: exitValues.length,
    offset_grid_count: offsetValues.length,
    grid_combination_count: gridCount,
    valid_candidate_count: current.valid_candidate_count,
    rejected_candidate_count: current.rejected_candidate_count,
  }];

  let stoppingReason = 'maximum_refinement_levels_reached';
  let levelsCompleted = 0;

  for (let level = 1; level <= maxLevels; level += 1) {
    const fosValues = current.candidates.map((c) => c.factor_of_safety);
    const order = fosValues
      .map((fos, idx) => ({ fos, idx }))
      .sort((a, b) => a.fos - b.fos)
      .map((e) => e.idx);
    const seedCount = Math.min(refineTopN, order.length);
    const seeds = order.slice(0, seedCount).map((i) => current.candidates[i]);

    const entrySeeds = seeds.map((s) => s.entry_x_m);
    const exitSeeds = seeds.map((s) => s.exit_x_m);
    const offsetSeeds = seeds.map((s) => s.offset_m);

    const nextEntry = refineAxis(entryValues, entrySeeds, entryBounds, coordinateTolerance);
    const nextExit = refineAxis(exitValues, exitSeeds, exitBounds, coordinateTolerance);
    const nextOffsets = refineAxis(offsetValues, offsetSeeds, offsetBounds, coordinateTolerance);

    if (nextEntry.addedCount + nextExit.addedCount + nextOffsets.addedCount === 0) {
      stoppingReason = 'coordinate_tolerance_reached';
      break;
    }

    const nextGridCount = nextEntry.updated.length * nextExit.updated.length *
      nextOffsets.updated.length;
    if (nextGridCount > maxCandidates) {
      stoppingReason = 'maximum_candidate_budget_reached';
      break;
    }

    searchSettings.entry_x_m = nextEntry.updated;
    searchSettings.exit_x_m = nextExit.updated;
    searchSettings.center_offsets_m = nextOffsets.updated;
    const nextResult = search_critical_circular_fos(ground, soil, searchSettings);

    const improvement = previousMinimum - nextResult.minimum_sampled_factor_of_safety;
    if (improvement <= fosTolerance) stableLevels += 1;
    else stableLevels = 0;

    entryValues = nextEntry.updated;
    exitValues = nextExit.updated;
    offsetValues = nextOffsets.updated;
    current = nextResult;
    cumulativeEvaluations += nextGridCount;
    previousMinimum = current.minimum_sampled_factor_of_safety;
    levelsCompleted = level;

    history.push({
      level,
      minimum_sampled_factor_of_safety: current.minimum_sampled_factor_of_safety,
      improvement,
      entry_grid_count: entryValues.length,
      exit_grid_count: exitValues.length,
      offset_grid_count: offsetValues.length,
      grid_combination_count: nextGridCount,
      valid_candidate_count: current.valid_candidate_count,
      rejected_candidate_count: current.rejected_candidate_count,
    });

    if (stableLevels >= 2) {
      stoppingReason = 'factor_of_safety_tolerance_reached';
      break;
    }
  }

  const result = current;
  result.initial_minimum_sampled_factor_of_safety = initialMinimum;
  result.refinement_levels_completed = levelsCompleted;
  result.refinement_history = history;
  result.stopping_reason = stoppingReason;
  result.final_grid_combination_count =
    entryValues.length * exitValues.length * offsetValues.length;
  result.cumulative_grid_evaluations = cumulativeEvaluations;
  result.search_domain_bounds = {
    entry_x_m: entryBounds,
    exit_x_m: exitBounds,
    center_offsets_m: offsetBounds,
  };
  result.adaptive_settings = {
    max_refinement_levels: maxLevels,
    refine_top_n: refineTopN,
    coordinate_tolerance_m: coordinateTolerance,
    fos_tolerance: fosTolerance,
    max_candidates: maxCandidates,
  };
  result.search_scope = 'Adaptive midpoint refinement around top sampled candidates in a ' +
    'bounded finite grid; not a continuous optimizer or global-optimum proof.';
  return result;
}
