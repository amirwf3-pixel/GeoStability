#!/usr/bin/env python3
"""Independent standard-library reference checks for GeoStability kernels."""

import math


def fellenius_reference(cohesion, friction_deg, weight, base_length,
                       alpha_deg, pore_pressure):
    alpha = math.radians(alpha_deg)
    phi = math.radians(friction_deg)
    resisting = cohesion * base_length + (
        weight * math.cos(alpha) - pore_pressure * base_length
    ) * math.tan(phi)
    driving = weight * math.sin(alpha)
    if driving <= 0:
        raise ValueError("driving term must be positive")
    return resisting / driving


def bishop_residual(fos, cohesion, friction_deg, weight, width,
                    alpha_deg, pore_pressure, surface_load=None,
                    slice_top_inclination=None, external_moment=None, radius=1.0):
    n = len(weight)
    surface_load = [0.0] * n if surface_load is None else surface_load
    slice_top_inclination = [0.0] * n if slice_top_inclination is None else slice_top_inclination
    external_moment = [0.0] * n if external_moment is None else external_moment
    driving = sum(
        w * math.sin(math.radians(a)) for w, a in zip(weight, alpha_deg)
    ) - sum(external_moment) / radius
    resisting = 0.0
    for c, phi_deg, w, b, alpha_deg_i, u, load, beta_deg in zip(
        cohesion, friction_deg, weight, width, alpha_deg, pore_pressure,
        surface_load, slice_top_inclination
    ):
        alpha = math.radians(alpha_deg_i)
        phi = math.radians(phi_deg)
        beta = math.radians(beta_deg)
        m_alpha = math.cos(alpha) + math.sin(alpha) * math.tan(phi) / fos
        if m_alpha <= 0:
            raise ValueError("non-positive Bishop denominator")
        resisting += (
            c * b + (w + load * math.cos(beta)
                    - u * b / math.cos(alpha)) * math.tan(phi)
        ) / m_alpha
    return resisting / driving - fos


def bishop_bisection(cohesion, friction_deg, weight, width,
                     alpha_deg, pore_pressure, surface_load=None,
                     slice_top_inclination=None, external_moment=None, radius=1.0):
    # Negative base inclinations impose F > -tan(alpha)*tan(phi) so that
    # every Bishop m_alpha denominator remains positive during bracketing.
    lower_guard = max(
        (
            -math.tan(math.radians(alpha)) * math.tan(math.radians(phi))
            for alpha, phi in zip(alpha_deg, friction_deg)
        ),
        default=0.0,
    )
    lo, hi = max(0.01, lower_guard * (1.0 + 1e-8)), 10.0
    f_lo = bishop_residual(
        lo, cohesion, friction_deg, weight, width, alpha_deg, pore_pressure,
        surface_load, slice_top_inclination, external_moment, radius
    )
    f_hi = bishop_residual(
        hi, cohesion, friction_deg, weight, width, alpha_deg, pore_pressure,
        surface_load, slice_top_inclination, external_moment, radius
    )
    if f_lo * f_hi >= 0:
        raise AssertionError("reference root is not bracketed")
    for _ in range(200):
        mid = 0.5 * (lo + hi)
        f_mid = bishop_residual(
            mid, cohesion, friction_deg, weight, width, alpha_deg, pore_pressure,
            surface_load, slice_top_inclination, external_moment, radius
        )
        if abs(f_mid) < 1e-13 or hi - lo < 1e-13:
            return mid
        if f_lo * f_mid > 0:
            lo, f_lo = mid, f_mid
        else:
            hi, f_hi = mid, f_mid
    raise AssertionError("reference bisection did not converge")


def janbu_residual(fos, cohesion, friction_deg, weight, width,
                   alpha_deg, pore_pressure):
    driving = 0.0
    resisting = 0.0
    for c, phi_deg, w, b, alpha_deg_i, u in zip(
        cohesion, friction_deg, weight, width, alpha_deg, pore_pressure
    ):
        alpha = math.radians(alpha_deg_i)
        phi = math.radians(phi_deg)
        n_alpha = math.cos(alpha) ** 2 * (
            1 + math.tan(alpha) * math.tan(phi) / fos
        )
        if n_alpha <= 0:
            raise ValueError("non-positive Janbu denominator")
        driving += w * math.tan(alpha)
        resisting += (c * b + (w - u * b) * math.tan(phi)) / n_alpha
    return resisting / driving - fos


