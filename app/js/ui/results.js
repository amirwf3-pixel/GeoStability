// Results dashboard: factor-of-safety cards, search diagnostics, method
// comparison, warnings/assumptions, and the interactive engineering plot.

import { buildPlotModel, renderPlot } from './plot.js';

function h(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else node.setAttribute(k, v);
  }
  for (const child of [].concat(children)) {
    if (child === null || child === undefined) continue;
    node.append(child);
  }
  return node;
}

function fmt(v, digits = 4) {
  if (!Number.isFinite(v)) return '—';
  return v.toFixed(digits);
}

function methodCard(name, result, isPrimary, extra = []) {
  const badges = [];
  if (result.converged) {
    badges.push(h('span', { class: 'badge badge-ok', text: 'Converged' }));
  }
  if (Number.isInteger(result.iterations)) {
    badges.push(h('span', {
      class: 'badge badge-neutral',
      text: `${result.iterations} iteration${result.iterations === 1 ? '' : 's'}`,
    }));
  }
  return h('div', { class: `fos-card${isPrimary ? ' is-primary' : ''}` }, [
    h('div', { class: 'fos-method', text: name }),
    h('div', { class: 'fos-value' }, [
      document.createTextNode(fmt(result.factor_of_safety)),
      h('span', { class: 'fos-unit', text: ' FoS' }),
    ]),
    h('div', { class: 'fos-meta' }, [
      ...badges,
      ...extra.map((e) => h('span', { text: e })),
    ]),
  ]);
}

function searchStatsCard(search, methodLabel) {
  const rows = [
    ['Search method', methodLabel, true],
    ['Initial grid minimum', fmt(search.initial_minimum_sampled_factor_of_safety, 6), false],
    ['Final sampled minimum', fmt(search.minimum_sampled_factor_of_safety, 6), false],
    ['Valid candidates', String(search.valid_candidate_count), false],
    ['Rejected candidates', String(search.rejected_candidate_count), false],
    ['Refinement levels', String(search.refinement_levels_completed), false],
    ['Grid evaluations', String(search.cumulative_grid_evaluations), false],
    ['Final grid size', String(search.final_grid_combination_count), false],
    ['Stopping reason', search.stopping_reason.replace(/_/g, ' '), true],
    ['Best entry / exit (m)',
      `${fmt(search.best_candidate.entry_x_m, 3)} / ${fmt(search.best_candidate.exit_x_m, 3)}`, false],
    ['Best centre offset (m)', fmt(search.best_candidate.offset_m, 3), false],
    ['Best radius (m)', fmt(search.best_candidate.radius_m, 3), false],
  ];
  const dl = h('dl', { class: 'facts' });
  for (const [k, v, isText] of rows) {
    dl.append(h('dt', { text: k }), h('dd', { class: isText ? 'text' : '', text: v }));
  }
  return h('div', { class: 'card' }, [
    h('h3', { class: 'card-title', text: 'Critical search diagnostics' }),
    dl,
    h('p', { class: 'method-note', text: search.search_scope }),
  ]);
}

function refinementHistoryTable(search) {
  if (!search || !Array.isArray(search.refinement_history) || search.refinement_history.length < 2) {
    return null;
  }
  const head = h('thead', {}, [h('tr', {}, [
    h('th', { text: 'Level' }),
    h('th', { class: 'num', text: 'Min FoS' }),
    h('th', { class: 'num', text: 'Grid (E×X×O)' }),
    h('th', { class: 'num', text: 'Valid' }),
    h('th', { class: 'num', text: 'Improvement' }),
  ])]);
  const body = h('tbody');
  for (const rec of search.refinement_history) {
    body.append(h('tr', {}, [
      h('td', { text: rec.level === 0 ? 'Initial grid' : `Level ${rec.level}` }),
      h('td', { class: 'num', text: fmt(rec.minimum_sampled_factor_of_safety, 6) }),
      h('td', {
        class: 'num',
        text: `${rec.entry_grid_count}×${rec.exit_grid_count}×${rec.offset_grid_count}`,
      }),
      h('td', { class: 'num', text: String(rec.valid_candidate_count) }),
      h('td', {
        class: 'num',
        text: Number.isFinite(rec.improvement) && rec.level > 0
          ? fmt(rec.improvement, 6) : '—',
      }),
    ]));
  }
  return h('div', { class: 'card' }, [
    h('div', { class: 'table-scroll' }, [
      h('table', { class: 'data-table' }, [
        h('caption', { text: 'Refinement history' }),
        head, body,
      ]),
    ]),
  ]);
}

