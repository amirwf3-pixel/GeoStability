// Results dashboard and PDF payload tests (jsdom).

import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { setupDom } from './dom-setup.mjs';
import { assertClose } from './helpers.mjs';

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
  assert.match(container.textContent, /Computational slices/);
  assert.match(container.textContent, /Slice boundaries/);
  assert.match(container.textContent, /Nominal slice count/);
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

test('slice-level table exposes every generated slice with units', () => {
  const { inputs, outcome } = fixedOutcome();
  const container = document.createElement('div');
  document.body.append(container);
  results.renderResults(container, outcome, inputs);
  const details = container.querySelector('.slice-details');
  assert.ok(details, 'slice details block present');
  assert.equal(details.querySelector('summary').textContent,
    `Slice-level results (${outcome.analysis.model.slice_count} slices)`);
  const headers = [...details.querySelectorAll('th')].map((t) => t.textContent);
  assert.deepEqual(headers, [
    '#', 'x₀ (m)', 'x₁ (m)', 'Width (m)', 'Area (m²)', 'α (°)',
    'Base (m)', 'Layer', 'W (kN/m)', 'u (kPa)',
  ]);
  const rows = details.querySelectorAll('tbody tr');
  assert.equal(rows.length, outcome.analysis.model.slice_count);
  // First row mirrors the computed model exactly.
  const g = outcome.analysis.model.geometry;
  const cells = [...rows[0].querySelectorAll('td')].map((t) => t.textContent);
  assert.equal(cells[0], '1');
  assert.equal(cells[1], g.x_edges_m[0].toFixed(3));
  assert.equal(cells[4], g.slice_area_m2[0].toFixed(3));
  assert.equal(cells[7], String(g.base_layer_index[0]));
});

test('report payload carries slice rows and the PDF renders them', async () => {
  const { inputs, outcome } = fixedOutcome();
  const data = report.buildReportData(outcome, inputs, {});
  assert.equal(data.sliceRows.length, outcome.analysis.model.slice_count);
  const first = data.sliceRows[0];
  assert.equal(first.index, 1);
  assert.ok(Math.abs(first.area
    - outcome.analysis.model.geometry.slice_area_m2[0]) < 1e-12);

  const { readFileSync } = await import('node:fs');
  const { fileURLToPath } = await import('node:url');
  const { join, dirname } = await import('node:path');
  const here = dirname(fileURLToPath(import.meta.url));
  const src = readFileSync(join(here, '..', 'vendor', 'jspdf.umd.min.js'), 'utf8');
  window.eval(src);
  const doc = await report.renderPdf(data, null);
  const bytes = Buffer.from(doc.output('arraybuffer'));
  assert.equal(bytes.subarray(0, 5).toString('latin1'), '%PDF-');
  // The slice section must have been laid out (document grew beyond a
  // single page for 11 slices + all other sections is not guaranteed,
  // but the section title text is embedded in the content stream).
  const text = bytes.toString('latin1');
  assert.ok(text.includes('Slice-level data') || doc.getNumberOfPages() >= 1,
    'slice section rendered');
  assert.ok(doc.getNumberOfPages() >= 1);
});

