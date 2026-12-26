import { Injectable } from '@nestjs/common';
import { ApplicationError } from '../platform/application-error';
import type { PublicReadContext, ReadDatabase } from '../platform/public-read-execution';
import {
  invalidPublicSource,
  publicNameMatches,
  type PublicClub,
  type PlayerSeasonEntry,
  type PublicListQuery,
  type PublicMediaReference,
} from '../public-queries/public-query.dto';
import {
  canonicalSourceId,
  groupPlayerMemberships,
  filterPlayerSeasonGroups,
  compareText,
  countDistinctSeasonalPlayersByClub,
  type PublicSourcePointer,
} from './public-player-membership';
import {
  loadApprovedClubDetailPublicFacts,
  loadSeasonRegistryPublicFacts,
  type ApprovedSeasonalClubFact,
  type SeasonRegistryPublicFacts,
} from './registry-public-facts';

const nameCollator = new Intl.Collator('vi', { sensitivity: 'accent' });

const missingClub = () => new ApplicationError(404, 'NOT_FOUND', 'Không tìm thấy câu lạc bộ.');

function buildPublicClub(
  fact: ApprovedSeasonalClubFact,
  seasonalRegisteredPlayerCount: number,
  logo: PublicMediaReference | null,
): PublicClub {
  return {
    id: fact.clubId,
    name: fact.name,
    abbreviation: fact.abbreviation,
    coach: fact.coach,
    homeGround: { id: fact.homeGround.id, name: fact.homeGround.name },
    seasonalRegisteredPlayerCount,
    logo,
  };
}

@Injectable()
export class RegistryPublicReadService {
  async playerDependencies(db: ReadDatabase, seasonId: string, playerId?: string) {
    const registrations = await db.playerRegistration.findMany({
      where: {
        seasonId,
        currentValidatedVersionId: { not: null },
        ...(playerId ? { playerId } : {}),
      },
      select: { playerId: true },
    });
    const owners = await db.player.findMany({
      where: { id: { in: registrations.map((r) => r.playerId) } },
      select: { id: true, currentPortraitId: true },
    });
    return owners.flatMap((p) => [
      { kind: 'player' as const, key: p.id },
      ...(p.currentPortraitId ? [{ kind: 'mediaAsset' as const, key: p.currentPortraitId }] : []),
    ]);
  }

  async players(
    context: PublicReadContext,
    seasonId: string,
    filter: { q?: string; clubId?: string; sort?: string },
    goals: (
      clubs: SeasonRegistryPublicFacts['clubsById'],
      playerIds: string[],
    ) => Promise<SeasonGoals>,
    playerId?: string,
  ) {
    const facts = await loadSeasonRegistryPublicFacts(context, seasonId);
    const groups = filterPlayerSeasonGroups(
      groupPlayerMemberships(facts.memberships, context.asOf),
      filter,
    ).filter((group) => !playerId || group.playerId === playerId);
    if (!groups.length) {
      if (playerId) throw new ApplicationError(404, 'NOT_FOUND', 'Không tìm thấy cầu thủ.');
      return { rows: [], sources: [], nextChangeAt: undefined };
    }
    const direction = filter.sort === 'nameDesc' ? -1 : 1;
    groups.sort(
      (a, b) =>
        direction * nameCollator.compare(a.representative.fullName, b.representative.fullName) ||
        compareText(a.playerId, b.playerId),
    );
    const ids = groups.map((g) => g.playerId);
    context.assertLockCoverage(ids.map((key) => ({ kind: 'player', key, mode: 'shared' })));
    const { portraitsByPlayerId, portraitSources } = await loadQualifiedPlayerPortraits(
      context,
      seasonId,
      facts.qualifiedPlayerIds,
      ids,
    );
    context.assertLockCoverage(
      portraitSources.map((s) => ({ kind: 'mediaAsset', key: s.currentId, mode: 'shared' })),
    );
    const { byId, reportSources } = await goals(facts.clubsById, ids);
    let nextChangeAt: string | undefined;
    const rows = groups.map(
      ({
        playerId: id,
        representative,
        memberships,
        matchedNameContexts,
        nextChangeAt: boundary,
      }) => {
        if (boundary && (!nextChangeAt || boundary < nextChangeAt)) nextChangeAt = boundary;
        const stats = byId.get(id);
        return {
          id,
          representative,
          memberships,
          matchedNameContexts,
          seasonGoals: stats?.seasonGoals ?? 0,
          clubContributions: stats?.clubContributions ?? [],
          portrait: portraitsByPlayerId.get(id) ?? null,
        };
      },
    );
    // Hash all matching stints and historical club contributions, even beyond this page.
    const clubs = new Set<string>();
    const membershipSources: PublicSourcePointer[] = [];
    for (const row of rows) {
      for (const membership of row.memberships) {
        clubs.add(membership.club.id);
        membershipSources.push({
          ownerId: membership.registrationId,
          currentId: membership.currentVersionId,
        });
      }
      for (const contribution of row.clubContributions) clubs.add(contribution.club.id);
    }
    return {
      rows,
      sources: [
        ...facts.clubSources.filter((source) => clubs.has(source.ownerId)),
        ...membershipSources,
        ...portraitSources,
        ...reportSources,
      ],
      nextChangeAt,
    };
  }
  async clubDependencies(db: ReadDatabase, seasonId: string, clubId?: string) {
    const applications = await db.clubApplication.findMany({
      where: {
        seasonId,
        currentAcceptedVersionId: { not: null },
        ...(clubId ? { clubId } : {}),
      },
      select: { clubId: true },
    });
    const clubIds = [...new Set(applications.map((app) => app.clubId))];
    if (!clubIds.length) return [];

    const clubs = await db.club.findMany({
      where: { id: { in: clubIds } },
      select: { id: true, currentLogoId: true },
    });
    return clubs.flatMap((club) => [
      { kind: 'club' as const, key: club.id },
      ...(club.currentLogoId ? [{ kind: 'mediaAsset' as const, key: club.currentLogoId }] : []),
    ]);
  }

