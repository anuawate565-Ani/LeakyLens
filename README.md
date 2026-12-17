<div align="center">

<img src="docs/hero.png" alt="LeakLens — a glowing water distribution network with a magenta leak plume venting from a ruptured main" width="100%" />

# LeakLens

**Browser-native water distribution simulator and inverse leak localizer.**

Every hydraulic solve, valve isolation, sensor sample, MLP inference and golden-section search
runs in TypeScript in the browser tab. No backend database. No external hydraulics library. No server round-trip.

[![Next.js](https://img.shields.io/badge/Next.js-App%20Router-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vitest](https://img.shields.io/badge/tested%20with-Vitest-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev)
[![EPANET parity](https://img.shields.io/badge/EPANET%20parity-0.0057%20m%20max%20err-00B3A4)](#epanet-parity)
[![Surrogate Top-3](https://img.shields.io/badge/surrogate%20Top--3-85.05%25-7C3AED)](#surrogate-model-metrics)
[![License](https://img.shields.io/badge/license-MIT-2B2B2B)](#license)

[**Run it**](#quickstart) · [**How it works**](#architecture) · [**The math**](#mathematical-model) · [**Validation**](#validation) · [**Design decisions**](#design-decisions)

</div>

---

> **The situation.** A utility is bleeding treated water through mains it cannot see, and the only evidence is six pressure loggers reading 0.1 m of noise on a network that loops back on itself. LeakLens turns that into a ranked, defensible shortlist of leak candidates in milliseconds — and shows its work.

<div align="center">
<img src="docs/pressure-gradient.png" alt="Isometric cutaway of a city block with an underground pipe grid lit by a blue-to-red pressure gradient, ruptured joint spraying water" width="82%" />
</div>

---

## Contents

| | |
| :--- | :--- |
| [Why this exists](#why-this-exists) | The loss and the failure mode |
| [Screens](#screens) | What the interface actually does |
| [Capabilities](#capabilities) | Feature surface |
| [Architecture](#architecture) | Module graph and data flow |
| [Mathematical model](#mathematical-model) | Full formulation, SI, no hand-waving |
| [Validation](#validation) | EPANET parity and held-out surrogate metrics |
| [Quickstart](#quickstart) | Local run |
| [ML pipeline](#offline-ml--validation-pipeline) | Data generation, training, parity harness |
| [Design decisions](#design-decisions) | Why the code looks the way it does |
| [Limitations](#limitations-and-non-goals) | What it does not claim |
| [Project structure](#project-structure) | File map |

---

## Why this exists

Non-revenue water is the single largest line item in most municipal water budgets, and the detection tooling that catches it is usually a SCADA integration project with an eighteen-month lead time. Meanwhile the operator's actual decision — *which valve do I close, and where do I send the crew first?* — is made on a clipboard.

LeakLens is the two-minute version. Toggle a valve, drag demand to 1.8×, watch pressures collapse on the tail nodes, click **Locate Leak**, and get five ranked candidates with likelihoods that sum to 1, plus a briefing an operator can paste into a work order.

It is a simulator and an inverse solver, not a SCADA front-end. Everything it knows, it computes.

---

## Screens

| Network map | Control panel |
| :---: | :---: |
| <img src="docs/screenshot-map.png" alt="SVG network map with pressure interpolation, animated flow and sensor pulse rings" width="420" /> | <img src="docs/screenshot-panel.png" alt="Demand, roughness and pump boost sliders with valve toggles" width="420" /> |
| Pressure-interpolated pipe colouring, direction-aware flow animation, sensor pulse rings. Leak candidates stay hidden until you ask. | Demand multiplier, roughness scale, reservoir boost, per-pipe valve toggles, per-node leak injection. |

<div align="center">
<img src="docs/screenshot-brief.png" alt="Grounded operations briefing panel with numeric claims highlighted" width="70%" />
</div>

> The briefing panel is generated against a numeric guard. Every figure it prints must trace back to a field in the payload, or the guard rejects the model output and the deterministic template takes over. It does not get to invent a pressure.

---

## Capabilities

| | Capability | Detail |
| :---: | :--- | :--- |
| ✓ | **Steady-state hydraulic solve** | Multi-source BFS reachability, then Newton–Raphson with Armijo backtracking on the Hazen–Williams system |
| ✓ | **Pressure-driven leakage** | Orifice model, `q = k·√P`, with analytic Jacobian term and `max(P,0)` clamping |
| ✓ | **Valve isolation** | Per-pipe overrides; closing a pipe re-tessellates reachability and re-solves |
| ✓ | **Inverse localization** | Top-K shortlist, then 30 golden-section steps per candidate against measured sensor heads |
| ✓ | **Two inference paths** | Hybrid (MLP prior + physics refinement) or pure physics |
| ✓ | **Surrogate MLP** | `6 → 64 → 64 → K` ReLU+Softmax, hand-written forward pass in TypeScript |
| ✓ | **Grounded briefings** | LRU-cached Groq call, 6 s timeout, numeric guard, deterministic fallback |
| ✓ | **Silent-reveal UX** | The map never shows `state.leaks` before you press the button |

**Non-negotiable:** the physics is real. `solver.ts` is not a heuristic — it is a damped Newton solve that reproduces EPANET to 5.7 mm of head on the validation benchmark.

---

## Architecture

```mermaid
flowchart TB
    subgraph UI["Next.js App Router · client only"]
        direction LR
        MAP["NetworkMap<br/><i>SVG · pressure interpolation<br/>flow animation · sensor rings</i>"]
        CTL["ControlPanel<br/><i>demand · C-scale · pump boost<br/>valves · leak injection</i>"]
        LOC["LeakLocalizerPanel<br/><i>hybrid / physics mode</i>"]
    end

    subgraph CORE["Browser-native core · src/lib"]
        SOL["hydraulics/solver.ts<br/><i>BFS → Newton–Raphson<br/>Armijo backtracking</i>"]
        MLP["surrogate/mlp.ts<br/><i>pure-TS ReLU+Softmax<br/>6→64→64→K</i>"]
        LEAK["hydraulics/leak.ts<br/><i>top-K shortlist<br/>30-step golden section</i>"]
    end

    BRIEF["POST /api/brief"]
    GROQ["Groq LLM · 6 s timeout"]
    GUARD["Numeric guard"]
    TMPL["template.ts fallback"]

    MAP --> CTL
    CTL --> LOC
    LOC --> LEAK
    LEAK --> SOL
    LOC --> MLP
    LOC --> BRIEF
    BRIEF --> GROQ
    BRIEF --> TMPL
    GROQ --> GUARD
    GUARD -->|pass| OUT["Briefing"]
    GUARD -->|reject / timeout| TMPL
    TMPL --> OUT
```

### Localization data flow

```mermaid
flowchart LR
    S["Sensor readings<br/>σ = 0.1 m"] --> P["Top-K candidate<br/>shortlist"]
    M["MLP prior<br/>softmax over K"] --> R["Ranked priors"]
    P --> G["Golden-section search<br/>30 steps, q ∈ [0,10] m³/h"]
    R --> G
    G --> N["Warm-started<br/>Newton solve per step"]
    N --> SSE["Sensor SSE R(q)"]
    SSE --> L["L = exp(−minR / 2σ²)<br/>log-sum-exp normalize"]
    L --> O["Ranked candidates<br/>ΣL = 1"]
```

Two paths converge on the same objective. The MLP only seeds the ordering; the golden-section search and the Newton solve decide the answer. That is why hybrid and physics agree on **97.5%** of trials rather than the 55% you would get from the surrogate alone.

### Request lifecycle

```mermaid
sequenceDiagram
    participant U as Operator
    participant UI as LeakLocalizerPanel
    participant E as leak.ts
    participant S as solver.ts
    participant A as /api/brief
    U->>UI: Locate Leak
    UI->>E: candidates + sensor vector
    loop each candidate
        E->>S: solve at q
        S-->>E: heads → SSE
    end
    E-->>UI: normalized likelihoods
    UI->>A: BriefPayload
    A->>A: LRU hit? → return
    A->>A: Groq 6 s → guard → fallback
    A-->>U: grounded briefing
```

---

## Mathematical model

SI throughout — metres, m³/s, seconds. `n = 1.852`.

<details>
<summary><b>Scenario parameterization</b></summary>

$$C_{\text{eff}}(p) = p.\text{roughness} \cdot \text{cScale}$$
$$\text{open}(p) = \text{valveOverrides}[p.\text{id}] \ ??\ p.\text{open}$$
$$H_{\text{res}} = \text{baseHead} + \text{pumpBoost}, \qquad d_i = \text{baseDemand}_i \cdot \text{demandMultiplier}$$
$$k_i = \frac{\text{leakRate}_{i} / 3600}{\sqrt{10}}$$

</details>

<details>
<summary><b>Hazen–Williams resistance and conductance</b></summary>

$$r = \frac{10.67\, L}{C_{\text{eff}}^{1.852}\, D^{4.87}}$$

$$Q_{ab} = \operatorname{sign}(\Delta H)\left(\frac{|\Delta H|}{r}\right)^{1/n}, \qquad \Delta H = H_a - H_b$$

$$g_{ab} = \frac{1}{n} r^{-1/n} \max(|\Delta H|, 10^{-6})^{\,1/n - 1}$$

</details>

<details>
<summary><b>Pressure-driven orifice leakage</b></summary>

$$q_{\text{leak},i} = k_i \max(P_i, 0)^{1/2}, \qquad P_i = H_i - z_i$$

$$\frac{\partial q_{\text{leak},i}}{\partial H_i} = \begin{cases} \tfrac{1}{2} k_i \max(P_i, 10^{-4})^{-1/2} & P_i > 0 \\ 0 & \text{otherwise} \end{cases}$$

</details>

<details>
<summary><b>Continuity, Jacobian, Newton–Raphson</b></summary>

Reachable junctions only:

$$F_i(H) = \sum_{\text{in}} Q - \sum_{\text{out}} Q - d_i - q_{\text{leak},i}(H_i)$$

$$J_{ii} = -\sum_j g_{ij} - \frac{\partial q_{\text{leak},i}}{\partial H_i} - 10^{-12}, \qquad J_{ij} = +g_{ij}$$

Solve $J\,\delta = -F$ by Gaussian elimination with partial pivoting. Halve $\alpha$ while $\lVert F(H + \alpha\delta)\rVert_2 > (1 - 10^{-4}\alpha)\lVert F(H)\rVert_2$ and $\alpha > 10^{-3}$. Converged at $\max_i |F_i| < 10^{-10}$ m³/s, hard cap 200 iterations.

</details>

<details>
<summary><b>Inverse objective</b></summary>

Minimize sensor SSE over $q \in [0, 10]$ m³/h with 30 golden-section iterations, $\varphi = (\sqrt{5}-1)/2$, warm-started Newton solves. Normalize:

$$L_i = \frac{\exp\!\left(-\min R_i / 2\sigma^2\right)}{\sum_j \exp\!\left(-\min R_j / 2\sigma^2\right)}, \qquad \sigma = 0.1\ \text{m}$$

</details>

---

## Validation

### EPANET parity

`ml/solve_cli.ts` versus `wntr.sim.EpanetSimulator` (`headloss='H-W'`, `duration=0`) on a generated 12-junction, 20-pipe multi-loop benchmark (`ml/data/benchmark.inp`, single reservoir at 60.0 m, no tanks or pumps).

| Metric | Value | Target |
| :--- | ---: | ---: |
| Junctions compared | 12 | — |
| Max absolute head error | **5.683313e-03 m** | ≤ 0.1 m |
| Mean absolute head error | 3.754346e-03 m | — |

### Surrogate model metrics

`6 → 64 → 64 → K` ReLU+Softmax, PyTorch, Adam `lr=1e-3`, 30 epochs, batch 256, on 20,000 seeded noisy scenarios (18,000 / 2,000 split, `σ = 0.1 m`, demand ∈ [0.8, 1.3], leak ∈ [0.5, 8.0] m³/h).

| Network | Top-1 | Top-3 | Hybrid vs physics Top-1 agreement |
| :--- | ---: | ---: | ---: |
| `ward7` | 55.05% | 85.05% | **97.5%** (78 / 80) |
| `silent-night` | 55.75% | 84.25% | — |
| `summer-surge` | 36.65% | 68.25% | — |

> `summer-surge` is the honest one. At 1.8× demand the pressure field flattens and the inverse problem gets genuinely ill-conditioned. The README keeps that number visible instead of quoting `ward7` alone.

---

## Quickstart

```bash
npm install
npm run dev        # http://localhost:3000
```

```bash
npm test           # unit · fuzz · localizer · guard · template · surrogate
npm run lint       # Next.js ESLint
npm run build      # production build, works with GROQ_API_KEY unset
npm start          # serve production build
```

The app is fully functional offline. `GROQ_API_KEY` upgrades the briefing from deterministic template to model-generated; it is never required.

### Configuration

| Variable | Default | Effect |
| :--- | :--- | :--- |
| `GROQ_API_KEY` | *unset* | Enables `/api/brief` LLM path; falls back to template when unset, on timeout, or on guard rejection |
| `GROQ_MODEL` | `qwen/qwen3.8-27b` | Groq model ID |

See `.env.example`.

---

## Offline ML & validation pipeline

```bash
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install numpy wntr six
.\.venv\Scripts\python.exe -m pip install torch --index-url https://download.pytorch.org/whl/cpu

npx tsx ml/generate_data.ts                  # 60,000 solves
.\.venv\Scripts\python.exe ml\train_surrogate.py
.\.venv\Scripts\python.exe ml\validate_epanet.py
```

`generate_data.ts` → `train_surrogate.py` → `*.surrogate.json`. The parity harness runs `wntr` and `solve_cli.ts` side by side and diffs heads. Nothing in this pipeline ships to the client.

---

## Design decisions

- **App Router shell at checkpoint 1** — minimal `layout.tsx`, `globals.css`, `page.tsx` so `lint` and `build` gate the scaffolding before any UI exists.
- **Dense Gaussian elimination, `Float64Array`** — 15–25 junctions, sub-millisecond solves, zero solver dependencies.
- **Network sizing tuned for real regimes** — 0.16–0.25 m trunks, 0.08–0.135 m loops, 0.0013–0.0025 m³/s base demand, so normal pressures land at 20–45 m and the three scenarios each reproduce a plausible failure mode.
- **Sensor placement moved off the reservoir** — `J2` → loop and tail nodes (`J3, J8, J11, J13, J16, J17`); Top-3 recovery over 200 seeded trials went **86.5% → 92.5%** because drops near `R1` were masking leaks.
- **No leak spoilers** — `state.leaks` stays off the map until **Locate Leak** runs.
- **Unicode units in templates** — `m³/day` not `m3/day`, so the guard regex `/-?\d+(?:\.\d+)?/g` never extracts a bare `3`.
- **Guard precision matching** — 2-decimal text matches against payload fields rounded to 2 decimals; exact match above that; list markers, `networkName` and payload IDs stripped longest-first.
- **`dH` floor escalation** — `conductance()` stays floored at 1e-6 m for iterations 0–29; the internal Jacobian floor drops to 1e-12 past iteration 30, with backtracking to `alpha > 1e-7` when `maxResidual < 1e-9`. Symmetric pipes crossing zero converge across all 60,000 generated scenarios without breaking unit semantics.
- **Programmatic benchmark** — `benchmark.inp` is generated deterministically via `wntr` so parity runs in CI with no external download.
- **Configurable Groq model** — swappable by env var without a code change.

---

## Limitations and non-goals

- Steady state only. No transient/water-hammer analysis.
- Hazen–Williams only. No Darcy–Weisbach or Colebrook–White.
- Fixed-head reservoirs only (dual reservoirs in Silent Night), no tanks or pumps-as-elements. `pumpBoost` is a head offset, not a curve.
- Synthetic networks. Nothing here is calibrated to a real utility's GIS.
- The localizer is a research surface, not a certified leak-detection product.

---

## Project structure

```
src/
  app/
    page.tsx                  app shell
    api/brief/route.ts        LRU → Groq → guard → fallback
  components/
    NetworkMap.tsx            SVG map, pressure interpolation, flow, pulse rings
    ControlPanel.tsx          sliders, valve toggles, leak injection
    LeakLocalizerPanel.tsx    mode switch, candidate reveal
    BriefingPanel.tsx         briefing render
  lib/
    hydraulics/solver.ts      BFS + Newton–Raphson + Armijo
    hydraulics/leak.ts        shortlist + golden section
    surrogate/mlp.ts          pure-TS forward pass
    brief/template.ts         deterministic fallback, passes guard 100%
ml/
  generate_data.ts · train_surrogate.py · validate_epanet.py · solve_cli.ts
  data/benchmark.inp
```

---

## License

MIT. See [LICENSE](LICENSE).

<div align="center">
<sub>Built as a browser-only hydraulic simulation and inverse-problem exercise. The physics earns the map.</sub>
</div>
