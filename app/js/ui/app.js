// Application bootstrap: step navigation, run flow, exports.
// Form DOM handling lives in form.js (initForm); the numerical core is
// only ever entered through runFromForm/core.runAnalysis.

import * as core from '../core/index.js';
import {
  readForm, writeForm, validateForm, syncConditionalBlocks,
  loadPresetIntoForm, presetDescription, rederiveCircle, runFromForm,
  initForm, enableLiveValidation, stepIssues,
} from './form.js';
import { renderResults } from './results.js';
import { buildReportData, downloadPdf } from './report.js';

const $ = (id) => document.getElementById(id);

const state = {
  step: 1,
  outcome: null,
  inputs: null,
  results: null,
};

/* ----------------------------- navigation ---------------------------- */

function setStepStates() {
  document.querySelectorAll('.step-link').forEach((btn) => {
    const step = Number(btn.dataset.step);
    const label = btn.querySelector('.step-state');
    btn.classList.toggle('is-done', step < state.step);
    if (step === state.step) {
      btn.setAttribute('aria-current', 'step');
    } else {
      btn.removeAttribute('aria-current');
    }
    if (step === 4) {
      label.textContent = state.outcome ? 'Complete' : 'Awaiting run';
    } else if (step < state.step) {
      label.textContent = 'Done';
    } else if (step === state.step) {
      label.textContent = 'In progress';
    } else {
      label.textContent = 'Not started';
    }
  });
}

function showStep(step, { focus = true } = {}) {
  state.step = step;
  document.querySelectorAll('.step-panel').forEach((panel) => {
    panel.hidden = Number(panel.dataset.panel) !== step;
  });
  setStepStates();
  $('rail').classList.remove('is-open');
  $('rail-toggle').setAttribute('aria-expanded', 'false');
  if (focus) {
    const panel = document.querySelector(`.step-panel[data-panel="${step}"]`);
    const heading = panel?.querySelector('h1');
    if (heading) {
      heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: true });
    }
    window.scrollTo(0, 0);
  }
}

function tryAdvance(fromStep) {
  const inputs = readForm();
  const issues = stepIssues(inputs, fromStep);
  if (issues.length > 0) {
    enableLiveValidation();
    validateForm();
    $('error-summary').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    return false;
  }
  validateForm({ showSummary: false });
  return true;
}

/* -------------------------------- run ------------------------------- */

function showOverlay(text) {
  $('run-overlay-text').textContent = text;
  $('run-overlay').hidden = false;
}

function hideOverlay() {
  $('run-overlay').hidden = true;
}

function runAnalysis() {
  const inputs = readForm();
  const text = inputs.mode === 'search'
    ? 'Sampling circular candidates…' : 'Computing factors of safety…';
  showOverlay(text);
  // Yield a frame so the overlay paints before the synchronous compute.
  window.requestAnimationFrame(() => setTimeout(() => {
    try {
      const { inputs: validInputs, outcome } = runFromForm(core);
      state.inputs = validInputs;
      state.outcome = outcome;
      renderOutcome();
      showStep(4);
    } catch (err) {
      // A failed run invalidates any previously displayed results.
      resetRunState();
      if (err.validationIssues) {
        enableLiveValidation();
        showStep(state.step, { focus: false });
        $('error-summary').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      } else {
        showCoreError(err);
      }
    } finally {
      hideOverlay();
    }
  }, 30));
}

function showCoreError(err) {
  const summary = $('error-summary');
  const list = $('error-summary-list');
  list.textContent = '';
  const li = document.createElement('li');
  li.textContent = err.message || String(err);
  list.append(li);
  summary.hidden = false;
  summary.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function renderOutcome() {
  $('results-empty').hidden = true;
  $('results-content').hidden = false;
  $('results-actions').hidden = false;
  $('results-sub').textContent = state.outcome.kind === 'search'
    ? 'Critical-search result: best sampled circle analysed with all three methods on identical geometry.'
    : 'Fixed-circle result: all three methods evaluated on identical generated slices.';

  state.results = renderResults($('results-content'), state.outcome, state.inputs, {
    onPlotRepaint: () => {},
  });
}

function resetRunState() {
  state.outcome = null;
  state.inputs = null;
  state.results = null;
  $('results-content').hidden = true;
  $('results-empty').hidden = false;
  $('results-actions').hidden = true;
  setStepStates();
}

/* ------------------------------- exports ---------------------------- */

async function exportPdf() {
  if (!state.outcome || !state.results) return;
  const btn = $('btn-export-pdf');
  btn.disabled = true;
  const original = btn.textContent;
  btn.textContent = 'Rendering PDF…';
  try {
    const data = buildReportData(state.outcome, state.inputs, {
      generatedAt: new Date(),
    });
    const filename = `geostability-report-${new Date().toISOString().slice(0, 10)}.pdf`;
    await downloadPdf(data, state.results.getSvg(), filename);
  } catch (err) {
    showCoreError(new Error(`PDF export failed: ${err.message || err}`));
  } finally {
    btn.disabled = false;
    btn.textContent = original;
  }
}

function exportJson() {
  if (!state.inputs) return;
  const payload = {
    application: 'GeoStability Workbench',
    version: core.APP_CORE_VERSION,
    exported_at: new Date().toISOString(),
    note: 'Import-compatible with the web application input schema.',
    inputs: state.inputs,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `geostability-inputs-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

/* -------------------------------- init ------------------------------ */

function init() {
  $('app-version').textContent = `core v${core.APP_CORE_VERSION}`;

  writeForm(core.defaultInputs());
  initForm();

  // Step navigation
  document.querySelectorAll('.step-link').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = Number(btn.dataset.step);
      if (target === state.step) return;
      if (target > state.step && target > 1) {
        // Gate forward jumps by validating every skipped step.
        for (let s = state.step; s < target; s += 1) {
          if (s === 4) break;
          if (!tryAdvance(s)) return;
        }
      }
      showStep(target);
    });
  });
  document.querySelectorAll('[data-next]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const from = state.step;
      if (tryAdvance(from)) showStep(Number(btn.dataset.next));
    });
  });
  document.querySelectorAll('[data-prev]').forEach((btn) => {
    btn.addEventListener('click', () => showStep(Number(btn.dataset.prev)));
  });

  // Presets
  $('preset-load').addEventListener('click', () => {
    const id = $('preset-select').value;
    const inputs = loadPresetIntoForm(id);
    if (!inputs) return;
    resetRunState();
    $('preset-select').title = presetDescription(id);
    const btn = $('preset-load');
    const original = btn.textContent;
    btn.textContent = 'Loaded ✓';
    setTimeout(() => { btn.textContent = original; }, 1400);
  });

  // Circle re-derive
  $('circle-rederive').addEventListener('click', () => rederiveCircle());

  // Run + exports
  $('btn-run').addEventListener('click', runAnalysis);
  $('btn-run-empty').addEventListener('click', runAnalysis);
  $('btn-export-pdf').addEventListener('click', exportPdf);
  $('btn-export-json').addEventListener('click', exportJson);

  // Mobile rail
  $('rail-toggle').addEventListener('click', () => {
    const open = $('rail').classList.toggle('is-open');
    $('rail-toggle').setAttribute('aria-expanded', String(open));
  });

  setStepStates();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
