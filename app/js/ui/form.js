// Form layer: reads/writes the DOM as the single source of truth for
// application inputs, renders inline validation, and manages the
// conditional blocks (mode, soil type, water table, external actions,
// adaptive search).

import {
  validateInputs, parseNumberList, formatNumberList,
  groundFromInputs, circleFromInputs, soilFromInputs,
  searchSettingsFromInputs, externalFromInputs, runAnalysis, LIMITS,
} from '../core/index.js';
import { inputsFromPreset, deriveAcadsCircle, PRESETS } from '../core/presets.js';

const $ = (id) => document.getElementById(id);

const ERROR_IDS = {
  ground: 'error-ground',
  'circle.x_entry': 'error-circle-entry',
  'circle.x_exit': 'error-circle-exit',
  'circle.center_x': 'error-circle-cx',
  'circle.center_y': 'error-circle-cy',
  'circle.radius': 'error-circle-r',
  'soil.gamma': 'error-soil-gamma',
  'soil.c': 'error-soil-c',
  'soil.phi': 'error-soil-phi',
  'soil.u': 'error-soil-u',
  'soil.layers': 'error-soil-layers',
  'soil.water.y': 'error-soil-water-y',
  'soil.water.gamma_w': 'error-soil-water-gamma_w',
  'slices.count': 'error-slices-count',
  'slices.direction': 'error-slices-direction',
  'external.P': 'error-external-P',
  'external.Mp': 'error-external-Mp',
  'search.entries': 'error-search-entries',
  'search.exits': 'error-search-exits',
  'search.offsets': 'error-search-offsets',
  'search.entry_bounds': 'error-search-entry_bounds',
  'search.exit_bounds': 'error-search-exit_bounds',
  'search.offset_bounds': 'error-search-offset_bounds',
  'search.adaptive.max_levels': 'error-search-adaptive-max_levels',
  'search.adaptive.top_n': 'error-search-adaptive-top_n',
  'search.adaptive.coord_tol': 'error-search-adaptive-coord_tol',
  'search.adaptive.fos_tol': 'error-search-adaptive-fos_tol',
  'search.adaptive.max_candidates': 'error-search-adaptive-max_candidates',
};

const INPUT_IDS = {
  'circle.x_entry': 'circle-entry',
  'circle.x_exit': 'circle-exit',
  'circle.center_x': 'circle-cx',
  'circle.center_y': 'circle-cy',
  'circle.radius': 'circle-r',
  'soil.gamma': 'soil-gamma',
  'soil.c': 'soil-c',
  'soil.phi': 'soil-phi',
  'soil.u': 'soil-u',
  'soil.water.y': 'water-y',
  'soil.water.gamma_w': 'water-gw',
  'slices.count': 'slice-count',
  'slices.direction': 'slide-direction',
  'external.P': 'external-p',
  'external.Mp': 'external-mp',
  'search.entries': 'search-entries',
  'search.exits': 'search-exits',
  'search.offsets': 'search-offsets',
  'search.entry_bounds': 'search-entry-bounds',
  'search.exit_bounds': 'search-exit-bounds',
  'search.offset_bounds': 'search-offset-bounds',
  'search.adaptive.max_levels': 'adaptive-levels',
  'search.adaptive.top_n': 'adaptive-topn',
  'search.adaptive.coord_tol': 'adaptive-coltol',
  'search.adaptive.fos_tol': 'adaptive-fostol',
  'search.adaptive.max_candidates': 'adaptive-budget',
};

function num(id) {
  const raw = $(id).value.trim();
  if (raw === '') return NaN;
  const v = Number(raw);
  return Number.isFinite(v) ? v : NaN;
}

function checkedRadio(name) {
  const el = document.querySelector(`input[name="${name}"]:checked`);
  return el ? el.value : null;
}

/* ------------------------------ write ------------------------------ */

