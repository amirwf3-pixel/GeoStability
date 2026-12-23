// Full application integration test in jsdom: boot the real index.html,
// walk the wizard, run an analysis, inspect rendered results, and exercise
// the stale-result, preset-confirm, reset, import, and advisory flows.

import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { setupDom, waitUntil } from './dom-setup.mjs';

let dom;

before(async () => {
  dom = setupDom();
  // jsdom does not implement scrolling helpers used for focus management.
  dom.window.scrollTo = () => {};
  dom.window.Element.prototype.scrollIntoView = () => {};
  await import('../js/ui/app.js');
  // The app may wait for DOMContentLoaded.
  await waitUntil(() => document.getElementById('app-version').textContent.includes('core'),
    { label: 'app boot' });
});

function panel(n) {
  return document.querySelector(`.step-panel[data-panel="${n}"]`);
}

function change(id) {
  document.getElementById(id)
    .dispatchEvent(new dom.window.Event('change', { bubbles: true }));
}

test('app boots on step 1 with defaults and correct chrome', () => {
  assert.match(document.getElementById('app-version').textContent, /core v\d+\.\d+\.\d+/);
  assert.equal(panel(1).hidden, false);
  assert.equal(panel(4).hidden, true);
  assert.equal(document.querySelectorAll('#ground-rows tr').length, 4);
  assert.equal(document.querySelector('.step-link[aria-current="step"]').dataset.step, '1');
  assert.match(document.title, /GeoStability Workbench/);
  // M4: assets referenced exactly once each.
  const html = document.documentElement.outerHTML;
  assert.equal((html.match(/vendor\/jspdf\.umd\.min\.js/g) || []).length, 1);
  assert.equal((html.match(/favicon\.svg/g) || []).length, 1);
  // New controls present.
  assert.ok(document.getElementById('btn-reset'));
  assert.ok(document.getElementById('btn-import'));
  assert.ok(document.getElementById('import-file'));
  // No advisories or stale banner on pristine defaults.
  assert.equal(document.getElementById('advisory-summary').hidden, true);
  assert.equal(document.getElementById('stale-banner').hidden, true);
});

test('wizard navigation gates forward moves on validation', () => {
  // Default inputs are valid → forward works.
  document.querySelector('[data-next="2"]').click();
  assert.equal(panel(1).hidden, true);
  assert.equal(panel(2).hidden, false);

  // Break the water table, then try to continue: blocked with a message.
  document.getElementById('water-enabled').checked = true;
  document.getElementById('water-y').value = '999';
  change('water-enabled');
  document.querySelector('[data-next="3"]').click();
  assert.equal(panel(2).hidden, false, 'stayed on step 2');
  assert.equal(document.getElementById('error-summary').hidden, false);
  assert.match(document.getElementById('error-summary-list').textContent,
    /water table/i);

  // Fix it and continue.
  document.getElementById('water-y').value = '25';
  change('water-y');
  document.querySelector('[data-next="3"]').click();
  assert.equal(panel(3).hidden, false);
});

test('run analysis renders the full results dashboard', async () => {
  document.getElementById('btn-run').click();
  await waitUntil(() => panel(4).hidden === false, { label: 'results step' });
  const content = document.getElementById('results-content');
  assert.equal(content.hidden, false);
  assert.match(content.textContent, /Bishop Simplified/);
  assert.match(content.textContent, /0\.9872/, 'ACADS FoS shown');
  assert.match(content.textContent, /Method comparison/);
  assert.match(content.textContent, /Critical search|Fixed circle/);
  assert.ok(content.querySelector('svg'), 'plot rendered');
  // M3: slice-level table present with one row per generated slice.
  const details = content.querySelector('.slice-details');
  assert.ok(details, 'slice table present');
  assert.match(details.querySelector('summary').textContent,
    /Slice-level results \(\d+ slices\)/);
  const rowCount = details.querySelectorAll('tbody tr').length;
  assert.ok(rowCount >= 10, `slice rows rendered: ${rowCount}`);
  // Step states updated; not stale yet.
  assert.match(document.querySelector('[data-step-state="4"]').textContent, /Complete/);
  assert.equal(document.getElementById('stale-banner').hidden, true);
  assert.equal(document.getElementById('btn-export-pdf').textContent,
    'Export PDF report');
});

