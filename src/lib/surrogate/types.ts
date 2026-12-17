export interface SurrogateLayer {
  W: number[][]; // out x in, row-major
  b: number[];
}

export interface SurrogateModel {
  networkId: string;
  sensorIds: string[];
  nodeIds: string[];
  inputMean: number[];
  inputStd: number[];
  layers: SurrogateLayer[];
  activation: 'relu';
  metrics: {
    top1: number;
    top3: number;
  };
}

export interface SurrogatePrediction {
  probabilities: Record<string, number>;
  ranked: { nodeId: string; probability: number }[];
}