function comparisonTable(analysis, externalApplied) {
  const rows = [
    ['Ordinary / Fellenius', analysis.fellenius, analysis.fellenius.diagnostics],
    ['Bishop Simplified', analysis.bishop, null],
    ['Janbu Simplified (uncorrected)', {
      ...analysis.janbu,
      factor_of_safety: analysis.janbu.uncorrected_factor_of_safety,
    }, null],
  ];
  const body = h('tbody');
  for (const [label, res, diag] of rows) {
    const warn = diag && diag.has_negative_effective_normal_force;
    body.append(h('tr', {}, [
      h('td', { text: label }),
      h('td', { class: 'num', text: fmt(res.factor_of_safety) }),
      h('td', { class: 'num', text: Number.isInteger(res.iterations) ? String(res.iterations) : '—' }),
      h('td', {}, [
        warn
          ? h('span', { class: 'badge badge-warn', text: 'Negative N′ slices' })
          : h('span', { class: 'badge badge-ok', text: 'OK' }),
      ]),
    ]));
  }
  const notes = [h('p', { class: 'method-note', text: analysis.note })];
  if (externalApplied) {
    notes.push(h('p', {
      class: 'method-note',
      text: 'Prescribed external actions are applied to Bishop only — the Fellenius and '
        + 'Janbu kernels do not accept external loads or moments, so their values are '
        + 'reported without them and are not directly comparable here.',
    }));
  }
  return h('div', { class: 'card' }, [
    h('div', { class: 'table-scroll' }, [
      h('table', { class: 'data-table' }, [
        h('caption', { text: 'Method comparison on identical geometry' }),
        h('thead', {}, [h('tr', {}, [
          h('th', { text: 'Method' }),
          h('th', { class: 'num', text: 'FoS' }),
          h('th', { class: 'num', text: 'Iterations' }),
          h('th', { text: 'Status' }),
        ])]),
        body,
      ]),
    ]),
    ...notes,
  ]);
}

function collectWarnings(outcome, inputs) {
  const warnings = [];
  const analysis = outcome.analysis;
  const fell = analysis.fellenius;

  if (fell.diagnostics?.has_negative_effective_normal_force) {
    const idx = fell.diagnostics.negative_effective_normal_slice_indices
      .slice(0, 8).join(', ');
    warnings.push({
      level: 'warn',
      text: 'Ordinary/Fellenius reports a negative effective normal force on slice(s) '
        + `${idx}. The reference kernel does not correct tension — review the slice model `
        + 'and tension treatment before using this value.',
    });
  }
  if (analysis.external_actions_applied) {
    warnings.push({
      level: 'info',
      text: 'Prescribed external actions (P, M_p) are active for Bishop. They are user-'
        + 'prescribed slice resultants, not derived from surcharge or surface-water geometry.',
    });
  }
  if (outcome.kind === 'search') {
    warnings.push({ level: 'info', text: outcome.search.search_scope });
    const bounds = outcome.search.search_domain_bounds;
    const best = outcome.search.best_candidate;
    if (bounds && best) {
      const atEdge = [
        ['entry', best.entry_x_m, bounds.entry_x_m],
        ['exit', best.exit_x_m, bounds.exit_x_m],
        ['offset', best.offset_m, bounds.center_offsets_m],
      ].filter(([, v, range]) => range &&
        (Math.abs(v - range[0]) < 1e-9 || Math.abs(v - range[1]) < 1e-9));
      if (atEdge.length > 0) {
        warnings.push({
          level: 'warn',
          text: `The best candidate sits on the ${atEdge.map((a) => a[0]).join('/')} `
            + 'search bound. Expand the bounds and repeat before relying on this minimum.',
        });
      }
    }
  }
  if (analysis.bishop.factor_of_safety < 1) {
    warnings.push({
      level: 'info',
      text: 'Computed FoS < 1 indicates the resisting forces are smaller than the driving '
        + 'forces for this model under the stated assumptions. This is a model result, '
        + 'not a stability assessment of any real slope.',
    });
  }
  if (!warnings.some((w) => w.level === 'warn')) {
    warnings.push({
      level: 'ok',
      text: 'No kernel-level warnings (tension, budget, bound saturation) for this run.',
    });
  }
  warnings.push({
    level: 'info',
    text: 'Research software: not certified, not code-compliant, not a substitute for '
      + 'project-specific investigation, engineering judgement or independent review.',
  });
  return warnings;
}