export function writeGroundRows(vertices) {
  const tbody = $('ground-rows');
  tbody.textContent = '';
  vertices.forEach((v, i) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td class="row-index">${i + 1}</td>
      <td><input class="input" type="number" step="any" inputmode="decimal"
                 data-field="x" value="${v.x}" aria-label="Vertex ${i + 1} x in metres"></td>
      <td><input class="input" type="number" step="any" inputmode="decimal"
                 data-field="y" value="${v.y}" aria-label="Vertex ${i + 1} y in metres"></td>
      <td class="cell-actions">
        <button type="button" class="btn-danger-ghost" data-remove-row
                aria-label="Remove vertex ${i + 1}" ${vertices.length <= 2 ? 'disabled' : ''}>✕</button>
      </td>`;
    tbody.append(tr);
  });
}

export function writeLayerRows(layers) {
  const tbody = $('layer-rows');
  tbody.textContent = '';
  layers.forEach((L, i) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td class="row-index">${i + 1}</td>
      <td><input class="input" type="number" step="any" data-field="top" value="${L.top}"
                 aria-label="Layer ${i + 1} top elevation"></td>
      <td><input class="input" type="number" step="any" data-field="bottom" value="${L.bottom}"
                 aria-label="Layer ${i + 1} bottom elevation"></td>
      <td><input class="input" type="number" step="any" data-field="gamma" value="${L.gamma}"
                 aria-label="Layer ${i + 1} unit weight"></td>
      <td><input class="input" type="number" step="any" data-field="c" value="${L.c}"
                 aria-label="Layer ${i + 1} cohesion"></td>
      <td><input class="input" type="number" step="any" data-field="phi" value="${L.phi}"
                 aria-label="Layer ${i + 1} friction angle"></td>
      <td><input class="input" type="number" step="any" data-field="u" value="${L.u}"
                 aria-label="Layer ${i + 1} pore pressure"></td>
      <td class="cell-actions">
        <button type="button" class="btn-danger-ghost" data-remove-row
                aria-label="Remove layer ${i + 1}" ${layers.length <= 1 ? 'disabled' : ''}>✕</button>
      </td>`;
    tbody.append(tr);
  });
}

/** Populate the whole form from an inputs object. */
export function writeForm(inputs) {
  writeGroundRows(inputs.ground.vertices);

  document.querySelectorAll('input[name="mode"]').forEach((el) => {
    el.checked = el.value === inputs.mode;
  });

  if (inputs.circle) {
    $('circle-entry').value = inputs.circle.x_entry;
    $('circle-exit').value = inputs.circle.x_exit;
    $('circle-cx').value = inputs.circle.center_x;
    $('circle-cy').value = inputs.circle.center_y ?? '';
    $('circle-r').value = inputs.circle.radius ?? '';
  } else {
    // Search presets carry circle: null — clear instead of leaving stale
    // values that would resurface if the user switches back to fixed mode.
    for (const id of ['circle-entry', 'circle-exit', 'circle-cx', 'circle-cy', 'circle-r']) {
      $(id).value = '';
    }
  }

  document.querySelectorAll('input[name="soil-type"]').forEach((el) => {
    el.checked = el.value === inputs.soil.type;
  });
  if (inputs.soil.type === 'layered') {
    writeLayerRows(inputs.soil.layers);
  } else {
    $('soil-gamma').value = inputs.soil.gamma;
    $('soil-c').value = inputs.soil.c;
    $('soil-phi').value = inputs.soil.phi;
    $('soil-u').value = inputs.soil.u;
  }
  $('water-enabled').checked = Boolean(inputs.soil.water?.enabled);
  if (inputs.soil.water) {
    $('water-y').value = inputs.soil.water.y;
    $('water-gw').value = inputs.soil.water.gamma_w;
  }

  $('slice-count').value = inputs.slices.count;
  $('slide-direction').value = String(inputs.slices.direction);

  document.querySelectorAll('input[name="method"]').forEach((el) => {
    el.checked = el.value === inputs.method;
  });

  $('external-enabled').checked = Boolean(inputs.external?.enabled);
  if (inputs.external) {
    $('external-p').value = inputs.external.P;
    $('external-mp').value = inputs.external.Mp;
  }

  if (inputs.search) {
    $('search-entries').value = formatNumberList(inputs.search.entries);
    $('search-exits').value = formatNumberList(inputs.search.exits);
    $('search-offsets').value = formatNumberList(inputs.search.offsets);
    $('search-entry-bounds').value = inputs.search.entry_bounds
      ? formatNumberList(inputs.search.entry_bounds) : '';
    $('search-exit-bounds').value = inputs.search.exit_bounds
      ? formatNumberList(inputs.search.exit_bounds) : '';
    $('search-offset-bounds').value = inputs.search.offset_bounds
      ? formatNumberList(inputs.search.offset_bounds) : '';
    $('adaptive-enabled').checked = Boolean(inputs.search.adaptive?.enabled);
    if (inputs.search.adaptive) {
      $('adaptive-levels').value = inputs.search.adaptive.max_levels;
      $('adaptive-topn').value = inputs.search.adaptive.top_n;
      $('adaptive-coltol').value = inputs.search.adaptive.coord_tol;
      $('adaptive-fostol').value = inputs.search.adaptive.fos_tol;
      $('adaptive-budget').value = inputs.search.adaptive.max_candidates;
    }
  }

  syncConditionalBlocks();
  clearFieldErrors();
}