test('preset switching asks before replacing edits (M5)', () => {
  document.getElementById('preset-select').value = 'adaptivesearch';
  const btn = document.getElementById('preset-load');
  btn.click();
  // First click arms the confirmation instead of loading.
  assert.equal(btn.textContent, 'Replace edits?');
  assert.equal(document.getElementById('results-content').hidden, false,
    'results untouched until confirmed');
  // Second click applies the preset and clears the run.
  btn.click();
  assert.equal(document.getElementById('results-content').hidden, true);
  assert.equal(document.getElementById('results-empty').hidden, false);
  // Search blocks are visible; circle fields are cleared, not stale.
  document.querySelector('.step-link[data-step="3"]').click();
  assert.equal(document.getElementById('search-settings-block').hidden, false);
  assert.equal(document.getElementById('circle-block').hidden, true);
  document.querySelector('.step-link[data-step="1"]').click();
  for (const id of ['circle-entry', 'circle-exit', 'circle-cx', 'circle-cy', 'circle-r']) {
    assert.equal(document.getElementById(id).value, '',
      `${id} cleared for search preset`);
  }
});

test('adaptive search run completes and reports search statistics', async () => {
  document.querySelector('.step-link[data-step="3"]').click();
  document.getElementById('btn-run').click();
  const content = document.getElementById('results-content');
  await waitUntil(() => content.hidden === false, { label: 'adaptive results' });
  assert.match(content.textContent, /Critical search diagnostics/);
  assert.match(content.textContent, /Stopping reason/);
  assert.match(content.textContent, /Grid evaluations/);
  assert.ok(content.querySelector('svg'));
  assert.match(document.querySelector('[data-step-state="4"]').textContent, /Complete/);
});

test('editing inputs marks results outdated and relabels exports (H1)', () => {
  assert.equal(document.getElementById('stale-banner').hidden, true);
  const entries = document.getElementById('search-entries');
  entries.value = '30, 31, 33';
  entries.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  assert.equal(document.getElementById('stale-banner').hidden, false,
    'stale banner shown after edit');
  assert.match(document.querySelector('[data-step-state="4"]').textContent, /Outdated/);
  assert.equal(document.getElementById('btn-export-pdf').textContent,
    'Export PDF — last run');
  assert.equal(document.getElementById('btn-export-json').textContent,
    'Download inputs — last run');
});

test('re-running clears the outdated state', async () => {
  document.getElementById('btn-run').click();
  // Content is already visible (stale results persist); wait for the run to
  // finish by watching the stale banner clear.
  await waitUntil(() => document.getElementById('stale-banner').hidden === true
    && document.getElementById('run-overlay').hidden === true,
  { label: 'stale banner cleared after re-run' });
  const content = document.getElementById('results-content');
  assert.equal(content.hidden, false);
  assert.match(document.querySelector('[data-step-state="4"]').textContent, /Complete/);
  assert.equal(document.getElementById('btn-export-pdf').textContent,
    'Export PDF report');
});

test('invalid search grids are rejected before running', async () => {
  document.querySelector('.step-link[data-step="3"]').click();
  const entries = document.getElementById('search-entries');
  entries.value = '31, 31';
  entries.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  document.getElementById('btn-run').click();
  // The summary may already be visible from live validation; wait for the
  // run itself to finish (overlay cycle) before asserting its output.
  assert.equal(document.getElementById('run-overlay').hidden, false,
    'run overlay shown while validating');
  await waitUntil(() => document.getElementById('run-overlay').hidden === true,
    { label: 'run cycle finished' });
  const summary = document.getElementById('error-summary');
  assert.equal(summary.hidden, false, 'validation summary shown');
  assert.match(document.getElementById('error-summary-list').textContent,
    /unique/i);
  assert.equal(document.getElementById('results-content').hidden, true);
});

test('reset requires confirmation and restores defaults (M1)', () => {
  const btn = document.getElementById('btn-reset');
  btn.click();
  assert.equal(btn.textContent, 'Reset all fields?');
  // Form still holds the invalid search entries.
  assert.equal(document.getElementById('search-entries').value, '31, 31');
  btn.click();
  assert.equal(document.getElementById('search-entries').value, '30, 31, 32');
  assert.equal(document.getElementById('water-enabled').checked, false);
  assert.equal(document.querySelectorAll('#ground-rows tr').length, 4);
  assert.equal(document.getElementById('preset-select').value, 'acads1a');
  assert.equal(panel(1).hidden, false, 'returned to step 1');
  assert.equal(document.getElementById('error-summary').hidden, true);
  assert.equal(document.getElementById('advisory-summary').hidden, true);
});

