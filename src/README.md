# Source code

The computational core will use MATLAB-compatible functions and avoid toolbox-specific dependencies so supported workflows can run in GNU Octave.

## Conventions

- Use descriptive function names and explicit input validation.
- Keep numerical kernels separate from plotting and file I/O.
- Return structured diagnostics, not only a scalar factor of safety.
- Never silently replace invalid input with defaults.
- Document units in variable names or function contracts.
- Use SI units internally: m, kN, kPa, and degrees (converted to radians inside calculations where required).

No analysis routine is considered production-ready without corresponding tests and a theory note.
