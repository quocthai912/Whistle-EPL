import type { Prisma } from '../generated/prisma/client';

/** Registry owns evidence binding: an explicit null is insufficient proof, not an absent key. */
export function readEvidenceRegulationVersionId(base: {
  officialSnapshot?: Prisma.JsonValue | null;
  decisionRegulationVersionId: string | null;
}): string | null {
  const snapshot = base.officialSnapshot;
  const basis =
    snapshot && typeof snapshot === 'object' && !Array.isArray(snapshot) ? snapshot.basis : null;
  if (basis && typeof basis === 'object' && !Array.isArray(basis)) {
    const binding = basis.verifiedRegulationVersionId;
    if (typeof binding === 'string' || binding === null) return binding;
  }
  return base.decisionRegulationVersionId;
}
