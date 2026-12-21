# Source code

The computational core uses MATLAB-compatible functions and avoids toolbox-specific dependencies so supported workflows run in GNU Octave.

## Conventions

- Use descriptive function names and explicit input validation.
- Keep numerical kernels separate from plotting and file I/O.
- Return structured diagnostics, not only a scalar factor of safety.
- Never silently replace invalid input with defaults.
- Document units in variable names or function contracts.
- Use SI units internally: m, kN/m (slice weight per unit out-of-plane thickness), kPa, and degrees (converted to radians inside calculations where required).
- The Ordinary kernel takes inclined base length; Bishop Simplified and Janbu Simplified take horizontal slice width.

No analysis routine is considered production-ready without corresponding tests, a theory note, and traceable benchmark verification.
