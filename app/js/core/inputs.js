// Input contract between the browser forms and the numerical core.
//
// This module converts structured application inputs into the exact
// structures consumed by app/js/core (ground, circle, soil, search
// settings) and performs structural validation with explicit ranges.
// Full geometric validation happens when the core runs; its error
// messages are surfaced verbatim to the user.

export const LIMITS = {
  slice_count_min: 2,
  slice_count_max: 500,
  ground_vertices_min: 2,
  ground_vertices_max: 60,
  layers_min: 1,
  layers_max: 8,
  grid_values_max: 40,
  candidate_grid_max: 5000,
  gamma_range: [0.01, 100],      // kN/m3 (physical sanity bounds)
  water_gamma_range: [1, 20],    // kN/m3
  cohesion_range: [0, 1000],     // kPa
  pore_range: [0, 1000],         // kPa
  external_P_range: [0, 10000],  // kN/m
  external_Mp_range: [-1e6, 1e6],// kN·m/m (moment per unit thickness)
};

/**
 * @typedef {object} FormIssue
 * @property {string} path dotted field path (e.g. 'soil.gamma')
 * @property {string} message human-readable validation message
 */

/** Create an issue collector. */
export function issueList() {
  const issues = [];
  return {
    issues,
    add(path, message) {
      issues.push({ path, message });
    },
    get ok() {
      return issues.length === 0;
    },
  };
}

function isNum(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function parseNumber(value) {
  if (typeof value === 'number') return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value);
    return Number.isFinite(n) ? n : NaN;
  }
  return NaN;
}

/**
 * Parse a comma/space/semicolon separated list of numbers.
 * Returns {values, invalid} where invalid holds non-numeric tokens.
 */
export function parseNumberList(text) {
  const tokens = String(text).split(/[\s,;]+/).filter((t) => t.length > 0);
  const values = [];
  const invalid = [];
  for (const token of tokens) {
    const n = Number(token);
    if (token.trim() === '' || !Number.isFinite(n)) invalid.push(token);
    else values.push(n);
  }
  return { values, invalid };
}

/** Format numbers for list inputs (trim trailing zeros). */
export function formatNumberList(values) {
  return values.map((v) => String(v)).join(', ');
}

/**
 * Validate the full structured input set.
 * @param {object} inputs normalized application inputs
 * @returns {FormIssue[]}
 */
