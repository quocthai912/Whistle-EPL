import { Injectable } from '@nestjs/common';
import { ApplicationError } from '../platform/application-error';
import type { PublicReadContext, ReadDatabase } from '../platform/public-read-execution';
import {
  invalidPublicSource,
  publicNameMatches,
  type PublicClub,
  type PublicListQuery,
  type PublicMediaReference,
} from '../public-queries/public-query.dto';
import {
  canonicalSourceId,
  compareText,
  countDistinctSeasonalPlayersByClub,
  type PublicSourcePointer,
} from './public-player-membership';
import {
  loadApprovedClubDetailPublicFacts,
  loadSeasonRegistryPublicFacts,
  type ApprovedSeasonalClubFact,
} from './registry-public-facts';

const clubNameCollator = new Intl.Collator('vi', { sensitivity: 'accent' });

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
      (a, b) =>
        direction * clubNameCollator.compare(a.name, b.name) || compareText(a.clubId, b.clubId),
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