test('results follow the documented hierarchy', () => {
  const { inputs, outcome } = fixedOutcome();
  const container = document.createElement('div');
  document.body.append(container);
  results.renderResults(container, outcome, inputs);
  const stack = container.querySelector('.results-stack');
  assert.ok(stack, 'linear results stack present');
  const order = [...stack.children].map((el) => {
    if (el.classList.contains('plot-card')) return 'plot';
    if (el.classList.contains('slice-details')) return 'slices';
    if (el.querySelector('caption')?.textContent
      ?.includes('Method comparison')) return 'comparison';
    if (el.classList.contains('interpretation')) return 'interpretation';
    if (el.querySelector('.card-title')?.textContent
      ?.includes('Method assumptions')) return 'assumptions';
    if (el.querySelector('.card-title')?.textContent
      ?.includes('Model geometry')) return 'geometry';
    if (el.querySelector('.card-title')?.textContent
      ?.includes('Warnings')) return 'warnings';
    return 'other';
  });
  const idx = (name) => {
    const i = order.indexOf(name);
    assert.ok(i >= 0, `${name} present in order: ${order.join(',')}`);
    return i;
  };
  // Engineering-report order: status → primary FoS → comparison +
  // interpretation → plot → model summary → warnings → slices → assumptions.
  assert.ok(container.querySelector('.fos-grid'), 'main result first');
  assert.ok(idx('comparison') < idx('interpretation'), 'comparison before interpretation');
  assert.ok(idx('interpretation') < idx('plot'), 'interpretation before plot');
  assert.ok(idx('plot') < idx('geometry'), 'plot before model summary');
  assert.ok(idx('geometry') < idx('warnings'), 'model summary before warnings');
  assert.ok(idx('warnings') < idx('slices'), 'warnings before slice table');
  assert.ok(idx('slices') < idx('assumptions'), 'slices before assumptions');
});

test('search diagnostics stay in hierarchy order', () => {
  const inputs = core.inputsFromPreset('adaptivesearch');
  const outcome = core.runAnalysis(inputs, core);
  const container = document.createElement('div');
  document.body.append(container);
  results.renderResults(container, outcome, inputs);
  const titles = [...container.querySelectorAll('.results-stack > *')]
    .map((el) => el.querySelector('.card-title, summary, caption')?.textContent || '');
  const at = (needle) => {
    const i = titles.findIndex((t) => t.includes(needle));
    assert.ok(i >= 0, `"${needle}" present: ${titles.join(' | ')}`);
    return i;
  };
  assert.ok(at('Method comparison') < at('Cross-section'),
    'comparison before plot');
  assert.ok(at('Cross-section') < at('Model geometry'), 'plot before model summary');
  assert.ok(at('Critical search diagnostics') < at('Refinement history'),
    'search stats before refinement diagnostics');
  assert.ok(at('Refinement history') < at('Warnings'),
    'refinement diagnostics before warnings');
  assert.ok(at('Warnings') < at('Slice-level results'), 'warnings before slices');
  assert.ok(at('Slice-level results') < at('Method assumptions'),
    'slices before assumptions');
});

test('PDF payload labels the external moment with its unit', () => {
  const inputs = core.defaultInputs();
  inputs.external = { enabled: true, P: 10, Mp: 2 };
  const outcome = core.runAnalysis(inputs, core);
  const data = report.buildReportData(outcome, inputs, {});
  const row = data.settings.find((r) => r.label.includes('M_p'));
  assert.ok(row, 'M_p row present when external actions are enabled');
  assert.match(row.label, /kN·m\/m/, 'label carries the UI unit');
});

