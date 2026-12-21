// Circular geometry-to-slices builder — exact port of src/build_circular_slices.m.
//
// Ground and circular-arc areas are integrated analytically; horizontal soil
// layers are partitioned exactly; base strength and pore pressure are assigned
// from the layer containing each base midpoint. Validation conditions, error
// identifiers and messages match the Octave reference. Output field names are
// kept identical to the reference model struct.

import { geoError } from './errors.js';

const TAU = 2 * Math.PI;

function isFiniteRealNumber(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

/** Linear interpolation matching interp1(..., 'linear') inside the data range. */
function interpLinear(gx, gy, x) {
  const n = gx.length;
  if (x < gx[0] || x > gx[n - 1]) return NaN;
  // Binary search for the bracketing interval [gx[i], gx[i+1]].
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

function circlePrimitive(z, radius) {
  const radicand = Math.max(0, radius * radius - z * z);
  const clamped = Math.max(-1, Math.min(1, z / radius));
  return 0.5 * (z * Math.sqrt(radicand) + radius * radius * Math.asin(clamped));
}

function mergeCloseEdges(edges, x_entry, x_exit) {
  const sorted = edges.slice().sort((a, b) => a - b);
  const tolerance = 1e-10 * Math.max(1, x_exit - x_entry);
  const merged = [sorted[0]];
  for (let k = 1; k < sorted.length; k += 1) {
    if (sorted[k] - merged[merged.length - 1] > tolerance) {
      merged.push(sorted[k]);
    }
  }
  merged[0] = x_entry;
  merged[merged.length - 1] = x_exit;
  return merged;
}

function validateLayers(layers) {
  const required = ['top_y_m', 'bottom_y_m', 'gamma_kN_m3', 'c_kPa',
    'phi_deg', 'pore_pressure_kPa'];
  if (!Array.isArray(layers) || layers.length === 0) {
    geoError('GeoStability:InvalidLayers', 'soil.layers must be a non-empty struct array.');
  }
  for (let j = 0; j < layers.length; j += 1) {
    const layer = layers[j];
    if (typeof layer !== 'object' || layer === null || Array.isArray(layer)) {
      geoError('GeoStability:InvalidLayers', 'soil.layers must be a non-empty struct array.');
    }
    for (const name of required) {
      if (!Object.prototype.hasOwnProperty.call(layer, name) || layer[name] === undefined) {
        geoError('GeoStability:MissingLayerField', `Layer ${j + 1} is missing ${name}.`);
      }
      if (!isFiniteRealNumber(layer[name])) {
        geoError('GeoStability:InvalidLayerField',
          `Layer ${j + 1} field ${name} must be a finite real scalar.`);
      }
    }
    if (!(layer.top_y_m > layer.bottom_y_m) || !(layer.gamma_kN_m3 > 0) ||
        !(layer.c_kPa >= 0) || !(layer.phi_deg >= 0) || !(layer.phi_deg < 90) ||
        !(layer.pore_pressure_kPa >= 0)) {
      geoError('GeoStability:InvalidLayerProperties',
        `Layer ${j + 1} has invalid bounds or material properties.`);
    }
  }
  const tops = layers.map((l) => Math.abs(l.top_y_m));
  const tolerance = 1e-8 * Math.max(1, Math.max(...tops));
  for (let j = 0; j < layers.length - 1; j += 1) {
    if (Math.abs(layers[j].bottom_y_m - layers[j + 1].top_y_m) > tolerance) {
      geoError('GeoStability:LayerContinuity',
        'Layers must be ordered top-to-bottom without gaps or overlaps.');
    }
  }
  return layers;
}

/**
 * Convert ground/circle geometry to vertical slice inputs.
 * @param {{x_m:number[], y_m:number[]}} ground piecewise-linear profile
 * @param {{center_x_m:number, center_y_m:number, radius_m:number,
 *          x_entry_m:number, x_exit_m:number}} circle lower circular arc
 * @param {object} soil homogeneous fields or {layers:[...]} (horizontal)
 * @param {number} n_slices nominal slice count (>= 2 integer)
 * @param {number} sliding_direction +1 or -1
 * @returns {object} reference-compatible model struct
 */
export function build_circular_slices(ground, circle, soil, n_slices, sliding_direction) {
  if (typeof ground !== 'object' || ground === null || Array.isArray(ground) ||
      !Array.isArray(ground.x_m) || !Array.isArray(ground.y_m)) {
    geoError('GeoStability:InvalidGround', 'ground must contain x_m and y_m vectors.');
  }
  if (!ground.x_m.every(isFiniteRealNumber) || !ground.y_m.every(isFiniteRealNumber)) {
    geoError('GeoStability:InvalidGround', 'Ground x_m and y_m must be finite real vectors.');
  }
  const gx = ground.x_m.slice();
  const gy = ground.y_m.slice();
  if (gx.length < 2 || gx.length !== gy.length ||
      gx.some((v, i) => i > 0 && v <= gx[i - 1])) {
    geoError('GeoStability:InvalidGround',
      'Ground coordinates must be finite vectors with strictly increasing x_m.');
  }

  const circleFields = ['center_x_m', 'center_y_m', 'radius_m', 'x_entry_m', 'x_exit_m'];
  if (typeof circle !== 'object' || circle === null || Array.isArray(circle)) {
    geoError('GeoStability:InvalidCircle', 'circle must be a scalar struct.');
  }
  for (const name of circleFields) {
    if (!Object.prototype.hasOwnProperty.call(circle, name) || circle[name] === undefined) {
      geoError('GeoStability:MissingField', `Missing circle field: ${name}`);
    }
    if (!isFiniteRealNumber(circle[name])) {
      geoError('GeoStability:InvalidCircle', `${name} must be a finite real scalar.`);
    }
  }

  const cx = circle.center_x_m;
  const cy = circle.center_y_m;
  const radius = circle.radius_m;
  const x_entry = circle.x_entry_m;
  const x_exit = circle.x_exit_m;
  if (!(radius > 0) || !(x_entry < x_exit) || x_entry < gx[0] || x_exit > gx[gx.length - 1]) {
    geoError('GeoStability:InvalidCircle',
      'Radius must be positive and entry/exit must be ordered within the ground profile.');
  }
  const coordinateTolerance = 1e-10 * Math.max(1,
    ...gx.map(Math.abs), Math.abs(x_entry), Math.abs(x_exit));
  if (x_exit - x_entry <= coordinateTolerance) {
    geoError('GeoStability:DegenerateCircle',
      'The entry-to-exit horizontal span is zero or too small for stable slicing.');
  }

  if (!isFiniteRealNumber(n_slices) || n_slices < 2 || n_slices !== Math.floor(n_slices)) {
    geoError('GeoStability:InvalidSliceCount', 'n_slices must be an integer of at least 2.');
  }
  if (sliding_direction !== 1 && sliding_direction !== -1) {
    geoError('GeoStability:InvalidDirection', 'sliding_direction must be +1 or -1.');
  }

  // Nominal edges plus ground-profile vertices strictly inside the interval.
  const regularEdges = [];
  const edgeStep = (x_exit - x_entry) / n_slices;
  for (let i = 0; i <= n_slices; i += 1) {
    regularEdges.push(x_entry + i * edgeStep);
  }
  const profileEdges = gx.filter((x) => x > x_entry && x < x_exit);
  let x_edges = Array.from(new Set([...regularEdges, ...profileEdges])).sort((a, b) => a - b);

  const initialRadicand = x_edges.map((x) => radius * radius - (x - cx) ** 2);
  const radicandTolerance = 1e-10 * Math.max(1, radius * radius);
  if (initialRadicand.some((r) => r < -radicandTolerance)) {
    geoError('GeoStability:CircleOutsideDomain',
      'The selected circle does not span the entry and exit coordinates.');
  }
  const initialBaseY = initialRadicand.map((r) => cy - Math.sqrt(Math.max(0, r)));
  const initialGroundY = x_edges.map((x) => interpLinear(gx, gy, x));
  const xAtMinBase = Math.min(Math.max(cx, x_entry), x_exit);
  const minimumBaseY = cy - Math.sqrt(radius * radius - (xAtMinBase - cx) ** 2);

  const geometryTolerance = 1e-7 * Math.max(1, radius, ...gy.map(Math.abs));
  if (Math.abs(initialBaseY[0] - initialGroundY[0]) > geometryTolerance ||
      Math.abs(initialBaseY[initialBaseY.length - 1] -
        initialGroundY[initialGroundY.length - 1]) > geometryTolerance) {
    geoError('GeoStability:CircleMustIntersectGround',
      'The lower circular arc must intersect the ground at entry and exit.');
  }

  if (typeof soil !== 'object' || soil === null || Array.isArray(soil)) {
    geoError('GeoStability:InvalidSoil', 'soil must be a scalar struct.');
  }
  const hasWaterTable = Object.prototype.hasOwnProperty.call(soil, 'water_table_y_m') &&
    soil.water_table_y_m !== undefined;
  let waterTableY = NaN;
  let waterUnitWeight = 9.81;
  if (hasWaterTable) {
    waterTableY = soil.water_table_y_m;
    if (!isFiniteRealNumber(waterTableY)) {
      geoError('GeoStability:InvalidWaterTable',
        'water_table_y_m must be a finite real elevation in metres.');
    }
    const minInitialGroundY = Math.min(...initialGroundY);
    if (waterTableY > minInitialGroundY + geometryTolerance) {
      geoError('GeoStability:WaterTableAboveGround',
        'The hydrostatic water table must not rise above the ground ' +
        'surface within the analysed interval; seepage faces and ' +
        'ponded-water forces are not modelled.');
    }
  }
  if (Object.prototype.hasOwnProperty.call(soil, 'water_unit_weight_kN_m3') &&
    soil.water_unit_weight_kN_m3 !== undefined) {
    waterUnitWeight = soil.water_unit_weight_kN_m3;
    if (!isFiniteRealNumber(waterUnitWeight) || !(waterUnitWeight > 0)) {
      geoError('GeoStability:InvalidWaterUnitWeight',
        'water_unit_weight_kN_m3 must be a finite positive scalar.');
    }
  }

  const layered = Object.prototype.hasOwnProperty.call(soil, 'layers') &&
    soil.layers !== undefined;
  let layers;
  if (layered) {
    layers = validateLayers(soil.layers);
    // Split at every internal horizontal interface crossing the ground or the
    // circular base so base strength stays uniform per slice.
    const interfaces = layers.slice(0, -1).map((l) => l.bottom_y_m);
    for (const yInterface of interfaces) {
      const z = cy - yInterface;
      if (z >= 0 && z <= radius) {
        const offset = Math.sqrt(Math.max(0, radius * radius - z * z));
        for (const xCross of [cx - offset, cx + offset]) {
          if (xCross > x_entry && xCross < x_exit) x_edges.push(xCross);
        }
      }
      for (let k = 0; k < gx.length - 1; k += 1) {
        const y1 = gy[k];
        const y2 = gy[k + 1];
        if ((yInterface - y1) * (yInterface - y2) < 0) {
          const xCross = gx[k] + (yInterface - y1) * (gx[k + 1] - gx[k]) / (y2 - y1);
          if (xCross > x_entry && xCross < x_exit) x_edges.push(xCross);
        }
      }
    }
    x_edges = mergeCloseEdges(x_edges, x_entry, x_exit);
  } else {
    const homogeneousFields = ['gamma_kN_m3', 'c_kPa', 'phi_deg', 'pore_pressure_kPa'];
    for (const name of homogeneousFields) {
      if (!Object.prototype.hasOwnProperty.call(soil, name) || soil[name] === undefined) {
        geoError('GeoStability:MissingField', `Missing soil field: ${name}`);
      }
      if (!isFiniteRealNumber(soil[name])) {
        geoError('GeoStability:InvalidSoil', `${name} must be a finite real scalar.`);
      }
    }
    const gamma = soil.gamma_kN_m3;
    const cohesion = soil.c_kPa;
    const friction = soil.phi_deg;
    const porePressure = soil.pore_pressure_kPa;
    if (!(gamma > 0) || !(cohesion >= 0) || !(friction >= 0) || !(friction < 90) ||
        !(porePressure >= 0)) {
      geoError('GeoStability:InvalidSoil',
        'Require gamma > 0, c >= 0, 0 <= phi < 90, and u >= 0.');
    }
    layers = [{
      top_y_m: Math.max(...gy) + 1,
      bottom_y_m: minimumBaseY - 1,
      gamma_kN_m3: gamma,
      c_kPa: cohesion,
      phi_deg: friction,
      pore_pressure_kPa: porePressure,
    }];
  }

  x_edges = mergeCloseEdges(x_edges, x_entry, x_exit);

  const radicand = x_edges.map((x) => radius * radius - (x - cx) ** 2);
  if (radicand.some((r) => r < -radicandTolerance)) {
    geoError('GeoStability:CircleOutsideDomain',
      'The selected circle does not span the entry and exit coordinates.');
  }
  const base_y = radicand.map((r) => cy - Math.sqrt(Math.max(0, r)));
  const ground_y = x_edges.map((x) => interpLinear(gx, gy, x));

  if (!(cy > Math.max(...base_y)) ||
      base_y.some((b, i) => b > ground_y[i] + geometryTolerance)) {
    geoError('GeoStability:InvalidSlipArc',
      'The lower circular arc must lie below the ground surface.');
  }

  layers = validateLayers(layers);
  if (layers[0].top_y_m < Math.max(...ground_y) - geometryTolerance ||
      layers[layers.length - 1].bottom_y_m > minimumBaseY + geometryTolerance) {
    geoError('GeoStability:LayerCoverage',
      'The soil layers must cover the entire sliding mass from ground to slip base.');
  }

  const n = x_edges.length - 1;
  const nLayers = layers.length;
  const slice_width = [];
  const slice_area = [];
  const layer_area = [];
  const base_length = [];
  const alpha_deg = [];
  const base_mid_y = [];
  const top_mid_y = [];
  const base_layer_index = [];
  const c_base = [];
  const phi_base = [];
  const pore_base = [];
  const weight = [];

  const areaTolerance = 1e-10 * Math.max(1, radius * radius);
  const layerTops = layers.map((l) => l.top_y_m);
  const layerBottoms = layers.map((l) => l.bottom_y_m);
  const gammaValues = layers.map((l) => l.gamma_kN_m3);

  const angles = x_edges.map((x, i) => {
    let t = Math.atan2(base_y[i] - cy, x - cx);
    if (t > 0) t -= TAU;
    return t;
  });

  for (let i = 0; i < n; i += 1) {
    const xa = x_edges[i];
    const xb = x_edges[i + 1];
    const dx = xb - xa;
    const ya = ground_y[i];
    const yb = ground_y[i + 1];
    const xm = 0.5 * (xa + xb);
    const groundMid = interpLinear(gx, gy, xm);
    const zMid = xm - cx;
    const rootMid = Math.sqrt(radius * radius - zMid * zMid);
    const baseMid = cy - rootMid;

    const groundArea = 0.5 * (ya + yb) * dx;
    const baseArea = cy * dx -
      (circlePrimitive(xb - cx, radius) - circlePrimitive(xa - cx, radius));
    const totalArea = groundArea - baseArea;
    if (!Number.isFinite(totalArea) || totalArea <= areaTolerance) {
      geoError('GeoStability:InvalidSliceArea',
        `Slice ${i + 1} has non-positive or numerically negligible area.`);
    }
    slice_area.push(totalArea);

    const layerAreas = new Array(nLayers).fill(0);
    for (let j = 0; j < nLayers; j += 1) {
      const upperArea = groundMid <= layerTops[j] ? groundArea : layerTops[j] * dx;
      const lowerArea = baseMid >= layerBottoms[j] ? baseArea : layerBottoms[j] * dx;
      const aLayer = upperArea - lowerArea;
      if (aLayer > areaTolerance) layerAreas[j] = aLayer;
    }
    layer_area.push(layerAreas);

    const areaSum = layerAreas.reduce((a, b) => a + b, 0);
    if (Math.abs(areaSum - totalArea) > 1e-7 * Math.max(1, totalArea)) {
      geoError('GeoStability:LayerAreaBalance',
        `Layer areas do not sum to total area in slice ${i + 1}.`);
    }

    const matches = [];
    for (let j = 0; j < nLayers; j += 1) {
      if (baseMid <= layerTops[j] + geometryTolerance &&
          baseMid >= layerBottoms[j] - geometryTolerance) {
        matches.push(j);
      }
    }
    if (matches.length !== 1) {
      geoError('GeoStability:AmbiguousBaseLayer',
        `Slice ${i + 1} base midpoint does not lie in exactly one soil layer.`);
    }
    const match = matches[0];
    base_layer_index.push(match + 1); // MATLAB 1-based index
    c_base.push(layers[match].c_kPa);
    phi_base.push(layers[match].phi_deg);
    if (hasWaterTable) {
      pore_base.push(waterUnitWeight * Math.max(0, waterTableY - baseMid));
    } else {
      pore_base.push(layers[match].pore_pressure_kPa);
    }
    weight.push(gammaValues.reduce((sum, g, j) => sum + g * layerAreas[j], 0));

    const bl = radius * (angles[i + 1] - angles[i]);
    if (!Number.isFinite(bl) || bl <= 0) {
      geoError('GeoStability:InvalidBaseLength',
        `Slice ${i + 1} has invalid circular base length.`);
    }
    base_length.push(bl);
    const tangentSlope = zMid / rootMid;
    alpha_deg.push(-sliding_direction * Math.atan(tangentSlope) * (180 / Math.PI));
    base_mid_y.push(baseMid);
    top_mid_y.push(groundMid);
    slice_width.push(dx);
  }

  const model = {
    slice_count: n,
    layer_count: nLayers,
    fellenius: {
      c_kPa: c_base.slice(),
      phi_deg: phi_base.slice(),
      weight_kN_per_m: weight.slice(),
      base_length_m: base_length.slice(),
      alpha_deg: alpha_deg.slice(),
      pore_pressure_kPa: pore_base.slice(),
    },
    bishop: {
      c_kPa: c_base.slice(),
      phi_deg: phi_base.slice(),
      weight_kN_per_m: weight.slice(),
      slice_width_m: slice_width.slice(),
      alpha_deg: alpha_deg.slice(),
      pore_pressure_kPa: pore_base.slice(),
    },
    soil_layers: layers.map((l) => ({ ...l })),
    groundwater: hasWaterTable
      ? {
        type: 'hydrostatic_water_table',
        water_table_y_m: waterTableY,
        water_unit_weight_kN_m3: waterUnitWeight,
      }
      : { type: 'prescribed_base_pore_pressure' },
    geometry: {
      x_edges_m: x_edges.slice(),
      ground_y_edges_m: ground_y.slice(),
      base_y_edges_m: base_y.slice(),
      slice_area_m2: slice_area,
      layer_area_m2: layer_area,
      slice_width_m: slice_width.slice(),
      base_length_m: base_length.slice(),
      base_alpha_deg: alpha_deg.slice(),
      base_midpoint_y_m: base_mid_y,
      ground_midpoint_y_m: top_mid_y,
      base_layer_index: base_layer_index.slice(),
    },
    assumptions: layered
      ? [
        'Horizontal layered soil units',
        'Piecewise-linear ground profile',
        'Lower circular slip-surface branch',
        'Hydrostatic water-table pore pressure at slice-base midpoints; water table below ground',
        'Slice weight per unit out-of-plane thickness',
      ]
      : [
        'Homogeneous soil unit',
        'Piecewise-linear ground profile',
        'Lower circular slip-surface branch',
        'Constant average base pore pressure unless a water table is supplied',
        'Slice weight per unit out-of-plane thickness',
      ],
  };
  model.janbu = model.bishop;
  return model;
}
