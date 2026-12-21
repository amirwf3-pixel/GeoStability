#!/usr/bin/env python3
"""Independent Python reference for the GeoStability browser application.

This module re-derives the geometry-to-slice pipeline, the three slice
kernels, and the circular search routines from the published equations and
the documented model specification, using only the Python standard library.
It exists so the JavaScript port in app/js/core can be checked against an
implementation that is independent of both the Octave core and the port
itself.

Outputs tests/fixtures/python_reference.json, consumed by
app/tests/reference.test.mjs.

Run from the repository root:

    python3 tests/web_reference.py
"""

import json
import math
import os

# ---------------------------------------------------------------------------
# Independent geometry builder (specification-level re-implementation)
# ---------------------------------------------------------------------------

TWO_PI = 2.0 * math.pi


def interp_linear(gx, gy, x):
    """Piecewise-linear interpolation inside the data range (NaN outside)."""
    if x < gx[0] or x > gx[-1]:
        return float("nan")
    for i in range(len(gx) - 1):
        if gx[i] <= x <= gx[i + 1]:
            if gx[i] == x:
                return gy[i]
            t = (x - gx[i]) / (gx[i + 1] - gx[i])
            return gy[i] + t * (gy[i + 1] - gy[i])
    return float("nan")


def circle_primitive(z, radius):
    radicand = max(0.0, radius * radius - z * z)
    return 0.5 * (z * math.sqrt(radicand)
                  + radius * radius * math.asin(max(-1.0, min(1.0, z / radius))))


def merge_close_edges(edges, x_entry, x_exit):
    edges = sorted(edges)
    tol = 1e-10 * max(1.0, x_exit - x_entry)
    merged = [edges[0]]
    for value in edges[1:]:
        if value - merged[-1] > tol:
            merged.append(value)
    merged[0] = x_entry
    merged[-1] = x_exit
    return merged


