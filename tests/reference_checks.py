#!/usr/bin/env python3
"""Independent standard-library reference checks for the MATLAB/Octave kernels.

The Bishop reference uses bisection rather than the production fixed-point
iteration. This is a numerical cross-check, not a published benchmark.
"""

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
    lo, hi = 1.0, 2.0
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
    assert abs(bishop - 1.2546055944302288) < 1e-10
    assert abs(bishop_residual(bishop, *args)) < 1e-10

    print("Independent Python reference checks passed.")
    print(f"Fellenius reference FoS: {fellenius:.12f}")
    print(f"Bishop reference FoS:    {bishop:.12f}")


if __name__ == "__main__":
    main()
