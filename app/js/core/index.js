// Core barrel: numerical port of the verified Octave toolkit.
// Everything here mirrors src/*.m; see each module for the source file.

export { GeoError, geoError } from './errors.js';
export { build_circular_slices } from './geometry.js';
export { fellenius_fos, bishop_simplified_fos, janbu_simplified_fos } from './kernels.js';
export {
  search_circular_fos,
  search_critical_circular_fos,
  search_critical_circular_fos_adaptive,
} from './search.js';
export {
  analyze_circular_slip,
  apply_prescribed_external_actions,
} from './analyze.js';
export {
  validateInputs, advisoryWarnings, parseNumberList, formatNumberList,
  groundFromInputs, circleFromInputs, soilFromInputs,
  searchSettingsFromInputs, externalFromInputs, runAnalysis,
  LIMITS,
} from './inputs.js';
export { PRESETS, DEFAULT_SEARCH, defaultInputs, inputsFromPreset, deriveAcadsCircle } from './presets.js';

export const APP_CORE_VERSION = '0.2.0';