def build_slices(ground_x, ground_y, circle, soil, n_slices, direction):
    """Return the slice model: per-slice arrays and geometry arrays."""
    gx, gy = ground_x, ground_y
    cx, cy = circle["center_x_m"], circle["center_y_m"]
    radius = circle["radius_m"]
    x_entry, x_exit = circle["x_entry_m"], circle["x_exit_m"]

    assert radius > 0 and x_entry < x_exit
    assert x_entry >= gx[0] and x_exit <= gx[-1]

    # Nominal edges plus interior ground-profile vertices.
    step = (x_exit - x_entry) / n_slices
    regular = [x_entry + i * step for i in range(n_slices + 1)]
    profile = [x for x in gx if x > x_entry and x < x_exit]
    x_edges = sorted(set(regular + profile))

    initial_base = [cy - math.sqrt(max(0.0, radius ** 2 - (x - cx) ** 2))
                    for x in x_edges]
    initial_ground = [interp_linear(gx, gy, x) for x in x_edges]
    x_at_min_base = min(max(cx, x_entry), x_exit)
    minimum_base_y = cy - math.sqrt(radius ** 2 - (x_at_min_base - cx) ** 2)

    geometry_tol = 1e-7 * max([1.0, radius] + [abs(v) for v in gy])
    assert abs(initial_base[0] - initial_ground[0]) <= geometry_tol
    assert abs(initial_base[-1] - initial_ground[-1]) <= geometry_tol

    water_table = soil.get("water_table_y_m")
    water_unit_weight = soil.get("water_unit_weight_kN_m3", 9.81)
    if water_table is not None:
        assert water_table <= min(initial_ground) + geometry_tol

    if "layers" in soil:
        layers = [dict(layer) for layer in soil["layers"]]
        for layer in layers:
            assert layer["top_y_m"] > layer["bottom_y_m"]
            assert layer["gamma_kN_m3"] > 0
            assert 0 <= layer["phi_deg"] < 90
        for a, b in zip(layers, layers[1:]):
            assert abs(a["bottom_y_m"] - b["top_y_m"]) <= 1e-8
        for layer in layers[:-1]:
            y_iface = layer["bottom_y_m"]
            z = cy - y_iface
            if 0 <= z <= radius:
                offset = math.sqrt(max(0.0, radius ** 2 - z ** 2))
                for x_cross in (cx - offset, cx + offset):
                    if x_entry < x_cross < x_exit:
                        x_edges.append(x_cross)
            for k in range(len(gx) - 1):
                y1, y2 = gy[k], gy[k + 1]
                if (y_iface - y1) * (y_iface - y2) < 0:
                    x_cross = gx[k] + (y_iface - y1) * (gx[k + 1] - gx[k]) / (y2 - y1)
                    if x_entry < x_cross < x_exit:
                        x_edges.append(x_cross)
        x_edges = merge_close_edges(x_edges, x_entry, x_exit)
    else:
        gamma = soil["gamma_kN_m3"]
        cohesion = soil["c_kPa"]
        friction = soil["phi_deg"]
        pore = soil["pore_pressure_kPa"]
        assert gamma > 0 and cohesion >= 0 and 0 <= friction < 90 and pore >= 0
        layers = [{
            "top_y_m": max(gy) + 1.0,
            "bottom_y_m": minimum_base_y - 1.0,
            "gamma_kN_m3": gamma,
            "c_kPa": cohesion,
            "phi_deg": friction,
            "pore_pressure_kPa": pore,
        }]

    x_edges = merge_close_edges(x_edges, x_entry, x_exit)
    base_y = [cy - math.sqrt(max(0.0, radius ** 2 - (x - cx) ** 2))
              for x in x_edges]
    ground_y = [interp_linear(gx, gy, x) for x in x_edges]
    assert cy > max(base_y)
    assert all(b <= g + geometry_tol for b, g in zip(base_y, ground_y))
    assert layers[0]["top_y_m"] >= max(ground_y) - geometry_tol
    assert layers[-1]["bottom_y_m"] <= minimum_base_y + geometry_tol

    angles = []
    for x, b in zip(x_edges, base_y):
        theta = math.atan2(b - cy, x - cx)
        if theta > 0:
            theta -= TWO_PI
        angles.append(theta)

    n = len(x_edges) - 1
    model = {i: {} for i in range(n)}
    slice_area, layer_areas = [], []
    edges_out = x_edges
    out = {
        "slice_count": n,
        "x_edges_m": edges_out,
        "ground_y_edges_m": ground_y,
        "base_y_edges_m": base_y,
        "slice_area_m2": [],
        "layer_area_m2": [],
        "slice_width_m": [],
        "base_length_m": [],
        "base_alpha_deg": [],
        "pore_pressure_kPa": [],
        "c_kPa": [],
        "phi_deg": [],
        "weight_kN_per_m": [],
        "base_layer_index": [],
        "base_midpoint_y_m": [],
        "ground_midpoint_y_m": [],
        "layer_totals": [0.0] * len(layers),
    }

    area_tol = 1e-10 * max(1.0, radius * radius)
    for i in range(n):
        xa, xb = x_edges[i], x_edges[i + 1]
        dx = xb - xa
        ya, yb = ground_y[i], ground_y[i + 1]
        xm = 0.5 * (xa + xb)
        ground_mid = interp_linear(gx, gy, xm)
        root_mid = math.sqrt(radius ** 2 - (xm - cx) ** 2)
        base_mid = cy - root_mid

        ground_area = 0.5 * (ya + yb) * dx
        base_area = cy * dx - (circle_primitive(xb - cx, radius)
                               - circle_primitive(xa - cx, radius))
        total_area = ground_area - base_area
        assert total_area > area_tol
        slice_area.append(total_area)

        areas = []
        for layer in layers:
            upper = ground_area if ground_mid <= layer["top_y_m"] else layer["top_y_m"] * dx
            lower = base_area if base_mid >= layer["bottom_y_m"] else layer["bottom_y_m"] * dx
            a_layer = upper - lower
            areas.append(a_layer if a_layer > area_tol else 0.0)
        layer_areas.append(areas)
        assert abs(sum(areas) - total_area) <= 1e-7 * max(1.0, total_area)

        matches = [j for j, layer in enumerate(layers)
                   if (base_mid <= layer["top_y_m"] + geometry_tol
                       and base_mid >= layer["bottom_y_m"] - geometry_tol)]
        assert len(matches) == 1
        match = matches[0]
        layer = layers[match]
        if water_table is not None:
            pore_b = water_unit_weight * max(0.0, water_table - base_mid)
        else:
            pore_b = layer["pore_pressure_kPa"]
        weight = sum(layers[j]["gamma_kN_m3"] * areas[j] for j in range(len(layers)))

        base_length = radius * (angles[i + 1] - angles[i])
        assert base_length > 0
        alpha = -direction * math.atan((xm - cx) / root_mid) * (180.0 / math.pi)

        out["slice_area_m2"].append(total_area)
        out["layer_area_m2"].append(areas)
        out["slice_width_m"].append(dx)
        out["base_length_m"].append(base_length)
        out["base_alpha_deg"].append(alpha)
        out["pore_pressure_kPa"].append(pore_b)
        out["c_kPa"].append(layer["c_kPa"])
        out["phi_deg"].append(layer["phi_deg"])
        out["weight_kN_per_m"].append(weight)
        out["base_layer_index"].append(match + 1)
        out["base_midpoint_y_m"].append(base_mid)
        out["ground_midpoint_y_m"].append(ground_mid)
        for j in range(len(layers)):
            out["layer_totals"][j] += areas[j]

    return out