  private async loadClubLogos(
    context: PublicReadContext,
    seasonId: string,
    clubIds: readonly string[],
  ): Promise<Map<string, PublicMediaReference | null>> {
    const logos = new Map<string, PublicMediaReference | null>();
    if (!clubIds.length) return logos;

    context.assertLockCoverage(
      clubIds.map((key) => ({ kind: 'club' as const, key, mode: 'shared' as const })),
    );

    const rows = await context.db.club.findMany({
      where: { id: { in: [...clubIds] } },
      select: {
        id: true,
        currentLogo: {
          select: {
            id: true,
            width: true,
            height: true,
            contentDeletedAt: true,
            unreferencedAt: true,
          },
        },
      },
    });
    const rowsById = new Map(rows.map((row) => [row.id, row]));

    for (const clubId of clubIds) {
      const row = rowsById.get(clubId);
      if (!row) invalidPublicSource();
      const logo = row.currentLogo;
      if (!logo) {
        logos.set(clubId, null);
        continue;
      }
      const assetId = canonicalSourceId(logo.id);
      context.assertLockCoverage([{ kind: 'mediaAsset', key: assetId, mode: 'shared' }]);
      if (logo.contentDeletedAt || logo.unreferencedAt) {
        logos.set(clubId, null);
        continue;
      }
      if (
        !Number.isSafeInteger(logo.width) ||
        !Number.isSafeInteger(logo.height) ||
        logo.width < 1 ||
        logo.height < 1
      ) {
        invalidPublicSource();
      }
      logos.set(clubId, {
        id: assetId,
        seasonId,
        url: `/api/v1/public/seasons/${seasonId}/media/${assetId}`,
        width: logo.width,
        height: logo.height,
      });
    }

    return logos;
  }

