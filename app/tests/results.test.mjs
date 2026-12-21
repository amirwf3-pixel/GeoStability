// Results dashboard and PDF payload tests (jsdom).

import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { setupDom } from './dom-setup.mjs';

let results;
let report;
let core;

before(async () => {
  setupDom();
  results = await import('../js/ui/results.js');
  report = await import('../js/ui/report.js');
  core = await import('../js/core/index.js');
});

function fixedOutcome(presetId = 'acads1a') {
  const inputs = core.inputsFromPreset(presetId);
  const outcome = core.runAnalysis(inputs, core);
  return { inputs, outcome };
}

test('dashboard shows all three methods, geometry and warnings', () => {
  const { inputs, outcome } = fixedOutcome();
  const container = document.createElement('div');
  document.body.append(container);
  const handle = results.renderResults(container, outcome, inputs, {});

  const cards = container.querySelectorAll('.fos-card');
  assert.equal(cards.length, 3);
  const values = [...container.querySelectorAll('.fos-value')]
    .map((el) => el.textContent);
  assert.ok(values[0].includes('0.9872'), `primary card shows FoS: ${values[0]}`);
  assert.match(container.innerHTML, /Ordinary \/ Fellenius/);
  assert.match(container.innerHTML, /Janbu Simplified/);
  // Convergence badges
  assert.ok(container.querySelectorAll('.badge-ok').length >= 2);
  // Geometry facts
  assert.match(container.textContent, /Slices generated/);
  assert.match(container.textContent, /Radius \(m\)/);
  // Comparison + assumptions + interpretation
  assert.match(container.textContent, /Method comparison on identical geometry/);
  assert.match(container.textContent, /Method assumptions in force/);
  assert.match(container.textContent, /not correction factors/);
  // Plot rendered
  assert.ok(handle.getSvg());
  assert.ok(handle.getSvg().querySelectorAll('path').length >= 3);
  // Warnings include the certification disclaimer
  assert.ok(handle.warnings.some((w) => w.text.includes('not certified')));
});

test('search dashboard shows search diagnostics and history', () => {
  const inputs = core.inputsFromPreset('adaptivesearch');
  const outcome = core.runAnalysis(inputs, core);
  const container = document.createElement('div');
  document.body.append(container);
  const handle = results.renderResults(container, outcome, inputs, {});
  assert.match(container.textContent, /Critical search diagnostics/);
  assert.match(container.textContent, /Stopping reason/);
  assert.match(container.textContent, /Refinement history/);
  assert.match(container.textContent, /Grid evaluations/);
  // Ghost candidate arcs wired in
  assert.ok(handle.plotModel.candidateArcs.length >= 1);
  // Bound-saturation warning appears when the best sits on a bound
  const rows = container.querySelectorAll('.warning-list li');
  assert.ok(rows.length >= 3);
});

test('water-table run surfaces groundwater fact and water line', () => {
  const { inputs, outcome } = fixedOutcome('watertable');
  const container = document.createElement('div');
  document.body.append(container);
  results.renderResults(container, outcome, inputs, {});
  assert.match(container.textContent, /water table @ 30\.00 m/);
  const svg = container.querySelector('svg');
  const texts = [...svg.querySelectorAll('text')].map((t) => t.textContent).join(' ');
  assert.match(texts, /water table 30/);
});

test('report payload contains inputs, results, warnings and reproducibility', () => {
  const { inputs, outcome } = fixedOutcome();
  const data = report.buildReportData(outcome, inputs, {
    generatedAt: new Date('2026-12-21T00:00:00Z'),
  });
  assert.equal(data.version, core.APP_CORE_VERSION);
  assert.ok(data.geometry.some((r) => r.label.includes('Ground profile')));
  assert.ok(data.materials.some((r) => r.label.includes('Unit weight')));
  assert.ok(data.settings.some((r) => r.label.includes('slice count')));
  assert.equal(data.results.length, 3);
  assert.match(data.results[1].fos, /^0\.987/); // Bishop row
  assert.ok(data.warnings.some((w) => w.includes('Not certified')));
  assert.ok(data.assumptions.some((a) => a.includes('moment equilibrium')));
  assert.ok(data.inputJson.includes('"mode": "fixed"'));
  assert.equal(data.primaryFos, outcome.analysis.bishop.factor_of_safety);
  assert.ok(data.meta.repository.includes('github.com'));
});

test('report payload includes search diagnostics in search mode', () => {
  const inputs = core.inputsFromPreset('adaptivesearch');
  const outcome = core.runAnalysis(inputs, core);
  const data = report.buildReportData(outcome, inputs, {});
  assert.ok(data.search);
  assert.ok(Number.isFinite(Number(data.search.finalMin)));
  assert.ok(data.search.history.length >= 2);
  assert.ok(data.search.stopping.length > 3);
  assert.ok(data.geometry.some((r) => r.label.includes('Entry grid')));
});

test('PDF rendering produces a valid document (vendored jsPDF)', async () => {
  const { readFileSync } = await import('node:fs');
  const { fileURLToPath } = await import('node:url');
  const { join, dirname } = await import('node:path');
  const here = dirname(fileURLToPath(import.meta.url));
  const src = readFileSync(join(here, '..', 'vendor', 'jspdf.umd.min.js'), 'utf8');
  window.eval(src);
  assert.equal(typeof window.jspdf?.jsPDF, 'function');

  const inputs = core.inputsFromPreset('acads1a');
  const outcome = core.runAnalysis(inputs, core);
  const data = report.buildReportData(outcome, inputs, {
    generatedAt: new Date('2026-12-21T12:00:00Z'),
  });
  const doc = await report.renderPdf(data, null);
  const bytes = Buffer.from(doc.output('arraybuffer'));
  assert.ok(bytes.byteLength > 5000, `pdf too small: ${bytes.byteLength}`);
  assert.equal(bytes.subarray(0, 5).toString('latin1'), '%PDF-');
  const text = bytes.toString('latin1');
  assert.ok(text.includes('GeoStability'), 'title embedded');
  assert.ok(text.toLowerCase().includes('not certified'),
    'disclaimer embedded');
});