# ---------------------------------------------------------------------------
# Kernels (exact roots via bisection — see reference_checks.py)
# ---------------------------------------------------------------------------

def fellenius_fos(c, phi, weight, base_length, alpha, pore):
    resisting = 0.0
    driving = 0.0
    for i in range(len(weight)):
        a = math.radians(alpha[i])
        p = math.radians(phi[i])
        resisting += (c[i] * base_length[i]
                      + (weight[i] * math.cos(a) - pore[i] * base_length[i])
                      * math.tan(p))
        driving += weight[i] * math.sin(a)
    assert driving > 0
    return resisting / driving


def bishop_residual(fos, c, phi, weight, width, alpha, pore,
                    loads=None, betas=None, moments=None, radius=1.0):
    n = len(weight)
    loads = [0.0] * n if loads is None else loads
    betas = [0.0] * n if betas is None else betas
    moments = [0.0] * n if moments is None else moments
    driving = (sum(w * math.sin(math.radians(a))
                   for w, a in zip(weight, alpha))
               - sum(moments) / radius)
    resisting = 0.0
    for i in range(n):
        a = math.radians(alpha[i])
        p = math.radians(phi[i])
        b = math.radians(betas[i])
        m_alpha = math.cos(a) + math.sin(a) * math.tan(p) / fos
        assert m_alpha > 0
        resisting += (c[i] * width[i]
                      + (weight[i] + loads[i] * math.cos(b)
                         - pore[i] * width[i] / math.cos(a)) * math.tan(p)) / m_alpha
    return resisting / driving - fos


def bishop_fos(c, phi, weight, width, alpha, pore, **kwargs):
    guard = max((-math.tan(math.radians(a)) * math.tan(math.radians(p))
                 for a, p in zip(alpha, phi)), default=0.0)
    lo = max(0.01, guard * (1.0 + 1e-8))
    hi = 10.0
    f_lo = bishop_residual(lo, c, phi, weight, width, alpha, pore, **kwargs)
    f_hi = bishop_residual(hi, c, phi, weight, width, alpha, pore, **kwargs)
    assert f_lo * f_hi < 0
    for _ in range(200):
        mid = 0.5 * (lo + hi)
        f_mid = bishop_residual(mid, c, phi, weight, width, alpha, pore, **kwargs)
        if abs(f_mid) < 1e-13 or hi - lo < 1e-13:
            return mid
        if f_lo * f_mid > 0:
            lo, f_lo = mid, f_mid
        else:
            hi, f_hi = mid, f_mid
    raise AssertionError("bishop bisection did not converge")


def janbu_residual(fos, c, phi, weight, width, alpha, pore):
    driving = 0.0
    resisting = 0.0
    for i in range(len(weight)):
        a = math.radians(alpha[i])
        p = math.radians(phi[i])
        n_alpha = math.cos(a) ** 2 * (1 + math.tan(a) * math.tan(p) / fos)
        assert n_alpha > 0
        driving += weight[i] * math.tan(a)
        resisting += (c[i] * width[i]
                      + (weight[i] - pore[i] * width[i]) * math.tan(p)) / n_alpha
    return resisting / driving - fos


