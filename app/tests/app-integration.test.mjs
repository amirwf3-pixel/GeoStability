// Full application integration test in jsdom: boot the real index.html,
// walk the wizard, run an analysis, and inspect the rendered results.

import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { setupDom, sleep, waitUntil } from './dom-setup.mjs';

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

test('app boots on step 1 with defaults and correct chrome', () => {
  assert.match(document.getElementById('app-version').textContent, /core v\d+\.\d+\.\d+/);
  assert.equal(panel(1).hidden, false);
  assert.equal(panel(4).hidden, true);
  assert.equal(document.querySelectorAll('#ground-rows tr').length, 4);
  assert.equal(document.querySelector('.step-link[aria-current="step"]').dataset.step, '1');
  assert.match(document.title, /GeoStability Workbench/);
});

test('wizard navigation gates forward moves on validation', () => {
  // Default inputs are valid → forward works.
  document.querySelector('[data-next="2"]').click();
  assert.equal(panel(1).hidden, true);
  assert.equal(panel(2).hidden, false);

  // Break the water table, then try to continue: blocked with a message.
  document.getElementById('water-enabled').checked = true;
  document.getElementById('water-y').value = '999';
  document.getElementById('water-enabled')
    .dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  document.querySelector('[data-next="3"]').click();
  assert.equal(panel(2).hidden, false, 'stayed on step 2');
  assert.equal(document.getElementById('error-summary').hidden, false);
  assert.match(document.getElementById('error-summary-list').textContent,
    /water table/i);

  // Fix it and continue.
  document.getElementById('water-y').value = '25';
  document.getElementById('water-y')
    .dispatchEvent(new dom.window.Event('change', { bubbles: true }));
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
  // Step states updated.
  assert.match(document.querySelector('[data-step-state="4"]').textContent, /Complete/);
});

test('preset switching resets the run state', () => {
  document.getElementById('preset-select').value = 'adaptivesearch';
  document.getElementById('preset-load').click();
  assert.equal(document.getElementById('results-content').hidden, true);
  assert.equal(document.getElementById('results-empty').hidden, false);
  // Search blocks are visible for the search preset.
  document.querySelector('.step-link[data-step="3"]').click();
  assert.equal(document.getElementById('search-settings-block').hidden, false);
  assert.equal(document.getElementById('circle-block').hidden, true);
});

test('adaptive search run completes and reports search statistics', async () => {
  document.getElementById('btn-run').click();
  const content = document.getElementById('results-content');
  await waitUntil(() => content.hidden === false, { label: 'adaptive results' });
  assert.match(content.textContent, /Critical search diagnostics/);
  assert.match(content.textContent, /Stopping reason/);
  assert.match(content.textContent, /Grid evaluations/);
  assert.ok(content.querySelector('svg'));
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
