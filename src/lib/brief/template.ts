import type { BriefPayload } from '../hydraulics/types';

/**
 * Deterministic template-based operations briefing guaranteed to pass guardBrief.
 */
export function templateBrief(p: BriefPayload): string {
  const hasLowPressure = p.lowPressureNodes.length > 0;
  const hasClosedValves = p.closedValves.length > 0;
  const hasIsolated = p.isolatedNodes.length > 0;
  const topCandidate = p.topLeakCandidates[0];
  const hasHighConfidenceLeak =
    topCandidate !== undefined && topCandidate.probabilityPct >= 50;

  const situationParts: string[] = [
    `${p.networkName} is operating at ${p.demandMultiplier.toFixed(
      2
    )}x demand with ${p.pumpBoostM.toFixed(
      1
    )} m pump boost and ${p.nonRevenueWaterM3d.toFixed(
      1
    )} m³/day non-revenue water`,
  ];

  if (hasClosedValves) {
    situationParts.push(`closed valves ${p.closedValves.join(', ')}`);
  }
  if (hasIsolated) {
    situationParts.push(`isolated nodes ${p.isolatedNodes.join(', ')}`);
  }
  if (hasLowPressure) {
    const lowest = p.lowPressureNodes[0];
    situationParts.push(
      `low pressure at ${p.lowPressureNodes
        .map((n) => n.id)
        .join(', ')} (minimum ${lowest.pressure.toFixed(2)} m vs ${p.minPressure} m target)`
    );
  } else {
    situationParts.push(
      `all reachable junctions above the ${p.minPressure} m minimum pressure target`
    );
  }

  const situation = `${situationParts.join('; ')}.`;

  const actions: string[] = [];

  if (hasLowPressure && hasClosedValves) {
    actions.push(
      `Reopen closed valve(s) ${p.closedValves.join(
        ', '
      )} to restore loop flow and lift pressures above ${p.minPressure} m.`
    );
  }

  if (hasLowPressure && p.recommendedPumpBoostM !== null) {
    actions.push(
      `Increase reservoir pump boost to ${p.recommendedPumpBoostM} m (currently ${p.pumpBoostM.toFixed(
        1
      )} m) to eliminate pressure deficits below ${p.minPressure} m.`
    );
  }

  if (hasHighConfidenceLeak && topCandidate) {
    actions.push(
      `Dispatch a leak crew to ${topCandidate.nodeId} for an estimated ${topCandidate.rateM3h.toFixed(
        2
      )} m³/h leak (${topCandidate.probabilityPct}% confidence).`
    );
  }

  if (hasIsolated && actions.length < 3) {
    actions.push(
      `Inspect upstream isolation valves feeding cut-off node(s) ${p.isolatedNodes.join(
        ', '
      )}.`
    );
  }

  if (actions.length === 0) {
    actions.push(
      `Maintain current ${p.pumpBoostM.toFixed(
        1
      )} m pump boost and continue monitoring pressure loggers for non-revenue water (${p.nonRevenueWaterM3d.toFixed(
        1
      )} m³/day).`
    );
  }

  const numberedActions = actions
    .slice(0, 3)
    .map((act, idx) => `${idx + 1}. ${act}`)
    .join('\n');

  const confidenceLine = topCandidate
    ? `Confidence: solver ${
        p.solverConverged ? 'converged' : 'did not converge'
      }; leading leak candidate ${topCandidate.nodeId} at ${
        topCandidate.probabilityPct
      }% probability.`
    : `Confidence: solver ${
        p.solverConverged ? 'converged' : 'did not converge'
      }; no localized leak candidate evaluated yet.`;

  return `${situation}\n${numberedActions}\n${confidenceLine}`;
}
