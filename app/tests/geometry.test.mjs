// Geometry-to-slices tests against the independent Python reference
// (tests/web_reference.py -> tests/fixtures/python_reference.json) plus
// reference-identifier error cases.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build_circular_slices } from '../js/core/geometry.js';
import { analyze_circular_slip, apply_prescribed_external_actions } from '../js/core/analyze.js';
import { bishop_simplified_fos } from '../js/core/kernels.js';
import {
  loadJson, assertClose, assertArrayClose, assertGeoError, FOS_TOL, GEO_TOL,
} from './helpers.mjs';

const ref = loadJson('tests/fixtures/python_reference.json').scenarios;

const ACADS = {
  ground: {
    x_m: [20, 30, 50, 70],
    y_m: [25, 25, 35, 35],
  },
  circle: null, // filled below from the published example derivation
  soil: {
    gamma_kN_m3: 20, c_kPa: 3, phi_deg: 19.6, pore_pressure_kPa: 0,
  },
};

{
  const xEntry = 30.027;
  const xExit = 51.7;
  const centerX = 29.104;
  const at = (x) => (x <= 30 ? 25 : (x <= 50 ? 25 + (x - 30) * 0.5 : 35));
  const yEntry = at(xEntry);
  const yExit = at(xExit);
  const centerY = ((xExit - centerX) ** 2 + yExit ** 2
    - (xEntry - centerX) ** 2 - yEntry ** 2) / (2 * (yExit - yEntry));
  const radius = Math.hypot(xEntry - centerX, yEntry - centerY);
  ACADS.circle = {
    center_x_m: centerX, center_y_m: centerY, radius_m: radius,
    x_entry_m: xEntry, x_exit_m: xExit,
  };
}

test('ACADS fixed circle: geometry arrays match the Python reference', () => {
  const expected = ref.acads_fixed;
  const model = build_circular_slices(ACADS.ground, ACADS.circle, ACADS.soil, 10, -1);
  assert.equal(model.slice_count, expected.slice_count);
  assertArrayClose(model.geometry.x_edges_m, expected.x_edges_m, GEO_TOL, 'x_edges');
  assertArrayClose(model.geometry.ground_y_edges_m, expected.ground_y_edges_m, GEO_TOL, 'ground_y');
  assertArrayClose(model.geometry.base_y_edges_m, expected.base_y_edges_m, GEO_TOL, 'base_y');
  assertArrayClose(model.geometry.slice_area_m2, expected.slice_area_m2, GEO_TOL, 'area');
  assertArrayClose(model.bishop.weight_kN_per_m, expected.weight_kN_per_m, GEO_TOL, 'weight');
  assertArrayClose(model.bishop.alpha_deg, expected.base_alpha_deg, GEO_TOL, 'alpha');
  assertArrayClose(model.fellenius.base_length_m, expected.base_length_m, GEO_TOL, 'base_length');
  assertArrayClose(model.bishop.pore_pressure_kPa, expected.pore_pressure_kPa, GEO_TOL, 'pore');
});

test('ACADS fixed circle: all three methods match the Python reference', () => {
  const scenario = ref.acads_fixed;
  const result = analyze_circular_slip(ACADS.ground, ACADS.circle, ACADS.soil, 10, -1);
  assertClose(result.fellenius.factor_of_safety, scenario.fos.fellenius, FOS_TOL, 'fellenius');
  assertClose(result.bishop.factor_of_safety, scenario.fos.bishop, FOS_TOL, 'bishop');
  assertClose(result.janbu.factor_of_safety, scenario.fos.janbu, FOS_TOL, 'janbu');
  // Published Slide2 benchmark: 0.987 within 0.024 %.
  assertClose(result.bishop.factor_of_safety, 0.9872363793,
    { rtol: 1e-6, atol: 1e-7 }, 'published');
  assert.equal(result.model.slice_count, scenario.slice_count);
});

test('ACADS with prescribed external actions matches the Python reference', () => {
  const expected = ref.acads_external;
  const model = build_circular_slices(ACADS.ground, ACADS.circle, ACADS.soil, 10, -1);
  apply_prescribed_external_actions(model, ACADS.circle, { P: 10, Mp: 2 });
  assertArrayClose(model.bishop.slice_top_inclination_deg, expected.beta_deg,
    GEO_TOL, 'beta');
  const r = bishop_simplified_fos(model.bishop);
  assertClose(r.factor_of_safety, expected.fos_bishop, FOS_TOL, 'ext-fos');
});

test('Layered slope: layer areas and methods match the Python reference', () => {
  const expected = ref.layered_fixed;
  const ground = { x_m: [20, 30, 50, 70], y_m: [25, 25, 35, 35] };
  const circle = ACADS.circle;
  const soil = {
    layers: [
      { top_y_m: 40, bottom_y_m: 28, gamma_kN_m3: 18, c_kPa: 5, phi_deg: 28, pore_pressure_kPa: 0 },
      { top_y_m: 28, bottom_y_m: 10, gamma_kN_m3: 20, c_kPa: 3, phi_deg: 19.6, pore_pressure_kPa: 0 },
    ],
  };
  const result = analyze_circular_slip(ground, circle, soil, 10, -1);
  assert.equal(result.model.slice_count, expected.slice_count);
  const totals = [0, 1].map((j) =>
    result.model.geometry.layer_area_m2.reduce((sum, row) => sum + row[j], 0));
  assertArrayClose(totals, expected.layer_area_totals_m2, GEO_TOL, 'layer totals');
  assertArrayClose(result.model.bishop.weight_kN_per_m, expected.weight_kN_per_m,
    GEO_TOL, 'weight');
  assertArrayClose(result.model.geometry.base_layer_index, expected.base_layer_index,
    { rtol: 0, atol: 0 }, 'base layer');
  assertClose(result.fellenius.factor_of_safety, expected.fos.fellenius, FOS_TOL, 'fellenius');
  assertClose(result.bishop.factor_of_safety, expected.fos.bishop, FOS_TOL, 'bishop');
  assertClose(result.janbu.factor_of_safety, expected.fos.janbu, FOS_TOL, 'janbu');
});