export function validateInputs(inputs) {
  const out = issueList();

  // --- Analysis mode -----------------------------------------------------
  if (inputs.mode !== 'fixed' && inputs.mode !== 'search') {
    out.add('mode', 'Choose either a fixed slip circle or a critical search.');
  }

  // --- Ground profile ----------------------------------------------------
  const vertices = inputs.ground?.vertices ?? [];
  if (vertices.length < LIMITS.ground_vertices_min) {
    out.add('ground', 'The ground profile needs at least two vertices.');
  } else if (vertices.length > LIMITS.ground_vertices_max) {
    out.add('ground', `The ground profile supports at most ${LIMITS.ground_vertices_max} vertices.`);
  } else {
    let previousX = -Infinity;
    for (let i = 0; i < vertices.length; i += 1) {
      const v = vertices[i];
      if (!isNum(v.x) || !isNum(v.y)) {
        out.add(`ground.vertices.${i}`, `Row ${i + 1}: x and y must be finite numbers (m).`);
        continue;
      }
      if (v.x <= previousX) {
        out.add(`ground.vertices.${i}`,
          `Row ${i + 1}: x must be strictly greater than the previous x (${previousX} m).`);
      }
      previousX = v.x;
    }
  }

  // --- Fixed circle ------------------------------------------------------
  if (inputs.mode === 'fixed') {
    const c = inputs.circle ?? {};
    for (const [key, label] of [['x_entry', 'Entry x'], ['x_exit', 'Exit x'],
      ['center_x', 'Centre x'], ['center_y', 'Centre y'], ['radius', 'Radius']]) {
      if (!isNum(c[key])) {
        out.add(`circle.${key}`, `${label} must be a finite number (m).`);
      }
    }
    if (isNum(c.x_entry) && isNum(c.x_exit) && !(c.x_entry < c.x_exit)) {
      out.add('circle.x_exit', 'Exit x must be greater than entry x (m).');
    }
    if (isNum(c.radius) && !(c.radius > 0)) {
      out.add('circle.radius', 'Radius must be greater than 0 m.');
    }
    if (isNum(c.x_entry) && isNum(c.x_exit) && vertices.length >= 2 &&
        vertices.every((v) => isNum(v.x))) {
      const minX = Math.min(...vertices.map((v) => v.x));
      const maxX = Math.max(...vertices.map((v) => v.x));
      if (c.x_entry < minX || c.x_exit > maxX) {
        out.add('circle.x_entry',
          `Entry and exit must lie within the ground profile (${minX} m to ${maxX} m).`);
      }
    }
    // Mirror the builder's geometric consistency checks for inline feedback.
    const circleNums = ['x_entry', 'x_exit', 'center_x', 'center_y', 'radius']
      .every((k) => isNum(c[k]));
    const groundOk = vertices.length >= 2 &&
      vertices.every((v) => isNum(v.x) && isNum(v.y));
    if (circleNums && groundOk && c.x_entry < c.x_exit && c.radius > 0) {
      const gx = vertices.map((v) => v.x);
      const gyy = vertices.map((v) => v.y);
      const interp = (x) => {
        for (let i = 0; i < gx.length - 1; i += 1) {
          if (x >= gx[i] && x <= gx[i + 1]) {
            if (gx[i + 1] === gx[i]) return gyy[i];
            const t = (x - gx[i]) / (gx[i + 1] - gx[i]);
            return gyy[i] + t * (gyy[i + 1] - gyy[i]);
          }
        }
        return NaN;
      };
      const tol = 1e-7 * Math.max(1, c.radius, ...gyy.map(Math.abs));
      const radTol = 1e-10 * Math.max(1, c.radius * c.radius);
      let spanOk = true;
      for (const [key, label] of [['x_entry', 'entry'], ['x_exit', 'exit']]) {
        const rad = c.radius * c.radius - (c[key] - c.center_x) ** 2;
        if (rad < -radTol) {
          out.add(`circle.${key}`,
            `The circle does not span the ${label} coordinate; adjust the centre and radius (or re-derive them).`);
          continue;
        }
        const baseY = c.center_y - Math.sqrt(Math.max(0, rad));
        const groundY = interp(c[key]);
        if (Math.abs(baseY - groundY) > tol) {
          out.add(`circle.${key}`,
            `The arc must pass through the ground at the ${label} point; use \u201cRe-derive circle\u201d after editing the profile.`);
          spanOk = false;
        }
      }
      if (spanOk) {
        // Sample the arc across the span: it must stay at or below ground.
        for (let i = 0; i <= 64; i += 1) {
          const x = c.x_entry + (c.x_exit - c.x_entry) * (i / 64);
          const rad = c.radius * c.radius - (x - c.center_x) ** 2;
          if (rad < -radTol) {
            out.add('circle.radius',
              'The circle does not span the entry-to-exit interval; adjust the centre and radius (or re-derive them).');
            break;
          }
          const arcY = c.center_y - Math.sqrt(Math.max(0, rad));
          if (arcY > interp(x) + tol) {
            out.add('circle.center_y',
              'The arc rises above the ground between entry and exit; adjust the circle (or re-derive it from the profile).');
            break;
          }
        }
      }
    }
  }

  // --- Soil --------------------------------------------------------------
  const soil = inputs.soil ?? {};
  if (soil.type === 'homogeneous') {
    const g = parseNumber(soil.gamma);
    const c = parseNumber(soil.c);
    const phi = parseNumber(soil.phi);
    const u = parseNumber(soil.u);
    if (!isNum(g) || g < LIMITS.gamma_range[0] || g > LIMITS.gamma_range[1]) {
      out.add('soil.gamma',
        `Unit weight γ must be a number between ${LIMITS.gamma_range[0]} and ${LIMITS.gamma_range[1]} kN/m³.`);
    }
    if (!isNum(c) || c < LIMITS.cohesion_range[0] || c > LIMITS.cohesion_range[1]) {
      out.add('soil.c',
        `Cohesion c′ must be a number between ${LIMITS.cohesion_range[0]} and ${LIMITS.cohesion_range[1]} kPa.`);
    }
    if (!isNum(phi) || phi < 0 || phi >= 90) {
      out.add('soil.phi', 'Friction angle φ′ must satisfy 0 ≤ φ′ < 90°.');
    }
    if (!isNum(u) || u < LIMITS.pore_range[0] || u > LIMITS.pore_range[1]) {
      out.add('soil.u',
        `Base pore pressure u must be a number between ${LIMITS.pore_range[0]} and ${LIMITS.pore_range[1]} kPa.`);
    }
  } else if (soil.type === 'layered') {
    const layers = soil.layers ?? [];
    if (layers.length < LIMITS.layers_min || layers.length > LIMITS.layers_max) {
      out.add('soil.layers',
        `Provide between ${LIMITS.layers_min} and ${LIMITS.layers_max} soil layers.`);
    } else {
      for (let i = 0; i < layers.length; i += 1) {
        const L = layers[i];
        const prefix = `soil.layers.${i}`;
        if (!isNum(L.top) || !isNum(L.bottom)) {
          out.add(prefix, `Layer ${i + 1}: top and bottom elevations must be numbers (m).`);
        } else if (!(L.top > L.bottom)) {
          out.add(prefix, `Layer ${i + 1}: top elevation must be above bottom elevation.`);
        }
        if (!isNum(L.gamma) || L.gamma < LIMITS.gamma_range[0] || L.gamma > LIMITS.gamma_range[1]) {
          out.add(`${prefix}.gamma`,
            `Layer ${i + 1}: γ must be between ${LIMITS.gamma_range[0]} and ${LIMITS.gamma_range[1]} kN/m³.`);
        }
        if (!isNum(L.c) || L.c < 0 || L.c > LIMITS.cohesion_range[1]) {
          out.add(`${prefix}.c`, `Layer ${i + 1}: c′ must be between 0 and ${LIMITS.cohesion_range[1]} kPa.`);
        }
        if (!isNum(L.phi) || L.phi < 0 || L.phi >= 90) {
          out.add(`${prefix}.phi`, `Layer ${i + 1}: φ′ must satisfy 0 ≤ φ′ < 90°.`);
        }
        if (!isNum(L.u) || L.u < 0 || L.u > LIMITS.pore_range[1]) {
          out.add(`${prefix}.u`, `Layer ${i + 1}: u must be between 0 and ${LIMITS.pore_range[1]} kPa.`);
        }
        if (i > 0 && isNum(L.top) && isNum(layers[i - 1].bottom)) {
          const scale = Math.max(1, Math.abs(L.top), Math.abs(layers[i - 1].bottom));
          if (Math.abs(L.top - layers[i - 1].bottom) > 1e-8 * scale) {
            out.add(prefix,
              `Layer ${i + 1}: top must match the bottom of layer ${i} (no gaps or overlaps).`);
          }
        }
      }
    }
  } else {
    out.add('soil.type', 'Choose homogeneous soil or horizontal layers.');
  }

  // --- Groundwater -------------------------------------------------------
  if (soil.water?.enabled) {
    if (!isNum(soil.water.y)) {
      out.add('soil.water.y', 'Water-table elevation must be a number (m).');
    }
    if (!isNum(soil.water.gamma_w) || soil.water.gamma_w < LIMITS.water_gamma_range[0] ||
        soil.water.gamma_w > LIMITS.water_gamma_range[1]) {
      out.add('soil.water.gamma_w',
        `Water unit weight must be between ${LIMITS.water_gamma_range[0]} and ${LIMITS.water_gamma_range[1]} kN/m³.`);
    }
    if (vertices.length >= 2 && isNum(soil.water.y) &&
        vertices.every((v) => isNum(v.y))) {
      const minGround = Math.min(...vertices.map((v) => v.y));
      if (soil.water.y > minGround) {
        out.add('soil.water.y',
          `The water table must be at or below the lowest ground elevation in the profile (${minGround} m); seepage faces are not modelled.`);
      }
    }
  }

  // --- Slices and direction ---------------------------------------------
  const n = inputs.slices?.count;
  if (!Number.isInteger(n) || n < LIMITS.slice_count_min || n > LIMITS.slice_count_max) {
    out.add('slices.count',
      `Slice count must be a whole number between ${LIMITS.slice_count_min} and ${LIMITS.slice_count_max}.`);
  }
  if (inputs.slices?.direction !== 1 && inputs.slices?.direction !== -1) {
    out.add('slices.direction', 'Sliding direction must be toward decreasing x or increasing x.');
  }

  // --- Method ------------------------------------------------------------
  if (!['bishop', 'fellenius', 'janbu'].includes(inputs.method)) {
    out.add('method', 'Choose Bishop Simplified, Ordinary/Fellenius, or Janbu Simplified.');
  }

  // --- External actions (Bishop only) -----------------------------------
  if (inputs.external?.enabled) {
    const P = parseNumber(inputs.external.P);
    const Mp = parseNumber(inputs.external.Mp);
    if (!isNum(P) || P < LIMITS.external_P_range[0] || P > LIMITS.external_P_range[1]) {
      out.add('external.P',
        `Prescribed surface-load resultant P must be between ${LIMITS.external_P_range[0]} and ${LIMITS.external_P_range[1]} kN/m.`);
    }
    if (!isNum(Mp) || Mp < LIMITS.external_Mp_range[0] || Mp > LIMITS.external_Mp_range[1]) {
      out.add('external.Mp',
        `Prescribed external moment Mp must be between ${LIMITS.external_Mp_range[0]} and ${LIMITS.external_Mp_range[1]} kN·m/m.`);
    }
  }

  // --- Search settings ---------------------------------------------------
  if (inputs.mode === 'search') {
    const s = inputs.search ?? {};
    const adaptive = s.adaptive?.enabled === true;
    const checkGrid = (values, path, label, requirePositive) => {
      if (!Array.isArray(values) || values.length < (adaptive ? 2 : 1)) {
        out.add(path, adaptive
          ? `${label}: provide at least two comma-separated values (m).`
          : `${label}: provide at least one comma-separated value (m).`);
        return;
      }
      if (values.length > LIMITS.grid_values_max) {
        out.add(path, `${label}: at most ${LIMITS.grid_values_max} values.`);
        return;
      }
      if (values.some((v) => !isNum(v))) {
        out.add(path, `${label}: all values must be finite numbers (m).`);
        return;
      }
      if (requirePositive && values.some((v) => v <= 0)) {
        out.add(path, `${label}: all centre offsets must be greater than 0 m.`);
      }
      if (new Set(values).size !== values.length) {
        out.add(path, `${label}: values must be unique.`);
      }
    };
    checkGrid(s.entries, 'search.entries', 'Entry x grid', false);
    checkGrid(s.exits, 'search.exits', 'Exit x grid', false);
    checkGrid(s.offsets, 'search.offsets', 'Centre-offset grid', true);

    if (Array.isArray(s.entries) && Array.isArray(s.exits) &&
        s.entries.length >= 1 && s.exits.length >= 1 &&
        s.entries.every(isNum) && s.exits.every(isNum)) {
      const badPair = s.entries.some((e) => s.exits.some((x) => e >= x));
      if (badPair) {
        out.add('search.exits', 'Every exit x must be greater than every entry x.');
      }
      if (vertices.length >= 2 && vertices.every((v) => isNum(v.x))) {
        const minX = Math.min(...vertices.map((v) => v.x));
        const maxX = Math.max(...vertices.map((v) => v.x));
        if (s.entries.some((v) => v < minX || v > maxX) ||
            s.exits.some((v) => v < minX || v > maxX)) {
          out.add('search.entries',
            `Entry and exit grid values must lie within the ground profile (${minX} m to ${maxX} m).`);
        }
      }
    }

    const combos = (Array.isArray(s.entries) ? s.entries.length : 0) *
      (Array.isArray(s.exits) ? s.exits.length : 0) *
      (Array.isArray(s.offsets) ? s.offsets.length : 0);
    if (combos > LIMITS.candidate_grid_max) {
      out.add('search.entries',
        `Initial grid has ${combos} combinations; at most ${LIMITS.candidate_grid_max} are allowed.`);
    }

    const checkBounds = (bounds, grid, path, label, requirePositive) => {
      if (bounds === null || bounds === undefined) return; // optional
      if (!Array.isArray(bounds) || bounds.length !== 2 ||
          !bounds.every(isNum)) {
        out.add(path, `${label}: provide exactly two finite numbers (m), or leave blank.`);
        return;
      }
      const sorted = [Math.min(...bounds), Math.max(...bounds)];
      if (sorted[0] >= sorted[1]) {
        out.add(path, `${label}: lower bound must be less than upper bound.`);
        return;
      }
      if (requirePositive && sorted[0] <= 0) {
        out.add(path, `${label}: bounds must be greater than 0 m.`);
        return;
      }
      if (Array.isArray(grid) && grid.every(isNum) && grid.length > 0 &&
          (sorted[0] > Math.min(...grid) || sorted[1] < Math.max(...grid))) {
        out.add(path, `${label}: bounds must contain the initial grid values.`);
      }
    };
    checkBounds(s.entry_bounds, s.entries, 'search.entry_bounds', 'Entry bounds', false);
    checkBounds(s.exit_bounds, s.exits, 'search.exit_bounds', 'Exit bounds', false);
    checkBounds(s.offset_bounds, s.offsets, 'search.offset_bounds', 'Offset bounds', true);

    if (adaptive) {
      const a = s.adaptive;
      if (!Number.isInteger(a.max_levels) || a.max_levels < 0 || a.max_levels > 8) {
        out.add('search.adaptive.max_levels', 'Refinement levels must be a whole number between 0 and 8.');
      }
      if (!Number.isInteger(a.top_n) || a.top_n < 1 || a.top_n > 10) {
        out.add('search.adaptive.top_n', 'Top-N refinement must be a whole number between 1 and 10.');
      }
      if (!isNum(a.coord_tol) || a.coord_tol <= 0) {
        out.add('search.adaptive.coord_tol', 'Coordinate tolerance must be a positive number (m).');
      }
      if (!isNum(a.fos_tol) || a.fos_tol < 0) {
        out.add('search.adaptive.fos_tol', 'FoS tolerance must be a non-negative number.');
      }
      if (!Number.isInteger(a.max_candidates) || a.max_candidates < 1 ||
          a.max_candidates > LIMITS.candidate_grid_max) {
        out.add('search.adaptive.max_candidates',
          `Candidate budget must be a whole number between 1 and ${LIMITS.candidate_grid_max}.`);
      } else if (combos > a.max_candidates) {
        out.add('search.adaptive.max_candidates',
          `Initial grid (${combos} combinations) exceeds the candidate budget (${a.max_candidates}).`);
      }
    }
  }

  return out.issues;
}

