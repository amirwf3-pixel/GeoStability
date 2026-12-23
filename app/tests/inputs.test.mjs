// Structured-input validation, presets, and end-to-end runAnalysis tests.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateInputs, parseNumberList, formatNumberList,
  groundFromInputs, soilFromInputs, circleFromInputs, searchSettingsFromInputs,
  runAnalysis, LIMITS,
} from '../js/core/inputs.js';
import {
  PRESETS, defaultInputs, inputsFromPreset, deriveAcadsCircle,
} from '../js/core/presets.js';
import * as core from '../js/core/index.js';
import { assertClose, FOS_TOL } from './helpers.mjs';

function freshInputs() {
  return inputsFromPreset('acads1a');
}

test('number list parsing accepts commas, spaces and semicolons', () => {
  assert.deepEqual(parseNumberList('30, 31 32;33').values, [30, 31, 32, 33]);
  const bad = parseNumberList('30, abc, 1x');
  assert.deepEqual(bad.values, [30]);
  assert.deepEqual(bad.invalid, ['abc', '1x']);
  assert.equal(formatNumberList([30, 31.5]), '30, 31.5');
});

test('default inputs are valid', () => {
  const issues = validateInputs(defaultInputs());
  assert.deepEqual(issues, [], JSON.stringify(issues, null, 2));
});

test('every preset produces valid, runnable inputs', () => {
  for (const preset of PRESETS) {
    const inputs = inputsFromPreset(preset.id);
    assert.ok(inputs, `${preset.id}: preset resolves`);
    const issues = validateInputs(inputs);
    assert.deepEqual(issues, [],
      `${preset.id}: ${JSON.stringify(issues, null, 2)}`);
    const run = runAnalysis(inputs, core);
    assert.ok(run.analysis.bishop.factor_of_safety > 0,
      `${preset.id}: positive FoS`);
    assert.ok(Number.isFinite(run.analysis.bishop.factor_of_safety));
  }
});

test('ACADS preset reproduces the benchmark factor of safety', () => {
  const inputs = inputsFromPreset('acads1a');
  const run = runAnalysis(inputs, core);
  assert.equal(run.kind, 'fixed');
  assertClose(run.analysis.bishop.factor_of_safety, 0.9872363793,
    FOS_TOL, 'acads preset');
  // Published circle values from the example derivation.
  assertClose(inputs.circle.center_y, 55.52756745356232,
    { rtol: 1e-12, atol: 1e-12 }, 'centre y');
  assertClose(inputs.circle.radius, 30.52802387251018,
    { rtol: 1e-12, atol: 1e-12 }, 'radius');
});

test('adaptive search preset runs and refines', () => {
  const inputs = inputsFromPreset('adaptivesearch');
  const run = runAnalysis(inputs, core);
  assert.equal(run.kind, 'search');
  assert.ok(run.search.refinement_levels_completed >= 1);
  assert.ok(run.analysis.bishop.factor_of_safety > 0);
  assert.ok(run.search.minimum_sampled_factor_of_safety <=
    run.search.initial_minimum_sampled_factor_of_safety + 1e-12);
});

test('preset values are fully editable and revalidated', () => {
  const inputs = inputsFromPreset('layered');
  // Edit a vertex outside the circle span: the circle stays valid.
  inputs.ground.vertices[0] = { x: 18, y: 26 };
  inputs.slices.count = 16;
  inputs.soil.layers[0].phi = 30;
  inputs.method = 'fellenius';
  assert.deepEqual(validateInputs(inputs), []);
  const run = runAnalysis(inputs, core);
  assert.equal(run.analysis.fellenius.method, 'Ordinary/Fellenius');
  assert.ok(run.analysis.fellenius.factor_of_safety > 0);
});

test('editing the profile under the circle is flagged for re-derivation', () => {
  const inputs = inputsFromPreset('acads1a');
  inputs.ground.vertices[2] = { x: 50, y: 36 };
  const issues = validateInputs(inputs);
  assert.ok(issues.some((i) => i.path.startsWith('circle')),
    `expected circle issue, got ${JSON.stringify(issues)}`);
  // Re-deriving restores a consistent circle for the edited profile.
  deriveAcadsCircle(inputs);
  assert.deepEqual(validateInputs(inputs), []);
  const run = runAnalysis(inputs, core);
  assert.ok(run.analysis.bishop.factor_of_safety > 0);
});

