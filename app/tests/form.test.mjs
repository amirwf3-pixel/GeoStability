// Frontend form tests: DOM round-trips, inline validation, presets.

import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { setupDom } from './dom-setup.mjs';

let form;
let core;
let dom;

before(async () => {
  dom = setupDom();
  form = await import('../js/ui/form.js');
  core = await import('../js/core/index.js');
  form.initForm();
});

test('writeForm/readForm round-trip preserves default inputs', () => {
  const inputs = core.defaultInputs();
  form.writeForm(inputs);
  const read = form.readForm();
  assert.deepEqual(read.ground, inputs.ground);
  assert.equal(read.circle.x_entry, inputs.circle.x_entry);
  assert.equal(read.circle.center_y, inputs.circle.center_y);
  assert.equal(read.soil.type, 'homogeneous');
  assert.equal(read.soil.gamma, inputs.soil.gamma);
  assert.equal(read.slices.count, inputs.slices.count);
  assert.equal(read.slices.direction, inputs.slices.direction);
  assert.equal(read.method, inputs.method);
  assert.equal(read.mode, 'fixed');
});

test('round-trip preserves presets (layered, water, search)', () => {
  for (const id of ['layered', 'watertable', 'adaptivesearch']) {
    const inputs = core.inputsFromPreset(id);
    form.writeForm(inputs);
    const read = form.readForm();
    assert.equal(read.mode, inputs.mode, id);
    assert.equal(read.soil.type, inputs.soil.type, id);
    if (inputs.soil.type === 'layered') {
      assert.deepEqual(read.soil.layers, inputs.soil.layers, id);
    }
    assert.equal(read.soil.water.enabled, inputs.soil.water.enabled, id);
    if (inputs.mode === 'search') {
      assert.deepEqual(read.search.entries, inputs.search.entries, id);
      assert.deepEqual(read.search.offsets, inputs.search.offsets, id);
      assert.equal(read.search.adaptive.enabled, inputs.search.adaptive.enabled, id);
      assert.equal(read.search.adaptive.max_levels, inputs.search.adaptive.max_levels, id);
    }
  }
});

test('loadPresetIntoForm fills every field and validates cleanly', () => {
  const inputs = form.loadPresetIntoForm('acads1a');
  assert.ok(inputs);
  const issues = form.validateForm({ showSummary: true });
  assert.deepEqual(issues, [], JSON.stringify(issues, null, 2));
  assert.ok(document.getElementById('error-summary').hidden);
});

test('invalid entries render inline errors and an accessible summary', () => {
  form.loadPresetIntoForm('acads1a');
  // Break phi.
  document.getElementById('soil-phi').value = '95';
  const issues = form.validateForm({ showSummary: true });
  assert.ok(issues.some((i) => i.path === 'soil.phi'));
  const phiInput = document.getElementById('soil-phi');
  assert.equal(phiInput.getAttribute('aria-invalid'), 'true');
  const err = document.getElementById('error-soil-phi');
  assert.equal(err.hidden, false);
  assert.match(err.textContent, /0 ≤ φ′ < 90/);
  const summary = document.getElementById('error-summary');
  assert.equal(summary.hidden, false);
  assert.equal(summary.getAttribute('role'), 'alert');
  assert.ok(document.getElementById('error-summary-list').children.length >= 1);
});

test('ground row editing is reflected and validated', () => {
  form.loadPresetIntoForm('acads1a');
  const rows = document.querySelectorAll('#ground-rows tr');
  assert.equal(rows.length, 4);
  // Duplicate an x value.
  rows[2].querySelector('[data-field="x"]').value = '30';
  const issues = form.validateForm({ showSummary: false });
  assert.ok(issues.some((i) => i.path.startsWith('ground.vertices')),
    JSON.stringify(issues));
  assert.equal(document.getElementById('error-ground').hidden, false);
});

test('add/remove ground vertices keeps at least two rows', () => {
  form.loadPresetIntoForm('acads1a');
  document.getElementById('ground-add').click();
  assert.equal(document.querySelectorAll('#ground-rows tr').length, 5);
  document.getElementById('ground-remove').click();
  document.getElementById('ground-remove').click();
  document.getElementById('ground-remove').click();
  assert.equal(document.querySelectorAll('#ground-rows tr').length, 2);
  document.getElementById('ground-remove').click();
  assert.equal(document.querySelectorAll('#ground-rows tr').length, 2,
    'remove is disabled at the minimum');
});

test('re-derive circle recomputes centre y and radius from the profile', () => {
  form.loadPresetIntoForm('acads1a');
  const cy = document.getElementById('circle-cy');
  const r = document.getElementById('circle-r');
  cy.value = '999';
  r.value = '1';
  const circle = form.rederiveCircle();
  assert.ok(circle);
  assert.notEqual(Number(cy.value), 999);
  assert.ok(Number(r.value) > 20);
  const issues = form.validateForm({ showSummary: false });
  assert.deepEqual(issues.filter((i) => i.path.startsWith('circle')), []);
});