/**
 * Non-blocking advisory warnings for admissible-but-ambiguous inputs.
 * These never prevent an analysis; they explain what will be ignored or
 * how the method comparison must be interpreted.
 *
 * @param {object} inputs normalized application inputs
 * @returns {FormIssue[]}
 */
export function advisoryWarnings(inputs) {
  const out = issueList();
  const soil = inputs.soil ?? {};

  // 1) A water table overrides prescribed pore pressures.
  if (soil.water?.enabled) {
    if (soil.type === 'homogeneous' && isNum(parseNumber(soil.u)) && parseNumber(soil.u) > 0) {
      out.add('soil.u',
        `The water table is active, so the prescribed base pore pressure (u = ${soil.u} kPa) `
        + 'is ignored — hydrostatic pressure from the water table is used instead. '
        + 'Set u = 0 to remove the ambiguity.');
    }
    if (soil.type === 'layered' && Array.isArray(soil.layers)) {
      const nonzero = soil.layers
        .map((L, i) => ({ i, u: parseNumber(L.u) }))
        .filter((L) => isNum(L.u) && L.u > 0);
      if (nonzero.length > 0) {
        out.add('soil.layers',
          `The water table is active, so layer pore pressures (u = ${nonzero[0].u} kPa on `
          + `${nonzero.map((L) => `layer ${L.i + 1}`).join(', ')}) are ignored — hydrostatic `
          + 'pressure from the water table is used instead. Set layer u = 0 to remove the ambiguity.');
      }
    }
  }

  // 2) External actions only exist in the Bishop kernel.
  if (inputs.external?.enabled && inputs.method !== 'bishop') {
    const label = inputs.method === 'fellenius' ? 'Ordinary/Fellenius' : 'Janbu Simplified';
    out.add('external.enabled',
      `Prescribed external actions (P, M_p) apply to the Bishop kernel only. The primary `
      + `method is ${label}, which is reported WITHOUT them — the method comparison then `
      + 'mixes load cases. Switch the primary method to Bishop or disable external actions.');
  }

  return out.issues;
}

