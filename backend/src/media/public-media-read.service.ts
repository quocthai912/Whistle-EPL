import { Inject, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { PublicReadExecutionService } from '../platform/public-read-execution';
import { ApplicationError } from '../platform/application-error';
import { qualifiesForPublicMedia } from '../registry-registration/registry-public-facts';
import { LocalMediaStore } from './local-media.store';
import { readCurrentBytes } from './media.service';

// Keep anonymous media below the shared pg pool's default ten connections.
// Queue at most one verification burst (20 logos and 300 portraits) outside transactions.
const maxActive = 4;
const maxWaiting = 320;
const unavailable = () =>
  new ApplicationError(503, 'DEPENDENCY_UNAVAILABLE', 'Không thể tải ảnh. Vui lòng thử lại sau.');

@Injectable()
export class PublicMediaReadService {
  constructor(
    @Inject(PublicReadExecutionService) private readonly execution: PublicReadExecutionService,
    @Inject(LocalMediaStore) private readonly storage: LocalMediaStore,
  ) {}
  async read(request: Request, seasonId: string, id: string) {
    await this.acquire();
    try {
      if (request.socket?.destroyed) throw unavailable();
      return await this.readLocked(request, seasonId, id);
    } finally {
      const next = this.waiting.values().next().value;
      if (next) {
        this.waiting.delete(next);
        next();
      } else this.active--;
    }
  }

  private active = 0;
  private readonly waiting = new Set<() => void>();

  private async acquire() {
    if (this.active < maxActive) {
      this.active++;
      return;
    }
    if (this.waiting.size >= maxWaiting) throw unavailable();
    return new Promise<void>((resolve, reject) => {
      const grant = () => {
        clearTimeout(timer);
        resolve();
      };
      // Match the existing transaction admission wait budget.
      const timer = setTimeout(() => {
        this.waiting.delete(grant);
        reject(unavailable());
      }, 10000);
      this.waiting.add(grant);
    });
  }

  private async readLocked(request: Request, seasonId: string, id: string) {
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
        readCurrentBytes(context.db, this.storage, id, (owner) =>
          qualifiesForPublicMedia(context, seasonId, owner),
        ),
    );
    return result.data;
  }
}
