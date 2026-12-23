// PDF calculation report (jsPDF, vendored in ../vendor/).
//
// buildReportData() assembles the full report payload as a pure function
// (unit-testable without a DOM); renderPdf() lays it out on A4 pages with
// the calculated plot embedded as a rasterised SVG image.

import { APP_CORE_VERSION } from '../core/index.js';
import { svgToString } from './plot.js';

export const REPORT_META = {
  title: 'GeoStability — Slope Stability Calculation Report',
  repository: 'https://github.com/amirwf3-pixel/GeoStability',
  site: 'https://amirwf3-pixel.github.io/GeoStability/',
  disclaimer: 'Research software. Not certified, not code-compliant, not a '
    + 'substitute for project-specific geotechnical investigation, engineering '
    + 'judgement or independent review. Not for design or construction decisions.',
};

function fmt(v, digits = 4) {
  return Number.isFinite(v) ? v.toFixed(digits) : '—';
}

function row(label, value) {
  return { label, value: String(value) };
}

function methodRows(analysis) {
  return [
    ['Ordinary / Fellenius', analysis.fellenius],
    ['Bishop Simplified', analysis.bishop],
    ['Janbu Simplified (uncorrected)', analysis.janbu],
  ].map(([label, res]) => ({
    method: label,
    fos: fmt(res.factor_of_safety, 6),
    iterations: Number.isInteger(res.iterations) ? String(res.iterations) : 'closed form',
    converged: res.converged === undefined ? '—' : (res.converged ? 'yes' : 'no'),
    residual: res.fixed_point_residual !== undefined
      ? res.fixed_point_residual.toExponential(2) : '—',
  }));
}

/**
 * Assemble the complete report payload.
 * @param {object} outcome runAnalysis result
 * @param {object} inputs application inputs
 * @param {{generatedAt?: Date, stale?: boolean, runTimestamp?: Date|null}} [meta]
 *   stale/runTimestamp describe the RUN SNAPSHOT: the PDF must disclose when
 *   the exported results no longer match the current form inputs.
 */