test('invalid inputs produce field-level issues, not silent acceptance', () => {
  const inputs = freshInputs();

  const badGround = structuredClone(inputs);
  badGround.ground.vertices = [{ x: 0, y: 0 }, { x: 0, y: 5 }];
  let issues = validateInputs(badGround);
  assert.ok(issues.some((i) => i.path.startsWith('ground')),
    'duplicate x flagged');

  const badPhi = structuredClone(inputs);
  badPhi.soil.phi = 95;
  issues = validateInputs(badPhi);
  assert.ok(issues.some((i) => i.path === 'soil.phi'), 'phi range flagged');

  const badSlices = structuredClone(inputs);
  badSlices.slices.count = 1;
  issues = validateInputs(badSlices);
  assert.ok(issues.some((i) => i.path === 'slices.count'), 'slice min flagged');

  const bigSlices = structuredClone(inputs);
  bigSlices.slices.count = LIMITS.slice_count_max + 1;
  issues = validateInputs(bigSlices);
  assert.ok(issues.some((i) => i.path === 'slices.count'), 'slice max flagged');

  const badWater = structuredClone(inputs);
  badWater.soil.water = { enabled: true, y: 40, gamma_w: 9.81 };
  issues = validateInputs(badWater);
  assert.ok(issues.some((i) => i.path === 'soil.water.y'),
    'water above ground flagged');

  const badLayer = structuredClone(inputs);
  badLayer.soil = {
    type: 'layered',
    layers: [
      { top: 40, bottom: 30, gamma: 18, c: 5, phi: 28, u: 0 },
      { top: 29, bottom: 10, gamma: 20, c: 3, phi: 19.6, u: 0 },
    ],
    water: { enabled: false, y: 28, gamma_w: 9.81 },
  };
  issues = validateInputs(badLayer);
  assert.ok(issues.some((i) => i.message.includes('no gaps')),
    'layer continuity flagged');

  const badSearch = structuredClone(inputs);
  badSearch.mode = 'search';
  badSearch.search.entries = [30, 30];
  issues = validateInputs(badSearch);
  assert.ok(issues.some((i) => i.path === 'search.entries'),
    'duplicate grid value flagged');

  const badPairs = structuredClone(inputs);
  badPairs.mode = 'search';
  badPairs.search.entries = [55, 60];
  badPairs.search.exits = [40, 45];
  issues = validateInputs(badPairs);
  assert.ok(issues.some((i) => i.message.includes('greater than every entry')),
    'entry/exit ordering flagged');

  const badBudget = structuredClone(inputs);
  badBudget.mode = 'search';
  badBudget.search.adaptive.max_candidates = 8;
  issues = validateInputs(badBudget);
  assert.ok(issues.some((i) => i.path === 'search.adaptive.max_candidates'),
    'candidate budget flagged');
});

test('external actions validate ranges', () => {
  const inputs = freshInputs();
  inputs.external = { enabled: true, P: -5, Mp: 0 };
  const issues = validateInputs(inputs);
  assert.ok(issues.some((i) => i.path === 'external.P'));

  inputs.external = { enabled: true, P: 10, Mp: 2 };
  assert.deepEqual(validateInputs(inputs), []);
  const run = runAnalysis(inputs, core);
  assert.equal(run.analysis.external_actions_applied, true);
  assert.ok(run.analysis.bishop.slices.surface_load_vertical_kN_per_m
    .every((v) => v > 0));
});

test('core converters produce reference-shaped structures', () => {
  const inputs = freshInputs();
  const ground = groundFromInputs(inputs);
  assert.deepEqual(ground.x_m, [20, 30, 50, 70]);
  const soil = soilFromInputs(inputs);
  assert.equal(soil.gamma_kN_m3, 20);
  assert.ok(!('layers' in soil));
  const circle = circleFromInputs(inputs);
  assert.equal(circle.x_entry_m, 30.027);

  const layered = inputsFromPreset('layered');
  const layeredSoil = soilFromInputs(layered);
  assert.equal(layeredSoil.layers.length, 2);
  assert.equal(layeredSoil.layers[0].top_y_m, 40);

  const searchInputs = inputsFromPreset('adaptivesearch');
  const settings = searchSettingsFromInputs(searchInputs);
  assert.equal(settings.method, 'bishop');
  assert.equal(settings.max_refinement_levels, 2);
  assert.deepEqual(settings.entry_bounds_m, [28, 34]);
});

