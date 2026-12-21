// Kernel tests: prescribed slice-level cases with published / independently
// verified expected values (see tests/reference_checks.py).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  fellenius_fos,
  bishop_simplified_fos,
  janbu_simplified_fos,
} from '../js/core/kernels.js';
import { assertGeoError, assertClose, FOS_TOL } from './helpers.mjs';

test('Fellenius: phi=0 closed form', () => {
  const r = fellenius_fos({
    c_kPa: [10], phi_deg: [0], weight_kN_per_m: [100],
    base_length_m: [2], alpha_deg: [30], pore_pressure_kPa: [0],
  });
  assertClose(r.factor_of_safety, 0.4, { rtol: 0, atol: 1e-12 }, 'phi0');
  assert.equal(r.slice_count, 1);
  assert.equal(r.method, 'Ordinary/Fellenius');
});

test('Fellenius: friction and pore pressure (published synthetic case)', () => {
  const r = fellenius_fos({
    c_kPa: [0], phi_deg: [30], weight_kN_per_m: [100],
    base_length_m: [2], alpha_deg: [30], pore_pressure_kPa: [5],
  });
  assertClose(r.factor_of_safety, 0.884529946162075,
    { rtol: 0, atol: 1e-12 }, 'fellenius');
});

test('Fellenius: negative effective normal is reported, not clamped', () => {
  const r = fellenius_fos({
    c_kPa: [0], phi_deg: [30], weight_kN_per_m: [100],
    base_length_m: [2], alpha_deg: [30], pore_pressure_kPa: [100],
  });
  assert.equal(r.diagnostics.has_negative_effective_normal_force, true);
  assert.deepEqual(r.diagnostics.negative_effective_normal_slice_indices, [1]);
});

test('Fellenius: invalid inputs raise reference identifiers', () => {
  const base = {
    c_kPa: [0], phi_deg: [30], weight_kN_per_m: [100],
    base_length_m: [2], alpha_deg: [30], pore_pressure_kPa: [0],
  };
  assertGeoError(() => fellenius_fos({ ...base, pore_pressure_kPa: [-1] }),
    'GeoStability:InvalidPorePressure');
  assertGeoError(() => fellenius_fos({ ...base, phi_deg: [90] }),
    'GeoStability:InvalidFrictionAngle');
  assertGeoError(() => fellenius_fos({ ...base, base_length_m: [0] }),
    'GeoStability:InvalidBaseLength');
  assertGeoError(() => fellenius_fos({ ...base, weight_kN_per_m: [100, 100] }),
    'GeoStability:InvalidField');
  assertGeoError(() => fellenius_fos({ ...base, c_kPa: undefined }),
    'GeoStability:MissingField');
});

test('Bishop: multi-slice regression vs independent bisection root', () => {
  const r = bishop_simplified_fos({
    c_kPa: [5, 8, 10], phi_deg: [28, 30, 32],
    weight_kN_per_m: [100, 130, 80], slice_width_m: [2, 2, 2],
    alpha_deg: [20, 30, 40], pore_pressure_kPa: [0, 5, 10],
  });
  assertClose(r.factor_of_safety, 1.2182988816870053, FOS_TOL, 'bishop');
  assert.ok(r.iterations > 1 && r.iterations <= 200);
  assert.equal(r.converged, true);
  assert.ok(Math.abs(r.fixed_point_residual) < 1e-7);
});

test('Bishop: inclined pore pressure case', () => {
  const r = bishop_simplified_fos({
    c_kPa: [0], phi_deg: [30], weight_kN_per_m: [100],
    slice_width_m: [2], alpha_deg: [30], pore_pressure_kPa: [5],
  });
  assertClose(r.factor_of_safety, 0.8460399282161024, FOS_TOL, 'inclined-pore');
});