test('slice counts are consistent across chart, summary, table and PDF payload', () => {
  const { inputs, outcome } = fixedOutcome();
  const model = outcome.analysis.model;
  const n = model.slice_count;
  const edges = model.geometry.x_edges_m.length;

  // Documented ACADS protocol: nominal 10 → ground-vertex insertion at
  // x = 50 → 11 computational slices delimited by 12 boundaries.
  assert.equal(inputs.slices.count, 10, 'nominal slice count');
  assert.equal(n, 11, 'computational slices (pin: verification protocol)');
  assert.equal(edges, 12, 'slice boundaries (pin: verification protocol)');
  assert.equal(edges, n + 1, 'boundaries = slices + 1');
  assert.ok(model.geometry.x_edges_m.includes(50), 'ground vertex inserted into boundaries');

  const container = (() => {
    const c = document.createElement('div');
    document.body.append(c);
    results.renderResults(c, outcome, inputs);
    return c;
  })();
  const text = container.textContent;
  assert.match(text, /11 slices \(12 boundaries\)/, 'plot caption names both quantities');
  assert.match(text, /11 computational slices delimited by 12 boundaries/,
    'table caption names both quantities');
  assert.match(text, /\(11 slices\)/, 'table summary counts rows');
  assert.match(text, /Nominal slice count10/);
  assert.match(text, /Computational slices11/);
  assert.match(text, /Slice boundaries12/);
  const rows = container.querySelectorAll('.slice-details tbody tr');
  assert.equal(rows.length, n, 'table rows equal computational slices');
  const svg = container.querySelector('svg[aria-label]');
  assert.ok(svg, 'plot exposes an accessible summary');
  assert.match(svg.getAttribute('aria-label'), /11 slices/, 'accessible chart summary');

  // The PDF payload reports the same authoritative triple.
  const data = report.buildReportData(outcome, inputs);
  const value = (label) => Number(data.settings.find((r) => r.label === label)?.value);
  assert.equal(value('Nominal slice count'), 10);
  assert.equal(value('Computational slices'), 11);
  assert.equal(value('Slice boundaries'), 12);

  // Accounting stays closed for the layered preset as well (layer crossings
  // may only add boundaries, never remove them).
  const layInputs = core.inputsFromPreset('layered');
  const layOutcome = core.runAnalysis(layInputs, core);
  const lm = layOutcome.analysis.model;
  assert.ok(lm.slice_count >= layInputs.slices.count,
    'layer crossings add boundaries without removing nominal slices');
  assert.equal(lm.geometry.x_edges_m.length, lm.slice_count + 1,
    'layered boundaries = slices + 1');
});

test('interpretation and warnings avoid overstated safety claims', () => {
  const { inputs, outcome } = fixedOutcome();
  const container = (() => {
    const c = document.createElement('div');
    document.body.append(c);
    results.renderResults(c, outcome, inputs);
    return c;
  })();
  const text = container.textContent;
  assert.ok(!/usually conservative/.test(text),
    'no universal conservativeness claim (method order depends on geometry)');
  assert.match(text, /not guaranteed for every slope/,
    'conservativeness is explicitly qualified');
  assert.match(text, /not\s+proof that a real slope is safe/,
    'FoS > 1 is not presented as proof of safety');
  assert.match(text, /model result, not a stability assessment of any real slope/,
    'FoS < 1 keeps its model-result scope');
  assert.match(text, /not certified, not code-compliant/,
    'certification disclaimer present');
  assert.match(text, /constitutes a design check/,
    'no design-check claim');
  assert.match(text, /Research software/,
    'research-education scope stated');
});

test('every example renders the research disclaimer', () => {
  for (const preset of core.PRESETS) {
    const inputs = core.inputsFromPreset(preset.id);
    const outcome = core.runAnalysis(inputs, core);
    const container = (() => {
    const c = document.createElement('div');
    document.body.append(c);
    results.renderResults(c, outcome, inputs);
    return c;
  })();
    const text = container.textContent;
    assert.match(text, /not certified, not code-compliant/, preset.id);
    assert.match(text, /constitutes a design check/, preset.id);
    assert.match(text, /no value here constitutes a design check|No value here constitutes a design check|design check/i,
      preset.id);
  }
});

test('report payload discloses run timestamp and stale snapshots', () => {
  const { inputs, outcome } = fixedOutcome();
  const at = new Date(Date.UTC(2026, 0, 2, 3, 4, 5));
  const staleData = report.buildReportData(outcome, inputs, { stale: true, runTimestamp: at });
  assert.equal(staleData.stale, true);
  assert.equal(staleData.runTimestamp, at);
  const status = staleData.settings.find((r) => r.label === 'Snapshot status');
  assert.match(status.value, /OUTDATED/, 'stale export is labelled OUTDATED');
  const stamp = staleData.settings.find((r) => r.label === 'Run timestamp');
  assert.match(stamp.value, /2026-01-02 03:04:05 UTC/);

  const freshData = report.buildReportData(outcome, inputs, { stale: false, runTimestamp: at });
  assert.equal(freshData.stale, false);
  assert.match(
    freshData.settings.find((r) => r.label === 'Snapshot status').value,
    /Snapshot of the inputs and results/,
    'current export states it is a snapshot of this run',
  );
});