def janbu_bisection(cohesion, friction_deg, weight, width,
                    alpha_deg, pore_pressure):
    # Negative base inclinations impose F > -tan(alpha)*tan(phi) so that
    # every Janbu n_alpha denominator remains positive during bracketing.
    lower_guard = max(
        (
            -math.tan(math.radians(alpha)) * math.tan(math.radians(phi))
            for alpha, phi in zip(alpha_deg, friction_deg)
        ),
        default=0.0,
    )
    lo, hi = max(0.01, lower_guard * (1.0 + 1e-8)), 10.0
    f_lo = janbu_residual(
        lo, cohesion, friction_deg, weight, width, alpha_deg, pore_pressure
    )
    f_hi = janbu_residual(
        hi, cohesion, friction_deg, weight, width, alpha_deg, pore_pressure
    )
    if f_lo * f_hi >= 0:
        raise AssertionError("Janbu reference root is not bracketed")
    for _ in range(200):
        mid = 0.5 * (lo + hi)
        f_mid = janbu_residual(
            mid, cohesion, friction_deg, weight, width, alpha_deg, pore_pressure
        )
        if abs(f_mid) < 1e-13 or hi - lo < 1e-13:
            return mid
        if f_lo * f_mid > 0:
            lo, f_lo = mid, f_mid
        else:
            hi, f_hi = mid, f_mid
    raise AssertionError("Janbu reference bisection did not converge")


def acads_1a_bishop_reference():
    """Rebuild the published fixed-circle ACADS 1(a) example independently."""
    ground_x = [20.0, 30.0, 50.0, 70.0]
    ground_y = [25.0, 25.0, 35.0, 35.0]

    def ground_at(x):
        for i in range(len(ground_x) - 1):
            if ground_x[i] <= x <= ground_x[i + 1]:
                t = (x - ground_x[i]) / (ground_x[i + 1] - ground_x[i])
                return ground_y[i] + t * (ground_y[i + 1] - ground_y[i])
        raise ValueError("x outside ground profile")

    x_entry, x_exit, center_x = 30.027, 51.700, 29.104
    y_entry, y_exit = ground_at(x_entry), ground_at(x_exit)
    center_y = (
        (x_exit - center_x) ** 2 + y_exit ** 2
        - (x_entry - center_x) ** 2 - y_entry ** 2
    ) / (2 * (y_exit - y_entry))
    radius = math.hypot(x_entry - center_x, y_entry - center_y)

    edges = [x_entry + (x_exit - x_entry) * i / 10 for i in range(11)]
    edges.append(50.0)
    edges = sorted(set(edges))

    def circle_primitive(z):
        return 0.5 * (
            z * math.sqrt(max(0.0, radius ** 2 - z ** 2))
            + radius ** 2 * math.asin(max(-1.0, min(1.0, z / radius)))
        )

    cohesion, friction_deg, gamma = 3.0, 19.6, 20.0
    widths, weights, alphas = [], [], []
    for xa, xb in zip(edges[:-1], edges[1:]):
        ya, yb = ground_at(xa), ground_at(xb)
        area_ground = 0.5 * (ya + yb) * (xb - xa)
        area_base = (
            center_y * (xb - xa)
            - (circle_primitive(xb - center_x) - circle_primitive(xa - center_x))
        )
        area = area_ground - area_base
        xm = 0.5 * (xa + xb)
        z = xm - center_x
        alpha = math.degrees(math.atan(z / math.sqrt(radius ** 2 - z ** 2)))
        widths.append(xb - xa)
        weights.append(gamma * area)
        alphas.append(alpha)

    driving = sum(
        w * math.sin(math.radians(a)) for w, a in zip(weights, alphas)
    )
    return bishop_bisection(
        [cohesion] * len(widths), [friction_deg] * len(widths),
        weights, widths, alphas, [0.0] * len(widths)
    )