export function buildReportData(outcome, inputs, meta = {}) {
  const generatedAt = meta.generatedAt || new Date();
  const analysis = outcome.analysis;
  const model = analysis.model;

  const geometry = [
    row('Analysis mode', outcome.kind === 'search'
      ? 'Critical circular search (bounded finite grid)' : 'Fixed slip circle'),
    row('Ground vertices', inputs.ground.vertices.length),
    row('Ground profile (x, y in m)', inputs.ground.vertices
      .map((v) => `(${v.x}, ${v.y})`).join('  ')),
  ];
  if (outcome.kind === 'fixed') {
    geometry.push(
      row('Entry x / exit x (m)', `${inputs.circle.x_entry} / ${inputs.circle.x_exit}`),
      row('Centre (m)', `(${inputs.circle.center_x}, ${inputs.circle.center_y})`),
      row('Radius (m)', inputs.circle.radius),
    );
  } else {
    const best = outcome.search.best_candidate;
    geometry.push(
      row('Search method', inputs.method),
      row('Entry grid (m)', inputs.search.entries.join(', ')),
      row('Exit grid (m)', inputs.search.exits.join(', ')),
      row('Centre-offset grid (m)', inputs.search.offsets.join(', ')),
      row('Adaptive refinement', inputs.search.adaptive.enabled
        ? `on (${inputs.search.adaptive.max_levels} levels, top-${inputs.search.adaptive.top_n})` : 'off'),
      row('Best entry / exit (m)', `${fmt(best.entry_x_m, 3)} / ${fmt(best.exit_x_m, 3)}`),
      row('Best centre (m)', `(${fmt(best.center_x_m, 3)}, ${fmt(best.center_y_m, 3)})`),
      row('Best radius / offset (m)', `${fmt(best.radius_m, 3)} / ${fmt(best.offset_m, 3)}`),
    );
  }

  const materials = inputs.soil.type === 'layered'
    ? [
      row('Soil profile', `${inputs.soil.layers.length} horizontal layers`),
      ...inputs.soil.layers.map((L, i) => row(
        `Layer ${i + 1} (top/bottom m, γ kN/m³, c′ kPa, φ′ °, u kPa)`,
        `${L.top} / ${L.bottom} | ${L.gamma} | ${L.c} | ${L.phi} | ${L.u}`,
      )),
    ]
    : [
      row('Soil profile', 'Homogeneous'),
      row('Unit weight γ (kN/m³)', inputs.soil.gamma),
      row('Cohesion c′ (kPa)', inputs.soil.c),
      row('Friction angle φ′ (°)', inputs.soil.phi),
      row('Base pore pressure u (kPa)', inputs.soil.u),
    ];
  materials.push(inputs.soil.water?.enabled
    ? row('Groundwater', `hydrostatic water table at y = ${inputs.soil.water.y} m, `
      + `γw = ${inputs.soil.water.gamma_w} kN/m³`)
    : row('Groundwater', 'constant prescribed base pore pressure'));

  const runStamp = meta.runTimestamp instanceof Date
    ? meta.runTimestamp.toISOString().replace('T', ' ').slice(0, 19) + ' UTC'
    : '—';
  const settings = [
    row('Nominal slice count', inputs.slices.count),
    row('Computational slices', model.slice_count),
    row('Slice boundaries', model.geometry.x_edges_m.length),
    row('Sliding direction', inputs.slices.direction === -1
      ? 'toward decreasing x' : 'toward increasing x'),
    row('Search / primary method', inputs.method),
    row('Run timestamp', runStamp),
    row('Snapshot status', meta.stale
      ? 'OUTDATED — inputs changed after this run; values below are historical'
      : 'Snapshot of the inputs and results of this run'),
  ];
  if (inputs.external?.enabled) {
    settings.push(
      row('Prescribed P (kN/m), Bishop only', inputs.external.P),
      row('Prescribed M_p (kN·m/m), Bishop only', inputs.external.Mp),
    );
  }

  const results = methodRows(analysis);
  const search = outcome.kind === 'search' ? {
    initialMin: fmt(outcome.search.initial_minimum_sampled_factor_of_safety, 6),
    finalMin: fmt(outcome.search.minimum_sampled_factor_of_safety, 6),
    valid: outcome.search.valid_candidate_count,
    rejected: outcome.search.rejected_candidate_count,
    levels: outcome.search.refinement_levels_completed,
    evaluations: outcome.search.cumulative_grid_evaluations,
    finalGrid: outcome.search.final_grid_combination_count,
    stopping: outcome.search.stopping_reason.replace(/_/g, ' '),
    scope: outcome.search.search_scope,
    history: (outcome.search.refinement_history || []).map((hrec) => ({
      level: hrec.level,
      fos: fmt(hrec.minimum_sampled_factor_of_safety, 6),
      grid: `${hrec.entry_grid_count}×${hrec.exit_grid_count}×${hrec.offset_grid_count}`,
      valid: hrec.valid_candidate_count,
    })),
  } : null;

  const g = analysis.model.geometry;
  const sliceRows = [];
  for (let i = 0; i < analysis.model.slice_count; i += 1) {
    sliceRows.push({
      index: i + 1,
      x0: g.x_edges_m[i],
      x1: g.x_edges_m[i + 1],
      width: g.slice_width_m[i],
      area: g.slice_area_m2[i],
      alpha: g.base_alpha_deg[i],
      base: g.base_length_m[i],
      layer: g.base_layer_index[i],
      weight: analysis.model.bishop.weight_kN_per_m[i],
      pore: analysis.model.bishop.pore_pressure_kPa[i],
    });
  }

  const warnings = collectWarningTexts(outcome);
  const assumptions = [...new Set([...model.assumptions, ...analysis.bishop.assumptions])];

  return {
    generatedAt,
    runTimestamp: meta.runTimestamp ?? null,
    stale: Boolean(meta.stale),
    version: APP_CORE_VERSION,
    meta: REPORT_META,
    geometry,
    materials,
    settings,
    results,
    search,
    sliceRows,
    warnings,
    assumptions,
    note: analysis.note,
    inputJson: JSON.stringify(inputs, null, 1),
    primaryMethod: {
      bishop: 'Bishop Simplified',
      fellenius: 'Ordinary / Fellenius',
      janbu: 'Janbu Simplified',
    }[inputs.method] || 'Bishop Simplified',
    primaryFos: (analysis[inputs.method] || analysis.bishop).factor_of_safety,
  };
}

function collectWarningTexts(outcome) {
  const texts = [];
  const analysis = outcome.analysis;
  if (analysis.fellenius.diagnostics?.has_negative_effective_normal_force) {
    texts.push('Ordinary/Fellenius: negative effective normal force present on '
      + 'slice(s) '
      + analysis.fellenius.diagnostics.negative_effective_normal_slice_indices.join(', ')
      + ' — tension is not corrected by the kernel.');
  }
  if (analysis.external_actions_applied) {
    texts.push('Bishop includes user-prescribed external actions (P, M_p); '
      + 'Fellenius and Janbu do not accept external actions and are reported without them.');
  }
  if (outcome.kind === 'search') {
    texts.push(outcome.search.search_scope);
  }
  if (analysis.bishop.factor_of_safety < 1) {
    texts.push('Computed FoS < 1 for this model under the stated assumptions.');
  }
  texts.push(REPORT_META.disclaimer);
  return texts;
}

