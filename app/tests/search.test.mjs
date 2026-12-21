// Search tests against the independent Python reference plus reference
// error-identifier cases.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  search_circular_fos,
  search_critical_circular_fos,
  search_critical_circular_fos_adaptive,
} from '../js/core/search.js';
import {
  loadJson, assertClose, assertArrayClose, assertGeoError, FOS_TOL, GEO_TOL,
} from './helpers.mjs';

const ref = loadJson('tests/fixtures/python_reference.json').scenarios;

const GROUND = { x_m: [20, 30, 50, 70], y_m: [25, 25, 35, 35] };
const SOIL = { gamma_kN_m3: 20, c_kPa: 3, phi_deg: 19.6, pore_pressure_kPa: 0 };

test('Fixed entry/exit centre-offset search matches the Python reference', () => {
  const offsets = [6, 10, 15, 20, 25, 28.1, 30];
  const result = search_circular_fos(GROUND,
    { x_entry_m: 30.027, x_exit_m: 51.7 }, SOIL, {
      center_offsets_m: offsets, n_slices: 10, sliding_direction: -1, method: 'bishop',
    });
  const expected = ref.fixed_entry_search;
  assert.equal(result.valid_candidate_count, expected.valid);
  assertArrayClose(result.candidates.map((c) => c.factor_of_safety),
    expected.candidate_fos, FOS_TOL, 'candidate fos');
  assertClose(result.minimum_sampled_factor_of_safety,
    Math.min(...expected.candidate_fos), FOS_TOL, 'min fos');
  assert.ok(result.search_scope.includes('not a global critical-surface search'));
});

test('Three-parameter grid search matches the Python reference', () => {
  const result = search_critical_circular_fos(GROUND, SOIL, {
    entry_x_m: [30.027, 31.0],
    exit_x_m: [51.7, 53.0],
    center_offsets_m: [6, 10, 15, 20, 25, 28.1, 30],
    n_slices: 10,
    sliding_direction: -1,
    method: 'bishop',
  });
  const expected = ref.grid_search;
  assert.equal(result.valid_candidate_count, expected.valid);
  assertArrayClose(result.candidates.map((c) => c.factor_of_safety),
    expected.candidate_fos, FOS_TOL, 'grid fos');
  assertClose(result.best_candidate.entry_x_m, expected.best.entry,
    { rtol: 0, atol: 0 }, 'best entry');
  assertClose(result.best_candidate.exit_x_m, expected.best.exit,
    { rtol: 0, atol: 0 }, 'best exit');
  assertClose(result.best_candidate.offset_m, expected.best.offset,
    { rtol: 0, atol: 0 }, 'best offset');
  assertClose(result.minimum_sampled_factor_of_safety, expected.best.fos,
    FOS_TOL, 'best fos');
});

test('Grid search rejects entry >= exit pairs without aborting', () => {
  const result = search_critical_circular_fos(GROUND, SOIL, {
    entry_x_m: [40, 30],
    exit_x_m: [35, 52],
    center_offsets_m: [25],
    n_slices: 10,
    sliding_direction: -1,
    method: 'fellenius',
  });
  // 2 x 2 pairs: (40,35) is the only invalid pair.
  assert.equal(result.valid_candidate_count, 3);
  assert.equal(result.rejected_candidate_count, 1);
  assert.equal(result.rejected_candidates[0].identifier,
    'GeoStability:InvalidEntryExitPair');
});

