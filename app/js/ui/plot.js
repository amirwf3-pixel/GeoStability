// Interactive engineering plot: ground profile, soil layers, circular slip
// surface, slice boundaries, circle centre/radius and water table.
//
// buildPlotModel() is a pure function over computed results (no DOM);
// renderPlot() materialises it as standalone SVG with presentation
// attributes only, so the same markup can be serialised into the PDF
// report. Every geometry item comes from the calculated model — nothing is
// schematic.

const NS = 'http://www.w3.org/2000/svg';
const VIEW_W = 920;
const VIEW_H = 540;
const MARGIN = { top: 26, right: 26, bottom: 46, left: 64 };

const LAYER_TINTS = ['#dbe7ef', '#e7ddcf', '#dde8d8', '#e9dcea', '#d8e4e9', '#efe6d4', '#dfe0ee', '#e8e8d6'];

function niceStep(span, targetTicks) {
  if (!(span > 0)) return 1;
  const raw = span / targetTicks;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  let step;
  if (norm <= 1) step = 1;
  else if (norm <= 2) step = 2;
  else if (norm <= 5) step = 5;
  else step = 10;
  return step * mag;
}

function ticksFor(min, max, target) {
  const step = niceStep(max - min, target);
  const start = Math.ceil(min / step) * step;
  const values = [];
  for (let v = start; v <= max + step * 1e-9; v += step) {
    values.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  }
  return { values, step };
}

function groundAt(vertices, x) {
  for (let i = 0; i < vertices.length - 1; i += 1) {
    const a = vertices[i];
    const b = vertices[i + 1];
    if (x >= a.x && x <= b.x) {
      if (b.x === a.x) return a.y;
      const t = (x - a.x) / (b.x - a.x);
      return a.y + t * (b.y - a.y);
    }
  }
  return null;
}

/**
 * Build the plot model from a completed analysis.
 *
 * @param {object} outcome result of runAnalysis()
 * @param {object} inputs application inputs (ground vertices, water table…)
 * @param {object} [options] {candidateArcs: [{cx,cy,r,entry,exit}], method: 'bishop'}
 * @returns {object} plot model
 */