def janbu_fos(c, phi, weight, width, alpha, pore):
    guard = max((-math.tan(math.radians(a)) * math.tan(math.radians(p))
                 for a, p in zip(alpha, phi)), default=0.0)
    lo = max(0.01, guard * (1.0 + 1e-8))
    hi = 10.0
    f_lo = janbu_residual(lo, c, phi, weight, width, alpha, pore)
    f_hi = janbu_residual(hi, c, phi, weight, width, alpha, pore)
    assert f_lo * f_hi < 0
    for _ in range(200):
        mid = 0.5 * (lo + hi)
        f_mid = janbu_residual(mid, c, phi, weight, width, alpha, pore)
        if abs(f_mid) < 1e-13 or hi - lo < 1e-13:
            return mid
        if f_lo * f_mid > 0:
            lo, f_lo = mid, f_mid
        else:
            hi, f_hi = mid, f_mid
    raise AssertionError("janbu bisection did not converge")


def run_methods(model):
    fos = {
        "fellenius": fellenius_fos(
            model["c_kPa"], model["phi_deg"], model["weight_kN_per_m"],
            model["base_length_m"], model["base_alpha_deg"],
            model["pore_pressure_kPa"]),
        "bishop": bishop_fos(
            model["c_kPa"], model["phi_deg"], model["weight_kN_per_m"],
            model["slice_width_m"], model["base_alpha_deg"],
            model["pore_pressure_kPa"]),
        "janbu": janbu_fos(
            model["c_kPa"], model["phi_deg"], model["weight_kN_per_m"],
            model["slice_width_m"], model["base_alpha_deg"],
            model["pore_pressure_kPa"]),
    }
    return fos


# ---------------------------------------------------------------------------
# Search (independent re-derivation of the sampled candidate families)
# ---------------------------------------------------------------------------

def circle_from_entry_exit(gx, gy, x_entry, x_exit, offset):
    y_entry = interp_linear(gx, gy, x_entry)
    y_exit = interp_linear(gx, gy, x_exit)
    chord = (x_exit - x_entry, y_exit - y_entry)
    chord_length = math.hypot(*chord)
    normal = (-chord[1] / chord_length, chord[0] / chord_length)
    if normal[1] < 0:
        normal = (-normal[0], -normal[1])
    midpoint = (0.5 * (x_entry + x_exit), 0.5 * (y_entry + y_exit))
    center = (midpoint[0] + offset * normal[0], midpoint[1] + offset * normal[1])
    radius = math.sqrt((0.5 * chord_length) ** 2 + offset ** 2)
    return center, radius


def evaluate_candidate(gx, gy, soil, n_slices, direction, method,
                       x_entry, x_exit, offset):
    center, radius = circle_from_entry_exit(gx, gy, x_entry, x_exit, offset)
    y_entry = interp_linear(gx, gy, x_entry)
    y_exit = interp_linear(gx, gy, x_exit)
    if center[1] <= max(y_entry, y_exit):
        return None
    circle = {"center_x_m": center[0], "center_y_m": center[1],
              "radius_m": radius, "x_entry_m": x_entry, "x_exit_m": x_exit}
    try:
        model = build_slices(gx, gy, circle, soil, n_slices, direction)
    except AssertionError:
        return None
    try:
        if method == "fellenius":
            fos = fellenius_fos(
                model["c_kPa"], model["phi_deg"], model["weight_kN_per_m"],
                model["base_length_m"], model["base_alpha_deg"],
                model["pore_pressure_kPa"])
        elif method == "bishop":
            fos = bishop_fos(
                model["c_kPa"], model["phi_deg"], model["weight_kN_per_m"],
                model["slice_width_m"], model["base_alpha_deg"],
                model["pore_pressure_kPa"])
        else:
            fos = janbu_fos(
                model["c_kPa"], model["phi_deg"], model["weight_kN_per_m"],
                model["slice_width_m"], model["base_alpha_deg"],
                model["pore_pressure_kPa"])
    except AssertionError:
        return None
    return {"entry": x_entry, "exit": x_exit, "offset": offset,
            "fos": fos, "slice_count": model["slice_count"]}


def grid_search(gx, gy, soil, n_slices, direction, method,
                entries, exits, offsets):
    candidates = []
    for x_entry in entries:
        for x_exit in exits:
            if x_entry >= x_exit:
                continue
            for offset in offsets:
                result = evaluate_candidate(gx, gy, soil, n_slices, direction,
                                            method, x_entry, x_exit, offset)
                if result is not None:
                    candidates.append(result)
    return candidates