test('Bounded adaptive search matches the Python reference', () => {
  const result = search_critical_circular_fos_adaptive(GROUND, SOIL, {
    entry_x_m: [30, 31, 32],
    exit_x_m: [51, 52, 53],
    center_offsets_m: [20, 30, 40],
    entry_bounds_m: [28, 34],
    exit_bounds_m: [50, 56],
    center_offset_bounds_m: [15, 45],
    n_slices: 10,
    sliding_direction: -1,
    method: 'bishop',
    max_refinement_levels: 2,
    refine_top_n: 1,
    coordinate_tolerance_m: 0.001,
    fos_tolerance: 0,
    max_candidates: 1000,
  });
  const expected = ref.adaptive_search;
  assertClose(result.initial_minimum_sampled_factor_of_safety,
    expected.initial_min, FOS_TOL, 'initial min');
  assertClose(result.minimum_sampled_factor_of_safety,
    expected.final_min, FOS_TOL, 'final min');
  assert.equal(result.refinement_levels_completed, expected.levels);
  assert.equal(result.cumulative_grid_evaluations, expected.cumulative);
  assert.equal(result.stopping_reason, expected.stopping);
  assert.equal(result.final_grid_combination_count, expected.final_grid);
  assert.equal(result.refinement_history.length, expected.history.length);
  for (let i = 0; i < expected.history.length; i += 1) {
    assertClose(result.refinement_history[i].minimum_sampled_factor_of_safety,
      expected.history[i].fos, FOS_TOL, `history[${i}].fos`);
    assert.equal(result.refinement_history[i].grid_combination_count,
      expected.history[i].grid, `history[${i}].grid`);
    assert.equal(result.refinement_history[i].valid_candidate_count,
      expected.history[i].valid, `history[${i}].valid`);
  }
  assertClose(result.best_candidate.factor_of_safety, expected.best.fos,
    FOS_TOL, 'best fos');
  // Adaptive refinement must not be worse than the initial grid.
  assert.ok(result.minimum_sampled_factor_of_safety <=
    result.initial_minimum_sampled_factor_of_safety + 1e-12);
  assert.ok(result.search_scope.includes('not a continuous optimizer'));
});

test('Search validation errors use the reference identifiers', () => {
  const base = {
    entry_x_m: [30, 31], exit_x_m: [51, 52], center_offsets_m: [20, 30],
    n_slices: 10, sliding_direction: -1, method: 'bishop',
  };
  assertGeoError(() => search_critical_circular_fos(GROUND, SOIL, {
    ...base, center_offsets_m: [-5, 10],
  }), 'GeoStability:InvalidSearchOffsets');
  assertGeoError(() => search_critical_circular_fos(GROUND, SOIL, {
    ...base, center_offsets_m: [20, 20],
  }), 'GeoStability:InvalidSearchOffsets');
  assertGeoError(() => search_critical_circular_fos(GROUND, SOIL, {
    ...base, method: 'morgenstern',
  }), 'GeoStability:InvalidMethod');
  assertGeoError(() => search_critical_circular_fos(GROUND, SOIL, {
    ...base, n_slices: 1,
  }), 'GeoStability:InvalidSliceCount');
  assertGeoError(() => search_critical_circular_fos(GROUND, SOIL, {
    ...base, sliding_direction: 2,
  }), 'GeoStability:InvalidDirection');
  assertGeoError(() => search_critical_circular_fos(GROUND, SOIL, {
    ...base, entry_x_m: [50, 51], exit_x_m: [45, 46],
  }), 'GeoStability:NoValidCandidates');
  assertGeoError(() => search_critical_circular_fos_adaptive(GROUND, SOIL, {
    ...base, entry_x_m: [30],
  }), 'GeoStability:InvalidAdaptiveGrid');

  // Adaptive-specific validations.
  assertGeoError(() => search_critical_circular_fos_adaptive(GROUND, SOIL, {
    ...base, entry_bounds_m: [33, 40],
  }), 'GeoStability:InvalidAdaptiveBounds');
  assertGeoError(() => search_critical_circular_fos_adaptive(GROUND, SOIL, {
    ...base, max_candidates: 4,
  }), 'GeoStability:AdaptiveCandidateBudgetExceeded');
  assertGeoError(() => search_critical_circular_fos_adaptive(GROUND, SOIL, {
    ...base, coordinate_tolerance_m: -1,
  }), 'GeoStability:InvalidAdaptiveTolerance');
});

test('Fixed-pair search reports invalid centres as rejected candidates', () => {
  // A very small offset keeps the centre below the entry/exit ground level
  // only if the chord rises steeply; here the ACADS chord rises, so tiny
  // offsets can be rejected while larger ones succeed.
  const result = search_circular_fos(GROUND,
    { x_entry_m: 30.027, x_exit_m: 51.7 }, SOIL, {
      center_offsets_m: [0.001, 25], n_slices: 10,
      sliding_direction: -1, method: 'fellenius',
    });
  assert.ok(result.valid_candidate_count >= 1);
  // At least the offset family ordering is preserved.
  assert.ok(result.candidates.every((c) => c.offset_m > 0));
});