export function buildPlotModel(outcome, inputs, options = {}) {
  const analysis = outcome.analysis;
  const model = analysis.model;
  const geom = model.geometry;
  const circle = outcome.circle || {
    center_x_m: inputs.circle?.center_x,
    center_y_m: inputs.circle?.center_y,
    radius_m: inputs.circle?.radius,
    x_entry_m: inputs.circle?.x_entry,
    x_exit_m: inputs.circle?.x_exit,
  };
  if (outcome.kind === 'search') {
    const best = outcome.search.best_candidate;
    Object.assign(circle, {
      center_x_m: best.center_x_m,
      center_y_m: best.center_y_m,
      radius_m: best.radius_m,
      x_entry_m: best.entry_x_m,
      x_exit_m: best.exit_x_m,
    });
  }

  const vertices = inputs.ground.vertices.map((v) => ({ x: v.x, y: v.y }));
  const entry = circle.x_entry_m;
  const exit = circle.x_exit_m;

  // Continuous slip arc sampled across the span (same circle as computed).
  const arc = [];
  const arcSamples = 160;
  for (let i = 0; i <= arcSamples; i += 1) {
    const x = entry + (exit - entry) * (i / arcSamples);
    const rad = circle.radius_m ** 2 - (x - circle.center_x_m) ** 2;
    if (rad < 0) continue;
    arc.push({ x, y: circle.center_y_m - Math.sqrt(rad) });
  }

  // Sliding mass outline: ground from entry to exit, then arc back.
  const massGround = arc.map((p) => ({ x: p.x, y: groundAt(vertices, p.x) ?? p.y }));
  const mass = [...massGround, ...arc.slice().reverse()];

  // Slice bands from the computed edges.
  const edges = geom.x_edges_m;
  const slices = [];
  for (let i = 0; i < edges.length - 1; i += 1) {
    const x0 = edges[i];
    const x1 = edges[i + 1];
    const top0 = geom.ground_y_edges_m[i];
    const top1 = geom.ground_y_edges_m[i + 1];
    const base0 = geom.base_y_edges_m[i];
    const base1 = geom.base_y_edges_m[i + 1];
    slices.push({
      index: i,
      x0, x1, top0, top1, base0, base1,
      width: geom.slice_width_m[i],
      alpha: geom.base_alpha_deg[i],
      weight: model.bishop.weight_kN_per_m[i],
      pore: model.bishop.pore_pressure_kPa[i],
      area: geom.slice_area_m2[i],
      baseLayer: geom.base_layer_index[i],
    });
  }

  // Layer bands (horizontal) for the mass fill.
  const layers = model.soil_layers.map((L, i) => ({
    top: L.top_y_m,
    bottom: L.bottom_y_m,
    tint: LAYER_TINTS[i % LAYER_TINTS.length],
    gamma: L.gamma_kN_m3,
    c: L.c_kPa,
    phi: L.phi_deg,
    index: i + 1,
  }));

  const waterY = model.groundwater.type === 'hydrostatic_water_table'
    ? model.groundwater.water_table_y_m : null;

  // Bounds: ground profile + arc + centre (if within reason).
  const xs = [...vertices.map((v) => v.x), entry, exit];
  const ys = [...vertices.map((v) => v.y), ...arc.map((p) => p.y)];
  let minX = Math.min(...xs);
  let maxX = Math.max(...xs);
  let minY = Math.min(...ys);
  let maxY = Math.max(...ys);
  const spanX0 = maxX - minX || 1;
  const spanY0 = maxY - minY || 1;
  // Include the centre when it is not absurdly far away (keeps the radius
  // line readable without wasting the whole frame on deep circles).
  const cx = circle.center_x_m;
  const cy = circle.center_y_m;
  if (Number.isFinite(cx) && Number.isFinite(cy) &&
      cy < minY + 6 * spanY0 && cy > minY - 2 * spanY0 &&
      cx > minX - spanX0 && cx < maxX + spanX0) {
    xs.push(cx);
    ys.push(cy);
    minX = Math.min(...xs);
    maxX = Math.max(...xs);
    minY = Math.min(...ys);
    maxY = Math.max(...ys);
  }
  const padX = (maxX - minX) * 0.04 || 1;
  const padY = (maxY - minY) * 0.06 || 1;
  minX -= padX;
  maxX += padX;
  minY -= padY;
  maxY += padY;

  const innerW = VIEW_W - MARGIN.left - MARGIN.right;
  const innerH = VIEW_H - MARGIN.top - MARGIN.bottom;
  const scale = Math.min(innerW / (maxX - minX), innerH / (maxY - minY));
  const drawW = (maxX - minX) * scale;
  const drawH = (maxY - minY) * scale;
  const offsetX = MARGIN.left + (innerW - drawW) / 2;
  const offsetY = MARGIN.top + (innerH - drawH) / 2;

  const sx = (x) => offsetX + (x - minX) * scale;
  const sy = (y) => offsetY + (maxY - y) * scale;

  const xTicks = ticksFor(minX, maxX, 7);
  const yTicks = ticksFor(minY, maxY, 6);

  // Candidate arcs (top candidates) for search mode.
  const candidateArcs = (options.candidateArcs || []).map((c) => {
    const pts = [];
    for (let i = 0; i <= 60; i += 1) {
      const x = c.entry + (c.exit - c.entry) * (i / 60);
      const rad = c.r ** 2 - (x - c.cx) ** 2;
      if (rad < 0) continue;
      pts.push({ x, y: c.cy - Math.sqrt(rad) });
    }
    return pts;
  });

  const method = options.method || 'bishop';
  const primary = analysis[method] || analysis.bishop;

  return {
    view: { width: VIEW_W, height: VIEW_H, margin: MARGIN },
    bounds: { minX, maxX, minY, maxY, scale },
    project: { sx, sy },
    ticks: { x: xTicks, y: yTicks },
    vertices,
    mass,
    arc,
    slices,
    layers,
    waterY,
    circle: { cx, cy, r: circle.radius_m, entry, exit },
    candidateArcs,
    stats: {
      methodLabel: primary.method,
      fos: primary.factor_of_safety,
      sliceCount: model.slice_count,
      layered: model.layer_count > 1 || inputs.soil.type === 'layered',
      water: waterY !== null,
    },
  };
}

function el(name, attrs = {}) {
  const node = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== null && v !== undefined) node.setAttribute(k, String(v));
  }
  return node;
}