function interpretation(outcome) {
  const externalNote = outcome.analysis.external_actions_applied
    ? ' Prescribed external actions (P, M_p) are included in the Bishop row only; '
      + 'Ordinary/Fellenius and Janbu rows are reported without them, so those rows are '
      + 'not a like-for-like load comparison.'
    : '';
  return h('div', { class: 'interpretation' }, [
    h('strong', { text: 'How to read this result' }),
    h('p', {
      text: 'The three methods use different equilibrium assumptions on identical slices; the '
        + 'spread between them is a measure of method sensitivity, not uncertainty in a single '
        + 'truth. Bishop Simplified (moment + vertical equilibrium) is reported as the primary '
        + 'value. Ordinary/Fellenius neglects interslice forces and is often more conservative '
        + 'than Bishop in practice, but this is not guaranteed for every slope — it can '
        + 'occasionally report a higher value. Janbu Simplified satisfies horizontal force '
        + 'equilibrium without overall moment equilibrium. An FoS above 1 means the modelled '
        + 'resisting forces exceed the driving forces under the stated assumptions — it is not '
        + 'proof that a real slope is safe; an FoS below 1 is a model result under those same '
        + 'assumptions, not a stability assessment of any real slope. Differences are '
        + 'descriptive — they are not correction factors, and no value here constitutes a '
        + 'design check.' + externalNote,
    }),
  ]);
}

/**
 * Render the full results dashboard.
 *
 * @param {HTMLElement} container
 * @param {object} outcome from runAnalysis
 * @param {object} inputs application inputs (the run snapshot)
 * @param {{runTimestamp?: Date|null}} [meta] snapshot provenance
 * @returns {{plotModel: object, getSvg: Function, warnings: Array}}
 */
