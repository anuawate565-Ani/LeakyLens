import json
from pathlib import Path
import numpy as np
import torch
import torch.nn as nn
from torch.utils.data import DataLoader, TensorDataset


class SurrogateMLP(nn.Module):
    def __init__(self, in_dim: int, num_classes: int) -> None:
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(in_dim, 64),
            nn.ReLU(),
            nn.Linear(64, 64),
            nn.ReLU(),
            nn.Linear(64, num_classes),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.net(x)


def train_network(data_path: Path, out_dir: Path) -> None:
    torch.manual_seed(42)
    np.random.seed(42)

    with data_path.open("r", encoding="utf-8") as f:
        dataset = json.load(f)

    network_id = dataset["networkId"]
    sensor_ids = dataset["sensorIds"]
    node_ids = dataset["nodeIds"]
    X = np.asarray(dataset["X"], dtype=np.float32)
    y = np.asarray(dataset["y"], dtype=np.int64)

    n = X.shape[0]
    perm = np.random.permutation(n)
    val_size = int(0.1 * n)
    val_idx = perm[:val_size]
    train_idx = perm[val_size:]

    X_train_raw, y_train = X[train_idx], y[train_idx]
    X_val_raw, y_val = X[val_idx], y[val_idx]

    mean = X_train_raw.mean(axis=0)
    std = X_train_raw.std(axis=0)
    std = np.where(std < 1e-6, 1.0, std)

    X_train = (X_train_raw - mean) / std
    X_val = (X_val_raw - mean) / std

    train_loader = DataLoader(
        TensorDataset(torch.from_numpy(X_train), torch.from_numpy(y_train)),
        batch_size=256,
        shuffle=True,
    )

    model = SurrogateMLP(len(sensor_ids), len(node_ids))
    optimizer = torch.optim.Adam(model.parameters(), lr=1e-3)
    criterion = nn.CrossEntropyLoss()

    model.train()
    for _epoch in range(30):
        for bx, by in train_loader:
            optimizer.zero_grad()
            logits = model(bx)
            loss = criterion(logits, by)
            loss.backward()
            optimizer.step()

    model.eval()
    with torch.no_grad():
        val_logits = model(torch.from_numpy(X_val))
        top1_preds = val_logits.argmax(dim=1).numpy()
        top1_acc = float((top1_preds == y_val).mean())

        top3_preds = torch.topk(val_logits, k=min(3, len(node_ids)), dim=1).indices.numpy()
        top3_hits = [int(y_val[i] in top3_preds[i]) for i in range(len(y_val))]
        top3_acc = float(np.mean(top3_hits))

    linear_layers = [m for m in model.net if isinstance(m, nn.Linear)]
    exported_layers = [
        {
            "W": layer.weight.detach().cpu().numpy().tolist(),
            "b": layer.bias.detach().cpu().numpy().tolist(),
        }
        for layer in linear_layers
    ]

    artifact = {
        "networkId": network_id,
        "sensorIds": sensor_ids,
        "nodeIds": node_ids,
        "inputMean": mean.tolist(),
        "inputStd": std.tolist(),
        "layers": exported_layers,
        "activation": "relu",
        "metrics": {
            "top1": round(top1_acc, 4),
            "top3": round(top3_acc, 4),
        },
    }

    out_path = out_dir / f"{network_id}.surrogate.json"
    with out_path.open("w", encoding="utf-8") as f:
        json.dump(artifact, f)

    print(
        f"[{network_id}] val top1={top1_acc * 100:.2f}%, top3={top3_acc * 100:.2f}% -> {out_path}"
    )


def main() -> None:
    root = Path(__file__).resolve().parent.parent
    data_dir = root / "ml" / "data"
    out_dir = root / "src" / "lib" / "data" / "models"
    out_dir.mkdir(parents=True, exist_ok=True)

    for net_id in ("ward7", "silent-night", "summer-surge"):
        train_network(data_dir / f"{net_id}.json", out_dir)


if __name__ == "__main__":
    main()