test('advisoryWarnings stays silent on valid unambiguous inputs', () => {
  const inputs = core.defaultInputs();
  assert.deepEqual(core.advisoryWarnings(inputs), []);
  const external = { ...inputs, external: { enabled: true, P: 10, Mp: 2 } };
  assert.deepEqual(core.advisoryWarnings(external), [],
    'Bishop + external actions is unambiguous');
});

test('advisoryWarnings flags a water table overriding prescribed pore pressure', () => {
  const inputs = core.defaultInputs();
  inputs.soil.water = { enabled: true, y: 25, gamma_w: 9.81 };
  inputs.soil.u = 4;
  const warnings = core.advisoryWarnings(inputs);
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0].path, 'soil.u');
  assert.match(warnings[0].message, /ignored/);
  assert.match(warnings[0].message, /water table/i);
});

test('advisoryWarnings flags layered pore pressure under an active water table', () => {
  const inputs = core.inputsFromPreset('layered');
  inputs.soil.water = { enabled: true, y: 28, gamma_w: 9.81 };
  inputs.soil.layers[1].u = 6;
  const warnings = core.advisoryWarnings(inputs);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0].message, /layer 2/);
});

test('advisoryWarnings flags external actions with a non-Bishop primary method', () => {
  const inputs = core.defaultInputs();
  inputs.external = { enabled: true, P: 10, Mp: 2 };
  inputs.method = 'fellenius';
  const warnings = core.advisoryWarnings(inputs);
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0].path, 'external.enabled');
  assert.match(warnings[0].message, /Bishop kernel only/);
  assert.match(warnings[0].message, /mixes load cases/);
  inputs.method = 'janbu';
  assert.equal(core.advisoryWarnings(inputs).length, 1);
});

test('basic slope example is a valid, runnable starting point', () => {
  const inputs = inputsFromPreset('basicslope');
  assert.ok(inputs, 'basicslope resolves');
  assert.deepEqual(validateInputs(inputs), []);
  const run = runAnalysis(inputs, core);
  const fos = run.analysis.bishop.factor_of_safety;
  assert.ok(Number.isFinite(fos) && fos > 1,
    `gentle benchmark slope should be stable-ish, got ${fos}`);
  // Round-number inputs as advertised in the example description.
  assert.equal(inputs.soil.gamma, 19);
  assert.equal(inputs.soil.c, 5);
  assert.equal(inputs.soil.phi, 25);
  assert.equal(inputs.slices.count, 20);
});

test('validation rejects NaN, Infinity, missing and negative values', () => {
  const cases = [
    ['NaN gamma', (i) => { i.soil.gamma = NaN; }, 'soil.gamma'],
    ['Infinity gamma', (i) => { i.soil.gamma = Infinity; }, 'soil.gamma'],
    ['Infinity phi', (i) => { i.soil.phi = Infinity; }, 'soil.phi'],
    ['NaN ground x', (i) => { i.ground.vertices[0].x = NaN; }, 'ground.vertices.0'],
    ['Infinity ground y', (i) => { i.ground.vertices[0].y = Infinity; }, 'ground.vertices.0'],
    ['NaN circle entry', (i) => { i.circle.x_entry = NaN; }, 'circle.x_entry'],
    ['negative slices', (i) => { i.slices.count = -5; }, 'slices.count'],
    ['zero slices', (i) => { i.slices.count = 0; }, 'slices.count'],
    ['missing soil', (i) => { i.soil = undefined; }, null],
  ];
  for (const [name, mutate, expectedPath] of cases) {
    const inputs = defaultInputs();
    mutate(inputs);
    const issues = validateInputs(inputs);
    assert.ok(issues.length > 0, `${name}: must be rejected`);
    if (expectedPath) {
      assert.ok(issues.some((x) => x.path === expectedPath),
        `${name}: expected path ${expectedPath}, got ${issues.map((x) => x.path).join(',')}`);
    }
    assert.ok(issues.every((x) => x.message && x.message.length > 10),
      `${name}: messages must be actionable`);
  }
  // Non-finite search grid values.
  const search = inputsFromPreset('adaptivesearch');
  search.search.entries = [30, Infinity];
  assert.ok(validateInputs(search).some((x) => x.path === 'search.entries'));
});