/** Ground struct for the core. */
export function groundFromInputs(inputs) {
  return {
    x_m: inputs.ground.vertices.map((v) => v.x),
    y_m: inputs.ground.vertices.map((v) => v.y),
  };
}

/** Circle struct for the core (fixed mode). */
export function circleFromInputs(inputs) {
  const c = inputs.circle;
  return {
    center_x_m: c.center_x,
    center_y_m: c.center_y,
    radius_m: c.radius,
    x_entry_m: c.x_entry,
    x_exit_m: c.x_exit,
  };
}

/**
 * Soil struct for the core: homogeneous fields, horizontal layers and an
 * optional hydrostatic water table — exactly what build_circular_slices
 * accepts.
 */
export function soilFromInputs(inputs) {
  const soil = inputs.soil;
  let struct;
  if (soil.type === 'layered') {
    struct = {
      layers: soil.layers.map((L) => ({
        top_y_m: L.top,
        bottom_y_m: L.bottom,
        gamma_kN_m3: L.gamma,
        c_kPa: L.c,
        phi_deg: L.phi,
        pore_pressure_kPa: L.u,
      })),
    };
  } else {
    struct = {
      gamma_kN_m3: soil.gamma,
      c_kPa: soil.c,
      phi_deg: soil.phi,
      pore_pressure_kPa: soil.u,
    };
  }
  if (soil.water?.enabled) {
    struct.water_table_y_m = soil.water.y;
    struct.water_unit_weight_kN_m3 = soil.water.gamma_w;
  }
  return struct;
}

