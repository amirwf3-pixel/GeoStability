// One-click example presets (Quick Start).
//
// Every preset is plain, editable application input: loading a preset fills
// the forms and the user may change any value before running. The first is
// the recommended starting example; the published benchmark and the
// layered/water-table cases reproduce examples shipped with the Octave
// toolkit; the last demonstrates the bounded adaptive search.

export const PRESETS = [
  {
    id: 'basicslope',
    name: 'Basic slope — recommended first example',
    description: 'Simple homogeneous bench on a gentle slope with round, easy-to-read '
      + 'values (γ = 19 kN/m³, c′ = 5 kPa, φ′ = 25°), a fixed slip circle and 20 slices — '
      + 'the shortest path from opening the tool to a complete result. Example only, not '
      + 'a design recommendation.',
    inputs: {
      mode: 'fixed',
      ground: {
        vertices: [
          { x: 0, y: 0 },
          { x: 20, y: 0 },
          { x: 40, y: 10 },
          { x: 70, y: 10 },
        ],
      },
      circle: { x_entry: 20, x_exit: 36, center_x: 17 },
      soil: {
        type: 'homogeneous',
        gamma: 19,
        c: 5,
        phi: 25,
        u: 0,
        water: { enabled: false, y: 0, gamma_w: 9.81 },
      },
      slices: { count: 20, direction: -1 },
      method: 'bishop',
      external: { enabled: false, P: 0, Mp: 0 },
    },
  },
  {
    id: 'acads1a',
    name: 'ACADS 1(a) homogeneous slope',
    description: 'ACADS 1(a) as published in the Rocscience Slide2 Verification '
      + 'Manual (Problem #1): bench geometry, fixed published circle, c′ = 3 kPa, '
      + 'φ′ = 19.6°, γ = 20 kN/m³. Published Bishop FoS 0.987; GeoStability '
      + 'reproduces 0.987236 (0.024% difference). One published surface — not a '
      + 'search and not a design check.',
    inputs: {
      mode: 'fixed',
      ground: {
        vertices: [
          { x: 20, y: 25 },
          { x: 30, y: 25 },
          { x: 50, y: 35 },
          { x: 70, y: 35 },
        ],
      },
      circle: { x_entry: 30.027, x_exit: 51.7, center_x: 29.104 },
      soil: {
        type: 'homogeneous',
        gamma: 20,
        c: 3,
        phi: 19.6,
        u: 0,
        water: { enabled: false, y: 25, gamma_w: 9.81 },
      },
      slices: { count: 10, direction: -1 },
      method: 'bishop',
      external: { enabled: false, P: 0, Mp: 0 },
    },
  },
  {
    id: 'layered',
    name: 'Two-layer slope (horizontal stratigraphy)',
    description: 'Same bench geometry with an upper crust (18 kN/m³, c′ = 5 kPa, '
      + 'φ′ = 28°) over a weaker base (20 kN/m³, c′ = 3 kPa, φ′ = 19.6°).',
    inputs: {
      mode: 'fixed',
      ground: {
        vertices: [
          { x: 20, y: 25 },
          { x: 30, y: 25 },
          { x: 50, y: 35 },
          { x: 70, y: 35 },
        ],
      },
      circle: { x_entry: 30.027, x_exit: 51.7, center_x: 29.104 },
      soil: {
        type: 'layered',
        layers: [
          { top: 40, bottom: 28, gamma: 18, c: 5, phi: 28, u: 0 },
          { top: 28, bottom: 10, gamma: 20, c: 3, phi: 19.6, u: 0 },
        ],
        water: { enabled: false, y: 28, gamma_w: 9.81 },
      },
      slices: { count: 10, direction: -1 },
      method: 'bishop',
      external: { enabled: false, P: 0, Mp: 0 },
    },
  },
  {
    id: 'watertable',
    name: 'Slope with hydrostatic water table',
    description: 'Homogeneous slope (c′ = 3 kPa, φ′ = 25°) with a water table at '
      + 'elevation 30 m; hydrostatic pore pressure only — no seepage.',
    inputs: {
      mode: 'fixed',
      ground: {
        vertices: [
          { x: 0, y: 30 },
          { x: 20, y: 30 },
          { x: 60, y: 35 },
          { x: 80, y: 35 },
        ],
      },
      circle: { x_entry: 20, x_exit: 60, center_x: 35, center_y: 72.5, radius: 45.069390943299865 },
      soil: {
        type: 'homogeneous',
        gamma: 20,
        c: 3,
        phi: 25,
        u: 0,
        water: { enabled: true, y: 30, gamma_w: 9.81 },
      },
      slices: { count: 10, direction: -1 },
      method: 'bishop',
      external: { enabled: false, P: 0, Mp: 0 },
    },
  },
  {
    id: 'adaptivesearch',
    name: 'Bounded adaptive critical search',
    description: 'ACADS-style homogeneous slope analysed with the entry/exit/'
      + 'centre-offset grid search plus bounded adaptive refinement.',
    inputs: {
      mode: 'search',
      ground: {
        vertices: [
          { x: 20, y: 25 },
          { x: 30, y: 25 },
          { x: 50, y: 35 },
          { x: 70, y: 35 },
        ],
      },
      circle: null,
      soil: {
        type: 'homogeneous',
        gamma: 20,
        c: 3,
        phi: 19.6,
        u: 0,
        water: { enabled: false, y: 25, gamma_w: 9.81 },
      },
      slices: { count: 10, direction: -1 },
      method: 'bishop',
      external: { enabled: false, P: 0, Mp: 0 },
      search: {
        entries: [30, 31, 32],
        exits: [51, 52, 53],
        offsets: [20, 30, 40],
        entry_bounds: [28, 34],
        exit_bounds: [50, 56],
        offset_bounds: [15, 45],
        adaptive: {
          enabled: true,
          max_levels: 2,
          top_n: 1,
          coord_tol: 0.001,
          fos_tol: 0,
          max_candidates: 1000,
        },
      },
    },
  },
];