test('numerical edge cases run without silent garbage', () => {
  // Zero cohesion and zero friction both run and stay monotone.
  const base = defaultInputs();
  const noC = defaultInputs(); noC.soil.c = 0;
  const noPhi = defaultInputs(); noPhi.soil.phi = 0;
  const fb = runAnalysis(base, core).analysis.bishop.factor_of_safety;
  const fc = runAnalysis(noC, core).analysis.bishop.factor_of_safety;
  const fp = runAnalysis(noPhi, core).analysis.bishop.factor_of_safety;
  for (const [name, v] of [['base', fb], ['c=0', fc], ['phi=0', fp]]) {
    assert.ok(Number.isFinite(v) && v > 0, `${name}: finite positive FoS, got ${v}`);
  }
  assert.ok(fc <= fb + 1e-12, 'c=0 must not exceed c>0');
  assert.ok(fp <= fb + 1e-12, 'phi=0 must not exceed phi>0');
  // Thin layer (0.01 m) inserted while preserving contiguity and coverage.
  const thin = inputsFromPreset('layered');
  const [l0, l1] = thin.soil.layers;
  const originalBottom = l1.bottom;
  thin.soil.layers.splice(1, 1,
    { top: l0.bottom, bottom: l0.bottom - 0.01,
      gamma: l1.gamma, c: l1.c, phi: l1.phi, u: l1.u },
    { top: l0.bottom - 0.01, bottom: originalBottom,
      gamma: l1.gamma, c: l1.c, phi: l1.phi, u: l1.u });
  assert.deepEqual(validateInputs(thin), [], 'thin-layer profile stays valid');
  const thinFos = runAnalysis(thin, core).analysis.bishop.factor_of_safety;
  assert.ok(Number.isFinite(thinFos) && thinFos > 0, 'thin layer runs');
  // Maximum slice count is accepted (501 boundaries after vertex insertion).
  const many = defaultInputs();
  many.slices.count = 500;
  const run = runAnalysis(many, core);
  assert.ok(run.analysis.model.slice_count >= 500);
});

test('water table bounds follow the ground profile', () => {
  // ACADS profile: lowest ground elevation is 25 m.
  const above = defaultInputs();
  above.soil.water = { enabled: true, y: 26, gamma_w: 9.81 };
  const issues = validateInputs(above);
  assert.ok(issues.some((x) => x.path === 'soil.water.y'),
    'water above the lowest ground elevation is rejected');
  const atBound = defaultInputs();
  atBound.soil.water = { enabled: true, y: 25, gamma_w: 9.81 };
  assert.deepEqual(validateInputs(atBound), [], 'water at bound is accepted');
  const badGamma = defaultInputs();
  badGamma.soil.water = { enabled: true, y: 25, gamma_w: 30 };
  assert.ok(validateInputs(badGamma).some((x) => x.path === 'soil.water.gamma_w'));
});

test('review corrections: documented ranges match validation behaviour', () => {
  // Basic slope example pins the documented example result (1.5773).
  const bs = inputsFromPreset('basicslope');
  const fos = runAnalysis(bs, core).analysis.bishop.factor_of_safety;
  assertClose(fos, 1.577255530143824, FOS_TOL, 'basic slope Bishop FoS');

  // Cleared adaptive fields are rejected — they do NOT fall back to defaults.
  const blank = inputsFromPreset('adaptivesearch');
  blank.search.adaptive.max_levels = NaN;
  assert.ok(validateInputs(blank)
    .some((i) => i.path === 'search.adaptive.max_levels'),
  'blank adaptive level must be a validation error, not a silent default');

  // Coordinate tolerance must be strictly positive (0 is rejected).
  const tol0 = inputsFromPreset('adaptivesearch');
  tol0.search.adaptive.coord_tol = 0;
  assert.ok(validateInputs(tol0)
    .some((i) => i.path === 'search.adaptive.coord_tol'));

  // Grid list ORDER does not matter — unique values are accepted unsorted
  // (documents the actual rule: uniqueness + every exit > every entry).
  const unsorted = inputsFromPreset('adaptivesearch');
  unsorted.search.entries = [34, 30, 32];
  assert.deepEqual(validateInputs(unsorted), [],
    'unsorted but unique grid values are valid');

  // External moment validation message carries the UI unit (kN·m/m).
  const ext = defaultInputs();
  ext.external = { enabled: true, P: 10, Mp: 2e6 };
  const issue = validateInputs(ext).find((i) => i.path === 'external.Mp');
  assert.ok(issue, 'out-of-range Mp is rejected');
  assert.match(issue.message, /kN·m\/m/,
    'message unit must match the field label (kN·m/m)');
});