function pathFromPoints(points, sx, sy, close = false) {
  if (points.length === 0) return '';
  const d = points.map((p, i) =>
    `${i === 0 ? 'M' : 'L'}${sx(p.x).toFixed(2)} ${sy(p.y).toFixed(2)}`).join(' ');
  return close ? `${d} Z` : d;
}

function formatTick(v, step) {
  if (Math.abs(v) < 1e-12) return '0';
  const decimals = Math.max(0, Math.min(6, -Math.floor(Math.log10(Math.abs(step))) + 1));
  return v.toFixed(decimals);
}

/**
 * Render the plot model to a standalone SVG element.
 * @param {object} model from buildPlotModel
 * @param {object} [options] {onSliceHover(slice|null, event), selectedSlice}
 * @returns {SVGSVGElement}
 */
export function renderPlot(model, options = {}) {
  const { sx, sy } = model.project;
  const svg = el('svg', {
    xmlns: NS,
    viewBox: `0 0 ${model.view.width} ${model.view.height}`,
    width: model.view.width,
    height: model.view.height,
    role: 'img',
    'aria-label': `Slope cross-section: ground profile, circular slip surface with `
      + `${model.stats.sliceCount} slices, ${model.stats.methodLabel} factor of safety `
      + `${model.stats.fos.toFixed(4)}.`,
  });

  const title = el('title');
  title.textContent = 'Slope stability cross-section';
  svg.appendChild(title);

  const { margin, width, height } = model.view;
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  // --- Clip path for the sliding mass --------------------------------
  const defs = el('defs');
  const massPathId = 'gs-mass-clip';
  const clip = el('clipPath', { id: massPathId });
  clip.appendChild(el('path', { d: pathFromPoints(model.mass, sx, sy, true) }));
  defs.appendChild(clip);
  svg.appendChild(defs);

  // --- Plot background ------------------------------------------------
  svg.appendChild(el('rect', {
    x: margin.left, y: margin.top, width: plotW, height: plotH,
    fill: '#ffffff', stroke: '#e2e6ea', 'stroke-width': 1,
  }));

  // --- Grid + tick labels ---------------------------------------------
  const grid = el('g', { 'stroke': '#eef2f5', 'stroke-width': 1 });
  for (const t of model.ticks.x.values) {
    grid.appendChild(el('line', {
      x1: sx(t), y1: margin.top, x2: sx(t), y2: margin.top + plotH,
    }));
  }
  for (const t of model.ticks.y.values) {
    grid.appendChild(el('line', {
      x1: margin.left, y1: sy(t), x2: margin.left + plotW, y2: sy(t),
    }));
  }
  svg.appendChild(grid);

  const axisFont = 'font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11" fill="#5b6472"';
  const labels = el('g');
  for (const t of model.ticks.x.values) {
    const text = el('text', {
      x: sx(t), y: margin.top + plotH + 18, 'text-anchor': 'middle', ...parseFont(axisFont),
    });
    text.textContent = formatTick(t, model.ticks.x.step);
    labels.appendChild(text);
  }
  for (const t of model.ticks.y.values) {
    const text = el('text', {
      x: margin.left - 8, y: sy(t) + 4, 'text-anchor': 'end', ...parseFont(axisFont),
    });
    text.textContent = formatTick(t, model.ticks.y.step);
    labels.appendChild(text);
  }
  const xTitle = el('text', {
    x: margin.left + plotW / 2, y: height - 8, 'text-anchor': 'middle',
    ...parseFont('font-family="-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif" font-size="12" font-weight="600" fill="#334155"'),
  });
  xTitle.textContent = 'Horizontal distance x (m)';
  labels.appendChild(xTitle);
  const yTitle = el('text', {
    x: 16, y: margin.top + plotH / 2, 'text-anchor': 'middle',
    transform: `rotate(-90 16 ${margin.top + plotH / 2})`,
    ...parseFont('font-family="-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif" font-size="12" font-weight="600" fill="#334155"'),
  });
  yTitle.textContent = 'Elevation y (m)';
  labels.appendChild(yTitle);
  svg.appendChild(labels);

  // --- Soil layer bands (clipped to the sliding mass) -----------------
  const bands = el('g', { 'clip-path': `url(#${massPathId})` });
  if (model.layers.length > 0 && model.stats.layered) {
    for (const layer of model.layers) {
      const yTop = sy(Math.min(layer.top, model.bounds.maxY));
      const yBot = sy(Math.max(layer.bottom, model.bounds.minY));
      bands.appendChild(el('rect', {
        x: margin.left, y: yTop, width: plotW, height: Math.max(0, yBot - yTop),
        fill: layer.tint, opacity: 0.85,
      }));
    }
  } else if (model.layers.length > 0) {
    bands.appendChild(el('path', {
      d: pathFromPoints(model.mass, sx, sy, true),
      fill: model.layers[0].tint, opacity: 0.85,
    }));
  }
  svg.appendChild(bands);

  // Layer interface lines across the frame (horizontal layers).
  if (model.stats.layered) {
    const interfaces = el('g', { stroke: '#9aa7b5', 'stroke-width': 1, 'stroke-dasharray': '6 5' });
    for (const layer of model.layers.slice(0, -1)) {
      const y = sy(layer.bottom);
      if (y > margin.top && y < margin.top + plotH) {
        interfaces.appendChild(el('line', {
          x1: margin.left, y1: y, x2: margin.left + plotW, y2: y,
        }));
      }
    }
    svg.appendChild(interfaces);
  }

  // --- Other candidate circles (search mode, faint) -------------------
  if (model.candidateArcs.length > 0) {
    const ghosts = el('g', {
      'data-candidate-arcs': '',
      fill: 'none', stroke: '#7c8ba1', 'stroke-width': 1, opacity: 0.35,
      'stroke-dasharray': '3 4',
    });
    for (const pts of model.candidateArcs) {
      ghosts.appendChild(el('path', { d: pathFromPoints(pts, sx, sy) }));
    }
    svg.appendChild(ghosts);
  }

  // --- Slice boundaries ------------------------------------------------
  const sliceLines = el('g', {
    stroke: '#5f6b7a', 'stroke-width': 1, 'stroke-dasharray': '3 3', opacity: 0.8,
  });
  for (const s of model.slices) {
    sliceLines.appendChild(el('line', {
      x1: sx(s.x0), y1: sy(s.base0), x2: sx(s.x0), y2: sy(s.top0),
    }));
  }
  const last = model.slices[model.slices.length - 1];
  if (last) {
    sliceLines.appendChild(el('line', {
      x1: sx(last.x1), y1: sy(last.base1), x2: sx(last.x1), y2: sy(last.top1),
    }));
  }
  svg.appendChild(sliceLines);

  // --- Water table -----------------------------------------------------
  if (model.waterY !== null) {
    const y = sy(model.waterY);
    if (y > margin.top && y < margin.top + plotH) {
      const water = el('g');
      water.appendChild(el('line', {
        x1: margin.left, y1: y, x2: margin.left + plotW, y2: y,
        stroke: '#2563eb', 'stroke-width': 1.6, 'stroke-dasharray': '9 5',
      }));
      const label = el('text', {
        x: margin.left + plotW - 6, y: y - 6, 'text-anchor': 'end',
        ...parseFont('font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11" font-weight="600" fill="#1d4ed8"'),
      });
      label.textContent = `water table ${model.waterY.toFixed(2)} m`;
      water.appendChild(label);
      svg.appendChild(water);
    }
  }

  // --- Ground surface ---------------------------------------------------
  svg.appendChild(el('path', {
    d: pathFromPoints(model.vertices, sx, sy),
    fill: 'none', stroke: '#0f172a', 'stroke-width': 2.4,
    'stroke-linejoin': 'round', 'stroke-linecap': 'round',
  }));

  // --- Slip arc ---------------------------------------------------------
  svg.appendChild(el('path', {
    d: pathFromPoints(model.arc, sx, sy),
    fill: 'none', stroke: '#b3261e', 'stroke-width': 2.6,
    'stroke-linecap': 'round',
  }));

  // --- Centre, radius, entry/exit markers -------------------------------
  const marks = el('g');
  const { cx, cy, r, entry, exit } = model.circle;
  const cxs = sx(cx);
  const cys = sy(cy);
  const withinFrame = cxs > margin.left - 40 && cxs < margin.left + plotW + 40 &&
    cys > margin.top - 40 && cys < margin.top + plotH + 40;
  if (withinFrame) {
    marks.appendChild(el('line', {
      x1: cxs, y1: cys, x2: sx(entry), y2: sy(model.arc[0]?.y ?? cy),
      stroke: '#0f172a', 'stroke-width': 1.2, 'stroke-dasharray': '5 4', opacity: 0.7,
    }));
    marks.appendChild(el('path', {
      d: `M${cxs - 6} ${cys - 6}L${cxs + 6} ${cys + 6}M${cxs - 6} ${cys + 6}L${cxs + 6} ${cys - 6}`,
      stroke: '#0f172a', 'stroke-width': 2, 'stroke-linecap': 'round',
    }));
    const rLabel = el('text', {
      x: cxs + 10, y: cys - 8,
      ...parseFont('font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11.5" font-weight="600" fill="#0f172a"'),
    });
    rLabel.textContent = `R = ${r.toFixed(2)} m`;
    marks.appendChild(rLabel);
  }
  for (const [x, tag] of [[entry, 'entry'], [exit, 'exit']]) {
    const y = groundAt(model.vertices, x);
    marks.appendChild(el('circle', {
      cx: sx(x), cy: sy(y), r: 4, fill: '#ffffff',
      stroke: '#0f172a', 'stroke-width': 2,
    }));
    const label = el('text', {
      x: sx(x), y: sy(y) - 10, 'text-anchor': 'middle',
      ...parseFont('font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10.5" font-weight="700" fill="#334155"'),
    });
    label.textContent = tag;
    marks.appendChild(label);
  }
  svg.appendChild(marks);

  // --- FoS stamp --------------------------------------------------------
  const stamp = el('g');
  const stampText = `${model.stats.methodLabel}  FoS = ${model.stats.fos.toFixed(4)}`;
  stamp.appendChild(el('rect', {
    x: margin.left + 10, y: margin.top + 8, width: 8 + stampText.length * 7.1, height: 24,
    rx: 6, fill: '#ffffff', stroke: '#0d7a6f', 'stroke-width': 1.4, opacity: 0.95,
  }));
  const stampLabel = el('text', {
    x: margin.left + 18, y: margin.top + 24,
    ...parseFont('font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="12.5" font-weight="700" fill="#0a5f56"'),
  });
  stampLabel.textContent = stampText;
  stamp.appendChild(stampLabel);
  svg.appendChild(stamp);

  // --- Hover layer ------------------------------------------------------
  if (typeof options.onSliceHover === 'function') {
    const hover = el('g');
    for (const s of model.slices) {
      const rect = el('rect', {
        x: sx(s.x0), y: margin.top,
        width: Math.max(1, sx(s.x1) - sx(s.x0)), height: plotH,
        fill: 'transparent', 'data-slice': s.index,
      });
      rect.style.cursor = 'crosshair';
      rect.addEventListener('mouseenter', (event) => options.onSliceHover(s, event));
      rect.addEventListener('mousemove', (event) => options.onSliceHover(s, event));
      rect.addEventListener('mouseleave', () => options.onSliceHover(null, null));
      hover.appendChild(rect);
    }
    svg.appendChild(hover);
  }

  // Highlight for the selected slice (kept on top, non-interactive).
  if (Number.isInteger(options.selectedSlice)) {
    const s = model.slices[options.selectedSlice];
    if (s) {
      svg.appendChild(el('path', {
        d: `M${sx(s.x0)} ${sy(s.top0)}L${sx(s.x1)} ${sy(s.top1)}`
          + `L${sx(s.x1)} ${sy(s.base1)}L${sx(s.x0)} ${sy(s.base0)}Z`,
        fill: '#0d7a6f', opacity: 0.18, stroke: '#0d7a6f', 'stroke-width': 1.5,
        'pointer-events': 'none',
      }));
    }
  }

  return svg;
}

/** Parse a handful of presentation attributes from a compact string. */
function parseFont(spec) {
  const attrs = {};
  const re = /([\w-]+)="([^"]*)"/g;
  let m = re.exec(spec);
  while (m) {
    attrs[m[1]] = m[2];
    m = re.exec(spec);
  }
  return attrs;
}

/** Serialise an SVG element to a standalone string (for PDF embedding). */
export function svgToString(svg) {
  const clone = svg.cloneNode(true);
  clone.setAttribute('xmlns', NS);
  clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
  return new XMLSerializer().serializeToString(clone);
}