def refine_axis(values, seeds, bounds, tolerance):
    values = sorted(values)
    additions = []
    for seed in seeds:
        distance, index = min((abs(v - seed), i) for i, v in enumerate(values))
        if distance <= 1e-10 * max(1.0, abs(seed)):
            if index > 0:
                midpoint = 0.5 * (values[index - 1] + values[index])
                if (midpoint - values[index - 1] > tolerance
                        and bounds[0] < midpoint < bounds[1]):
                    additions.append(midpoint)
            if index < len(values) - 1:
                midpoint = 0.5 * (values[index] + values[index + 1])
                if (values[index + 1] - midpoint > tolerance
                        and bounds[0] < midpoint < bounds[1]):
                    additions.append(midpoint)
    updated = sorted(set(values + additions))
    return updated


def adaptive_search(gx, gy, soil, n_slices, direction, method,
                    entries, exits, offsets, bounds, options):
    entry_b, exit_b, offset_b = bounds
    entries = sorted(set(entries + [entry_b[0], entry_b[1]]))
    exits = sorted(set(exits + [exit_b[0], exit_b[1]]))
    offsets = sorted(set(offsets + [offset_b[0], offset_b[1]]))

    candidates = grid_search(gx, gy, soil, n_slices, direction, method,
                             entries, exits, offsets)
    assert candidates
    initial_min = min(c["fos"] for c in candidates)
    previous_min = initial_min
    cumulative = len(entries) * len(exits) * len(offsets)
    stable = 0
    levels = 0
    stopping = "maximum_refinement_levels_reached"
    history = [{
        "level": 0,
        "fos": initial_min,
        "entry_grid": len(entries), "exit_grid": len(exits),
        "offset_grid": len(offsets),
        "grid": len(entries) * len(exits) * len(offsets),
        "valid": len(candidates),
    }]
    for level in range(1, options["max_refinement_levels"] + 1):
        ordered = sorted(candidates, key=lambda c: c["fos"])
        seeds = ordered[:options["refine_top_n"]]
        next_entries = refine_axis(entries, [s["entry"] for s in seeds],
                                   entry_b, options["coordinate_tolerance_m"])
        next_exits = refine_axis(exits, [s["exit"] for s in seeds],
                                 exit_b, options["coordinate_tolerance_m"])
        next_offsets = refine_axis(offsets, [s["offset"] for s in seeds],
                                   offset_b, options["coordinate_tolerance_m"])
        if (len(next_entries) == len(entries) and len(next_exits) == len(exits)
                and len(next_offsets) == len(offsets)):
            stopping = "coordinate_tolerance_reached"
            break
        next_grid = (len(next_entries) * len(next_exits) * len(next_offsets))
        if next_grid > options["max_candidates"]:
            stopping = "maximum_candidate_budget_reached"
            break
        candidates = grid_search(gx, gy, soil, n_slices, direction, method,
                                 next_entries, next_exits, next_offsets)
        current_min = min(c["fos"] for c in candidates)
        improvement = previous_min - current_min
        if improvement <= options["fos_tolerance"]:
            stable += 1
        else:
            stable = 0
        entries, exits, offsets = next_entries, next_exits, next_offsets
        cumulative += next_grid
        previous_min = current_min
        levels = level
        history.append({
            "level": level,
            "fos": current_min,
            "entry_grid": len(entries), "exit_grid": len(exits),
            "offset_grid": len(offsets),
            "grid": next_grid,
            "valid": len(candidates),
        })
        if stable >= 2:
            stopping = "factor_of_safety_tolerance_reached"
            break
    best = min(candidates, key=lambda c: c["fos"])
    return {
        "initial_min": initial_min,
        "final_min": previous_min,
        "levels": levels,
        "cumulative": cumulative,
        "stopping": stopping,
        "final_grid": len(entries) * len(exits) * len(offsets),
        "best": best,
        "history": history,
        "valid": len(candidates),
    }


# ---------------------------------------------------------------------------
# Scenarios
# ---------------------------------------------------------------------------

