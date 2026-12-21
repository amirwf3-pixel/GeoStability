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
                    alpha_deg, pore_pressure):
    driving = 0.0
    resisting = 0.0
    for c, phi_deg, w, b, alpha_deg_i, u in zip(
        cohesion, friction_deg, weight, width, alpha_deg, pore_pressure
    ):
        alpha = math.radians(alpha_deg_i)
        phi = math.radians(phi_deg)
        m_alpha = math.cos(alpha) + math.sin(alpha) * math.tan(phi) / fos
        if m_alpha <= 0:
            raise ValueError("non-positive Bishop denominator")
        driving += w * math.sin(alpha)
        resisting += (
            c * b + (w - u * b) * math.tan(phi)
        ) / m_alpha
    return resisting / driving - fos


def bishop_bisection(cohesion, friction_deg, weight, width,
                     alpha_deg, pore_pressure):
    lo, hi = 0.01, 10.0
    f_lo = bishop_residual(
        lo, cohesion, friction_deg, weight, width, alpha_deg, pore_pressure
    )
    f_hi = bishop_residual(
        hi, cohesion, friction_deg, weight, width, alpha_deg, pore_pressure
    )
    if f_lo * f_hi >= 0:
        raise AssertionError("reference root is not bracketed")
    for _ in range(200):
        mid = 0.5 * (lo + hi)
        f_mid = bishop_residual(
            mid, cohesion, friction_deg, weight, width, alpha_deg, pore_pressure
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
    lo, hi = 0.01, 10.0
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
    assert abs(bishop - 1.2546055967891334) < 1e-10
    assert abs(bishop_residual(bishop, *args)) < 1e-10

    janbu = janbu_bisection(*args)
    assert abs(janbu - 1.2322513002093838) < 1e-10
    assert abs(janbu_residual(janbu, *args)) < 1e-10

    acads_bishop = acads_1a_bishop_reference()
    assert abs(acads_bishop - 0.987) < 0.0015

    print("Independent Python reference checks passed.")
    print(f"Fellenius reference FoS: {fellenius:.12f}")
    print(f"Bishop synthetic FoS:    {bishop:.12f}")
    print(f"Janbu synthetic FoS:      {janbu:.12f}")
    print(f"ACADS 1(a) Bishop FoS:   {acads_bishop:.6f}")


if __name__ == "__main__":
    main()