/* ------------------------------ read ------------------------------- */

function parseListInput(id) {
  const { values, invalid } = parseNumberList($(id).value);
  if (invalid.length > 0) return { values: [...values, NaN], invalid };
  return { values, invalid };
}

function parseBoundsInput(id) {
  const raw = $(id).value.trim();
  if (raw === '') return null;
  const { values, invalid } = parseNumberList(raw);
  if (invalid.length > 0 || values.length !== 2) return [NaN, NaN];
  return values;
}

/** Read the complete inputs object from the DOM. */
export function readForm() {
  const vertices = [...document.querySelectorAll('#ground-rows tr')].map((tr) => {
    const x = tr.querySelector('[data-field="x"]').value.trim();
    const y = tr.querySelector('[data-field="y"]').value.trim();
    return {
      x: x === '' ? NaN : Number(x),
      y: y === '' ? NaN : Number(y),
    };
  });

  const mode = checkedRadio('mode') || 'fixed';
  let circle = null;
  if (mode === 'fixed') {
    circle = {
      x_entry: $('circle-entry').value.trim() === '' ? NaN : Number($('circle-entry').value),
      x_exit: $('circle-exit').value.trim() === '' ? NaN : Number($('circle-exit').value),
      center_x: $('circle-cx').value.trim() === '' ? NaN : Number($('circle-cx').value),
      center_y: $('circle-cy').value.trim() === '' ? NaN : Number($('circle-cy').value),
      radius: $('circle-r').value.trim() === '' ? NaN : Number($('circle-r').value),
    };
  }

  const soilType = checkedRadio('soil-type') || 'homogeneous';
  let soil;
  if (soilType === 'layered') {
    soil = {
      type: 'layered',
      layers: [...document.querySelectorAll('#layer-rows tr')].map((tr) => {
        const val = (f) => {
          const raw = tr.querySelector(`[data-field="${f}"]`).value.trim();
          return raw === '' ? NaN : Number(raw);
        };
        return {
          top: val('top'), bottom: val('bottom'), gamma: val('gamma'),
          c: val('c'), phi: val('phi'), u: val('u'),
        };
      }),
      water: readWater(),
    };
  } else {
    soil = {
      type: 'homogeneous',
      gamma: num('soil-gamma'),
      c: num('soil-c'),
      phi: num('soil-phi'),
      u: num('soil-u'),
      water: readWater(),
    };
  }

  const externalEnabled = $('external-enabled').checked;

  const inputs = {
    mode,
    ground: { vertices },
    circle,
    soil,
    slices: {
      count: $('slice-count').value.trim() === ''
        ? NaN : Number($('slice-count').value),
      direction: Number($('slide-direction').value),
    },
    method: checkedRadio('method') || 'bishop',
    external: {
      enabled: externalEnabled,
      P: $('external-p').value.trim() === '' ? NaN : Number($('external-p').value),
      Mp: $('external-mp').value.trim() === '' ? NaN : Number($('external-mp').value),
    },
    search: null,
  };

  const entries = parseListInput('search-entries');
  const exits = parseListInput('search-exits');
  const offsets = parseListInput('search-offsets');
  const search = {
    entries: entries.values,
    exits: exits.values,
    offsets: offsets.values,
    entry_bounds: parseBoundsInput('search-entry-bounds'),
    exit_bounds: parseBoundsInput('search-exit-bounds'),
    offset_bounds: parseBoundsInput('search-offset-bounds'),
    adaptive: {
      enabled: $('adaptive-enabled').checked,
      max_levels: $('adaptive-levels').value.trim() === ''
        ? NaN : Number($('adaptive-levels').value),
      top_n: $('adaptive-topn').value.trim() === ''
        ? NaN : Number($('adaptive-topn').value),
      coord_tol: $('adaptive-coltol').value.trim() === ''
        ? NaN : Number($('adaptive-coltol').value),
      fos_tol: $('adaptive-fostol').value.trim() === ''
        ? NaN : Number($('adaptive-fostol').value),
      max_candidates: $('adaptive-budget').value.trim() === ''
        ? NaN : Number($('adaptive-budget').value),
    },
  };
  const searchValuesFinite = [
    ...search.entries, ...search.exits, ...search.offsets,
    ...(search.entry_bounds ?? []), ...(search.exit_bounds ?? []),
    ...(search.offset_bounds ?? []),
    search.adaptive.max_levels, search.adaptive.top_n, search.adaptive.coord_tol,
    search.adaptive.fos_tol, search.adaptive.max_candidates,
  ].every(Number.isFinite);
  // In fixed mode keep the parsed settings when they are well-formed (so
  // preset comparison and exports see them) and fall back to null when the
  // hidden search fields hold unusable text.
  inputs.search = (mode === 'search' || searchValuesFinite) ? search : null;

  return inputs;
}

