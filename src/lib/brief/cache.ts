import { createHash } from 'crypto';
import type { BriefPayload } from '../hydraulics/types';

export interface BriefCacheEntry {
  source: 'groq' | 'template';
  text: string;
  reason?: string;
}

const MAX_ENTRIES = 100;

class LruBriefCache {
  private map = new Map<string, BriefCacheEntry>();

  get(key: string): BriefCacheEntry | undefined {
    const entry = this.map.get(key);
    if (!entry) return undefined;
    this.map.delete(key);
    this.map.set(key, entry);
    return entry;
  }

  set(key: string, value: BriefCacheEntry): void {
    if (this.map.has(key)) {
      this.map.delete(key);
    } else if (this.map.size >= MAX_ENTRIES) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey !== undefined) {
        this.map.delete(oldestKey);
      }
    }
    this.map.set(key, value);
  }
}

const cache = new LruBriefCache();

export function hashBriefPayload(payload: BriefPayload): string {
  return createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

export function getCachedBrief(payload: BriefPayload): BriefCacheEntry | undefined {
  return cache.get(hashBriefPayload(payload));
}

export function setCachedBrief(
  payload: BriefPayload,
  entry: BriefCacheEntry
): void {
  cache.set(hashBriefPayload(payload), entry);
}
