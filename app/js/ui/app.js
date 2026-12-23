// Application bootstrap: step navigation, run flow, exports, presets,
// import/reset, stale-result tracking, and advisory notes.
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

const PDF_LABEL = 'Export PDF report';
const PDF_LABEL_STALE = 'Export PDF — last run';
const JSON_LABEL = 'Download inputs';
const JSON_LABEL_STALE = 'Download inputs — last run';

const state = {
  step: 1,
  outcome: null,
  inputs: null,
  results: null,
  runFingerprint: null,
  stale: false,
  // Explicit result-state machine: idle (nothing/empty) → running →
  // idle+outcome (current) | stale (inputs edited) | failed.
  runState: 'idle',        // 'idle' | 'running' | 'failed'
  runTimestamp: null,      // Date of the last successful run
  runToken: 0,             // guards stale asynchronous run callbacks
};

const RUN_BUTTON_IDS = ['btn-run', 'btn-run-empty', 'btn-run-quick', 'btn-run-failed'];

function setRunButtonsDisabled(disabled) {
  for (const id of RUN_BUTTON_IDS) {
    const btn = $(id);
    if (btn) btn.disabled = disabled;
  }
}

/** Key-sorted JSON fingerprint so equal inputs always compare equal
 *  regardless of which producer built the object (readForm vs preset). */
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value).sort()) out[key] = canonical(value[key]);
    return out;
  }
  return value;
}

function fingerprint(obj) {
  return JSON.stringify(canonical(obj));
}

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
      label.textContent = state.outcome
        ? (state.stale ? 'Outdated' : 'Complete')
        : (state.runState === 'failed' ? 'Failed' : 'Awaiting run');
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

/* --------------------------- stale results --------------------------- */

function updateExportLabels() {
  $('btn-export-pdf').textContent = state.stale ? PDF_LABEL_STALE : PDF_LABEL;
  $('btn-export-json').textContent = state.stale ? JSON_LABEL_STALE : JSON_LABEL;
}

/**
 * Recompute whether the displayed results still match the form.
 * Results are only ever "current" when the form is byte-identical to the
 * inputs captured at run time.
 */
function refreshStale(fp = fingerprint(readForm())) {
  const hadResults = Boolean(state.outcome);
  state.stale = hadResults && fp !== state.runFingerprint;
  $('stale-banner').hidden = !state.stale;
  updateExportLabels();
  setStepStates();
}

/* --------------------------- advisories ------------------------------ */

function refreshAdvisories() {
  const warnings = core.advisoryWarnings(readForm());
  const list = $('advisory-list');
  list.textContent = '';
  for (const w of warnings) {
    const li = document.createElement('li');
    li.textContent = w.message;
    list.append(li);
  }
  $('advisory-summary').hidden = warnings.length === 0;
}

/**
 * Describe the SELECTED example and state whether it is the one actually
 * loaded in the form, so the initial/active preset is never ambiguous.
 */
function updatePresetDesc(fp = fingerprint(readForm())) {
  const id = $('preset-select').value;
  const base = presetDescription(id);
  const target = core.inputsFromPreset(id);
  const loaded = Boolean(target) && fp === fingerprint(target);
  const suffix = loaded ? '' : ' — not currently loaded; press “Load example” to apply it.';
  $('preset-desc').textContent = base + suffix;
  $('preset-select').title = base + suffix;
}

function onFormEdited(fp = fingerprint(readForm())) {
  refreshAdvisories();
  refreshStale(fp);
  updatePresetDesc(fp);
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
  if (state.runState === 'running') return; // one run at a time
  const token = ++state.runToken;
  state.runState = 'running';
  setRunButtonsDisabled(true);
  const inputs = readForm();
  const text = inputs.mode === 'search'
    ? 'Sampling circular candidates…' : 'Computing factors of safety…';
  showOverlay(text);
  // Yield a frame so the overlay paints before the synchronous compute.
  window.requestAnimationFrame(() => setTimeout(() => {
    if (token !== state.runToken) return; // superseded; a newer run owns the UI
    try {
      const { inputs: validInputs, outcome } = runFromForm(core);
      state.inputs = validInputs;
      state.outcome = outcome;
      state.runFingerprint = fingerprint(validInputs);
      state.runState = 'idle';
      state.runTimestamp = new Date();
      renderOutcome();
      showStep(4);
      refreshStale();
      updatePresetDesc();
    } catch (err) {
      // A failed run shows an explicit failed state and never leaves
      // previous results looking current (they are cleared).
      clearResults();
      state.runState = 'failed';
      updateResultBlocks();
      refreshStale();
      setStepStates();
      if (err.validationIssues) {
        enableLiveValidation();
        showStep(state.step, { focus: false });
        $('error-summary').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      } else {
        showCoreError(err);
      }
    } finally {
      if (token === state.runToken) {
        hideOverlay();
        setRunButtonsDisabled(false);
        setStepStates();
      }
    }
  }, 30));
}