def acads_inputs():
    ground_x = [20.0, 30.0, 50.0, 70.0]
    ground_y = [25.0, 25.0, 35.0, 35.0]
    x_entry, x_exit, center_x = 30.027, 51.700, 29.104
    y_entry = interp_linear(ground_x, ground_y, x_entry)
    y_exit = interp_linear(ground_x, ground_y, x_exit)
    center_y = ((x_exit - center_x) ** 2 + y_exit ** 2
                - (x_entry - center_x) ** 2 - y_entry ** 2) / (2 * (y_exit - y_entry))
    radius = math.hypot(x_entry - center_x, y_entry - center_y)
    circle = {"center_x_m": center_x, "center_y_m": center_y,
              "radius_m": radius, "x_entry_m": x_entry, "x_exit_m": x_exit}
    soil = {"gamma_kN_m3": 20.0, "c_kPa": 3.0, "phi_deg": 19.6,
            "pore_pressure_kPa": 0.0}
    return ground_x, ground_y, circle, soil


def layered_inputs():
    ground_x = [20.0, 30.0, 50.0, 70.0]
    ground_y = [25.0, 25.0, 35.0, 35.0]
    x_entry, x_exit, center_x = 30.027, 51.700, 29.104
    y_entry = interp_linear(ground_x, ground_y, x_entry)
    y_exit = interp_linear(ground_x, ground_y, x_exit)
    center_y = ((x_exit - center_x) ** 2 + y_exit ** 2
                - (x_entry - center_x) ** 2 - y_entry ** 2) / (2 * (y_exit - y_entry))
    radius = math.hypot(x_entry - center_x, y_entry - center_y)
    circle = {"center_x_m": center_x, "center_y_m": center_y,
              "radius_m": radius, "x_entry_m": x_entry, "x_exit_m": x_exit}
    soil = {"layers": [
        {"top_y_m": 40.0, "bottom_y_m": 28.0, "gamma_kN_m3": 18.0,
         "c_kPa": 5.0, "phi_deg": 28.0, "pore_pressure_kPa": 0.0},
        {"top_y_m": 28.0, "bottom_y_m": 10.0, "gamma_kN_m3": 20.0,
         "c_kPa": 3.0, "phi_deg": 19.6, "pore_pressure_kPa": 0.0},
    ]}
    return ground_x, ground_y, circle, soil


def water_inputs():
    ground_x = [0.0, 20.0, 60.0, 80.0]
    ground_y = [30.0, 30.0, 35.0, 35.0]
    center_x, center_y = 35.0, 72.5
    radius = math.sqrt((20.0 - center_x) ** 2 + (30.0 - center_y) ** 2)
    circle = {"center_x_m": center_x, "center_y_m": center_y,
              "radius_m": radius, "x_entry_m": 20.0, "x_exit_m": 60.0}
    soil = {"gamma_kN_m3": 20.0, "c_kPa": 3.0, "phi_deg": 25.0,
            "pore_pressure_kPa": 0.0}
    return ground_x, ground_y, circle, soil