test('Bishop: prescribed external load and signed moment (USACE C-15)', () => {
  const base = {
    c_kPa: [0], phi_deg: [30], weight_kN_per_m: [100],
    slice_width_m: [2], alpha_deg: [30], pore_pressure_kPa: [0],
    slice_top_inclination_deg: [0], slip_radius_m: 10,
  };
  const loaded = bishop_simplified_fos({
    ...base, surface_load_kN_per_m: [20], surface_load_moment_kN: [0],
  });
  assertClose(loaded.factor_of_safety, 1.266666666666665, FOS_TOL, 'load');
  assertClose(loaded.slices.surface_load_vertical_kN_per_m[0], 20,
    { rtol: 0, atol: 1e-12 }, 'P vertical');

  const inclined = bishop_simplified_fos({
    ...base, surface_load_kN_per_m: [20],
    slice_top_inclination_deg: [60], surface_load_moment_kN: [0],
  });
  assertClose(inclined.factor_of_safety, 1.1333333333333324, FOS_TOL, 'beta60');
  assertClose(inclined.slices.surface_load_vertical_kN_per_m[0], 10,
    { rtol: 0, atol: 1e-12 }, 'P cos 60');

  const moment = bishop_simplified_fos({
    ...base, surface_load_kN_per_m: [0], surface_load_moment_kN: [10],
  });
  assertClose(moment.factor_of_safety, 1.0272108843537406, FOS_TOL, 'moment');
  assert.ok(moment.factor_of_safety > 1.0);
});

test('Bishop: external-load fields must be supplied together', () => {
  assertGeoError(() => bishop_simplified_fos({
    c_kPa: [0], phi_deg: [30], weight_kN_per_m: [100],
    slice_width_m: [2], alpha_deg: [30], pore_pressure_kPa: [0],
    surface_load_kN_per_m: [5],
  }), 'GeoStability:IncompleteExternalLoad');
});

test('Bishop: non-positive driving term is rejected', () => {
  assertGeoError(() => bishop_simplified_fos({
    c_kPa: [0], phi_deg: [30], weight_kN_per_m: [100],
    slice_width_m: [2], alpha_deg: [-89], pore_pressure_kPa: [0],
  }), 'GeoStability:InvalidDrivingForce');
});

test('Bishop: non-convergence surfaces an error instead of silent garbage', () => {
  assertGeoError(() => bishop_simplified_fos({
    c_kPa: [5, 8, 10], phi_deg: [28, 30, 32],
    weight_kN_per_m: [100, 130, 80], slice_width_m: [2, 2, 2],
    alpha_deg: [20, 30, 40], pore_pressure_kPa: [0, 5, 10],
  }, { max_iterations: 1 }), 'GeoStability:NonConvergence');
});

test('Janbu: multi-slice regression vs independent bisection root', () => {
  const r = janbu_simplified_fos({
    c_kPa: [5, 8, 10], phi_deg: [28, 30, 32],
    weight_kN_per_m: [100, 130, 80], slice_width_m: [2, 2, 2],
    alpha_deg: [20, 30, 40], pore_pressure_kPa: [0, 5, 10],
  });
  assertClose(r.factor_of_safety, 1.2322513002093838, FOS_TOL, 'janbu');
  assertClose(r.uncorrected_factor_of_safety, 1.2322513002093838, FOS_TOL, 'janbu0');
  assert.equal(r.factor_of_safety, r.uncorrected_factor_of_safety);
  assert.ok(Math.abs(r.fixed_point_residual) < 1e-7);
});

test('Janbu: user correction factor is applied after convergence only', () => {
  const slices = {
    c_kPa: [5, 8, 10], phi_deg: [28, 30, 32],
    weight_kN_per_m: [100, 130, 80], slice_width_m: [2, 2, 2],
    alpha_deg: [20, 30, 40], pore_pressure_kPa: [0, 5, 10],
  };
  const plain = janbu_simplified_fos(slices);
  const corrected = janbu_simplified_fos(slices, { correction_factor: 1.1 });
  assertClose(corrected.factor_of_safety, plain.factor_of_safety * 1.1,
    { rtol: 1e-12, atol: 0 }, 'f0');
});

test('Janbu: invalid options raise reference identifiers', () => {
  const slices = {
    c_kPa: [1], phi_deg: [20], weight_kN_per_m: [100],
    slice_width_m: [2], alpha_deg: [10], pore_pressure_kPa: [0],
  };
  assertGeoError(() => janbu_simplified_fos(slices, { relaxation: 2 }),
    'GeoStability:InvalidOptions');
  assertGeoError(() => janbu_simplified_fos(slices, { correction_factor: -1 }),
    'GeoStability:InvalidOptions');
});
