import { isUuidV4, newUuidV4 } from './uuid';

export const VISIT_KEY = 'mushoku.visit.v1';
export const VISIT_TTL = 24 * 60 * 60 * 1000;

export interface VisitRecord {
  visitId: string;
  issuedAt: number;
  number?: number;
}

export { isUuidV4 };

export const newVisitId = newUuidV4;

export function isFresh(record: VisitRecord, now: number = Date.now()): boolean {
  return Number.isFinite(record.issuedAt) && now - record.issuedAt < VISIT_TTL && now >= record.issuedAt - 60_000;
}

/** ok=false means sessionStorage itself is unavailable (not merely empty). */
export function readVisitRecord(): { ok: boolean; record: VisitRecord | null } {
  try {
    const raw = sessionStorage.getItem(VISIT_KEY);
    if (!raw) return { ok: true, record: null };
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return { ok: true, record: null };
    if (!isUuidV4(parsed.visitId) || typeof parsed.issuedAt !== 'number' || !Number.isFinite(parsed.issuedAt)) {
      return { ok: true, record: null };
    }
    const record: VisitRecord = { visitId: parsed.visitId, issuedAt: parsed.issuedAt };
    if (typeof parsed.number === 'number' && Number.isSafeInteger(parsed.number) && parsed.number >= 0) {
      record.number = parsed.number;
    }
    return { ok: true, record };
  } catch {
    return { ok: false, record: null };
  }
}

export function writeVisitRecord(record: VisitRecord): boolean {
  try {
    sessionStorage.setItem(VISIT_KEY, JSON.stringify(record));
    return true;
  } catch {
    return false;
  }
}