test('conditional blocks follow mode and option toggles', () => {
  form.loadPresetIntoForm('acads1a');
  form.syncConditionalBlocks();
  assert.equal(document.getElementById('circle-block').hidden, false);
  assert.equal(document.getElementById('search-settings-block').hidden, true);

  const searchRadio = document.querySelector('input[name="mode"][value="search"]');
  searchRadio.checked = true;
  form.syncConditionalBlocks();
  assert.equal(document.getElementById('circle-block').hidden, true);
  assert.equal(document.getElementById('search-settings-block').hidden, false);

  document.getElementById('water-enabled').checked = true;
  form.syncConditionalBlocks();
  assert.equal(document.getElementById('water-fields').hidden, false);

  document.getElementById('adaptive-enabled').checked = false;
  form.syncConditionalBlocks();
  assert.equal(document.getElementById('adaptive-fields').style.display, 'none');
});

test('runFromForm computes the ACADS benchmark end to end', () => {
  form.loadPresetIntoForm('acads1a');
  const { inputs, outcome } = form.runFromForm(core);
  assert.equal(outcome.kind, 'fixed');
  assert.ok(Math.abs(outcome.analysis.bishop.factor_of_safety - 0.9872363793) < 1e-6);
  assert.equal(inputs.slices.count, 10);
});

test('runFromForm refuses invalid input with issue details', () => {
  form.loadPresetIntoForm('acads1a');
  document.getElementById('slice-count').value = '1';
  assert.throws(() => form.runFromForm(core), (err) => {
    assert.ok(Array.isArray(err.validationIssues));
    assert.ok(err.validationIssues.some((i) => i.path === 'slices.count'));
    return true;
  });
});

test('basic slope example fills every field and validates cleanly', () => {
  const inputs = form.loadPresetIntoForm('basicslope');
  assert.ok(inputs);
  assert.equal(document.getElementById('circle-entry').value, '20');
  assert.equal(document.getElementById('circle-exit').value, '36');
  assert.ok(document.getElementById('circle-r').value.length > 0,
    'derived radius is written');
  const issues = form.validateForm({ showSummary: true });
  assert.deepEqual(issues, [], JSON.stringify(issues, null, 2));
  const read = form.readForm();
  assert.equal(read.soil.gamma, 19);
  assert.equal(read.slices.count, 20);
  assert.equal(read.mode, 'fixed');
});

test('readForm keeps well-formed search settings in fixed mode', () => {
  form.loadPresetIntoForm('acads1a');
  const read = form.readForm();
  assert.ok(read.search, 'search settings are present for preset comparison');
  const preset = core.inputsFromPreset('acads1a');
  assert.deepEqual(read.search.entries, preset.search.entries);
  assert.deepEqual(read.search.adaptive, preset.search.adaptive);
});

test('re-derive rejects a horizontal entry–exit chord with an explanation', () => {
  form.loadPresetIntoForm('basicslope');
  // Entry and exit both on the flat left segment (y = 0 for x in [0, 20]).
  document.getElementById('circle-entry').value = '5';
  document.getElementById('circle-exit').value = '15';
  document.getElementById('circle-cx').value = '10';
  const cyBefore = document.getElementById('circle-cy').value;
  const result = form.rederiveCircle();
  assert.ok(result && typeof result.error === 'string', 'returns an error object');
  assert.match(result.error, /same ground elevation/);
  assert.match(result.error, /manually/, 'tells the user how to proceed');
  // The failed derivation leaves the existing centre y untouched.
  assert.equal(document.getElementById('circle-cy').value, cyBefore);
});

test('switching to layered soil seeds a contiguous default profile once', () => {
  form.loadPresetIntoForm('acads1a');
  // Simulate a fresh layered table (earlier round-trip tests may have left rows).
  document.getElementById('layer-rows').innerHTML = '';
  assert.equal(document.querySelectorAll('#layer-rows tr').length, 0,
    'layered table starts empty');
  const layeredRadio = document.querySelector('input[name="soil-type"][value="layered"]');
  layeredRadio.checked = true;
  layeredRadio.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  let rows = document.querySelectorAll('#layer-rows tr');
  assert.equal(rows.length, 2, 'seeded a two-layer profile');
  let read = form.readForm();
  assert.deepEqual(core.validateInputs(read), [], 'seed validates');
  assert.equal(read.soil.layers[0].bottom, read.soil.layers[1].top,
    'seeded layers are contiguous');
  const seededTop = rows[0].querySelector('[data-field="top"]').value;
  // Switch away and back: the user's (seeded) layers are preserved, not reseeded.
  const homRadio = document.querySelector('input[name="soil-type"][value="homogeneous"]');
  homRadio.checked = true;
  homRadio.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  layeredRadio.checked = true;
  layeredRadio.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  rows = document.querySelectorAll('#layer-rows tr');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].querySelector('[data-field="top"]').value, seededTop,
    'existing rows are not overwritten on re-switch');
});
