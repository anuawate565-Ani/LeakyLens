import silentNightModel from '../data/models/silent-night.surrogate.json';
import summerSurgeModel from '../data/models/summer-surge.surrogate.json';
import ward7Model from '../data/models/ward7.surrogate.json';
import type { SurrogateModel, SurrogatePrediction } from './types';

export const SURROGATE_MODELS: Record<string, SurrogateModel> = {
  ward7: ward7Model as SurrogateModel,
  'silent-night': silentNightModel as SurrogateModel,
  'summer-surge': summerSurgeModel as SurrogateModel,
};

/**
 * Pure TypeScript forward pass for the trained PyTorch MLP surrogate.
 * Applies train-set standardization, ReLU hidden activations, and stable softmax.
 */
export function predictSurrogate(
  model: SurrogateModel,
  inputs: Record<string, number> | number[]
): SurrogatePrediction {
  const raw: number[] = Array.isArray(inputs)
    ? inputs
    : model.sensorIds.map((id) => inputs[id] ?? 0);

  let act = raw.map((val, i) => {
    const std = model.inputStd[i];
    return (val - model.inputMean[i]) / (std > 1e-12 ? std : 1);
  });

  const numLayers = model.layers.length;
  for (let l = 0; l < numLayers; l++) {
    const { W, b } = model.layers[l];
    const outDim = W.length;
    const next = new Array<number>(outDim);
    const isHidden = l < numLayers - 1;

    for (let o = 0; o < outDim; o++) {
      const row = W[o];
      let sum = b[o];
      for (let i = 0; i < row.length; i++) {
        sum += row[i] * act[i];
      }
      next[o] = isHidden ? (sum > 0 ? sum : 0) : sum;
    }
    act = next;
  }

  let maxLogit = -Infinity;
  for (let i = 0; i < act.length; i++) {
    if (act[i] > maxLogit) maxLogit = act[i];
  }

  let sumExp = 0;
  const probs = new Array<number>(act.length);
  for (let i = 0; i < act.length; i++) {
    const e = Math.exp(act[i] - maxLogit);
    probs[i] = e;
    sumExp += e;
  }

  const probabilities: Record<string, number> = {};
  const ranked: { nodeId: string; probability: number }[] = [];

  for (let i = 0; i < model.nodeIds.length; i++) {
    const p = sumExp > 0 ? probs[i] / sumExp : 0;
    const nodeId = model.nodeIds[i];
    probabilities[nodeId] = p;
    ranked.push({ nodeId, probability: p });
  }

  ranked.sort((a, b) => b.probability - a.probability);

  return { probabilities, ranked };
}