def layered_area_reference():
    """Independent exact area partition for the two-layer regression case."""
    ground_x = [20.0, 30.0, 50.0, 70.0]
    ground_y = [25.0, 25.0, 35.0, 35.0]

    def ground_at(x):
        for i in range(len(ground_x) - 1):
            if ground_x[i] <= x <= ground_x[i + 1]:
                t = (x - ground_x[i]) / (ground_x[i + 1] - ground_x[i])
                return ground_y[i] + t * (ground_y[i + 1] - ground_y[i])
        raise ValueError("x outside ground profile")

    x_entry, x_exit, center_x = 30.027, 51.700, 29.104
    y_entry, y_exit = ground_at(x_entry), ground_at(x_exit)
    center_y = (
        (x_exit - center_x) ** 2 + y_exit ** 2
        - (x_entry - center_x) ** 2 - y_entry ** 2
    ) / (2 * (y_exit - y_entry))
    radius = math.hypot(x_entry - center_x, y_entry - center_y)
    edges = [x_entry + (x_exit - x_entry) * i / 10 for i in range(11)]
    edges.append(50.0)
    interface = 28.0

    # Ground crossing of the horizontal interface and circular-base crossing.
    edges.append(30.0 + (interface - 25.0) / 0.5)
    z = center_y - interface
    offset = math.sqrt(radius ** 2 - z ** 2)
    for x_cross in (center_x - offset, center_x + offset):
        if x_entry < x_cross < x_exit:
            edges.append(x_cross)
    edges = sorted(set(edges))

    def primitive(z_value):
        return 0.5 * (
            z_value * math.sqrt(max(0.0, radius ** 2 - z_value ** 2))
            + radius ** 2 * math.asin(
                max(-1.0, min(1.0, z_value / radius))
            )
        )

    areas = [0.0, 0.0]
    total_area = 0.0
    for xa, xb in zip(edges[:-1], edges[1:]):
        dx = xb - xa
        ya, yb = ground_at(xa), ground_at(xb)
        xm = 0.5 * (xa + xb)
        ground_mid = ground_at(xm)
        base_mid = center_y - math.sqrt(radius ** 2 - (xm - center_x) ** 2)
        ground_integral = 0.5 * (ya + yb) * dx
        base_integral = center_y * dx - (
            primitive(xb - center_x) - primitive(xa - center_x)
        )
        area_total = ground_integral - base_integral
        area_upper = (
            ground_integral if ground_mid <= 40.0 else 40.0 * dx
        ) - (
            base_integral if base_mid >= 28.0 else 28.0 * dx
        )
        area_lower = (
            ground_integral if ground_mid <= 28.0 else 28.0 * dx
        ) - (
            base_integral if base_mid >= 10.0 else 10.0 * dx
        )
        areas[0] += max(0.0, area_upper)
        areas[1] += max(0.0, area_lower)
        total_area += area_total

    assert abs(sum(areas) - total_area) < 1e-10
    assert abs(areas[0] - 32.449825189205555) < 1e-9
    assert abs(areas[1] - 14.987073180182954) < 1e-9
    return areas, total_area


def rocscience_hand_calculation_1_bishop_reference():
    """Rocscience Hand Calculation #1: published seven-slice Bishop input."""
    widths = [2.5] * 7
    heights = [0.8, 2.3, 3.3, 3.9, 4.1, 3.6, 1.65]
    alpha = [-9, 0.5, 9, 18.5, 28, 39, 52]
    weights = [b * h * 20.0 for b, h in zip(widths, heights)]
    return bishop_bisection(
        [20.0] * 7, [20.0] * 7, weights, widths, alpha, [0.0] * 7
    )


