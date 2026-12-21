// Convenience wrapper — port of src/analyze_circular_slip.m, plus the
// prescribed-external-actions helper used by the browser application.
//
// The reference workflow runs Ordinary/Fellenius, Bishop Simplified and
// Janbu Simplified on one identical generated slice model. Method
// differences are descriptive only.

import { build_circular_slices } from './geometry.js';
import { fellenius_fos, bishop_simplified_fos, janbu_simplified_fos } from './kernels.js';
import { geoError } from './errors.js';

/**
 * Apply user-prescribed external actions to the Bishop slice inputs.
 *
 * Only the quantities the Bishop kernel already supports are used:
 *   - P  : surface_load_kN_per_m, a uniform magnitude (kN/m) of a resultant
 *          acting normal to each slice top (>= 0);
 *   - Mp : surface_load_moment_kN, a uniform signed external moment (kN per
 *          unit out-of-plane thickness) per slice;
 *   - beta: slice_top_inclination_deg, the signed inclination of each slice
 *          top chord from horizontal, derived from the generated geometry
 *          (this is a geometric property, not a load assumption);
 *   - slip_radius_m from the circle.
 *
 * Nothing is derived from surcharge geometry, ponded water or seepage —
 * those remain outside the declared scope of the project.
 *
 * @param {object} model result of build_circular_slices
 * @param {object} circle the circle used to build the model
 * @param {{P:number, Mp:number}} actions prescribed action magnitudes
 */
export function apply_prescribed_external_actions(model, circle, actions) {
  const P = actions.P;
  const Mp = actions.Mp;
  if (!Number.isFinite(P) || P < 0) {
    geoError('GeoStability:InvalidExternalLoad',
      'Surface-load magnitudes must be non-negative.');
  }
  if (!Number.isFinite(Mp)) {
    geoError('GeoStability:InvalidExternalLoad',
      'External moments must be finite real scalars.');
  }
  const edges = model.geometry.x_edges_m;
  const topY = model.geometry.ground_y_edges_m;
  const n = model.slice_count;
  const beta = [];
  for (let i = 0; i < n; i += 1) {
    const dx = edges[i + 1] - edges[i];
    const dy = topY[i + 1] - topY[i];
    beta.push(Math.atan2(dy, dx) * (180 / Math.PI));
  }
  model.bishop.surface_load_kN_per_m = new Array(n).fill(P);
  model.bishop.slice_top_inclination_deg = beta;
  model.bishop.surface_load_moment_kN = new Array(n).fill(Mp);
  model.bishop.slip_radius_m = circle.radius_m;
  return model;
}

/**
 * Run Ordinary/Fellenius, Bishop and Janbu on one circular surface.
 * @param {object} ground piecewise-linear ground profile
 * @param {object} circle circular slip surface
 * @param {object} soil homogeneous or layered soil description
 * @param {number} n_slices nominal slice count
 * @param {number} sliding_direction +1 or -1
 * @param {{P:number, Mp:number}|null} [externalActions] optional prescribed
 *        Bishop external actions (applied to Bishop only)
 */
export function analyze_circular_slip(ground, circle, soil, n_slices,
  sliding_direction, externalActions = null) {
  const model = build_circular_slices(ground, circle, soil, n_slices,
    sliding_direction);
  if (externalActions) {
    apply_prescribed_external_actions(model, circle, externalActions);
  }
  const fellenius = fellenius_fos(model.fellenius);
  const bishop = bishop_simplified_fos(model.bishop);
  const janbu = janbu_simplified_fos(model.janbu);

  return {
    model,
    fellenius,
    bishop,
    janbu,
    bishop_minus_fellenius_difference:
      bishop.factor_of_safety - fellenius.factor_of_safety,
    bishop_minus_fellenius_percent_of_bishop:
      100 * (bishop.factor_of_safety - fellenius.factor_of_safety) /
      bishop.factor_of_safety,
    janbu_minus_fellenius_difference:
      janbu.factor_of_safety - fellenius.factor_of_safety,
    bishop_minus_janbu_difference:
      bishop.factor_of_safety - janbu.factor_of_safety,
    note: 'All methods use the same generated slices but different ' +
      'equilibrium assumptions; differences are not correction factors.',
    external_actions_applied: Boolean(externalActions),
  };
}