/** Search settings for the core (search mode). */
export function searchSettingsFromInputs(inputs) {
  const s = inputs.search;
  const settings = {
    entry_x_m: s.entries.slice(),
    exit_x_m: s.exits.slice(),
    center_offsets_m: s.offsets.slice(),
    n_slices: inputs.slices.count,
    sliding_direction: inputs.slices.direction,
    method: inputs.method,
  };
  if (s.entry_bounds) settings.entry_bounds_m = [Math.min(...s.entry_bounds), Math.max(...s.entry_bounds)];
  if (s.exit_bounds) settings.exit_bounds_m = [Math.min(...s.exit_bounds), Math.max(...s.exit_bounds)];
  if (s.offset_bounds) settings.center_offset_bounds_m = [Math.min(...s.offset_bounds), Math.max(...s.offset_bounds)];
  if (s.adaptive?.enabled) {
    settings.max_refinement_levels = s.adaptive.max_levels;
    settings.refine_top_n = s.adaptive.top_n;
    settings.coordinate_tolerance_m = s.adaptive.coord_tol;
    settings.fos_tolerance = s.adaptive.fos_tol;
    settings.max_candidates = s.adaptive.max_candidates;
  }
  return settings;
}

/** External actions struct for analyze (or null). */
export function externalFromInputs(inputs) {
  if (!inputs.external?.enabled) return null;
  return { P: inputs.external.P, Mp: inputs.external.Mp };
}

