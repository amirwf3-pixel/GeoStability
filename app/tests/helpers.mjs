// Shared helpers for the browser-core test suite.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import assert from 'node:assert/strict';

const here = dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = join(here, '..', '..');

export function loadJson(relativePath) {
  return JSON.parse(readFileSync(join(REPO_ROOT, relativePath), 'utf8'));
}

/**
 * Compare a number against an expected reference value with a relative and
 * absolute tolerance. Reference values from the independent Python
 * implementation are exact roots; the ported fixed-point iteration
 * converges to within its documented tolerance (1e-8), so FoS comparisons
 * use 1e-6 slack while direct geometric quantities use tight tolerances.
 */
export function assertClose(actual, expected, { rtol = 1e-9, atol = 1e-12, label = '' } = {}) {
  assert.equal(typeof actual, 'number', `${label}: actual must be a number`);
  assert.ok(Number.isFinite(actual), `${label}: actual must be finite, got ${actual}`);
  const tol = atol + rtol * Math.abs(expected);
  assert.ok(Math.abs(actual - expected) <= tol,
    `${label}: expected ${expected}, got ${actual} (tolerance ${tol})`);
}

export function assertArrayClose(actual, expected, opts = {}, label = '') {
  assert.ok(Array.isArray(actual), `${label}: actual must be an array`);
  assert.equal(actual.length, expected.length,
    `${label}: length ${actual.length} != ${expected.length}`);
  for (let i = 0; i < expected.length; i += 1) {
    assertClose(actual[i], expected[i], { ...opts, label: `${label}[${i}]` });
  }
}

/** Assert that fn throws a GeoError with the given identifier. */
export function assertGeoError(fn, identifier, label = '') {
  let caught = null;
  try {
    fn();
  } catch (err) {
    caught = err;
  }
  assert.ok(caught, `${label}: expected an error to be thrown`);
  assert.equal(caught.identifier, identifier,
    `${label}: expected identifier ${identifier}, got ${caught.identifier} (${caught.message})`);
}

/** FoS comparisons against independent exact-root references. */
export const FOS_TOL = { rtol: 1e-6, atol: 1e-9 };
/** Geometric array comparisons (identical formulas, FP rounding only). */
export const GEO_TOL = { rtol: 1e-9, atol: 1e-12 };
/** Octave parity: same iteration semantics, only libm rounding differs. */
export const PARITY_TOL = { rtol: 1e-9, atol: 1e-12 };
