import { MethodNotAllowedException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client';
import { ApplicationError } from './application-error';
import { PublicReadQueue } from './public-read-queue';
import type { DatabaseService } from './database.service';
import { LockSetChanged, normalizeLockResources, type LockResource } from './transaction-context';

const resourceKinds = ['season', 'player', 'club', 'stadium', 'mediaAsset', 'match'] as const;
type ReadOperation =
  'findUnique' | 'findUniqueOrThrow' | 'findFirst' | 'findMany' | 'count' | 'aggregate' | 'groupBy';
export type ReadDatabase = {
  readonly [K in keyof Prisma.TransactionClient as K extends `$${string}` ? never : K]: Pick<
    Prisma.TransactionClient[K],
    Extract<ReadOperation, keyof Prisma.TransactionClient[K]>
  >;
};
export type PublicReadContext = Readonly<{
  db: ReadDatabase;
  asOf: string;
  assertLockCoverage: (locks: readonly LockResource[]) => void;
  executionActor?: never;
}>;
type PublicResource = {
  kind: (typeof resourceKinds)[number];
  key: string;
};
export type PublicReadScope = {
  requested: readonly PublicResource[];
  seasonCollection?: boolean;
  discover?: (db: ReadDatabase) => Promise<readonly PublicResource[]>;
};

function shared(resources: readonly PublicResource[]) {
  return normalizeLockResources(
    resources.map(({ kind, key }) => {
      if (!resourceKinds.includes(kind)) throw new Error('Invalid public resource');
      return { kind, key, mode: 'shared' };
    }),
  );
}

const unavailable = () =>
  new ApplicationError(
    503,
    'DEPENDENCY_UNAVAILABLE',
    'Không thể tải dữ liệu. Vui lòng thử lại sau.',
  );

export class PublicReadExecutionService {
  private readonly admission?: PublicReadQueue;

  constructor(private readonly database: DatabaseService | null) {
    if (!database) return;
    // Keep one pool slot for protected work. Buffer at most one 20-request burst.
    this.admission = new PublicReadQueue(
      database.poolSize - 1,
      20,
      () =>
        new ApplicationError(
          503,
          'TRANSACTION_UNAVAILABLE',
          'Không thể hoàn tất giao dịch. Vui lòng thử lại sau.',
        ),
    );
  }
  async read<T>(
    request: { method: string; socket?: { destroyed: boolean } },
    scope: PublicReadScope,
    work: (context: PublicReadContext) => Promise<T>,
  ) {
    if (request.method !== 'GET') throw new MethodNotAllowedException();
    const database = this.database;
    if (!database || !this.admission) throw unavailable();
    let requested: LockResource[];
    try {
      requested = shared(scope.requested);
    } catch {
      throw new ApplicationError(400, 'INVALID_INPUT', 'Định danh không hợp lệ.');
    }
    if (scope.seasonCollection)
      requested.push({ kind: 'seasonCollection', key: 'SeasonCollection', mode: 'shared' });
    const { discover } = scope;
    const dependencies = async (db: Prisma.TransactionClient) =>
      shared((await discover?.(db)) ?? []);
    let asOf: string;
    try {
      return await this.admission.run(() => {
        if (request.socket?.destroyed) throw unavailable();
        return database.write(
          requested,
          async (_, now) => {
            asOf = now.toISOString();
          },
          async (context) => {
            const instant = asOf;
            const data = await work(
              Object.freeze({
                db: context.db,
                asOf: instant,
                assertLockCoverage: (locks: readonly LockResource[]) =>
                  context.assertLockCoverage(locks),
              }),
            );
            return { data, meta: { asOf: instant, loadedAt: (await context.now()).toISOString() } };
          },
          discover ? dependencies : undefined,
          undefined,
          async (db, missing) => {
            const current = await dependencies(db);
            const matches = (lock: LockResource) =>
              lock.kind === missing.kind && lock.key === missing.key;
            if (requested.some(matches))
              throw new ApplicationError(404, 'NOT_FOUND', 'Không tìm thấy dữ liệu.');
            if (!current.some(matches)) throw new LockSetChanged();
            throw unavailable();
          },
        );
      });
    } catch (error) {
      if (
        error instanceof ApplicationError &&
        [
          'INVALID_INPUT',
          'NOT_FOUND',
          'BASIS_CHANGED',
          'DEPENDENCY_UNAVAILABLE',
          'STATISTICS_NOT_READY',
          'MAINTENANCE',
          'TRANSACTION_UNAVAILABLE',
        ].includes(error.code)
      )
        throw error;
      throw unavailable();
    }
  }
}