/**
 * Run a full analysis from validated inputs.
 * Throws a GeoError (reference identifier/message) on core failures.
 *
 * @param {object} inputs structured inputs
 * @param {object} core object exposing the core functions
 * @returns {{kind:'fixed', analysis:object}|{kind:'search', search:object, analysis:object}}
 */
export function runAnalysis(inputs, core) {
  const ground = groundFromInputs(inputs);
  const soil = soilFromInputs(inputs);

  if (inputs.mode === 'fixed') {
    const circle = circleFromInputs(inputs);
    const analysis = core.analyze_circular_slip(
      ground, circle, soil, inputs.slices.count, inputs.slices.direction,
      externalFromInputs(inputs));
    return { kind: 'fixed', analysis };
  }

  const settings = searchSettingsFromInputs(inputs);
  const search = inputs.search.adaptive?.enabled
    ? core.search_critical_circular_fos_adaptive(ground, soil, settings)
    : core.search_critical_circular_fos(ground, soil, settings);
  const best = search.best_candidate;
  const circle = {
    center_x_m: best.center_x_m,
    center_y_m: best.center_y_m,
    radius_m: best.radius_m,
    x_entry_m: best.entry_x_m,
    x_exit_m: best.exit_x_m,
  };
  const analysis = core.analyze_circular_slip(
    ground, circle, soil, inputs.slices.count, inputs.slices.direction,
    externalFromInputs(inputs));
  return { kind: 'search', search, analysis, circle };
}


