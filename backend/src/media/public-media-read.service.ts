import { Inject, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { PublicReadExecutionService } from '../platform/public-read-execution';
import {
  loadSeasonApprovedClubFacts,
  loadSeasonRegistryPublicFacts,
} from '../registry-registration/registry-public-facts';
import { LocalMediaStore } from './local-media.store';
import { readCurrentBytes } from './media.service';

@Injectable()
export class PublicMediaReadService {
  constructor(
    @Inject(PublicReadExecutionService) private readonly execution: PublicReadExecutionService,
    @Inject(LocalMediaStore) private readonly storage: LocalMediaStore,
  ) {}
  async read(request: Request, seasonId: string, id: string) {
    const result = await this.execution.read(
      request,
      {
        requested: [
          { kind: 'season', key: seasonId },
          { kind: 'mediaAsset', key: id },
        ],
        discover: async (db) => {
          const asset = await db.mediaAsset.findUnique({
            where: { id },
            select: { clubId: true, playerId: true },
          });
          if (asset?.clubId) return [{ kind: 'club', key: asset.clubId }];
          if (asset?.playerId) return [{ kind: 'player', key: asset.playerId }];
          return [];
        },
      },
      (context) =>
        readCurrentBytes(context.db, this.storage, id, async ({ clubId, playerId }) => {
          if (clubId) {
            context.assertLockCoverage([{ kind: 'club', key: clubId, mode: 'shared' }]);
            return (await loadSeasonApprovedClubFacts(context, seasonId)).clubsById.has(clubId);
          }
          if (!playerId) return false;
          context.assertLockCoverage([{ kind: 'player', key: playerId, mode: 'shared' }]);
          return (await loadSeasonRegistryPublicFacts(context, seasonId)).qualifiedPlayerIds.has(
            playerId,
          );
        }),
    );
    return result.data;
  }
}
