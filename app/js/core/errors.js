// GeoError: mirrors MATLAB identifiers (GeoStability:*) so browser-side
// validation reports exactly the conditions checked by the Octave core.

export class GeoError extends Error {
  /**
   * @param {string} identifier e.g. 'GeoStability:InvalidGround'
   * @param {string} message   exact message emitted by the reference core
   */
  constructor(identifier, message) {
    super(message);
    this.name = 'GeoError';
    this.identifier = identifier;
  }
}

/** Throw a GeoError with a printf-style message (only %s / %d used by the core). */
export function geoError(identifier, message, ...args) {
  if (args.length === 0) {
    throw new GeoError(identifier, message);
  }
  let i = 0;
  const formatted = message.replace(/%s|%d/g, () => String(args[i++]));
  throw new GeoError(identifier, formatted);
}
