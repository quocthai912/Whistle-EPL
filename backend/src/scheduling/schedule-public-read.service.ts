import { Injectable } from '@nestjs/common';
import type { PublicReadContext, ReadDatabase } from '../platform/public-read-execution';
import {
  invalidPublicSource,
  publicText,
  type PublicMatch,
  type PublicListQuery,
} from '../public-queries/public-query.dto';
import { readOfficialSnapshotDescriptors } from './schedule-projection';

const slotFields = {
  number: true,
  scheduledAt: true,
  stadiumId: true,
  officialSnapshot: true,
  allocationState: true,
} as const;
function descriptors(snapshot: unknown) {
  try {
    return readOfficialSnapshotDescriptors(snapshot);
  } catch {
    return invalidPublicSource();
  }
}
function allocation(slot: {
  scheduledAt: Date | null;
  stadiumId: string | null;
  officialSnapshot: unknown;
}) {
  const stadium = descriptors(slot.officialSnapshot).stadium;
  if (!slot.scheduledAt || !stadium || stadium.id !== slot.stadiumId) invalidPublicSource();
  return {
    scheduledAt: slot.scheduledAt.toISOString(),
    stadium: { id: stadium.id, name: publicText(stadium.name) },
  };
}
@Injectable()
export class SchedulePublicReadService {
  async owner(db: ReadDatabase, id: string) {
    return (await db.match.findUnique({ where: { id }, select: { seasonId: true } }))?.seasonId;
  }
  async dependencies(db: ReadDatabase, seasonId: string, id?: string) {
    const matches = await db.match.findMany({
      where: { seasonId, id },
      select: { homeClubId: true, awayClubId: true },
    });
    const clubs = await db.club.findMany({
      where: { id: { in: matches.flatMap((m) => [m.homeClubId, m.awayClubId]) } },
      select: { id: true, currentLogoId: true },
    });
    return clubs.flatMap((c) => [
      { kind: 'club' as const, key: c.id },
      ...(c.currentLogoId ? [{ kind: 'mediaAsset' as const, key: c.currentLogoId }] : []),
    ]);
  }
  async fixtures(
    context: PublicReadContext,
    seasonId: string,
    query?: PublicListQuery,
    id?: string,
  ) {
    context.assertLockCoverage([{ kind: 'season', key: seasonId, mode: 'shared' }]);
    const { db } = context;
    const approved = await db.scheduleCase.findUnique({
      where: { seasonId },
      select: { currentApprovedVersionId: true },
    });
    const matches = await db.match.findMany({
      where: {
        seasonId,
        id,
        round: { number: query?.roundNumber },
        ...(query?.clubId
          ? { OR: [{ homeClubId: query.clubId }, { awayClubId: query.clubId }] }
          : {}),
      },
      orderBy: [
        { round: { number: 'asc' } },
        { homeClubId: 'asc' },
        { awayClubId: 'asc' },
        { id: 'asc' },
      ],
      select: {
        id: true,
        homeClubId: true,
        awayClubId: true,
        initialVersionId: true,
        round: { select: { number: true } },
        state: true,
        currentScheduleRevisionId: true,
        currentScheduleRevision: { select: slotFields },
        scheduleRevisions: {
          where: { allocationState: 'ALLOCATED' },
          orderBy: { number: 'desc' },
          select: slotFields,
        },
      },
    });
    const rows = matches.flatMap((m) => {
      const slot = m.currentScheduleRevision;
      const state = m.state;
      if (
        !slot ||
        !m.currentScheduleRevisionId ||
        m.initialVersionId !== approved?.currentApprovedVersionId ||
        m.round.number < 1 ||
        (state !== 'NOT_STARTED' &&
          state !== 'POSTPONED' &&
          state !== 'IN_PROGRESS' &&
          state !== 'ENDED') ||
        (slot.allocationState !== 'ALLOCATED' && slot.allocationState !== 'RELEASED')
      )
        return invalidPublicSource();
      const current =
        slot.allocationState === 'ALLOCATED'
          ? allocation(slot)
          : { scheduledAt: null, stadium: null };
      if (
        (query?.scheduledFrom &&
          (!current.scheduledAt || current.scheduledAt < query.scheduledFrom)) ||
        (query?.scheduledBefore &&
          (!current.scheduledAt || current.scheduledAt >= query.scheduledBefore))
      )
        return [];
      const prior = m.scheduleRevisions.find((s) => s.number < slot.number);
      const { homeClub, awayClub } = descriptors(slot.officialSnapshot);
      if (homeClub.id !== m.homeClubId || awayClub.id !== m.awayClubId) invalidPublicSource();
      return [
        {
          pointer: m.currentScheduleRevisionId,
          id: m.id,
          roundNumber: m.round.number,
          state: state as PublicMatch['state'],
          homeClub,
          awayClub,
          ...current,
          ...(prior ? { previousSchedule: allocation(prior) } : {}),
        },
      ];
    });
    if (query?.sort === 'scheduledAsc' || query?.sort === 'scheduledDesc') {
      const direction = query.sort === 'scheduledAsc' ? 1 : -1;
      rows.sort((a, b) =>
        a.scheduledAt && b.scheduledAt
          ? direction * a.scheduledAt.localeCompare(b.scheduledAt)
          : Number(!a.scheduledAt) - Number(!b.scheduledAt),
      );
    }
    return rows;
  }
}