test('preset descriptions match the actual configuration', () => {
  // ACADS 1(a): published values cited in the description must be the inputs.
  const acads = inputsFromPreset('acads1a');
  const acadsDesc = PRESETS.find((p) => p.id === 'acads1a').description;
  assert.equal(acads.soil.c, 3);
  assert.equal(acads.soil.phi, 19.6);
  assert.equal(acads.soil.gamma, 20);
  assert.match(acadsDesc, /0\.987/, 'published FoS quoted');
  assert.match(acadsDesc, /0\.987236/, 'calculated FoS quoted');
  assert.match(acadsDesc, /Slide2 Verification/, 'source named precisely');
  assert.match(acadsDesc, /not a\s+search and not a design check/,
    'scope of the benchmark is explicit');
  // Calculated value actually matches the quoted number.
  const fos = runAnalysis(acads, core).analysis.bishop.factor_of_safety;
  assertClose(fos, 0.987236382, { rtol: 1e-9, atol: 1e-9 },
    'quoted calculated FoS');

  // Basic Slope: round values cited in the description must be the inputs.
  const basic = inputsFromPreset('basicslope');
  const basicDesc = PRESETS.find((p) => p.id === 'basicslope').description;
  assert.equal(basic.soil.gamma, 19);
  assert.equal(basic.soil.c, 5);
  assert.equal(basic.soil.phi, 25);
  assert.equal(basic.slices.count, 20);
  assert.match(basicDesc, /γ = 19 kN\/m³/);
  assert.match(basicDesc, /Example only, not\s+a design recommendation|not\s+a design recommendation/);
  assert.notEqual(basicDesc, acadsDesc, 'Basic slope is distinct from ACADS 1(a)');

  // Groundwater: cited c′, φ′ and water elevation match the inputs.
  const wt = inputsFromPreset('watertable');
  const wtDesc = PRESETS.find((p) => p.id === 'watertable').description;
  assert.equal(wt.soil.c, 3);
  assert.equal(wt.soil.phi, 25);
  assert.equal(wt.soil.water.y, 30);
  assert.match(wtDesc, /water table at\s+elevation 30 m/);
  assert.match(wtDesc, /no seepage/, 'hydrostatic-only scope stated');

  // Layered: cited crust/base properties match the layer rows.
  const lay = inputsFromPreset('layered');
  const layDesc = PRESETS.find((p) => p.id === 'layered').description;
  assert.equal(lay.soil.layers[0].gamma, 18);
  assert.equal(lay.soil.layers[0].c, 5);
  assert.equal(lay.soil.layers[0].phi, 28);
  assert.equal(lay.soil.layers[1].gamma, 20);
  assert.equal(lay.soil.layers[1].c, 3);
  assert.equal(lay.soil.layers[1].phi, 19.6);
  assert.match(layDesc, /18 kN\/m³.*φ′ = 28°.*20 kN\/m³/s);

  // Search example is a search configuration.
  const adv = inputsFromPreset('adaptivesearch');
  assert.equal(adv.mode, 'search');
  assert.ok(adv.search.adaptive.enabled);
});

test('adaptive refinement accepts the zero-refinement boundary (levels = 0)', () => {
  const inputs = inputsFromPreset('adaptivesearch');
  inputs.search.adaptive.max_levels = 0;
  assert.deepEqual(validateInputs(inputs), [],
    'levels=0 is a valid bounded no-refinement configuration');
  const run = runAnalysis(inputs, core);
  assert.ok(Number.isFinite(run.search.minimum_sampled_factor_of_safety));
  assert.equal(run.search.refinement_levels_completed, 0);
});