test('import applies a valid export and rejects bad files (M2)', async () => {
  const { inputsFromPreset } = await import('../js/core/index.js');
  const layered = inputsFromPreset('layered');
  const valid = JSON.stringify({
    application: 'GeoStability Workbench',
    version: '0.2.0',
    inputs: layered,
  });

  const importFile = document.getElementById('import-file');
  const setFile = (text) => {
    const file = new dom.window.File([text], 'inputs.json',
      { type: 'application/json' });
    Object.defineProperty(importFile, 'files', { value: [file], configurable: true });
    importFile.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  };

  // 1) Invalid JSON → actionable error, form untouched.
  setFile('{not json');
  await waitUntil(() => !document.getElementById('error-summary').hidden,
    { label: 'import json error' });
  assert.match(document.getElementById('error-summary-list').textContent,
    /not valid JSON/);
  assert.equal(document.querySelectorAll('#ground-rows tr').length, 4);

  // 2) Wrong schema → actionable error, form untouched.
  setFile(JSON.stringify({ something: true }));
  await waitUntil(() => document.getElementById('error-summary-list').textContent
    .includes('no “inputs”'), { label: 'import schema error' });
  assert.equal(
    document.querySelector('input[name="soil-type"][value="homogeneous"]').checked,
    true, 'form unchanged after schema error');

  // 3) Valid schema but invalid content (phi out of range) → rejected.
  const bad = structuredClone(inputsFromPreset('acads1a'));
  bad.soil.phi = 95;
  setFile(JSON.stringify({ application: 'GeoStability Workbench', inputs: bad }));
  await waitUntil(() => document.getElementById('error-summary-list').textContent
    .includes('Friction angle'), { label: 'import validation error' });
  assert.equal(
    document.querySelector('input[name="soil-type"][value="homogeneous"]').checked,
    true, 'form unchanged after rejected import');

  // 4) Valid export → applied: layered soil, results cleared.
  setFile(valid);
  await waitUntil(() => document
    .querySelector('input[name="soil-type"][value="layered"]').checked,
  { label: 'import applied' });
  assert.equal(document.querySelectorAll('#layer-rows tr').length, 2);
  assert.equal(document.getElementById('results-empty').hidden, false);
  assert.equal(document.getElementById('error-summary').hidden, true);
});

test('advisory notes flag ambiguous-but-valid inputs (M6)', () => {
  // Start from clean defaults (the previous test imported a layered profile).
  const resetBtn = document.getElementById('btn-reset');
  resetBtn.click();
  resetBtn.click();
  assert.equal(
    document.querySelector('input[name="soil-type"][value="homogeneous"]').checked,
    true);

  // Water table + nonzero prescribed u → advisory.
  document.getElementById('water-enabled').checked = true;
  document.getElementById('water-y').value = '25';
  document.getElementById('soil-u').value = '4';
  change('soil-u');
  const advisory = document.getElementById('advisory-summary');
  assert.equal(advisory.hidden, false, 'advisory shown');
  assert.match(document.getElementById('advisory-list').textContent,
    /ignored/);
  assert.equal(document.getElementById('advisory-summary').getAttribute('role'),
    'status', 'non-blocking');

  // External actions + non-Bishop primary method → advisory.
  document.getElementById('water-enabled').checked = false;
  document.getElementById('soil-u').value = '0';
  document.getElementById('external-enabled').checked = true;
  document.getElementById('external-p').value = '10';
  document.getElementById('external-mp').value = '2';
  const felleniusRadio = document.querySelector('input[name="method"][value="fellenius"]');
  felleniusRadio.checked = true;
  felleniusRadio.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  assert.match(document.getElementById('advisory-list').textContent,
    /Bishop kernel only/);

  // Back to Bishop + no water override → advisories cleared.
  const bishopRadio = document.querySelector('input[name="method"][value="bishop"]');
  bishopRadio.checked = true;
  bishopRadio.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  document.getElementById('external-enabled').checked = false;
  change('external-enabled');
  assert.equal(advisory.hidden, true, 'advisories cleared');
});

