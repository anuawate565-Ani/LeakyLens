import type { BriefPayload } from '../hydraulics/types';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function roundDecimals(value: number, decimals: number): number {
  const rounded = Number(value.toFixed(decimals));
  return rounded === 0 ? 0 : rounded;
}

export function collectNumericValues(p: BriefPayload): number[] {
  const values: number[] = [
    p.minPressure,
    p.pumpBoostM,
    p.demandMultiplier,
    p.nonRevenueWaterM3d,
    p.massBalanceErrorM3s,
    p.lowPressureNodes.length,
    p.closedValves.length,
    p.isolatedNodes.length,
    p.topLeakCandidates.length,
  ];
  if (p.recommendedPumpBoostM !== null) {
    values.push(p.recommendedPumpBoostM);
  }
  for (const node of p.lowPressureNodes) {
    values.push(node.pressure);
  }
  for (const cand of p.topLeakCandidates) {
    values.push(cand.rateM3h);
    values.push(cand.probabilityPct);
  }
  return values.filter((v) => Number.isFinite(v));
}

export function stripIdentifiersAndMarkers(
  text: string,
  p: BriefPayload
): string {
  // 1. Remove list markers at line starts or inline after sentence punctuation
  let cleaned = text.replace(/^\s*\d+[.)]\s/gm, ' ');
  cleaned = cleaned.replace(/(?<=[.!?][ \t]+)\d+[.)][ \t]+/g, ' ');

  // 2. Strip networkName (case-insensitive)
  if (p.networkName.trim().length > 0) {
    cleaned = cleaned.replace(
      new RegExp(escapeRegex(p.networkName), 'gi'),
      ' '
    );
  }

  // 3. Strip every node ID and pipe ID present in the payload (longest first)
  const ids = Array.from(
    new Set([
      ...p.closedValves,
      ...p.lowPressureNodes.map((n) => n.id),
      ...p.isolatedNodes,
      ...p.topLeakCandidates.map((c) => c.nodeId),
    ])
  )
    .filter((id) => id.length > 0)
    .sort((a, b) => b.length - a.length);

  for (const id of ids) {
    cleaned = cleaned.replace(new RegExp(`\\b${escapeRegex(id)}\\b`, 'g'), ' ');
  }

  return cleaned;
}

/**
 * Verifies that every numeric token in text (outside list markers, networkName,
 * and payload node/pipe IDs) matches a numeric value in BriefPayload rounded
 * to the token's decimal precision (0, 1, or 2 decimals).
 */
export function guardBrief(
  text: string,
  p: BriefPayload
): { ok: boolean; unmatched: string[] } {
  const payloadNumbers = collectNumericValues(p);
  const cleanedRaw = stripIdentifiersAndMarkers(text, p);

  // Allow verbatim scientific-notation literals (e.g. 1.2e-12) that match a payload value
  const cleaned = cleanedRaw.replace(
    /-?\d+(?:\.\d+)?[eE][+-]?\d+/g,
    (sciToken) => {
      const val = Number(sciToken);
      if (
        Number.isFinite(val) &&
        payloadNumbers.some((pv) => pv === val || Math.abs(pv - val) <= 1e-18)
      ) {
        return ' ';
      }
      return sciToken;
    }
  );

  const matches = cleaned.match(/-?\d+(?:\.\d+)?/g) ?? [];

  const allowedByDecimals: Record<number, Set<number>> = {
    0: new Set(payloadNumbers.map((v) => roundDecimals(v, 0))),
    1: new Set(payloadNumbers.map((v) => roundDecimals(v, 1))),
    2: new Set(payloadNumbers.map((v) => roundDecimals(v, 2))),
  };

  const unmatched: string[] = [];

  for (const token of matches) {
    const dotIdx = token.indexOf('.');
    const decimals = dotIdx === -1 ? 0 : token.length - dotIdx - 1;
    const num = Number(token);

    if (!Number.isFinite(num)) {
      unmatched.push(token);
      continue;
    }

    if (decimals <= 2) {
      const rounded = roundDecimals(num, decimals);
      if (!allowedByDecimals[decimals].has(rounded)) {
        unmatched.push(token);
      }
    } else {
      // Exact match against raw payload numbers for >2 decimals
      const exactMatch = payloadNumbers.some((v) => v === num);
      if (!exactMatch) {
        unmatched.push(token);
      }
    }
  }

  return {
    ok: unmatched.length === 0,
    unmatched,
  };
}