function readWater() {
  const enabled = $('water-enabled').checked;
  return {
    enabled,
    y: $('water-y').value.trim() === '' ? NaN : Number($('water-y').value),
    gamma_w: $('water-gw').value.trim() === '' ? NaN : Number($('water-gw').value),
  };
}

/* --------------------------- visibility ---------------------------- */

/**
 * First switch to layered soil: seed a contiguous two-layer profile derived
 * from the current ground elevations so the table is never born empty.
 * Existing rows are never overwritten.
 */
function seedLayerRows() {
  const vertices = [...document.querySelectorAll('#ground-rows tr')].map((tr) => {
    const y = tr.querySelector('[data-field="y"]').value.trim();
    return y === '' ? NaN : Number(y);
  }).filter(Number.isFinite);
  if (vertices.length < 2) return; // invalid ground — validation will flag it
  const maxY = Math.max(...vertices);
  const minY = Math.min(...vertices);
  const midY = (maxY + minY) / 2;
  writeLayerRows([
    { top: maxY, bottom: midY, gamma: 20, c: 5, phi: 25, u: 0 },
    { top: midY, bottom: minY - 20, gamma: 21, c: 10, phi: 30, u: 0 },
  ]);
}

export function syncConditionalBlocks() {
  const mode = checkedRadio('mode');
  $('circle-block').hidden = mode !== 'fixed';
  $('search-geometry-block').hidden = mode !== 'search';
  $('search-settings-block').hidden = mode !== 'search';

  const soilType = checkedRadio('soil-type');
  $('homogeneous-block').hidden = soilType !== 'homogeneous';
  $('layered-block').hidden = soilType !== 'layered';
  if (soilType === 'layered' && $('layer-rows').children.length === 0) {
    seedLayerRows();
  }

  const waterOn = $('water-enabled').checked;
  $('water-fields').hidden = !waterOn;

  const extOn = $('external-enabled').checked;
  $('external-fields').hidden = !extOn;

  const adaptiveOn = $('adaptive-enabled').checked;
  $('adaptive-fields').style.display = adaptiveOn ? '' : 'none';

  if (mode === 'search') {
    updateSearchDomainFacts();
  }
}

function updateSearchDomainFacts() {
  const dl = $('search-domain-facts');
  const inputs = readForm();
  const xs = inputs.ground.vertices.map((v) => v.x).filter(Number.isFinite);
  dl.textContent = '';
  if (xs.length < 2) return;
  const pairs = [
    ['Profile extent', `${Math.min(...xs).toFixed(2)} – ${Math.max(...xs).toFixed(2)} m`],
    ['Vertices', String(inputs.ground.vertices.length)],
    ['Searchable slices', `${inputs.slices.count} nominal`],
  ];
  for (const [k, v] of pairs) {
    const div = document.createElement('div');
    div.innerHTML = `<dt>${k}</dt><dd>${v}</dd>`;
    dl.append(div);
  }
}