/* ----------------------------- rendering ---------------------------- */

function drawSliceTable(doc, rows, y) {
  const cols = [
    { key: 'index', w: 8, label: '#', digits: 0 },
    { key: 'x0', w: 18, label: 'x\u2080 (m)', digits: 3 },
    { key: 'x1', w: 18, label: 'x\u2081 (m)', digits: 3 },
    { key: 'width', w: 16, label: 'width (m)', digits: 3 },
    { key: 'area', w: 18, label: 'area (m\u00b2)', digits: 3 },
    { key: 'alpha', w: 14, label: '\u03b1 (\u00b0)', digits: 2 },
    { key: 'base', w: 16, label: 'base (m)', digits: 3 },
    { key: 'layer', w: 12, label: 'layer', digits: 0 },
    { key: 'weight', w: 22, label: 'W (kN/m)', digits: 2 },
    { key: 'pore', w: 20, label: 'u (kPa)', digits: 2 },
  ];
  if (!Array.isArray(rows) || rows.length === 0) {
    return drawParagraph(doc, 'No slice data available.', 14, y, 182,
      { size: 8.6, color: [91, 100, 114] });
  }
  const rowH = 4.4;
  const drawHeader = (yy) => {
    doc.setFillColor(244, 247, 249);
    doc.rect(14, yy - 3.6, 182, 6.2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(80, 90, 104);
    let x = 15;
    for (const c of cols) {
      doc.text(c.label, x, yy, { align: 'left' });
      x += c.w;
    }
    return yy + 5;
  };
  y = drawHeader(y);
  doc.setFont('courier', 'normal');
  doc.setFontSize(6.6);
  for (const r of rows) {
    if (y > 274) {
      doc.addPage();
      y = drawHeader(20);
    }
    doc.setTextColor(35, 43, 56);
    let x = 15;
    for (const c of cols) {
      const v = c.digits === 0 ? String(r[c.key]) : Number(r[c.key]).toFixed(c.digits);
      doc.text(v, x, y, { align: 'left' });
      x += c.w;
    }
    doc.setDrawColor(236, 240, 244);
    doc.setLineWidth(0.2);
    doc.line(14, y + 1.7, 196, y + 1.7);
    y += rowH;
  }
  return y + 1;
}

function drawParagraph(doc, text, x, y, width, style = {}) {
  const size = style.size || 9.5;
  const lineHeight = style.lineHeight || size * 1.45;
  doc.setFont('helvetica', style.bold ? 'bold' : 'normal');
  doc.setFontSize(size);
  doc.setTextColor(...(style.color || [40, 48, 60]));
  const lines = doc.splitTextToSize(text, width);
  for (const line of lines) {
    if (y > 282) {
      doc.addPage();
      y = 20;
    }
    doc.text(line, x, y);
    y += lineHeight;
  }
  return y;
}

function drawSectionTitle(doc, title, y) {
  if (y > 260) {
    doc.addPage();
    y = 20;
  }
  doc.setDrawColor(13, 122, 111);
  doc.setLineWidth(0.7);
  doc.line(14, y - 4.5, 196, y - 4.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(10, 95, 86);
  doc.text(title, 14, y);
  return y + 6;
}

function drawKeyValueRows(doc, rows, y, labelWidth = 62) {
  for (const { label, value } of rows) {
    if (y > 278) {
      doc.addPage();
      y = 20;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(80, 90, 104);
    const labelLines = doc.splitTextToSize(label, labelWidth - 4);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(25, 33, 46);
    const valueLines = doc.splitTextToSize(String(value), 196 - 14 - labelWidth);
    const height = Math.max(labelLines.length, valueLines.length) * 4.4 + 3.4;
    let ly = y;
    for (const line of labelLines) {
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(80, 90, 104);
      doc.text(line, 14, ly);
      ly += 4.4;
    }
    let vy = y;
    doc.setFont('helvetica', 'normal');
    for (const line of valueLines) {
      doc.setTextColor(25, 33, 46);
      doc.text(line, 14 + labelWidth, vy);
      vy += 4.4;
    }
    y += height;
    doc.setDrawColor(232, 236, 240);
    doc.setLineWidth(0.25);
    doc.line(14, y - 2.2, 196, y - 2.2);
  }
  return y + 2;
}

function drawResultsTable(doc, data, y) {
  const cols = [
    { key: 'method', w: 66, align: 'left' },
    { key: 'fos', w: 30, align: 'right' },
    { key: 'iterations', w: 34, align: 'right' },
    { key: 'converged', w: 24, align: 'right' },
    { key: 'residual', w: 30, align: 'right' },
  ];
  const headers = ['Method', 'FoS', 'Iterations', 'Converged', 'Residual'];
  doc.setFillColor(244, 247, 249);
  doc.rect(14, y - 4.6, 182, 7.4, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.4);
  doc.setTextColor(80, 90, 104);
  let x = 16;
  cols.forEach((c, i) => {
    const tx = c.align === 'right' ? x + c.w - 4 : x;
    doc.text(headers[i], tx, y, { align: c.align });
    x += c.w;
  });
  y += 6.4;
  for (const r of data.results) {
    if (y > 278) {
      doc.addPage();
      y = 20;
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(25, 33, 46);
    x = 16;
    cols.forEach((c) => {
      const tx = c.align === 'right' ? x + c.w - 4 : x;
      doc.text(String(r[c.key]), tx, y, { align: c.align });
      x += c.w;
    });
    doc.setDrawColor(232, 236, 240);
    doc.setLineWidth(0.25);
    doc.line(14, y + 2, 196, y + 2);
    y += 6.2;
  }
  return y + 2;
}

/** Rasterise the plot SVG to a PNG data URL via an off-screen canvas. */
function svgToPngDataUrl(svg, scale = 2) {
  return new Promise((resolve, reject) => {
    try {
      const text = svgToString(svg);
      const blob = new Blob([text], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = Math.round((svg.width.baseVal.value || 920) * scale);
        canvas.height = Math.round((svg.height.baseVal.value || 540) * scale);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = (err) => {
        URL.revokeObjectURL(url);
        reject(err);
      };
      img.src = url;
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Render the report PDF.
 * @param {object} data from buildReportData
 * @param {SVGSVGElement} plotSvg calculated cross-section
 * @returns {Promise<object>} jsPDF document
 */
export async function renderPdf(data, plotSvg) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const pageW = 210;
  const contentW = 182;
  const x0 = 14;

  const stamp = data.generatedAt.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';

  // --- Page 1 header ---------------------------------------------------
  doc.setFillColor(16, 24, 39);
  doc.rect(0, 0, pageW, 30, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('GeoStability — Slope Stability Calculation Report', x0, 14);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(180, 214, 208);
  doc.text(`Core v${data.version}  ·  generated ${stamp}`, x0, 21);
  doc.setTextColor(200, 208, 218);
  doc.text(data.meta.repository, x0, 26);

  // Primary result badge
  doc.setFillColor(13, 122, 111);
  doc.roundedRect(pageW - x0 - 58, 7, 58, 16, 2.5, 2.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text(`${data.primaryMethod} FoS`, pageW - x0 - 29, 13, { align: 'center' });
  doc.setFontSize(13);
  doc.text(data.primaryFos.toFixed(4), pageW - x0 - 29, 20, { align: 'center' });

  let y = 38;

  // Disclaimer strip
  doc.setFillColor(253, 245, 227);
  doc.setDrawColor(240, 221, 176);
  doc.roundedRect(x0, y - 4.5, contentW, 17, 1.5, 1.5, 'FD');
  y = drawParagraph(doc, data.meta.disclaimer, x0 + 3, y + 1, contentW - 6,
    { size: 8.4, color: [107, 71, 0], lineHeight: 3.9 }) + 4;

  // --- Inputs ----------------------------------------------------------
  y = drawSectionTitle(doc, '1  Input summary', y + 3);
  y = drawKeyValueRows(doc, data.geometry, y);
  y = drawKeyValueRows(doc, data.materials, y);
  y = drawKeyValueRows(doc, data.settings, y);

  // --- Results ---------------------------------------------------------
  y = drawSectionTitle(doc, '2  Numerical results', y + 4);
  y = drawResultsTable(doc, data, y);
  y = drawParagraph(doc, data.note, x0, y + 1, contentW,
    { size: 8.6, color: [91, 100, 114], lineHeight: 4 }) + 3;

  if (data.search) {
    y = drawSectionTitle(doc, '2.1  Critical search diagnostics', y + 2);
    y = drawKeyValueRows(doc, [
      { label: 'Initial grid minimum FoS', value: data.search.initialMin },
      { label: 'Final sampled minimum FoS', value: data.search.finalMin },
      { label: 'Valid / rejected candidates', value: `${data.search.valid} / ${data.search.rejected}` },
      { label: 'Refinement levels completed', value: data.search.levels },
      { label: 'Cumulative grid evaluations', value: data.search.evaluations },
      { label: 'Final grid combinations', value: data.search.finalGrid },
      { label: 'Stopping reason', value: data.search.stopping },
      { label: 'Search scope', value: data.search.scope },
    ], y);
    if (data.search.history.length > 1) {
      y = drawKeyValueRows(doc, data.search.history.map((hrec) => ({
        label: hrec.level === 0 ? 'Initial grid' : `Level ${hrec.level}`,
        value: `min FoS ${hrec.fos} · grid ${hrec.grid} · valid ${hrec.valid}`,
      })), y);
    }
  }

  // --- Plot ------------------------------------------------------------
  y = drawSectionTitle(doc, '3  Calculated cross-section', y + 4);
  if (plotSvg) {
    try {
      const png = await svgToPngDataUrl(plotSvg);
      const imgW = contentW;
      const imgH = imgW * (540 / 920);
      if (y + imgH > 284) {
        doc.addPage();
        y = 20;
      }
      doc.addImage(png, 'PNG', x0, y, imgW, imgH);
      y += imgH + 2;
      y = drawParagraph(doc,
        'Ground profile, circular slip surface, slice boundaries, circle centre/radius '
        + 'and soil layers as computed by the analysis (not schematic).',
        x0, y, contentW, { size: 8.2, color: [91, 100, 114], lineHeight: 3.8 });
    } catch (err) {
      y = drawParagraph(doc, `[plot unavailable: ${err.message}]`, x0, y, contentW,
        { size: 8.6, color: [179, 38, 30] });
    }
  }

  // --- Slice-level data -------------------------------------------------
  y = drawSectionTitle(doc, '4  Slice-level data', y + 5);
  y = drawSliceTable(doc, data.sliceRows, y);

  // --- Warnings & assumptions ------------------------------------------
  y = drawSectionTitle(doc, '5  Warnings, assumptions & limitations', y + 5);
  for (const warning of data.warnings) {
    y = drawParagraph(doc, `• ${warning}`, x0, y, contentW,
      { size: 8.8, color: [107, 71, 0], lineHeight: 4.2 });
    y += 0.8;
  }
  y += 2;
  y = drawParagraph(doc, 'Assumptions in force:', x0, y, contentW,
    { size: 9, bold: true, lineHeight: 4.4 });
  for (const a of data.assumptions) {
    y = drawParagraph(doc, `– ${a}`, x0, y, contentW,
      { size: 8.6, color: [60, 70, 84], lineHeight: 4 });
  }

  // --- Reproducibility --------------------------------------------------
  y = drawSectionTitle(doc, '6  Reproducibility', y + 5);
  y = drawKeyValueRows(doc, [
    { label: 'Application core version', value: data.version },
    { label: 'Generated at', value: stamp },
    { label: 'Numerical reference', value: 'GNU Octave port of src/*.m; automated parity tests' },
    { label: 'Source repository', value: data.meta.repository },
    { label: 'Project site', value: data.meta.site },
  ], y);
  y = drawParagraph(doc, 'Exact input specification (JSON):', x0, y + 1, contentW,
    { size: 9, bold: true, lineHeight: 4.4 });
  doc.setFont('courier', 'normal');
  doc.setFontSize(6.8);
  const jsonLines = doc.splitTextToSize(data.inputJson, contentW);
  for (const line of jsonLines) {
    if (y > 278) {
      doc.addPage();
      y = 20;
    }
    doc.setTextColor(60, 70, 84);
    doc.text(line, x0, y);
    y += 3.1;
  }

  // --- Footers ----------------------------------------------------------
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(226, 230, 234);
    doc.setLineWidth(0.3);
    doc.line(14, 287, 196, 287);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(130, 140, 154);
    doc.text('GeoStability — research tool. Not certified for design or construction.',
      14, 291);
    doc.text(`Page ${p} of ${pages}`, 196, 291, { align: 'right' });
  }

  return doc;
}

/** Render and download the PDF report. */
export async function downloadPdf(data, plotSvg, filename) {
  const doc = await renderPdf(data, plotSvg);
  doc.save(filename);
}
