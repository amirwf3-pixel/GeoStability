# Verification records

This folder contains reproducible benchmark definitions and comparison reports.

## Evidence levels

1. **Unit test:** validates a function or limiting case.
2. **Independent equation check:** compares the production solver with an independently implemented numerical reference.
3. **Published fixed-surface benchmark:** compares one specified geometry and slice model with a published result.
4. **Published critical-surface benchmark:** compares both the critical surface and factor of safety against a published search/reference result.

Passing a lower evidence level does not imply passing a higher one.

## Current records

- [ACADS 1(a) — Bishop fixed-circle verification](acads-1a-bishop.md)

The ACADS 1(a) record verifies one reported circular surface. It does not verify the full critical-surface search, layered soil modelling, or design suitability.