/* --------------------------- validation ---------------------------- */

function clearFieldErrors() {
  document.querySelectorAll('.field-error').forEach((el) => {
    el.hidden = true;
    el.textContent = '';
  });
  document.querySelectorAll('[aria-invalid="true"]').forEach((el) => {
    el.removeAttribute('aria-invalid');
  });
  $('error-summary').hidden = true;
  $('error-summary-list').textContent = '';
}

function markInput(path, message) {
  const inputId = INPUT_IDS[path];
  if (inputId) {
    const input = $(inputId);
    input.setAttribute('aria-invalid', 'true');
    const errId = ERROR_IDS[path];
    if (errId && $(errId)) {
      const err = $(errId);
      err.textContent = message;
      err.hidden = false;
    }
    return;
  }
  if (path.startsWith('ground.vertices.')) {
    const idx = Number(path.split('.')[2]);
    const tr = document.querySelectorAll('#ground-rows tr')[idx];
    if (tr) {
      tr.querySelectorAll('input').forEach((i) => i.setAttribute('aria-invalid', 'true'));
    }
    const err = $('error-ground');
    if (!err.hidden) return; // keep the first row message
    err.textContent = message;
    err.hidden = false;
    return;
  }
  if (path.startsWith('soil.layers.')) {
    const idx = Number(path.split('.')[2]);
    const tr = document.querySelectorAll('#layer-rows tr')[idx];
    if (tr) {
      tr.querySelectorAll('input').forEach((i) => i.setAttribute('aria-invalid', 'true'));
    }
    const err = $('error-soil-layers');
    if (!err.hidden) return;
    err.textContent = message;
    err.hidden = false;
    return;
  }
  if (path === 'soil.layers') {
    const err = $('error-soil-layers');
    err.textContent = message;
    err.hidden = false;
  }
}

function issueForSummary(issue) {
  switch (true) {
    case issue.path === null || issue.path === undefined:
      return issue.message;
    case issue.path.startsWith('ground'):
      return `Ground profile — ${issue.message}`;
    case issue.path.startsWith('circle'):
      return `Slip circle — ${issue.message}`;
    case issue.path.startsWith('soil.layers'):
      return `Soil layers — ${issue.message}`;
    case issue.path.startsWith('soil.water'):
      return `Water table — ${issue.message}`;
    case issue.path.startsWith('soil'):
      return `Soil properties — ${issue.message}`;
    case issue.path.startsWith('slices'):
      return `Slices — ${issue.message}`;
    case issue.path.startsWith('external'):
      return `External actions — ${issue.message}`;
    case issue.path.startsWith('search'):
      return `Search — ${issue.message}`;
    case issue.path === 'method':
      return `Method — ${issue.message}`;
    case issue.path === 'mode':
      return issue.message;
    default:
      return issue.message;
  }
}

/**
 * Validate the current form state and display issues.
 * @returns {Array<{path: string|null, message: string}>} issues
 */
export function validateForm({ showSummary = true } = {}) {
  const inputs = readForm();
  const issues = validateInputs(inputs);
  clearFieldErrors();
  for (const issue of issues) {
    markInput(issue.path, issue.message);
  }
  if (issues.length > 0 && showSummary) {
    const summary = $('error-summary');
    const list = $('error-summary-list');
    list.textContent = '';
    for (const issue of issues) {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = '#main';
      a.textContent = issueForSummary(issue);
      a.addEventListener('click', (event) => {
        event.preventDefault();
        focusIssue(issue);
      });
      li.append(a);
      list.append(li);
    }
    summary.hidden = false;
  }
  return issues;
}