export function renderResults(container, outcome, inputs, meta = {}) {
  container.textContent = '';

  const analysis = outcome.analysis;
  const methodKey = inputs.method || 'bishop';
  const primaryLabel = {
    bishop: 'Bishop Simplified',
    fellenius: 'Ordinary / Fellenius',
    janbu: 'Janbu Simplified',
  }[methodKey];

  const cards = h('div', { class: 'fos-grid' }, [
    methodCard('Bishop Simplified', analysis.bishop, methodKey === 'bishop', [
      `residual ${analysis.bishop.fixed_point_residual.toExponential(1)}`,
    ]),
    methodCard('Ordinary / Fellenius', analysis.fellenius, methodKey === 'fellenius', [
      'closed form',
    ]),
    methodCard('Janbu Simplified', analysis.janbu, methodKey === 'janbu', [
      `F₀ uncorrected${analysis.janbu.correction_factor !== 1
        ? `, f₀ = ${analysis.janbu.correction_factor}` : ''}`,
    ]),
  ]);

  const circle = outcome.kind === 'search'
    ? {
      x: outcome.search.best_candidate.entry_x_m,
      x2: outcome.search.best_candidate.exit_x_m,
      cx: outcome.search.best_candidate.center_x_m,
      cy: outcome.search.best_candidate.center_y_m,
      r: outcome.search.best_candidate.radius_m,
    }
    : {
      x: inputs.circle.x_entry,
      x2: inputs.circle.x_exit,
      cx: inputs.circle.center_x,
      cy: inputs.circle.center_y,
      r: inputs.circle.radius,
    };
  const model = analysis.model;
  const geoFacts = h('dl', { class: 'facts' });
  const sliceCount = model.slice_count;
  const boundaryCount = model.geometry.x_edges_m.length; // one line per edge
  const factPairs = [
    ['Entry / exit x (m)', `${fmt(circle.x, 3)} / ${fmt(circle.x2, 3)}`, false],
    ['Centre (m)', `(${fmt(circle.cx, 3)}, ${fmt(circle.cy, 3)})`, false],
    ['Radius (m)', fmt(circle.r, 3), false],
    ['Nominal slice count', String(inputs.slices.count), false],
    ['Computational slices', String(sliceCount), false],
    ['Slice boundaries', String(boundaryCount), false],
    ['Soil units', String(model.layer_count), false],
    ['Groundwater', model.groundwater.type === 'hydrostatic_water_table'
      ? `water table @ ${fmt(model.groundwater.water_table_y_m, 2)} m` : 'constant base u', true],
    ['Sliding direction', inputs.slices.direction === -1
      ? 'toward decreasing x' : 'toward increasing x', true],
  ];
  for (const [k, v, isText] of factPairs) {
    geoFacts.append(h('dt', { text: k }), h('dd', { class: isText ? 'text' : '', text: v }));
  }
  const geometryCard = h('div', { class: 'card' }, [
    h('h3', { class: 'card-title', text: 'Model geometry' }),
    geoFacts,
  ]);

  const warnings = collectWarnings(outcome, inputs);
  const warningItems = h('ul', { class: 'warning-list' });
  for (const w of warnings) {
    warningItems.append(h('li', { class: `warning-item-${w.level}`, text: w.text }));
  }
  const warningsCard = h('div', { class: 'card' }, [
    h('h3', { class: 'card-title', text: 'Warnings & interpretation limits' }),
    warningItems,
  ]);

  const assumptionSet = new Set([
    ...model.assumptions,
    ...analysis.bishop.assumptions,
  ]);
  const assumptionsCard = h('div', { class: 'card' }, [
    h('h3', { class: 'card-title', text: 'Method assumptions in force' }),
    h('ul', { class: 'assumptions' },
      [...assumptionSet].map((a) => h('li', { text: a }))),
  ]);

  const plotOptions = { method: methodKey };
  if (outcome.kind === 'search') {
    const sorted = outcome.search.candidates
      .slice()
      .sort((a, b) => a.factor_of_safety - b.factor_of_safety)
      .slice(1, 9);
    plotOptions.candidateArcs = sorted.map((c) => ({
      cx: c.center_x_m, cy: c.center_y_m, r: c.radius_m,
      entry: c.entry_x_m, exit: c.exit_x_m,
    }));
  }
  const plotModel = buildPlotModel(outcome, inputs, plotOptions);

  const state = {
    showLayers: true,
    showSlices: true,
    showWater: true,
    showCandidates: outcome.kind === 'search',
    selectedSlice: null,
  };

  const wrap = h('div', { class: 'plot-svg-wrap', style: 'position:relative' });
  let tooltip = null;

  // The caption must describe exactly what the figure renders: the
  // candidate-arcs sentence exists only when ghost arcs are present AND
  // visible (fixed-circle runs never render them; the toggle can hide them).
  const candidateArcCount = (plotOptions.candidateArcs || []).length;
  const captionBase = `Ground profile, ${plotModel.stats.layered ? 'soil layers, ' : ''}`
    + `circular slip surface, ${plotModel.stats.sliceCount} slices `
    + `(${plotModel.stats.sliceCount + 1} boundaries), `
    + `circle centre and radius${plotModel.waterY !== null ? ', water table' : ''}. `
    + 'Hover a slice for its properties.';
  const captionEl = h('p', { class: 'plot-caption', text: captionBase });
  const updateCaption = () => {
    const arcsVisible = candidateArcCount > 0 && state.showCandidates;
    captionEl.textContent = arcsVisible
      ? `${captionBase} Dashed grey arcs are next-best search candidates.`
      : captionBase;
  };

  const addHighlight = (svg, sliceIndex) => {
    const existing = svg.querySelector('path[data-highlight]');
    if (existing) existing.remove();
    if (sliceIndex === null || !state.showSlices) return;
    const s = plotModel.slices[sliceIndex];
    if (!s) return;
    const { project } = plotModel;
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('data-highlight', '');
    p.setAttribute('d',
      `M${project.sx(s.x0)} ${project.sy(s.top0)}L${project.sx(s.x1)} ${project.sy(s.top1)}`
      + `L${project.sx(s.x1)} ${project.sy(s.base1)}L${project.sx(s.x0)} ${project.sy(s.base0)}Z`);
    p.setAttribute('fill', '#0d7a6f');
    p.setAttribute('opacity', '0.18');
    p.setAttribute('stroke', '#0d7a6f');
    p.setAttribute('stroke-width', '1.5');
    p.setAttribute('pointer-events', 'none');
    svg.appendChild(p);
  };

  const paint = () => {
    const visible = { ...plotModel };
    if (!state.showLayers) visible.layers = [];
    if (!state.showWater) visible.waterY = null;
    if (!state.showCandidates) visible.candidateArcs = [];
    if (!state.showSlices) visible.slices = [];
    const svg = renderPlot(visible, {
      onSliceHover: (slice, event) => {
        state.selectedSlice = slice ? slice.index : null;
        if (tooltip) {
          tooltip.remove();
          tooltip = null;
        }
        if (slice && event) {
          tooltip = h('div', { class: 'plot-tooltip' }, [
            h('strong', { text: `Slice ${slice.index + 1}` }),
            h('div', { text: `width ${slice.width.toFixed(3)} m · area ${slice.area.toFixed(3)} m²` }),
            h('div', { text: `base α ${slice.alpha.toFixed(2)}° · layer ${slice.baseLayer}` }),
            h('div', { text: `W = ${slice.weight.toFixed(2)} kN/m · u = ${slice.pore.toFixed(2)} kPa` }),
          ]);
          const rect = wrap.getBoundingClientRect();
          const px = event.clientX - rect.left;
          const py = event.clientY - rect.top;
          tooltip.style.left = `${Math.min(px + 14, Math.max(6, rect.width - 216))}px`;
          tooltip.style.top = `${Math.max(6, py - 70)}px`;
          wrap.appendChild(tooltip);
        }
        addHighlight(svg, state.selectedSlice);
      },
    });
    wrap.textContent = '';
    wrap.append(svg);
    addHighlight(svg, state.selectedSlice);
    updateCaption();
    return svg;
  };

  let currentSvg = paint();

  const toggleDefs = [
    ['showLayers', 'Soil layers'],
    ['showSlices', 'Slices'],
    ['showWater', 'Water table'],
    ['showCandidates', 'Other candidates'],
  ];
  const toggles = h('div', { class: 'plot-toggles', role: 'group', 'aria-label': 'Plot layers' });
  for (const [key, label] of toggleDefs) {
    if (key === 'showWater' && plotModel.waterY === null) continue;
    if (key === 'showLayers' && !plotModel.stats.layered) continue;
    if (key === 'showCandidates'
      && (outcome.kind !== 'search' || candidateArcCount === 0)) continue;
    const btn = h('button', {
      type: 'button',
      class: 'plot-toggle',
      'aria-pressed': String(state[key]),
      text: label,
    });
    btn.addEventListener('click', () => {
      state[key] = !state[key];
      btn.setAttribute('aria-pressed', String(state[key]));
      currentSvg = paint();
    });
    toggles.append(btn);
  }

  const plotCard = h('div', { class: 'card plot-card' }, [
    h('div', { class: 'plot-toolbar' }, [
      h('h3', { class: 'card-title', text: 'Cross-section (calculated geometry)' }),
      toggles,
    ]),
    wrap,
    captionEl,
  ]);

function sliceTable(model) {
  const g = model.geometry;
  const n = model.slice_count;
  const head = h('thead', {}, [h('tr', {}, [
    '#', 'x₀ (m)', 'x₁ (m)', 'Width (m)', 'Area (m²)', 'α (°)',
    'Base (m)', 'Layer', 'W (kN/m)', 'u (kPa)',
  ].map((t) => h('th', { scope: 'col', text: t })))]);
  const body = h('tbody', {});
  for (let i = 0; i < n; i += 1) {
    body.append(h('tr', {}, [
      h('td', { class: 'row-index', text: String(i + 1) }),
      h('td', { class: 'num', text: g.x_edges_m[i].toFixed(3) }),
      h('td', { class: 'num', text: g.x_edges_m[i + 1].toFixed(3) }),
      h('td', { class: 'num', text: g.slice_width_m[i].toFixed(3) }),
      h('td', { class: 'num', text: g.slice_area_m2[i].toFixed(3) }),
      h('td', { class: 'num', text: g.base_alpha_deg[i].toFixed(2) }),
      h('td', { class: 'num', text: g.base_length_m[i].toFixed(3) }),
      h('td', { class: 'num', text: String(g.base_layer_index[i]) }),
      h('td', { class: 'num', text: model.bishop.weight_kN_per_m[i].toFixed(2) }),
      h('td', { class: 'num', text: model.bishop.pore_pressure_kPa[i].toFixed(2) }),
    ]));
  }
  return h('details', { class: 'slice-details' }, [
    h('summary', { text: `Slice-level results (${n} slices)` }),
    h('div', { class: 'slice-table-scroll' }, [
      h('table', { class: 'grid-table' }, [head, body]),
    ]),
    h('p', {
      class: 'slice-caption',
      text: `Vertical slice values from the generated model: ${n} computational slices `
        + `delimited by ${n + 1} boundaries (nominal request: see settings). Horizontal `
        + 'edges, exact circular-arc area, base inclination α (positive when the base '
        + 'descends in the assumed sliding direction), layer index at the base midpoint, '
        + 'total weight W, and base pore pressure u. These are inputs to the kernels, not '
        + 'per-slice safety factors.',
    }),
  ]);
}

  // Engineering-report hierarchy: A status → B primary result →
  // C method comparison + interpretation → D cross-section →
  // E model/search summary → F warnings → G slice-level data →
  // H assumptions. Everything derives from this one run snapshot.
  const runChip = meta.runTimestamp
    ? h('span', {
      class: 'badge badge-neutral',
      text: `Last run ${meta.runTimestamp.toLocaleTimeString([], { hour12: false })}`,
    })
    : null;
  container.append(
    h('div', { class: 'status-strip', style: 'margin-bottom:2px' }, [
      h('span', { class: 'badge badge-info', text: primaryLabel }),
      h('span', {
        class: 'badge badge-neutral',
        text: outcome.kind === 'search' ? 'Critical search' : 'Fixed circle',
      }),
      h('span', { class: 'badge badge-neutral', text: 'Octave-parity tested core' }),
      analysis.bishop.converged
        ? h('span', { class: 'badge badge-ok', text: 'Bishop converged' }) : null,
      runChip,
    ]),
    cards,
    h('div', { class: 'results-stack' }, [
      comparisonTable(analysis, analysis.external_actions_applied),
      interpretation(outcome),
      plotCard,
      geometryCard,
      outcome.kind === 'search' ? searchStatsCard(outcome.search, primaryLabel) : null,
      outcome.kind === 'search' ? refinementHistoryTable(outcome.search) : null,
      warningsCard,
      sliceTable(model),
      assumptionsCard,
    ]),
  );

  return {
    plotModel,
    getSvg: () => currentSvg,
    warnings,
  };
}
