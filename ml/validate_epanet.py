import json
import subprocess
import sys
from pathlib import Path
import numpy as np
import wntr


def build_benchmark_network() -> wntr.network.WaterNetworkModel:
    """Builds a steady-state multi-loop Hazen-Williams benchmark network."""
    wn = wntr.network.WaterNetworkModel()
    wn.options.hydraulic.headloss = "H-W"
    wn.options.time.duration = 0
    wn.options.hydraulic.demand_model = "DD"

    wn.add_reservoir("R1", base_head=60.0, coordinates=(80, 350))

    junction_specs = [
        ("J1", 15.0, 0.0015, (200, 350)),
        ("J2", 16.0, 0.0020, (320, 200)),
        ("J3", 18.0, 0.0022, (480, 160)),
        ("J4", 20.0, 0.0024, (650, 180)),
        ("J5", 22.0, 0.0020, (820, 240)),
        ("J6", 15.0, 0.0018, (320, 500)),
        ("J7", 17.0, 0.0020, (480, 540)),
        ("J8", 19.0, 0.0022, (650, 520)),
        ("J9", 21.0, 0.0018, (820, 460)),
        ("J10", 17.0, 0.0016, (480, 350)),
        ("J11", 19.0, 0.0020, (660, 350)),
        ("J12", 23.0, 0.0018, (880, 350)),
    ]
    for jid, elev, demand, coords in junction_specs:
        wn.add_junction(jid, base_demand=demand, elevation=elev, coordinates=coords)

    pipe_specs = [
        ("P1", "R1", "J1", 250.0, 0.25, 120.0),
        ("P2", "J1", "J2", 340.0, 0.15, 115.0),
        ("P3", "J2", "J3", 360.0, 0.125, 110.0),
        ("P4", "J3", "J4", 360.0, 0.125, 110.0),
        ("P5", "J4", "J5", 340.0, 0.10, 105.0),
        ("P6", "J1", "J6", 340.0, 0.15, 115.0),
        ("P7", "J6", "J7", 360.0, 0.125, 110.0),
        ("P8", "J7", "J8", 360.0, 0.125, 110.0),
        ("P9", "J8", "J9", 340.0, 0.10, 105.0),
        ("P10", "J1", "J10", 380.0, 0.125, 110.0),
        ("P11", "J2", "J10", 320.0, 0.10, 105.0),
        ("P12", "J6", "J10", 320.0, 0.10, 105.0),
        ("P13", "J10", "J11", 340.0, 0.10, 105.0),
        ("P14", "J3", "J11", 360.0, 0.10, 105.0),
        ("P15", "J7", "J11", 360.0, 0.10, 105.0),
        ("P16", "J4", "J11", 320.0, 0.08, 100.0),
        ("P17", "J8", "J11", 320.0, 0.08, 100.0),
        ("P18", "J5", "J12", 280.0, 0.08, 100.0),
        ("P19", "J9", "J12", 280.0, 0.08, 100.0),
        ("P20", "J11", "J12", 300.0, 0.10, 105.0),
    ]
    for pid, n1, n2, length, diam, rough in pipe_specs:
        wn.add_pipe(pid, n1, n2, length=length, diameter=diam, roughness=rough, minor_loss=0.0, initial_status="OPEN")

    return wn


def export_to_leaklens_json(wn: wntr.network.WaterNetworkModel) -> dict:
    nodes = []
    for name in wn.reservoir_name_list:
        res = wn.get_node(name)
        x, y = res.coordinates
        nodes.append(
            {
                "id": name,
                "type": "reservoir",
                "x": float(x),
                "y": float(y),
                "elevation": float(res.base_head),
                "baseDemand": 0.0,
                "baseHead": float(res.base_head),
            }
        )

    for name in wn.junction_name_list:
        junc = wn.get_node(name)
        x, y = junc.coordinates
        demand_t0 = float(junc.demand_timeseries_list.at(0))
        nodes.append(
            {
                "id": name,
                "type": "junction",
                "x": float(x),
                "y": float(y),
                "elevation": float(junc.elevation),
                "baseDemand": demand_t0,
            }
        )

    pipes = []
    for name in wn.pipe_name_list:
        pipe = wn.get_link(name)
        pipes.append(
            {
                "id": name,
                "from": pipe.start_node_name,
                "to": pipe.end_node_name,
                "length": float(pipe.length),
                "diameter": float(pipe.diameter),
                "roughness": float(pipe.roughness),
                "open": str(pipe.initial_status).upper() != "CLOSED",
            }
        )

    sensors = list(wn.junction_name_list[:6])
    return {
        "id": "benchmark",
        "name": "EPANET Multi-Loop Benchmark",
        "description": "Programmatic two-loop Hazen-Williams validation network",
        "synthetic": True,
        "nodes": nodes,
        "pipes": pipes,
        "sensors": sensors,
        "minPressure": 10,
    }


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    data_dir = root / "ml" / "data"
    data_dir.mkdir(parents=True, exist_ok=True)

    inp_path = data_dir / "benchmark.inp"
    wn = build_benchmark_network()
    wntr.network.write_inpfile(wn, str(inp_path))

    # Reload from .inp to ensure exact EPANET file parity
    wn_loaded = wntr.network.WaterNetworkModel(str(inp_path))
    wn_loaded.options.time.duration = 0
    wn_loaded.options.hydraulic.headloss = "H-W"

    sim = wntr.sim.EpanetSimulator(wn_loaded)
    epanet_prefix = str(data_dir / "benchmark_epanet")
    results = sim.run_sim(file_prefix=epanet_prefix)
    epanet_heads = results.node["head"].iloc[0]

    network_json = export_to_leaklens_json(wn_loaded)
    proc = subprocess.run(
        ["npx", "tsx", "ml/solve_cli.ts"],
        input=json.dumps(network_json),
        text=True,
        capture_output=True,
        cwd=str(root),
        shell=(sys.platform == "win32"),
        check=True,
    )
    ts_out = json.loads(proc.stdout)
    if not ts_out.get("converged"):
        raise RuntimeError("TypeScript solver failed to converge on benchmark.inp")

    ts_heads = ts_out["heads"]
    errors = []
    for jid in wn_loaded.junction_name_list:
        h_epa = float(epanet_heads[jid])
        h_ts = float(ts_heads[jid])
        err = abs(h_ts - h_epa)
        errors.append(err)
        print(f"  {jid:>4s}: EPANET={h_epa:.6f} m, LeakLens={h_ts:.6f} m, |err|={err:.6e} m")

    max_err = float(np.max(errors))
    mean_err = float(np.mean(errors))
    print(f"\nEPANET validation complete on {len(errors)} junctions:")
    print(f"  Max absolute head error : {max_err:.6e} m")
    print(f"  Mean absolute head error: {mean_err:.6e} m")

    if max_err > 0.1:
        raise SystemExit(f"Validation failed: max error {max_err:.6f} m > 0.1 m")


if __name__ == "__main__":
    main()