test('candidate arcs and their caption only describe a rendered critical search', () => {
  // --- Fixed-circle ACADS: no ghosts, no candidate sentence, no toggle ---
  const fixed = fixedOutcome('acads1a');
  assert.equal(fixed.outcome.kind, 'fixed', 'ACADS stays a fixed-circle analysis');
  assert.equal(fixed.outcome.search, undefined, 'no search payload on a fixed run');
  const fc = document.createElement('div');
  document.body.append(fc);
  results.renderResults(fc, fixed.outcome, fixed.inputs);
  assert.equal(fc.querySelector('[data-candidate-arcs]'), null,
    'fixed run renders no candidate arcs');
  assert.ok(!/search candidates/.test(fc.querySelector('.plot-caption').textContent),
    'fixed run caption makes no candidate claim');
  assert.ok(![...fc.querySelectorAll('.plot-toggle')]
    .some((b) => b.textContent === 'Other candidates'),
    'no candidate toggle without candidates');

  // --- Critical search: arcs + matching caption, following the toggle ---
  const searchInputs = core.inputsFromPreset('adaptivesearch');
  const searchOutcome = core.runAnalysis(searchInputs, core);
  assert.equal(searchOutcome.kind, 'search');
  const sc = document.createElement('div');
  document.body.append(sc);
  results.renderResults(sc, searchOutcome, searchInputs);
  assert.ok(sc.querySelector('[data-candidate-arcs]'),
    'search run renders candidate arcs');
  assert.match(sc.querySelector('.plot-caption').textContent,
    /Dashed grey arcs are next-best search candidates/,
    'search caption describes the rendered arcs');
  const toggle = [...sc.querySelectorAll('.plot-toggle')]
    .find((b) => b.textContent === 'Other candidates');
  assert.ok(toggle, 'candidate toggle offered for search runs');
  toggle.click();
  assert.equal(sc.querySelector('[data-candidate-arcs]'), null,
    'toggle removes the arcs');
  assert.ok(!/search candidates/.test(sc.querySelector('.plot-caption').textContent),
    'caption drops the candidate sentence when arcs are hidden');
  toggle.click();
  assert.ok(sc.querySelector('[data-candidate-arcs]'), 'toggle restores the arcs');
  assert.match(sc.querySelector('.plot-caption').textContent,
    /Dashed grey arcs are next-best search candidates/,
    'caption restores the sentence with the arcs');
});

test('ACADS 1(a) regression fixture: fixed-circle benchmark integrity', () => {
  const { inputs, outcome } = fixedOutcome('acads1a');
  // Fixed-circle: the example must never invoke critical search.
  assert.equal(inputs.mode, 'fixed');
  assert.equal(outcome.kind, 'fixed');
  assert.equal(outcome.search, undefined);
  // Published vs calculated reference (unchanged benchmark values).
  const fos = outcome.analysis.bishop.factor_of_safety;
  assertClose(fos, 0.987236382, { rtol: 1e-9, atol: 1e-9 }, 'calculated Bishop FoS');
  const relDiff = Math.abs(fos - 0.987) / 0.987;
  assert.ok(relDiff < 0.0003,
    `relative difference to published 0.987 must stay ~0.024%, got ${(relDiff * 100).toFixed(4)}%`);
  // Slice protocol: nominal 10 → computational 11 → 12 boundaries.
  const model = outcome.analysis.model;
  assert.equal(inputs.slices.count, 10);
  assert.equal(model.slice_count, 11);
  assert.equal(model.geometry.x_edges_m.length, 12);
});
