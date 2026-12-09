import type { Prisma } from '../generated/prisma/client';

/** Fixture labels use approved historical descriptors rather than mutable master names. */
export function approvedFixtureLabel(snapshot: Prisma.JsonValue, round: number) {
  const name = (key: string) => {
    if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return null;
    const club = snapshot[key];
    return club && typeof club === 'object' && !Array.isArray(club) && typeof club.name === 'string'
      ? club.name
      : null;
  };
  const home = name('homeClub'),
    away = name('awayClub');
  return home && away ? `Vòng ${round}: ${home} – ${away}` : `Vòng ${round}: Trận đã duyệt`;
}