def build_reference():
    scenarios = {}

    # 1. ACADS 1(a) fixed circle, all three methods.
    gx, gy, circle, soil = acads_inputs()
    model = build_slices(gx, gy, circle, soil, 10, -1)
    scenarios["acads_fixed"] = {
        "slice_count": model["slice_count"],
        "x_edges_m": model["x_edges_m"],
        "ground_y_edges_m": model["ground_y_edges_m"],
        "base_y_edges_m": model["base_y_edges_m"],
        "slice_area_m2": model["slice_area_m2"],
        "weight_kN_per_m": model["weight_kN_per_m"],
        "base_alpha_deg": model["base_alpha_deg"],
        "base_length_m": model["base_length_m"],
        "pore_pressure_kPa": model["pore_pressure_kPa"],
        "fos": run_methods(model),
    }

    # 2. ACADS with prescribed uniform Bishop external actions.
    n = model["slice_count"]
    beta = []
    edges = model["x_edges_m"]
    top = model["ground_y_edges_m"]
    for i in range(n):
        beta.append(math.degrees(math.atan2(top[i + 1] - top[i],
                                            edges[i + 1] - edges[i])))
    fos_ext = bishop_fos(
        model["c_kPa"], model["phi_deg"], model["weight_kN_per_m"],
        model["slice_width_m"], model["base_alpha_deg"],
        model["pore_pressure_kPa"],
        loads=[10.0] * n, betas=beta, moments=[2.0] * n,
        radius=circle["radius_m"])
    scenarios["acads_external"] = {
        "slice_count": n,
        "beta_deg": beta,
        "fos_bishop": fos_ext,
    }

    # 3. Layered slope, all three methods plus layer areas.
    gx, gy, circle, soil = layered_inputs()
    model = build_slices(gx, gy, circle, soil, 10, -1)
    scenarios["layered_fixed"] = {
        "slice_count": model["slice_count"],
        "layer_area_totals_m2": model["layer_totals"],
        "weight_kN_per_m": model["weight_kN_per_m"],
        "base_alpha_deg": model["base_alpha_deg"],
        "base_layer_index": model["base_layer_index"],
        "fos": run_methods(model),
    }

    # 4. Water-table slope: dry and hydrostatic pore pressure.
    gx, gy, circle, soil = water_inputs()
    dry = build_slices(gx, gy, circle, soil, 10, -1)
    scenarios["water_dry"] = {
        "fos": run_methods(dry),
        "pore_pressure_kPa": dry["pore_pressure_kPa"],
    }
    soil_wet = dict(soil)
    soil_wet["water_table_y_m"] = 30.0
    soil_wet["water_unit_weight_kN_m3"] = 9.81
    wet = build_slices(gx, gy, circle, soil_wet, 10, -1)
    scenarios["water_wet"] = {
        "fos": run_methods(wet),
        "pore_pressure_kPa": wet["pore_pressure_kPa"],
        "base_midpoint_y_m": wet["base_midpoint_y_m"],
    }

    # 5. Fixed entry/exit centre-offset search (user-guide example).
    gx, gy, circle, soil = acads_inputs()
    offsets = [6.0, 10.0, 15.0, 20.0, 25.0, 28.1, 30.0]
    candidates = grid_search(gx, gy, soil, 10, -1, "bishop",
                             [30.027], [51.7], offsets)
    scenarios["fixed_entry_search"] = {
        "candidate_fos": [c["fos"] for c in candidates],
        "valid": len(candidates),
    }

    # 6. Three-parameter grid search (critical_search_demo settings).
    entries = [30.027, 31.0]
    exits = [51.7, 53.0]
    offsets = [6.0, 10.0, 15.0, 20.0, 25.0, 28.1, 30.0]
    candidates = grid_search(gx, gy, soil, 10, -1, "bishop",
                             entries, exits, offsets)
    fos_values = [c["fos"] for c in candidates]
    best_i = min(range(len(candidates)), key=lambda i: fos_values[i])
    scenarios["grid_search"] = {
        "candidate_fos": fos_values,
        "valid": len(candidates),
        "best": candidates[best_i],
        "second_gap": sorted(fos_values)[1] - sorted(fos_values)[0],
    }

    # 7. Bounded adaptive refinement (adaptive_critical_search_demo settings).
    result = adaptive_search(
        gx, gy, soil, 10, -1, "bishop",
        [30.0, 31.0, 32.0], [51.0, 52.0, 53.0], [20.0, 30.0, 40.0],
        ([28.0, 34.0], [50.0, 56.0], [15.0, 45.0]),
        {"max_refinement_levels": 2, "refine_top_n": 1,
         "coordinate_tolerance_m": 0.001, "fos_tolerance": 0,
         "max_candidates": 1000})
    scenarios["adaptive_search"] = result

    return scenarios


def main():
    scenarios = build_reference()
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out_dir = os.path.join(root, "tests", "fixtures")
    os.makedirs(out_dir, exist_ok=True)
    out_path = os.path.join(out_dir, "python_reference.json")
    with open(out_path, "w", encoding="utf-8") as handle:
        json.dump({"schema_version": 1, "source": "tests/web_reference.py",
                   "scenarios": scenarios}, handle, indent=1, sort_keys=True)
    print(f"Wrote {out_path}")
    for name, data in sorted(scenarios.items()):
        if "fos" in data:
            print(f"  {name}: {data['fos']}")
        elif "fos_bishop" in data:
            print(f"  {name}: bishop={data['fos_bishop']:.12f}")
        elif "candidate_fos" in data:
            print(f"  {name}: {len(data['candidate_fos'])} candidates, "
                  f"min={min(data['candidate_fos']):.9f}")
        elif "final_min" in data:
            print(f"  {name}: initial={data['initial_min']:.9f} "
                  f"final={data['final_min']:.9f} levels={data['levels']} "
                  f"stopping={data['stopping']}")


if __name__ == "__main__":
    main()