function showCoreError(err) {
  showIssueList([err.message || String(err)]);
}

function showIssueList(messages) {
  const summary = $('error-summary');
  const list = $('error-summary-list');
  list.textContent = '';
  for (const message of messages) {
    const li = document.createElement('li');
    li.textContent = message;
    list.append(li);
  }
  summary.hidden = false;
  summary.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

/**
 * Single authority for which result block is visible. The three
 * presentation states are mutually exclusive:
 *  - results shown      ⇔ outcome != null (banner adds "stale" on top)
 *  - failed block shown ⇔ no outcome && runState === 'failed'
 *  - empty block shown  ⇔ no outcome && runState !== 'failed'
 */
function updateResultBlocks() {
  const hasResults = Boolean(state.outcome);
  const failed = !hasResults && state.runState === 'failed';
  $('results-content').hidden = !hasResults;
  $('results-actions').hidden = !hasResults;
  $('results-failed').hidden = !failed;
  $('results-empty').hidden = hasResults || failed;
}

function renderOutcome() {
  updateResultBlocks();
  $('results-sub').textContent = state.outcome.kind === 'search'
    ? 'Critical-search result: best sampled circle analysed with all three methods on identical geometry.'
    : 'Fixed-circle result: all three methods evaluated on identical generated slices.';

  state.results = renderResults($('results-content'), state.outcome, state.inputs, {
    runTimestamp: state.runTimestamp,
  });
}

/** Drop the result snapshot (keeps runState untouched). */
function clearResults() {
  state.outcome = null;
  state.inputs = null;
  state.results = null;
  state.runFingerprint = null;
  state.runTimestamp = null;
  // Remove the rendered dashboard too, so no stale candidate geometry or
  // FoS values can linger in the DOM after reset / example switch / failure.
  $('results-content').textContent = '';
}

/** Import / preset load / reset: back to the pristine empty state. */
function resetRunState() {
  clearResults();
  state.runState = 'idle';
  updateResultBlocks();
  refreshStale();
  updatePresetDesc();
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
      stale: state.stale,
      runTimestamp: state.runTimestamp,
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
    run_timestamp: state.runTimestamp ? state.runTimestamp.toISOString() : null,
    stale_at_export: state.stale,
    note: 'Import-compatible with the web application input schema. Carries the '
      + 'inputs of the last successful run (mark stale_at_export when inputs '
      + 'changed after that run).',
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

/* ------------------------------- import ----------------------------- */

/**
 * Validate and apply an exported inputs JSON file. The form is only
 * modified when the file parses, matches the export schema, and passes
 * full structural validation — invalid files never partially apply.
 */
async function importInputsFile(file) {
  let parsed;
  try {
    parsed = JSON.parse(await file.text());
  } catch (err) {
    showCoreError(new Error(
      `Import failed: the file is not valid JSON (${err.message}).`
      + ' Choose a file exported by “Download inputs”.'));
    return;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    showCoreError(new Error(
      'Import failed: expected a JSON object exported by “Download inputs”.'));
    return;
  }
  if (parsed.application !== undefined &&
      parsed.application !== 'GeoStability Workbench') {
    showCoreError(new Error(
      `Import failed: “${parsed.application}” is not a GeoStability Workbench export.`));
    return;
  }
  if (parsed.version !== undefined) {
    const fileMajor = Number(String(parsed.version).split('.')[0]);
    const appMajor = Number(String(core.APP_CORE_VERSION).split('.')[0]);
    if (Number.isFinite(fileMajor) && fileMajor > appMajor) {
      showCoreError(new Error(
        `Import failed: the file was exported by version ${parsed.version}, `
        + `which is newer than this application (v${core.APP_CORE_VERSION}).`));
      return;
    }
  }
  let inputs = null;
  if (parsed.inputs && typeof parsed.inputs === 'object' && !Array.isArray(parsed.inputs)) {
    inputs = parsed.inputs;
  } else if (parsed.ground || parsed.soil) {
    showCoreError(new Error(
      'Import failed: this looks like a bare inputs object. Expected the export '
      + 'format { application, version, inputs }.'));
    return;
  } else {
    showCoreError(new Error(
      'Import failed: the file has no “inputs” object. Choose a file exported '
      + 'by “Download inputs”.'));
    return;
  }

  const issues = core.validateInputs(inputs);
  if (issues.length > 0) {
    showIssueList(issues.map((i) => i.message));
    return;
  }

  writeForm(inputs);
  resetRunState();
  refreshAdvisories();
  flashButton($('btn-import'), 'Imported ✓');
}

/* ------------------------- two-step confirm -------------------------- */

/** Arm a button for a destructive action: first click asks, second executes. */
function armConfirm(btn, askText, restLabel, action) {
  let armed = false;
  let timer = null;
  const disarm = () => {
    armed = false;
    clearTimeout(timer);
    btn.classList.remove('btn-confirming');
    btn.textContent = restLabel;
  };
  btn.addEventListener('click', () => {
    if (!armed) {
      armed = true;
      btn.classList.add('btn-confirming');
      btn.textContent = askText;
      timer = setTimeout(disarm, 4500);
      return;
    }
    disarm();
    action();
  });
}

function flashButton(btn, text, ms = 1500) {
  const original = btn.dataset.restLabel || btn.textContent;
  btn.dataset.restLabel = original;
  btn.textContent = text;
  setTimeout(() => { btn.textContent = btn.dataset.restLabel || original; }, ms);
}

/* -------------------------------- init ------------------------------ */

function init() {
  $('app-version').textContent = `core v${core.APP_CORE_VERSION}`;

  writeForm(core.defaultInputs());
  initForm();

  // Live advisories + stale detection on any form edit (native events and
  // programmatic mutations dispatched by form.js as geostability:inputs-changed).
  $('analysis-form').addEventListener('change', () => onFormEdited());
  $('analysis-form').addEventListener('input', () => onFormEdited());
  $('analysis-form').addEventListener('geostability:inputs-changed', () => onFormEdited());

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

  // Presets — confirm before replacing edited inputs (M5).
  const presetLoad = $('preset-load');
  presetLoad.dataset.restLabel = 'Load example';
  let presetArmed = false;
  let presetTimer = null;
  const disarmPreset = () => {
    presetArmed = false;
    clearTimeout(presetTimer);
    presetLoad.classList.remove('btn-confirming');
    presetLoad.textContent = 'Load example';
  };
  $('preset-select').addEventListener('change', () => {
    disarmPreset();
    updatePresetDesc();
  });
  presetLoad.addEventListener('click', () => {
    const id = $('preset-select').value;
    const target = core.inputsFromPreset(id);
    if (!target) return;
    const same = fingerprint(readForm()) === fingerprint(target);
    if (!presetArmed && !same) {
      // Unsaved edits differ from the target preset: require a second click.
      presetArmed = true;
      presetLoad.classList.add('btn-confirming');
      presetLoad.textContent = 'Replace edits?';
      presetTimer = setTimeout(disarmPreset, 4500);
      return;
    }
    disarmPreset();
    const inputs = loadPresetIntoForm(id);
    if (!inputs) return;
    resetRunState();
    refreshAdvisories();
    flashButton(presetLoad, 'Loaded ✓');
  });

  // Reset (M1) — two-step confirmation restores the default example.
  const resetBtn = $('btn-reset');
  resetBtn.dataset.restLabel = 'Reset';
  armConfirm(resetBtn, 'Reset all fields?', 'Reset', () => {
    writeForm(core.defaultInputs());
    $('preset-select').value = 'acads1a';
    resetRunState();
    refreshAdvisories();
    showStep(1);
    flashButton(resetBtn, 'Reset ✓');
  });

  // Import (M2)
  $('btn-import').addEventListener('click', () => $('import-file').click());
  $('import-file').addEventListener('change', (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) importInputsFile(file);
  });

  // Circle re-derive (surfaces degenerate-geometry explanations)
  $('circle-rederive').addEventListener('click', () => {
    const result = rederiveCircle();
    if (result && typeof result.error === 'string') {
      showCoreError(new Error(result.error));
    }
  });

  // Run + exports (the quick-start Run button works from any step)
  $('btn-run').addEventListener('click', runAnalysis);
  $('btn-run-empty').addEventListener('click', runAnalysis);
  $('btn-run-quick').addEventListener('click', runAnalysis);
  $('btn-run-failed').addEventListener('click', runAnalysis);
  $('btn-export-pdf').addEventListener('click', exportPdf);
  $('btn-export-json').addEventListener('click', exportJson);

  // Mobile rail
  $('rail-toggle').addEventListener('click', () => {
    const open = $('rail').classList.toggle('is-open');
    $('rail-toggle').setAttribute('aria-expanded', String(open));
  });

  updateResultBlocks();
  updatePresetDesc();
  refreshAdvisories();
  refreshStale();
  setStepStates();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