function focusIssue(issue) {
  let target = null;
  if (issue.path && INPUT_IDS[issue.path]) {
    target = $(INPUT_IDS[issue.path]);
  } else if (issue.path && issue.path.startsWith('ground.vertices.')) {
    const idx = Number(issue.path.split('.')[2]);
    target = document.querySelectorAll('#ground-rows tr')[idx]?.querySelector('input');
  } else if (issue.path && issue.path.startsWith('soil.layers.')) {
    const idx = Number(issue.path.split('.')[2]);
    target = document.querySelectorAll('#layer-rows tr')[idx]?.querySelector('input');
  } else if (issue.path === 'ground') {
    target = document.querySelector('#ground-rows input');
  } else if (issue.path === 'soil.layers') {
    target = document.querySelector('#layer-rows input');
  }
  if (target) {
    target.focus();
    target.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
}

/** Validate only the issues belonging to the given step. */
export function stepIssues(inputs, step) {
  const all = validateInputs(inputs);
  const prefixes = {
    1: ['ground', 'circle', 'mode'],
    2: ['soil'],
    3: ['slices', 'method', 'external', 'search', 'mode'],
    4: [],
  }[step] || [];
  return all.filter((i) => i.path === null ||
    prefixes.some((p) => i.path === p || i.path.startsWith(`${p}.`) ||
      i.path.startsWith(`${p}_`)));
}

/* ------------------------- DOM wiring (form) ---------------------------- */

let liveValidation = false;

/** Enable live inline validation (after the first failed Next/Run). */
export function enableLiveValidation() {
  liveValidation = true;
}

function afterEdit() {
  syncConditionalBlocks();
  if (liveValidation) validateForm();
  // Programmatic mutations (add/remove rows, re-derive) do not fire native
  // change/input events — notify the app so staleness stays accurate.
  document.getElementById('analysis-form')
    .dispatchEvent(new CustomEvent('geostability:inputs-changed', { bubbles: true }));
}

function wireGroundTable() {
  $('ground-add').addEventListener('click', () => {
    const inputs = readForm();
    const verts = inputs.ground.vertices;
    const last = verts[verts.length - 1];
    const prev = verts[verts.length - 2];
    let x = last?.x ?? 0;
    let y = last?.y ?? 0;
    if (prev && Number.isFinite(last.x) && Number.isFinite(prev.x)) {
      const dx = last.x - prev.x;
      if (Number.isFinite(dx) && dx > 0) x = last.x + dx;
      else x = last.x + 10;
    } else {
      x = (Number.isFinite(x) ? x : 0) + 10;
    }
    if (!Number.isFinite(y)) y = 0;
    verts.push({ x, y });
    if (verts.length > LIMITS.ground_vertices_max) {
      verts.pop();
      return;
    }
    writeGroundRows(verts);
    afterEdit();
  });
  $('ground-remove').addEventListener('click', () => {
    const inputs = readForm();
    if (inputs.ground.vertices.length <= 2) return;
    inputs.ground.vertices.pop();
    writeGroundRows(inputs.ground.vertices);
    afterEdit();
  });
  $('ground-rows').addEventListener('click', (event) => {
    const btn = event.target.closest('[data-remove-row]');
    if (!btn) return;
    const inputs = readForm();
    if (inputs.ground.vertices.length <= 2) return;
    const rows = [...$('ground-rows').children];
    inputs.ground.vertices.splice(rows.indexOf(btn.closest('tr')), 1);
    writeGroundRows(inputs.ground.vertices);
    afterEdit();
  });
}

function wireLayerTable() {
  $('layer-add').addEventListener('click', () => {
    const inputs = readForm();
    const layers = inputs.soil.type === 'layered' ? inputs.soil.layers : [];
    if (layers.length >= LIMITS.layers_max) return;
    const top = layers.length > 0 ? layers[layers.length - 1].bottom : 30;
    layers.push({ top, bottom: top - 10, gamma: 20, c: 5, phi: 25, u: 0 });
    writeLayerRows(layers);
    afterEdit();
  });
  $('layer-remove').addEventListener('click', () => {
    const inputs = readForm();
    if (inputs.soil.type !== 'layered' || inputs.soil.layers.length <= 1) return;
    inputs.soil.layers.pop();
    writeLayerRows(inputs.soil.layers);
    afterEdit();
  });
  $('layer-rows').addEventListener('click', (event) => {
    const btn = event.target.closest('[data-remove-row]');
    if (!btn) return;
    const inputs = readForm();
    if (inputs.soil.type !== 'layered' || inputs.soil.layers.length <= 1) return;
    const rows = [...$('layer-rows').children];
    inputs.soil.layers.splice(rows.indexOf(btn.closest('tr')), 1);
    writeLayerRows(inputs.soil.layers);
    afterEdit();
  });
}

/** Wire all form-local DOM handlers (tables, conditional blocks, live validation). */
export function initForm() {
  wireGroundTable();
  wireLayerTable();
  const formEl = $('analysis-form');
  formEl.addEventListener('change', (event) => {
    if (event.target.name === 'mode' || event.target.name === 'soil-type' ||
        event.target.id === 'water-enabled' || event.target.id === 'external-enabled' ||
        event.target.id === 'adaptive-enabled') {
      syncConditionalBlocks();
    }
    if (liveValidation) validateForm();
  });
  formEl.addEventListener('input', (event) => {
    if (liveValidation && event.target.matches('input[type="number"], input[type="text"]')) {
      validateForm({ showSummary: false });
    }
  });
  formEl.addEventListener('submit', (event) => event.preventDefault());
}

/* ------------------------------ presets ---------------------------- */

export function loadPresetIntoForm(presetId) {
  const inputs = inputsFromPreset(presetId);
  if (!inputs) return null;
  writeForm(inputs);
  return readForm();
}

export function presetDescription(presetId) {
  const preset = PRESETS.find((p) => p.id === presetId);
  return preset ? preset.description : '';
}

/* ---------------------------- re-derive ---------------------------- */

export function rederiveCircle() {
  const inputs = readForm();
  if (!inputs.circle) return null;
  const next = {
    ...inputs,
    circle: { ...inputs.circle },
    ground: structuredClone(inputs.ground),
  };
  const verticesOk = next.ground.vertices.length >= 2 &&
    next.ground.vertices.every((v) => Number.isFinite(v.x) && Number.isFinite(v.y));
  if (!verticesOk || !Number.isFinite(next.circle.center_x) ||
      !Number.isFinite(next.circle.x_entry) || !Number.isFinite(next.circle.x_exit)) {
    return { error: 'Cannot re-derive the circle: the ground profile and the entry, '
      + 'exit and centre x values must all be finite numbers first.' };
  }
  // Degenerate chord: the derivation divides by (y_exit − y_entry).
  const ground = next.ground.vertices;
  const groundYat = (x) => {
    for (let i = 0; i < ground.length - 1; i += 1) {
      const a = ground[i];
      const b = ground[i + 1];
      if (x >= a.x && x <= b.x) {
        if (b.x === a.x) return a.y;
        return a.y + ((x - a.x) / (b.x - a.x)) * (b.y - a.y);
      }
    }
    return NaN;
  };
  const yEntry = groundYat(next.circle.x_entry);
  const yExit = groundYat(next.circle.x_exit);
  if (!Number.isFinite(yEntry) || !Number.isFinite(yExit)) {
    return { error: 'Cannot re-derive the circle: entry and exit must lie inside '
      + 'the ground-profile x range.' };
  }
  if (Math.abs(yExit - yEntry) < 1e-12) {
    return { error: 'Cannot re-derive the circle: entry and exit are at the same '
      + `ground elevation (${yEntry} m), so the centre is undefined for a horizontal `
      + 'chord. Move entry or exit to a different ground elevation, or enter the '
      + 'centre y and radius manually.' };
  }
  deriveAcadsCircle(next);
  if (!Number.isFinite(next.circle.center_y) || !Number.isFinite(next.circle.radius) ||
      !(next.circle.radius > 0)) {
    return { error: 'Cannot re-derive the circle: the resulting centre or radius is '
      + 'not a finite positive value for this profile — adjust entry, exit or '
      + 'centre x and try again.' };
  }
  $('circle-cy').value = next.circle.center_y;
  $('circle-r').value = next.circle.radius;
  // Values were written programmatically — notify the app (stale detection).
  document.getElementById('analysis-form')
    .dispatchEvent(new CustomEvent('geostability:inputs-changed', { bubbles: true }));
  return next.circle;
}

/* ------------------------------ run -------------------------------- */

/**
 * Validate, run, and return the outcome. Throws GeoError on core
 * failures (surfaced by the caller) after displaying form issues.
 */
export function runFromForm(core) {
  const issues = validateForm();
  if (issues.length > 0) {
    const err = new Error('Validation failed');
    err.validationIssues = issues;
    throw err;
  }
  const inputs = readForm();
  return { inputs, outcome: runAnalysis(inputs, core) };
}

export { groundFromInputs, circleFromInputs, soilFromInputs,
  searchSettingsFromInputs, externalFromInputs, LIMITS };
