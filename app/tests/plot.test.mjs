// Plot tests: model is built from computed data; SVG output is
// self-contained and structurally correct.

import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { setupDom } from './dom-setup.mjs';

let plot;
let core;

before(async () => {
  setupDom();
  plot = await import('../js/ui/plot.js');
  core = await import('../js/core/index.js');
});

function acadsOutcome() {
  const inputs = core.inputsFromPreset('acads1a');
  const outcome = core.runAnalysis(inputs, core);
  return { inputs, outcome };
}

test('buildPlotModel uses calculated geometry only', () => {
  const { inputs, outcome } = acadsOutcome();
  const model = plot.buildPlotModel(outcome, inputs, {});
  assert.equal(model.stats.sliceCount, outcome.analysis.model.slice_count);
  assert.equal(model.slices.length, outcome.analysis.model.slice_count);
  // Arc endpoints coincide with entry/exit.
  assert.ok(Math.abs(model.arc[0].x - inputs.circle.x_entry) < 1e-9);
  assert.ok(Math.abs(model.arc[model.arc.length - 1].x - inputs.circle.x_exit) < 1e-9);
  // Arc lies at circle radius from the centre.
  for (const p of model.arc) {
    const d = Math.hypot(p.x - model.circle.cx, p.y - model.circle.cy);
    assert.ok(Math.abs(d - model.circle.r) < 1e-9, `radius holds at x=${p.x}`);
  }
  // Slice edges match the computed model.
  const geom = outcome.analysis.model.geometry;
  assert.deepEqual(model.slices.map((s) => s.x0), geom.x_edges_m.slice(0, -1));
  assert.ok(model.stats.fos > 0);
  // Axes ticks inside bounds.
  assert.ok(model.ticks.x.values.every((t) => t >= model.bounds.minX - 1e-9
    && t <= model.bounds.maxX + 1e-9));
});

test('renderPlot produces a standalone SVG with all visual elements', () => {
  const { inputs, outcome } = acadsOutcome();
  const model = plot.buildPlotModel(outcome, inputs, {});
  const svg = plot.renderPlot(model, {});
  assert.equal(svg.tagName.toLowerCase(), 'svg');
  assert.equal(svg.getAttribute('xmlns'), 'http://www.w3.org/2000/svg');
  const text = svg.querySelectorAll('text');
  assert.ok(text.length > 8, 'axis labels and markers present');
  const paths = svg.querySelectorAll('path');
  assert.ok(paths.length >= 3, 'ground, arc and centre marker paths');
  const lines = svg.querySelectorAll('line');
  assert.ok(lines.length >= 10, 'grid, slice boundaries and radius line');
  // FoS stamp mirrors the computed value.
  const stamp = [...text].map((t) => t.textContent).join(' ');
  assert.match(stamp, /FoS = 0\.9872/);
  // Serialisable for the PDF pipeline.
  const str = plot.svgToString(svg);
  assert.match(str, /<svg/);
  assert.match(str, /xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.ok(str.length > 2000);
});

test('slice hover wiring exposes per-slice calculated data', () => {
  const { inputs, outcome } = acadsOutcome();
  const model = plot.buildPlotModel(outcome, inputs, {});
  let hovered = null;
  const svg = plot.renderPlot(model, {
    onSliceHover: (slice) => { hovered = slice; },
  });
  const hotspots = svg.querySelectorAll('rect[data-slice]');
  assert.equal(hotspots.length, model.slices.length);
  hotspots[0].dispatchEvent(new (globalThis.window.Event)('mouseenter'));
  assert.ok(hovered);
  assert.equal(hovered.index, 0);
  assert.ok(Number.isFinite(hovered.weight));
  assert.ok(Number.isFinite(hovered.alpha));
});

test('layered preset renders layer bands; water preset renders water line', () => {
  const layeredInputs = core.inputsFromPreset('layered');
  const layeredOutcome = core.runAnalysis(layeredInputs, core);
  const lm = plot.buildPlotModel(layeredOutcome, layeredInputs, {});
  assert.equal(lm.stats.layered, true);
  assert.equal(lm.layers.length, 2);
  const lsvg = plot.renderPlot(lm, {});
  assert.ok(lsvg.innerHTML.includes('clipPath') || lsvg.querySelector('clipPath'));

  const waterInputs = core.inputsFromPreset('watertable');
  const waterOutcome = core.runAnalysis(waterInputs, core);
  const wm = plot.buildPlotModel(waterOutcome, waterInputs, {});
  assert.equal(wm.waterY, 30);
  const wsvg = plot.renderPlot(wm, {});
  const texts = [...wsvg.querySelectorAll('text')].map((t) => t.textContent).join(' ');
  assert.match(texts, /water table 30/);
});

test('search outcome includes faint candidate arcs', () => {
  const inputs = core.inputsFromPreset('adaptivesearch');
  const outcome = core.runAnalysis(inputs, core);
  assert.equal(outcome.kind, 'search');
  const model = plot.buildPlotModel(outcome, inputs, {
    candidateArcs: outcome.search.candidates.slice(1, 5).map((c) => ({
      cx: c.center_x_m, cy: c.center_y_m, r: c.radius_m,
      entry: c.entry_x_m, exit: c.exit_x_m,
    })),
  });
  assert.equal(model.candidateArcs.length, 4);
  const svg = plot.renderPlot(model, {});
  assert.ok(svg.querySelectorAll('path').length >= 4 + 4);
});