def rocscience_hc1_cross_method_reference():
    """Independent Ordinary and Janbu checks on the same HC #1 slice inputs."""
    widths = [2.5] * 7
    heights = [0.8, 2.3, 3.3, 3.9, 4.1, 3.6, 1.65]
    alpha = [-9, 0.5, 9, 18.5, 28, 39, 52]
    cohesion = [20.0] * 7
    friction = [20.0] * 7
    weights = [b * h * 20.0 for b, h in zip(widths, heights)]
    base_lengths = [
        b / math.cos(math.radians(a)) for b, a in zip(widths, alpha)
    ]
    driving = sum(
        w * math.sin(math.radians(a)) for w, a in zip(weights, alpha)
    )
    ordinary_resisting = sum(
        c * length + w * math.cos(math.radians(a))
        * math.tan(math.radians(phi))
        for c, length, w, a, phi in zip(
            cohesion, base_lengths, weights, alpha, friction
        )
    )
    ordinary = ordinary_resisting / driving
    janbu = janbu_bisection(
        cohesion, friction, weights, widths, alpha, [0.0] * 7
    )
    return ordinary, janbu


def bureau_mines_site1_fellenius_janbu_reference():
    """USBM OFR 84-52 Fig. 5-5, Site 1: seven-slice OMS and Janbu."""
    ft_to_m = 0.3048
    kip_per_ft_to_kN_per_m = 4.4482216152605 / ft_to_m
    widths_ft = [23, 20, 75, 50, 18, 13, 33]
    alpha = [51, 21, 15.5, 15.5, 9, 6, -10]
    friction = [38.0, 20.1, 20.1, 20.1, 20.1, 38.0, 38.0]
    weights_kip_per_ft = [37.38, 55.00, 196.88, 125.00, 42.75, 27.65, 45.38]
    water_resultant_kip_per_ft = [14.80, 21.78, 77.96, 49.50, 16.93, 10.94, 17.97]

    widths = [b * ft_to_m for b in widths_ft]
    weights = [w * kip_per_ft_to_kN_per_m for w in weights_kip_per_ft]
    water_resultant = [
        u * kip_per_ft_to_kN_per_m for u in water_resultant_kip_per_ft
    ]
    base_lengths = [
        b / math.cos(math.radians(a)) for b, a in zip(widths, alpha)
    ]
    driving = sum(
        w * math.sin(math.radians(a)) for w, a in zip(weights, alpha)
    )

    # Fellenius kernel represents the published pore-water resultant as u*l.
    ordinary_resisting = sum(
        (w * math.cos(math.radians(a)) - u) * math.tan(math.radians(phi))
        for w, u, a, phi in zip(weights, water_resultant, alpha, friction)
    )
    ordinary = ordinary_resisting / driving

    # Janbu kernel represents the same resultant as u*b.
    janbu_pressure = [
        u / b for u, b in zip(water_resultant, widths)
    ]
    janbu = janbu_bisection(
        [0.0] * 7, friction, weights, widths, alpha, janbu_pressure
    )
    return ordinary, janbu


def bureau_mines_example2_deep_reference():
    """USBM Manual of Practice Fig. 4-11: six-slice deep failure plane."""
    ft_to_m = 0.3048
    kip_per_ft_to_kN_per_m = 4.4482216152605 / ft_to_m
    widths_ft = [18, 20, 20, 20, 20, 15]
    alpha = [57, 38.5, 25.5, 11, 0, -8]
    friction = [35.3] * 6
    weights_kip_per_ft = [30.24, 61.00, 68.32, 61.00, 41.48, 10.98]
    water_resultant_kip_per_ft = [4.61, 9.15, 10.25, 9.15, 6.22, 1.65]

    widths = [b * ft_to_m for b in widths_ft]
    weights = [w * kip_per_ft_to_kN_per_m for w in weights_kip_per_ft]
    water_resultant = [
        u * kip_per_ft_to_kN_per_m for u in water_resultant_kip_per_ft
    ]
    driving = sum(
        w * math.sin(math.radians(a)) for w, a in zip(weights, alpha)
    )
    ordinary_resisting = sum(
        (w * math.cos(math.radians(a)) - u) * math.tan(math.radians(phi))
        for w, u, a, phi in zip(weights, water_resultant, alpha, friction)
    )
    ordinary = ordinary_resisting / driving
    janbu_pressure = [u / b for u, b in zip(water_resultant, widths)]
    janbu = janbu_bisection(
        [0.0] * 6, friction, weights, widths, alpha, janbu_pressure
    )
    return ordinary, janbu


