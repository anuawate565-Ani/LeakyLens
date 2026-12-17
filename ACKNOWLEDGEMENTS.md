# Acknowledgements

LeakLens builds on the following open-source tools, libraries, and engineering references:

- **EPANET (US EPA)** — Standard water distribution network hydraulic modeling specification and simulation engine.
- **WNTR (Water Network Tool for Resilience)** — Python package by Sandia National Laboratories / US EPA used in `ml/validate_epanet.py` to build the benchmark `.inp` network and run `EpanetSimulator` parity validation.
- **Hazen–Williams Hydraulic Formula** — Empirical headloss relation (`r = 10.67 * L / (C^1.852 * D^4.87)` in SI units) from standard municipal hydraulics and pipe-network engineering references.
- **PyTorch & NumPy** — Used offline in `ml/train_surrogate.py` to train and export the 6 → 64 → 64 → K MLP leak-localization surrogates.
- **Next.js, React, and Tailwind CSS** — App Router framework, UI rendering, and dark-mode control-room styling.
- **Vitest & tsx** — Fast TypeScript unit/fuzz test runner and CLI script execution.
- **Groq** — Fast LLM inference API used optionally by `/api/brief` with strict numeric grounding and deterministic template fallback.