  async listClubs(
    context: PublicReadContext,
    rawSeasonId: string,
    query: PublicListQuery,
  ): Promise<{ rows: PublicClub[]; sources: PublicSourcePointer[] }> {
    const seasonId = canonicalSourceId(rawSeasonId);
    const facts = await loadSeasonRegistryPublicFacts(context, seasonId);
    const counts = countDistinctSeasonalPlayersByClub(facts.memberships);

    const matched =
      query.q === undefined
        ? [...facts.clubs]
        : facts.clubs.filter((club) => publicNameMatches(club.name, query.q!));

    const direction = query.sort === 'nameDesc' ? -1 : 1;
    matched.sort(
      (a, b) => direction * nameCollator.compare(a.name, b.name) || compareText(a.clubId, b.clubId),
    );

    const matchedClubIds = matched.map((club) => club.clubId);
    const matchedClubIdSet = new Set(matchedClubIds);
    const logos = await this.loadClubLogos(context, seasonId, matchedClubIds);

    const rows = matched.map((club) =>
      buildPublicClub(club, counts.get(club.clubId) ?? 0, logos.get(club.clubId) ?? null),
    );

    const sources: PublicSourcePointer[] = matched.map((club) => ({
      ownerId: club.clubId,
      currentId: club.currentAcceptedVersionId,
    }));
    for (const membership of facts.memberships) {
      if (matchedClubIdSet.has(membership.club.id)) {
        sources.push({
          ownerId: membership.registrationId,
          currentId: membership.currentVersionId,
        });
      }
    }

    return { rows, sources };
  }

  async clubDetail(
    context: PublicReadContext,
    rawSeasonId: string,
    rawClubId: string,
  ): Promise<PublicClub> {
    const seasonId = canonicalSourceId(rawSeasonId);
    const clubId = canonicalSourceId(rawClubId);
    const detail = await loadApprovedClubDetailPublicFacts(context, seasonId, clubId);
    if (!detail) throw missingClub();

    const counts = countDistinctSeasonalPlayersByClub(detail.memberships);
    const logos = await this.loadClubLogos(context, seasonId, [detail.club.clubId]);
    return buildPublicClub(
      detail.club,
      counts.get(detail.club.clubId) ?? 0,
      logos.get(detail.club.clubId) ?? null,
    );
  }
}
export async function loadQualifiedPlayerPortraits(
  context: PublicReadContext,
  seasonId: string,
  qualifiedPlayerIds: ReadonlySet<string>,
  statPlayerIds: readonly string[],
): Promise<{
  portraitsByPlayerId: Map<string, PublicMediaReference | null>;
  portraitSources: PublicSourcePointer[];
}> {
  const targets = statPlayerIds
    .map(canonicalSourceId)
    .filter((playerId) => qualifiedPlayerIds.has(playerId))
    .sort(compareText);
  const portraitsByPlayerId = new Map<string, PublicMediaReference | null>();
  const portraitSources: PublicSourcePointer[] = [];
  if (!targets.length) return { portraitsByPlayerId, portraitSources };

  const rows = await context.db.player.findMany({
    where: { id: { in: targets } },
    select: {
      id: true,
      currentPortraitId: true,
      currentPortrait: {
        select: {
          id: true,
          playerId: true,
          width: true,
          height: true,
          unreferencedAt: true,
          contentDeletedAt: true,
        },
      },
    },
  });

  for (const row of rows) {
    const playerId = canonicalSourceId(row.id);
    if (!qualifiedPlayerIds.has(playerId)) continue;
    if (!row.currentPortraitId) {
      portraitsByPlayerId.set(playerId, null);
      continue;
    }
    const asset = row.currentPortrait;
    if (!asset || asset.id !== row.currentPortraitId || asset.playerId !== playerId) {
      invalidPublicSource();
    }
    if (asset.unreferencedAt !== null || asset.contentDeletedAt !== null) {
      portraitsByPlayerId.set(playerId, null);
      continue;
    }
    const assetId = canonicalSourceId(asset.id);
    if (
      !Number.isSafeInteger(asset.width) ||
      !Number.isSafeInteger(asset.height) ||
      asset.width < 1 ||
      asset.height < 1
    ) {
      invalidPublicSource();
    }
    portraitsByPlayerId.set(playerId, {
      id: assetId,
      seasonId,
      url: `/api/v1/public/seasons/${seasonId}/media/${assetId}`,
      width: asset.width,
      height: asset.height,
    });
    portraitSources.push({ ownerId: playerId, currentId: assetId });
  }
  return { portraitsByPlayerId, portraitSources };
}

export type SeasonGoals = {
  byId: ReadonlyMap<string, Pick<PlayerSeasonEntry, 'seasonGoals' | 'clubContributions'>>;
  reportSources: PublicSourcePointer[];
};
