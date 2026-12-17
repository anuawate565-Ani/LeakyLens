import { NextResponse } from 'next/server';
import { getCachedBrief, setCachedBrief } from '@/lib/brief/cache';
import { callGroq } from '@/lib/brief/groq';
import { guardBrief } from '@/lib/brief/guard';
import { templateBrief } from '@/lib/brief/template';
import type { BriefPayload } from '@/lib/hydraulics/types';

const DEFAULT_GROQ_MODEL = 'qwen/qwen3.8-27b';
const GROQ_TIMEOUT_MS = 6000;

function isValidPayload(body: unknown): body is BriefPayload {
  if (!body || typeof body !== 'object') return false;
  const p = body as Partial<BriefPayload>;
  return (
    typeof p.networkName === 'string' &&
    typeof p.minPressure === 'number' &&
    typeof p.pumpBoostM === 'number' &&
    typeof p.demandMultiplier === 'number' &&
    Array.isArray(p.closedValves) &&
    Array.isArray(p.lowPressureNodes) &&
    Array.isArray(p.isolatedNodes) &&
    typeof p.nonRevenueWaterM3d === 'number' &&
    Array.isArray(p.topLeakCandidates) &&
    typeof p.solverConverged === 'boolean' &&
    typeof p.massBalanceErrorM3s === 'number'
  );
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  if (!isValidPayload(body)) {
    return NextResponse.json(
      { error: 'Invalid BriefPayload shape' },
      { status: 400 }
    );
  }

  const cached = getCachedBrief(body);
  if (cached) {
    return NextResponse.json(cached);
  }

  const fallbackText = templateBrief(body);
  const apiKey = process.env.GROQ_API_KEY?.trim();

  if (!apiKey) {
    const entry = { source: 'template' as const, text: fallbackText };
    setCachedBrief(body, entry);
    return NextResponse.json(entry);
  }

  const model = process.env.GROQ_MODEL?.trim() || DEFAULT_GROQ_MODEL;

  try {
    const groqText = await callGroq(body, {
      apiKey,
      model,
      timeoutMs: GROQ_TIMEOUT_MS,
    });
    const guard = guardBrief(groqText, body);
    if (guard.ok) {
      const entry = { source: 'groq' as const, text: groqText };
      setCachedBrief(body, entry);
      return NextResponse.json(entry);
    }

    const entry = {
      source: 'template' as const,
      text: fallbackText,
      reason: `Numeric guard rejected unmatched tokens: ${guard.unmatched.join(', ')}`,
    };
    setCachedBrief(body, entry);
    return NextResponse.json(entry);
  } catch (err) {
    const reason =
      err instanceof Error ? err.message : 'Groq request failed';
    const entry = {
      source: 'template' as const,
      text: fallbackText,
      reason,
    };
    setCachedBrief(body, entry);
    return NextResponse.json(entry);
  }
}
