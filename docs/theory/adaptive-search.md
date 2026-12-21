# Bounded adaptive circular-search refinement

## Purpose

`search_critical_circular_fos_adaptive` refines a finite three-parameter grid over:

- ground entry coordinate `entry_x_m`;
- ground exit coordinate `exit_x_m`;
- circle-centre offset normal to the entry/exit chord.

It is a refinement layer over the existing candidate evaluator. It does not change the slice geometry or any FoS kernel.

## Algorithm

1. Validate and sort the initial entry, exit, and centre-offset grids.
2. Apply explicit domain bounds when supplied. If omitted, the endpoints of each initial grid define the search bounds.
3. Evaluate the complete Cartesian grid using `search_critical_circular_fos`.
4. Rank valid candidates by FoS and select the best `refine_top_n` candidates.
5. For each selected candidate, insert midpoints between its coordinate and the adjacent grid coordinate on either side, independently in all three dimensions.
6. Re-evaluate the expanded Cartesian grid. The grid is nested, so every previously evaluated coordinate combination remains present.
7. Stop when the coordinate spacing is below tolerance, the FoS improvement remains below tolerance for two successive levels, the refinement-level limit is reached, or the candidate budget would be exceeded.

The result includes the best sampled candidate, all candidates on the final grid, refinement history, stopping reason, final grid size, cumulative grid evaluations, and search-domain bounds.

## Settings

The function accepts the required settings used by `search_critical_circular_fos` plus:

| Setting | Default | Meaning |
|---|---:|---|
| `entry_bounds_m` | initial entry-grid endpoints | Allowed entry-coordinate interval |
| `exit_bounds_m` | initial exit-grid endpoints | Allowed exit-coordinate interval |
| `center_offset_bounds_m` | initial offset-grid endpoints | Allowed positive centre-offset interval |
| `max_refinement_levels` | 4 | Maximum refinement passes |
| `refine_top_n` | 3 | Number of best candidates used as refinement seeds |
| `coordinate_tolerance_m` | 0.05 | Do not insert a midpoint closer than this distance |
| `fos_tolerance` | 1e-4 | Stop after two successive improvements no larger than this value |
| `max_candidates` | 5000 | Maximum Cartesian grid combinations per refinement level |

Explicit bounds must contain the initial grid. Their endpoints are inserted into the initial grid so the declared domain is evaluated.

## Example

Run from the repository root in GNU Octave:

```matlab
addpath('src');
run('examples/adaptive_critical_search_demo.m');
```

The CI demonstration starts at FoS = 0.989074 and reaches 0.986339 after two refinement levels on its specified bounded grid. It stops because the configured refinement-level limit is reached, not because global convergence has been established.

## Interpretation and limitations

- The final result is the minimum over a bounded, adaptively refined finite grid.
- It is **not** a continuous optimizer and does not prove global criticality.
- The search cannot discover a minimum outside the specified bounds. If the best candidate is on a boundary, expand the corresponding bound and repeat.
- The routine re-evaluates the complete Cartesian grid at each level. `max_candidates` limits the grid size at each level; `cumulative_grid_evaluations` reports the sum across levels. Runtime can still increase rapidly with the number of dimensions and refinement seeds.
- A stable FoS across two levels is a numerical stopping condition, not proof that the search domain contains the global minimum.
- The search inherits all geometry, pore-pressure, and solver limitations documented in [method scope](method-scope.md).

The routine is intended to improve resolution around promising sampled candidates while keeping the search domain, stopping criteria, and computational budget explicit.