test('Water-table slope: dry and hydrostatic cases match the Python reference', () => {
  const ground = { x_m: [0, 20, 60, 80], y_m: [30, 30, 35, 35] };
  const radius = Math.sqrt((20 - 35) ** 2 + (30 - 72.5) ** 2);
  const circle = {
    center_x_m: 35, center_y_m: 72.5, radius_m: radius,
    x_entry_m: 20, x_exit_m: 60,
  };
  const soil = { gamma_kN_m3: 20, c_kPa: 3, phi_deg: 25, pore_pressure_kPa: 0 };
  const dry = analyze_circular_slip(ground, circle, soil, 10, -1);
  assertClose(dry.bishop.factor_of_safety, ref.water_dry.fos.bishop, FOS_TOL, 'dry bishop');
  assertClose(dry.fellenius.factor_of_safety, ref.water_dry.fos.fellenius, FOS_TOL, 'dry fell');
  assertArrayClose(dry.model.bishop.pore_pressure_kPa, ref.water_dry.pore_pressure_kPa,
    GEO_TOL, 'dry pore');

  const wetSoil = { ...soil, water_table_y_m: 30, water_unit_weight_kN_m3: 9.81 };
  const wet = analyze_circular_slip(ground, circle, wetSoil, 10, -1);
  assertClose(wet.bishop.factor_of_safety, ref.water_wet.fos.bishop, FOS_TOL, 'wet bishop');
  assertArrayClose(wet.model.bishop.pore_pressure_kPa, ref.water_wet.pore_pressure_kPa,
    GEO_TOL, 'wet pore');
  assertArrayClose(wet.model.geometry.base_midpoint_y_m,
    ref.water_wet.base_midpoint_y_m, GEO_TOL, 'base mid');
  // Water must reduce the factor of safety.
  assert.ok(wet.bishop.factor_of_safety < dry.bishop.factor_of_safety);
  assert.equal(wet.model.groundwater.type, 'hydrostatic_water_table');
});

test('Geometry errors use the reference identifiers', () => {
  // Non-increasing ground x.
  assertGeoError(() => build_circular_slices(
    { x_m: [0, 10, 10], y_m: [1, 2, 3] }, ACADS.circle, ACADS.soil, 10, -1),
  'GeoStability:InvalidGround');

  // Circle that does not intersect the ground at entry/exit.
  assertGeoError(() => build_circular_slices(ACADS.ground, {
    ...ACADS.circle, center_y_m: 150, radius_m: 40,
  }, ACADS.soil, 10, -1), 'GeoStability:CircleMustIntersectGround');

  // Water table above the ground surface.
  assertGeoError(() => build_circular_slices(ACADS.ground, ACADS.circle,
    { ...ACADS.soil, water_table_y_m: 60 }, 10, -1),
  'GeoStability:WaterTableAboveGround');

  // Layer gap.
  assertGeoError(() => build_circular_slices(ACADS.ground, ACADS.circle, {
    layers: [
      { top_y_m: 40, bottom_y_m: 30, gamma_kN_m3: 18, c_kPa: 5, phi_deg: 28, pore_pressure_kPa: 0 },
      { top_y_m: 28, bottom_y_m: 10, gamma_kN_m3: 20, c_kPa: 3, phi_deg: 19.6, pore_pressure_kPa: 0 },
    ],
  }, 10, -1), 'GeoStability:LayerContinuity');

  // Invalid slice count and direction.
  assertGeoError(() => build_circular_slices(
    ACADS.ground, ACADS.circle, ACADS.soil, 1.5, -1),
  'GeoStability:InvalidSliceCount');
  assertGeoError(() => build_circular_slices(
    ACADS.ground, ACADS.circle, ACADS.soil, 10, 0),
  'GeoStability:InvalidDirection');

  // Soil property limits.
  assertGeoError(() => build_circular_slices(ACADS.ground, ACADS.circle,
    { gamma_kN_m3: 20, c_kPa: 3, phi_deg: 90, pore_pressure_kPa: 0 }, 10, -1),
  'GeoStability:InvalidSoil');
  assertGeoError(() => build_circular_slices(ACADS.ground, ACADS.circle,
    { gamma_kN_m3: -1, c_kPa: 3, phi_deg: 19.6, pore_pressure_kPa: 0 }, 10, -1),
  'GeoStability:InvalidSoil');

  // Entry/exit ordering.
  assertGeoError(() => build_circular_slices(ACADS.ground, {
    ...ACADS.circle, x_entry_m: 51.7, x_exit_m: 30.027,
  }, ACADS.soil, 10, -1), 'GeoStability:InvalidCircle');
});

test('Sliding with the wrong direction surfaces a driving-force error', () => {
  // Direction +1 on the ACADS slope drives the mass uphill: net driving <= 0.
  assertGeoError(() => analyze_circular_slip(
    ACADS.ground, ACADS.circle, ACADS.soil, 10, 1),
  'GeoStability:InvalidDrivingForce');
});
