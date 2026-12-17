# LeakLens Build Progress

## Checkpoint 1: Core Solver, Presets, Unit Tests
- **Date:** 2026-12-17
- **Status:** DONE
- **Commands Run:**
  - `npm test` — PASS (4 test files, 16 tests passed)
  - `npm run lint` — PASS (No ESLint warnings or errors)
  - `npm run build` — PASS (Compiled successfully, static pages generated)
- **Key Numbers:**
  - Fuzz pass count: `1000 / 1000` seeded scenarios converged, zero throws, zero NaNs, mass balance error `< 1e-9` m³/s
  - Single-pipe analytic error: `< 1e-8` m
  - All 3 presets (`ward7`, `silent-night`, `summer-surge`) mass balance error `< 1e-9` m³/s

## Checkpoint 2: Interactive SVG UI, Controls, Leak Localizer
- **Date:** 2026-12-17
- **Status:** DONE
- **Commands Run:**
  - `npm test` — PASS (5 test files, 18 tests passed)
  - `npm run lint` — PASS (No ESLint warnings or errors)
  - `npm run build` — PASS (Compiled successfully, static pages generated)
  - `npm run start -p 3102` HTTP probe — PASS (`HTTP 200`, 72480 bytes)
- **Key Numbers:**
  - `ward7` Top-3 recovery (200 seeded trials, 1–8 m³/h, σ=0.1 m): `92.5%` (`185 / 200`)
  - Localizer timing on `ward7`: avg `54.9 ms`, max `187.8 ms` (under `300 ms` target)
  - Fuzz pass count: `1000 / 1000`

## Checkpoint 3: `/api/brief` Groq Route, Numeric Guard, Vercel Build
- **Date:** 2026-12-17
- **Status:** DONE
- **Commands Run:**
  - `npm test` — PASS (7 test files, 23 tests passed)
  - `npm run lint` — PASS (No ESLint warnings or errors)
  - `Remove-Item Env:GROQ_API_KEY -ErrorAction SilentlyContinue; npm run build` — PASS (Compiled successfully, `/` static + `/api/brief` dynamic)
  - `POST /api/brief` probe with `GROQ_API_KEY` unset — PASS (`source: 'template'`)
  - `POST /api/brief` probe with `GROQ_API_KEY=invalid` — PASS (`source: 'template'`, graceful error fallback with `reason`)
- **Key Numbers:**
  - `templateBrief` passes `guardBrief` on all 3 presets (with & without localization) + isolated-node scenario (`100%` pass)
  - In-memory LRU cache capacity: `100` entries
  - Groq request timeout: `6000 ms`

## Checkpoint 4: PyTorch Surrogate and EPANET Validation
- **Date:** 2026-12-17
- **Status:** DONE
- **Commands Run:**
  - `npx tsx ml/generate_data.ts` — PASS (20,000 scenarios × 3 networks = 60,000 scenarios in 2.63s total)
  - `.\.venv\Scripts\python.exe ml\train_surrogate.py` — PASS (30 epochs, 90/10 train/val split, exported 3 `.surrogate.json` models)
  - `.\.venv\Scripts\python.exe ml\validate_epanet.py` — PASS (`wntr.sim.EpanetSimulator` vs `solve_cli.ts` on `ml/data/benchmark.inp`)
  - `npm test` — PASS (8 test files, 25 tests passed)
  - `npm run lint` — PASS (No ESLint warnings or errors)
  - `Remove-Item Env:GROQ_API_KEY -ErrorAction SilentlyContinue; npm run build` — PASS
  - `npm run start -- -p 3105` probe — PASS (`GET /` HTTP 200; `POST /api/brief` returned JSON for `ward7`, `silent-night`, `summer-surge`)
- **Key Numbers:**
  - EPANET validation (12 junctions): max head error `5.683313e-03 m`, mean error `3.754346e-03 m`
  - Surrogate held-out Top-1 / Top-3:
    - `ward7`: `55.05%` / `85.05%`
    - `silent-night`: `55.75%` / `84.25%`
    - `summer-surge`: `36.65%` / `68.25%`
  - Hybrid vs Physics top-1 agreement (`ward7`, 80 seeded trials): `97.5%` (`78 / 80`)
  - Physics `ward7` Top-3 recovery (200 seeded trials): `92.5%` (`185 / 200`), avg `27.0 ms`, max `79.8 ms`
  - Fuzz pass count: `1000 / 1000`