def main():
    fellenius = fellenius_reference(0, 30, 100, 2, 30, 5)
    assert abs(fellenius - 0.884529946162075) < 1e-12

    args = (
        [5, 8, 10],
        [28, 30, 32],
        [100, 130, 80],
        [2, 2, 2],
        [20, 30, 40],
        [0, 5, 10],
    )
    bishop = bishop_bisection(*args)
    assert abs(bishop - 1.2182988816870053) < 1e-10
    assert abs(bishop_residual(bishop, *args)) < 1e-10

    # USACE C-15 terms, checked with independent scalar bisection.
    external_load_case = bishop_bisection(
        [0], [30], [100], [2], [30], [0],
        surface_load=[20], slice_top_inclination=[0],
        external_moment=[0], radius=10
    )
    assert abs(external_load_case - 1.266666666666665) < 1e-10
    external_moment_case = bishop_bisection(
        [0], [30], [100], [2], [30], [0],
        surface_load=[0], slice_top_inclination=[0],
        external_moment=[10], radius=10
    )
    assert abs(external_moment_case - 1.0272108843537406) < 1e-10
    inclined_pore_case = bishop_bisection(
        [0], [30], [100], [2], [30], [5]
    )
    assert abs(inclined_pore_case - 0.8460399282161024) < 1e-10

    janbu = janbu_bisection(*args)
    assert abs(janbu - 1.2322513002093838) < 1e-10
    assert abs(janbu_residual(janbu, *args)) < 1e-10

    acads_bishop = acads_1a_bishop_reference()
    assert abs(acads_bishop - 0.9872363793) < 1e-8
    hand_calc_bishop = rocscience_hand_calculation_1_bishop_reference()
    assert abs(hand_calc_bishop - 2.1129426616473954) < 1e-10
    assert abs(hand_calc_bishop - 2.113) <= 0.005
    ordinary_hc1, janbu_hc1 = rocscience_hc1_cross_method_reference()
    assert abs(ordinary_hc1 - 2.029039902754947) < 1e-10
    assert abs(janbu_hc1 - 1.968622679577419) < 1e-10
    usbm_fellenius, usbm_janbu = bureau_mines_site1_fellenius_janbu_reference()
    assert abs(usbm_fellenius - 0.9347339358326899) < 1e-10
    assert abs(usbm_fellenius - 0.94) < 0.01
    assert abs(usbm_janbu - 0.9519649342143346) < 1e-10
    assert abs(usbm_janbu - 0.954) < 0.005
    usbm2_fellenius, usbm2_janbu = bureau_mines_example2_deep_reference()
    assert abs(usbm2_fellenius - 1.356597102166386) < 1e-10
    assert abs(usbm2_fellenius - 1.35) < 0.01
    assert abs(usbm2_janbu - 1.322889335074157) < 1e-10
    assert abs(usbm2_janbu - 1.32) < 0.005
    layer_areas, total_layered_area = layered_area_reference()

    print("Independent Python reference checks passed.")
    print(f"Fellenius reference FoS: {fellenius:.12f}")
    print(f"Bishop synthetic FoS:    {bishop:.12f}")
    print(f"Janbu synthetic FoS:      {janbu:.12f}")
    print(f"ACADS 1(a) Bishop FoS:   {acads_bishop:.6f}")
    print(f"Rocscience HC #1 Bishop: {hand_calc_bishop:.9f}")
    print(f"HC #1 slices, Ordinary:   {ordinary_hc1:.9f}")
    print(f"HC #1 slices, Janbu:      {janbu_hc1:.9f}")
    print(f"USBM Site 1, Fellenius:    {usbm_fellenius:.9f}")
    print(f"USBM Site 1, Janbu:        {usbm_janbu:.9f}")
    print(f"USBM Example 2, Fellenius: {usbm2_fellenius:.9f}")
    print(f"USBM Example 2, Janbu:     {usbm2_janbu:.9f}")
    print(f"Layered areas:           {layer_areas[0]:.6f}, {layer_areas[1]:.6f} m2")
    print(f"Total slice area:        {total_layered_area:.6f} m2")


if __name__ == "__main__":
    main()