/** Default search settings used when no preset supplies them. */
export const DEFAULT_SEARCH = {
  entries: [30, 31, 32],
  exits: [51, 52, 53],
  offsets: [20, 30, 40],
  entry_bounds: [28, 34],
  exit_bounds: [50, 56],
  offset_bounds: [15, 45],
  adaptive: {
    enabled: true,
    max_levels: 2,
    top_n: 3,
    coord_tol: 0.05,
    fos_tol: 1e-4,
    max_candidates: 2000,
  },
};

/** Default (untouched) application inputs. */
export function defaultInputs() {
  const inputs = {
    mode: 'fixed',
    ground: {
      vertices: [
        { x: 20, y: 25 },
        { x: 30, y: 25 },
        { x: 50, y: 35 },
        { x: 70, y: 35 },
      ],
    },
    circle: { x_entry: 30.027, x_exit: 51.7, center_x: 29.104 },
    soil: {
      type: 'homogeneous',
      gamma: 20,
      c: 3,
      phi: 19.6,
      u: 0,
      water: { enabled: false, y: 25, gamma_w: 9.81 },
    },
    slices: { count: 10, direction: -1 },
    method: 'bishop',
    external: { enabled: false, P: 0, Mp: 0 },
    search: structuredClone(DEFAULT_SEARCH),
  };
  return deriveAcadsCircle(inputs);
}

/**
 * Deep-clone a preset's inputs and complete derived fields.
 * @param {string} presetId
 * @returns {object|null}
 */
export function inputsFromPreset(presetId) {
  const preset = PRESETS.find((p) => p.id === presetId);
  if (!preset) return null;
  const inputs = structuredClone(preset.inputs);
  if (inputs.mode === 'fixed' &&
      (!('center_y' in inputs.circle) || !('radius' in inputs.circle))) {
    inputs.circle = { ...inputs.circle };
    deriveAcadsCircle(inputs);
  }
  if (!inputs.search) inputs.search = structuredClone(DEFAULT_SEARCH);
  if (!inputs.external) inputs.external = { enabled: false, P: 0, Mp: 0 };
  return inputs;
}

/** Derive centre y and radius from entry/exit/centre x using the ground profile. */
export function deriveAcadsCircle(inputs) {
  const ground = inputs.ground.vertices;
  const at = (x) => {
    for (let i = 0; i < ground.length - 1; i += 1) {
      const a = ground[i];
      const b = ground[i + 1];
      if (x >= a.x && x <= b.x) {
        if (b.x === a.x) return a.y;
        const t = (x - a.x) / (b.x - a.x);
        return a.y + t * (b.y - a.y);
      }
    }
    return NaN;
  };
  const { x_entry, x_exit, center_x } = inputs.circle;
  const y_entry = at(x_entry);
  const y_exit = at(x_exit);
  const center_y = ((x_exit - center_x) ** 2 + y_exit ** 2
    - (x_entry - center_x) ** 2 - y_entry ** 2) / (2 * (y_exit - y_entry));
  const radius = Math.hypot(x_entry - center_x, y_entry - center_y);
  inputs.circle = { x_entry, x_exit, center_x, center_y, radius };
  return inputs;
}