test('quick start: example list, visible description, range guidance', () => {
  const select = document.getElementById('preset-select');
  const options = [...select.options].map((o) => o.value);
  assert.deepEqual(options, ['basicslope', 'acads1a', 'layered', 'watertable',
    'adaptivesearch'], 'example order with Basic slope first');
  assert.equal(select.value, 'acads1a', 'boot state matches the loaded example');
  // Description panel is visible and non-empty for the current selection.
  const desc = document.getElementById('preset-desc');
  assert.ok(desc.textContent.includes('Rocscience Slide2'),
    `description shows for selected example: ${desc.textContent.slice(0, 60)}`);
  // Changing the selection updates the description without loading.
  const basicOption = [...select.options].find((o) => o.value === 'basicslope');
  assert.match(basicOption.textContent, /recommended first example/);
  select.value = 'basicslope';
  select.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  assert.match(desc.textContent, /Simple homogeneous bench/,
    'description panel follows the selection');
  assert.match(desc.textContent, /Example only/,
    'examples are labelled as not design recommendations');
  // Primary quick-start actions exist.
  assert.equal(document.getElementById('preset-load').textContent, 'Load example');
  assert.ok(document.getElementById('btn-run-quick'));
  // Explicit range guidance is present for hard-to-guess parameters.
  const hints = {
    'hint-soil': /Hard limits/,
    'ground-hint': /2–60 vertices/,
    'hint-search': /40 per grid/,
    'hint-adaptive': /levels 0–8/,
    'hint-external': /10.?000/,
    'hint-water': /lowest ground elevation/,
    'hint-circle': /ground profile/,
  };
  for (const [id, re] of Object.entries(hints)) {
    const el = document.getElementById(id);
    assert.ok(el, `${id} present`);
    assert.match(el.textContent.replace(/\s+/g, ' '), re, `${id} carries range text`);
  }
});

test('quick Run button analyses from any step and lands on results', async () => {
  // Return to step 1 first so the run proves cross-step operation.
  document.querySelector('.step-link[data-step="1"]').click();
  assert.equal(panel(1).hidden, false);
  document.getElementById('btn-run-quick').click();
  await waitUntil(() => panel(4).hidden === false, { label: 'quick run results' });
  const content = document.getElementById('results-content');
  assert.equal(content.hidden, false);
  assert.match(content.textContent, /0\.9872/, 'default ACADS benchmark result');
  assert.match(document.querySelector('[data-step-state="4"]').textContent, /Complete/);
});

test('quick Run works from steps 2 and 3 and recovers from validation failure', async () => {
  const quickRun = async (expectStep) => {
    document.getElementById('btn-run-quick').click();
    // Overlay cycle marks one completed run.
    await waitUntil(() => !document.getElementById('run-overlay').hidden,
      { label: `run started on step ${expectStep}` });
    await waitUntil(() => document.getElementById('run-overlay').hidden,
      { label: `run finished on step ${expectStep}` });
    assert.equal(panel(expectStep).hidden, true, 'left the input step');
    assert.equal(panel(4).hidden, false, 'landed on results');
    assert.equal(document.getElementById('results-content').hidden, false);
  };

  // From step 2 (materials).
  document.querySelector('.step-link[data-step="2"]').click();
  assert.equal(panel(2).hidden, false);
  await quickRun(2);

  // From step 3 (method & search).
  document.querySelector('.step-link[data-step="3"]').click();
  assert.equal(panel(3).hidden, false);
  await quickRun(3);

  // Validation failure: broken water table — stays put, summary shown,
  // previous results are cleared (never presented as current).
  document.querySelector('.step-link[data-step="2"]').click();
  document.getElementById('water-enabled').checked = true;
  document.getElementById('water-y').value = '999';
  document.getElementById('water-y')
    .dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  document.getElementById('btn-run-quick').click();
  await waitUntil(() => !document.getElementById('run-overlay').hidden,
    { label: 'failing run started' });
  await waitUntil(() => document.getElementById('run-overlay').hidden,
    { label: 'failing run finished' });
  assert.equal(panel(2).hidden, false, 'stayed on the step with the error');
  assert.equal(document.getElementById('error-summary').hidden, false);
  assert.match(document.getElementById('error-summary-list').textContent,
    /water table/i);
  assert.equal(document.getElementById('results-content').hidden, true,
    'failed run cleared stale results');

  // Recovery: fix the input and run again — results return.
  document.getElementById('water-y').value = '25';
  document.getElementById('water-y')
    .dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  await quickRun(2);
  assert.match(document.querySelector('[data-step-state="4"]').textContent,
    /Complete/);
});

test('example description is announced to assistive technology', () => {
  const desc = document.getElementById('preset-desc');
  assert.equal(desc.getAttribute('aria-live'), 'polite');
  assert.ok(desc.textContent.length > 40, 'description populated');
});
